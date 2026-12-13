'use strict';

// Host-managed offline rehearsal only. No provider or transport capability.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {defaultFilesystemDurabilityAdapter: disk} = require('./filesystem-durability-adapter');
const {requireDurabilityReceipt: confirmed} = require('../core/mutation-durability');
const {loadContainmentProfile} = require('../core/containment-profile-loader');
const policyFile = '/etc/bonushora/bh-rpp/read-once.json';
const state = '/var/lib/bonushora/bh-rpp';
const contract = 'BH-RPP-LINUX-READ-01';
const profile = '9100f46f924247a003881e9bccc3802574b139553e9a716c8d3922197ba124c2';
const hash = data => createHash('sha256').update(data).digest('hex');
const digest = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
function check(value, code = 'INVALID_HOST_POLICY') {
  if (!value) throw new Error(code);
}

function parsePolicy(text, now) {
  const p = JSON.parse(text);
  const fixed = {schema:'bh.rpp.linux.offline-policy.v1', contract, operation:'READ_DEPOSITION',
    externalEgress:false, accountId:1, profileSha256:profile};
  const {hostUid, manifestSha256, approvalSha256, depositId, validFrom, expiresAt} = p;
  const expected = {...fixed,hostUid,manifestSha256,approvalSha256,depositId,validFrom,expiresAt};
  check(text === JSON.stringify(expected)+'\n');
  check(Number.isSafeInteger(hostUid) && hostUid > 0 && Number.isSafeInteger(depositId) && depositId > 0);
  check(digest(manifestSha256) && digest(approvalSha256));
  const start = Date.parse(validFrom), end = Date.parse(expiresAt);
  check(Number.isFinite(start) && Number.isFinite(end) && new Date(start).toISOString() === validFrom &&
    new Date(end).toISOString() === expiresAt && end > start && end-start <= 3600000);
  check(now >= start && now < end, 'HOST_POLICY_NOT_CURRENT');
  return Object.freeze(expected);
}

function trustedParent(filename) {
  let current = path.dirname(filename);
  while (true) {
    const st = fs.lstatSync(current);
    check(st.isDirectory() && st.uid === 0 && !(st.mode & 0o022),'HOST_PARENT_UNVERIFIED');
    if (current === '/') break;
    current = path.dirname(current);
  }
}

function readPolicy(uid) {
  check(process.platform === 'linux' && process.geteuid() !== 0,'LINUX_HOST_USER_REQUIRED');
  trustedParent(policyFile);
  const fd = fs.openSync(policyFile, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const st = fs.fstatSync(fd);
    check(st.isFile() && st.uid === 0 && !(st.mode & 0o022) && st.nlink === 1 && st.size <= 2048);
    const bytes = Buffer.alloc(2049);
    const n = fs.readSync(fd,bytes,0,bytes.length,0);
    check(n === st.size && n > 0);
    const p = parsePolicy(bytes.subarray(0,n).toString('utf8'), Date.now());
    check(p.hostUid === uid,'HOST_IDENTITY_MISMATCH');
    const active = loadContainmentProfile();
    check(active.state === 'VERIFIED' && active.createsAuthority === false &&
      active.manifest.sha256 === profile && active.components.length === 8,'PROFILE_NOT_VERIFIED');
    return p;
  } finally { fs.closeSync(fd); }
}

function inspectState() {
  trustedParent(state);
  const dir = fs.lstatSync(state);
  check(dir.isDirectory() && dir.uid === process.geteuid() && (dir.mode & 0o777) === 0o700,
    'HOST_STATE_UNVERIFIED');
}

function inspectPublisher() {
  check(process.platform === 'linux','LINUX_HOST_USER_REQUIRED');
  return readPolicy(process.geteuid());
}

function inspect() {
  const policy = inspectPublisher();
  inspectState();
  return policy;
}

function inspectForPeer(uid) {
  check(process.platform === 'linux' && Number.isSafeInteger(uid) && uid > 0 &&
    uid !== process.geteuid(),'DISTINCT_PEER_REQUIRED');
  inspectState();
  return readPolicy(uid);
}

function consumeForPeer(uid, request, expected) {
  const current = inspectForPeer(uid);
  check(JSON.stringify(current) === JSON.stringify(expected),'HOST_POLICY_CHANGED');
  const claim = claimOnce(state,current,request);
  check(JSON.stringify(inspectForPeer(uid)) === JSON.stringify(expected),'HOST_POLICY_CHANGED');
  return claim;
}

// The sole slot is permanent for this contract. Changing a request, approval,
// deadline or process cannot create a new slot. Any existing entry blocks.
function claimOnce(directory, policy, request) {
  const p = parsePolicy(JSON.stringify(policy)+'\n',Date.now());
  check(p.approvalSha256 === request.approvalSha256 && p.manifestSha256 === request.manifestSha256 &&
    p.depositId === request.depositId && request.versionDoi === '10.5072/zenodo.'+p.depositId,
    'HOST_BINDING_MISMATCH');
  const end = Math.min(Date.parse(request.expiresAt),Date.parse(p.expiresAt));
  check(Date.now() < end,'HOST_POLICY_NOT_CURRENT');
  const file = path.join(directory,contract+'.consumed');
  const policySha256 = hash(JSON.stringify(p)+'\n');
  let fd;
  try {
    fd = fs.openSync(file, 'wx', 0o600);
    fs.writeFileSync(fd,JSON.stringify({contract,policySha256,decision:'ATTEMPT_CONSUMED'})+'\n');
    confirmed(disk.flushFile(fd),'FLUSH_FILE_DATA');
  } catch (error) {
    throw new Error(error.code === 'EEXIST' ? 'ALREADY_CONSUMED' : 'HOST_STATE_UNVERIFIED');
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  confirmed(disk.confirmJournal(directory),'DURABLE_JOURNAL_APPEND');
  check(Date.now() >= Date.parse(p.validFrom) && Date.now() < end,'HOST_POLICY_NOT_CURRENT');
  return Object.freeze({policySha256,expiresAt:new Date(end).toISOString()});
}

function consume(request, expectedPolicy) {
  const policy = inspect();
  check(JSON.stringify(policy) === JSON.stringify(expectedPolicy),'HOST_POLICY_CHANGED');
  const result = claimOnce(state,policy,request);
  check(JSON.stringify(inspect()) === JSON.stringify(policy),'HOST_POLICY_CHANGED');
  return result;
}

function readiness() {
  const result = {mode:'OFFLINE_ONLY',status:'BLOCKED',operationalStatus:'BLOCKED',
    publicationAuthorityGranted:false,globalGreen:false};
  try {
    const p = inspect();
    try {
      fs.lstatSync(path.join(state,contract+'.consumed'));
      return {...result,reason:'ALREADY_CONSUMED'};
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
    return {...result,status:'OFFLINE_POLICY_OBSERVED',policySha256:hash(JSON.stringify(p)+'\n')};
  } catch { return {...result,reason:'HOST_POLICY_UNVERIFIED'}; }
}
module.exports = Object.freeze({readiness,inspect,consume,parsePolicy,claimOnce,inspectPublisher,inspectForPeer,consumeForPeer});
