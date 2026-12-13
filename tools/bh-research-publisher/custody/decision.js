'use strict';

const {createHash} = require('node:crypto');
const digest = s => createHash('sha256').update(s).digest('hex');
const guard = require('../../../accelerator/adapters/bh-rpp-linux-policy');

function decide(uid, text) {
  const policy = guard.inspectForPeer(uid);
  const {nonce, policySha256, manifestSha256, approvalSha256, depositId, versionDoi, expiresAt} = JSON.parse(text);
  const request = {nonce, policySha256, manifestSha256, approvalSha256, depositId, versionDoi, expiresAt};
  if (JSON.stringify(request) !== text || typeof nonce !== 'string' || !/^[a-f0-9]{32}$/.test(nonce) ||
      typeof expiresAt !== 'string' || new Date(expiresAt).toISOString() !== expiresAt ||
      policySha256 !== digest(JSON.stringify(policy)+'\n')) throw new Error('INVALID');
  const claim = guard.consumeForPeer(uid, request, policy);
  return {decision:'OFFLINE_ATTEMPT_CONSUMED',requestHash:digest(text),
    policySha256:claim.policySha256, expiresAt:claim.expiresAt};
}

if (require.main === module) {
  try {
    if (process.argv.length !== 4) throw new Error('INVALID');
    process.stdout.write(JSON.stringify(decide(Number(process.argv[2]),process.argv[3])));
  } catch (error) {
    process.stdout.write(JSON.stringify({decision:error.message==='ALREADY_CONSUMED' ?
      'ALREADY_CONSUMED' : 'BLOCKED'}));
  }
}
