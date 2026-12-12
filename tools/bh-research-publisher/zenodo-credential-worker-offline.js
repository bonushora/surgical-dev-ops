#!/usr/bin/env node
'use strict';
// R6B-P3 fixture child. One synthetic transaction; NEVER a real secret broker.
// No OS credential adapters, D-Bus, HTTP, or configurable destinations.
const {createSyntheticCredentialFixture, createOfflineCredentialBroker} =
  require('./zenodo-credential-broker-offline');

const IN_SCHEMA = 'bh.rpp.r6b.p3.worker-request.v1';
const OUT_SCHEMA = 'bh.rpp.r6b.p3.worker-result.v1';
const MAX_REQUEST_BYTES = 4096;

function fixed(reason, uses = 0) {
  return {schema:OUT_SCHEMA, status:'BLOCKED', reason,
    syntheticSecretUses:uses, secretReads:0, networkRequests:0, remoteEffects:0};
}
function ownRecord(obj, keys) {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj) ||
      Object.getPrototypeOf(obj) !== Object.prototype) return false;
  const ds = Object.getOwnPropertyDescriptors(obj);
  const names = Reflect.ownKeys(ds);
  return names.length === keys.length &&
    keys.every(k => Object.hasOwn(ds,k)) &&
    names.every(k => typeof k === 'string' && keys.includes(k) &&
      ds[k].enumerable && Object.hasOwn(ds[k],'value'));
}
function handle(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw,'utf8') > MAX_REQUEST_BYTES ||
      !raw.endsWith('\n')) return fixed('BLOCKED_INVALID_ENVELOPE');
  let input;
  try { input=JSON.parse(raw.slice(0,-1)); }
  catch { return fixed('BLOCKED_INVALID_ENVELOPE'); }
  // Refuse duplicate keys, noncanonical whitespace or extra newline. The
  // privileged parent is the sole canonical message producer in this fixture.
  if (JSON.stringify(input)+'\n' !== raw ||
      !ownRecord(input,['schema','grant','request']) || input.schema !== IN_SCHEMA ||
      !ownRecord(input.grant,['mode','origin','collection','itemLabel','accountId',
        'manifestSha256','validFrom','expiresAt','operations','depositIds']) ||
      !ownRecord(input.request,['operation','accountId','manifestSha256','requestId',
        ...(Object.hasOwn(input.request || {},'depositId') ? ['depositId'] : [])]))
    return fixed('BLOCKED_INVALID_ENVELOPE');
  const {grant,request}=input;
  // Synthetic fixture is CREATED IN CHILD, not serialized from the parent.
  let fixture;
  try {
    fixture=createSyntheticCredentialFixture({mode:'SYNTHETIC_ONLY',
      accountId:grant.accountId, manifestSha256:grant.manifestSha256,
      collectionMatches:1,itemMatches:1,itemLocked:false,
      syntheticCredential:'PRESENT'});
    const broker=createOfflineCredentialBroker(grant,fixture);
    const result=broker.attempt(request);
    const uses=fixture.inspect().syntheticUses;
    return result.reason === 'BLOCKED_SYNTHETIC_CREDENTIAL_ONLY' &&
      result.secretReads === 0 && result.networkRequests === 0 &&
      result.publicationAuthorityGranted === false && uses === 1
      ? fixed('BLOCKED_SYNTHETIC_CHILD_ONLY',1)
      : fixed('BLOCKED_OFFLINE_BROKER_DENIAL');
  } catch { return fixed('BLOCKED_OFFLINE_BROKER_DENIAL'); }
  finally { if(fixture) fixture.dispose(); }
}

function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--one-shot' ||
      process.env.NODE_OPTIONS !== undefined ||
      process.env.NODE_PATH !== undefined ||
      process.env.DBUS_SESSION_BUS_ADDRESS !== undefined ||
      process.env.ZENODO_TOKEN !== undefined ||
      process.env.GITHUB_TOKEN !== undefined ||
      process.env.GH_TOKEN !== undefined) {
    process.stderr.write('BLOCKED: OFFLINE_ONE_SHOT_ONLY\n');
    process.exitCode=2;
    return;
  }
  const chunks=[];
  let bytes=0, ended=false;
  process.stdin.on('data',chunk => {
    if (ended) return;
    bytes+=chunk.length;
    if (bytes > MAX_REQUEST_BYTES) {
      ended=true;
      process.stdout.write(JSON.stringify(fixed('BLOCKED_INVALID_ENVELOPE'))+'\n');
      process.stdin.destroy();
      process.exitCode=2;
    } else chunks.push(chunk);
  });
  process.stdin.once('end',() => {
    if (ended) return;
    ended=true;
    const res=handle(Buffer.concat(chunks).toString('utf8'));
    process.stdout.write(JSON.stringify(res)+'\n');
  });
  process.stdin.once('error',()=> { process.exitCode=2; });
}
if (require.main === module) main();
module.exports=Object.freeze({handle});
