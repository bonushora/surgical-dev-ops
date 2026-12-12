#!/usr/bin/env node
'use strict';
// BH-RPP R6B-P4, one-shot SYNTHETIC-only probe running INSIDE bwrap.
// No DBus, Secret Service, secret-tool, sockets, HTTPS, or real credentials.
const fs = require('node:fs');
const {handle} = require('./zenodo-credential-worker-offline');
const NS = Object.freeze(['user', 'mnt', 'pid', 'net', 'ipc', 'uts']);
const SCHEMA = 'bh.rpp.r6b.p4.sandbox-child-result.v1';
const PARENT = 'bh.rpp.r6b.p4.parent-namespace-input.v1';
function result(ok) {
  return {
    schema: SCHEMA, status: 'BLOCKED',
    reason: ok ? 'BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE' : 'BLOCKED_UNVERIFIED_NAMESPACE_PROBE',
    namespaceCount: ok ? 6 : 0,
    homeAndBusAbsent: ok, usrReadOnly: ok, capabilitiesZero: ok,
    syntheticWorkerObserved: ok,
    realSecretReads: 0, networkRequests: 0, remoteEffects: 0,
    authenticatedAccount: false, publicationAuthorityGranted: false
  };
}
function verifyParent(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > 640 || !raw.endsWith('\n')) return null;
  let data;
  try { data = JSON.parse(raw.slice(0,-1)); } catch { return null; }
  if (JSON.stringify(data)+'\n' !== raw || !data || typeof data !== 'object' ||
      Object.keys(data).length !== 2 || data.schema !== PARENT ||
      !data.namespaces || typeof data.namespaces !== 'object' ||
      Object.keys(data.namespaces).sort().join(',') !== NS.slice().sort().join(',')) return null;
  for (const ns of NS) {
    if (typeof data.namespaces[ns] !== 'string' ||
        !new RegExp('^'+ns+'\\:\\[[0-9]{1,20}\\]$').test(data.namespaces[ns])) return null;
  }
  return data.namespaces;
}
function checkNamespaces(parent) {
  return NS.every(name => {
    const current = fs.readlinkSync(`/proc/self/ns/${name}`);
    return /^\w+:\[[0-9]{1,20}\]$/.test(current) && current !== parent[name];
  });
}
function checkMount() {
  const mountInfo = fs.readFileSync('/proc/self/mountinfo', 'utf8');
  if (mountInfo.length > 1000000) return false;
  const usr = mountInfo.split('\n').filter(row => row.split(' ')[4] === '/usr');
  return usr.length === 1 && usr[0].split(' ')[5].split(',').includes('ro');
}
function checkCapabilities() {
  const status = fs.readFileSync('/proc/self/status', 'utf8');
  const cap = /^CapEff:\s*([a-fA-F0-9]+)$/m.exec(status);
  return Boolean(cap && /^0+$/.test(cap[1]));
}
function syntheticP3Exercise() {
  const now=Date.now();
  const digest='a'.repeat(64);
  const grant={mode:'SYNTHETIC_ONLY',origin:'https://sandbox.zenodo.org',
    collection:'BH-RPP',itemLabel:'BH-RPP-SANDBOX-v1.1',accountId:123,
    manifestSha256:digest,validFrom:new Date(now-1000).toISOString(),
    expiresAt:new Date(now+60000).toISOString(),
    operations:['LIST_DEPOSITIONS'],depositIds:[]};
  const request={operation:'LIST_DEPOSITIONS',accountId:123,
    manifestSha256:digest,requestId:'physical-synthetic-p4'};
  const envelope=JSON.stringify({schema:'bh.rpp.r6b.p3.worker-request.v1',grant,request})+'\n';
  const reply=handle(envelope);
  return reply && reply.schema==='bh.rpp.r6b.p3.worker-result.v1' &&
    reply.status==='BLOCKED' && reply.reason==='BLOCKED_SYNTHETIC_CHILD_ONLY' &&
    reply.syntheticSecretUses===1 && reply.secretReads===0 &&
    reply.networkRequests===0 && reply.remoteEffects===0;
}
async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--one-shot-probe') {
    process.stderr.write('BLOCKED: ONE_SHOT_PROBE_ONLY\n');
    process.exitCode = 2; return;
  }
  let input='';
  let size=0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 640) {process.stdout.write(JSON.stringify(result(false))+'\n'); return;}
    input += chunk.toString('utf8');
  }
  let ok=false;
  try {
    const parent=verifyParent(input);
    ok=Boolean(parent && process.platform==='linux' &&
      checkNamespaces(parent) &&
      !fs.existsSync('/home') && !fs.existsSync('/run/user') &&
      !fs.existsSync('/root') && !fs.existsSync('/mnt/data') &&
      Object.keys(process.env).every(k => ['PATH','LANG','LC_ALL','HOME'].includes(k)) &&
      checkMount() && checkCapabilities() && syntheticP3Exercise());
  } catch {ok=false;}
  process.stdout.write(JSON.stringify(result(ok))+'\n');
}
if (require.main===module) main().catch(() => {
  process.stdout.write(JSON.stringify(result(false))+'\n');
});
module.exports=Object.freeze({result,verifyParent,syntheticP3Exercise});
