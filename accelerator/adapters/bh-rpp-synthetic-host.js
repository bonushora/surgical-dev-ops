'use strict';

// A single, process-local fixture. No operational policy, transport or secret input.
const {randomUUID, createHash} = require('node:crypto');
const loader = require('../core/containment-profile-loader');
const r6a = require('../../tools/bh-research-publisher/zenodo-read-host-offline-harness');
const digest = text => createHash('sha256').update(text).digest('hex');
const policy = Object.freeze({
  id:'bh.rpp.host.fixture.v1', operation:'READ_DEPOSITION', accountId:1,
  mode:'SYNTHETIC_ONLY', externalEgress:false, maxReads:1, maxMs:60000
});
const policySha256 = digest(JSON.stringify(policy));
const manifest = '9100f46f924247a003881e9bccc3802574b139553e9a716c8d3922197ba124c2';

function checkProfile() {
  const p = loader.loadContainmentProfile();
  if (p.schema !== loader.PROFILE_SCHEMA || p.profileId !== loader.PROFILE_ID ||
      p.state !== 'VERIFIED' || p.createsAuthority !== false || p.components.length !== 8 ||
      p.manifest.sha256 !== manifest || p.manifest.generation !== 3 ||
      p.manifest.minimumRuntime !== require('../../package.json').version) {
    throw new Error('PROFILE_NOT_VERIFIED');
  }
}

function openSyntheticHost({manifestSha256, approvalSha256, depositId, versionDoi, expiresAt}) {
  checkProfile();
  const start = Date.now();
  const end = Math.min(start + policy.maxMs, Date.parse(expiresAt));
  if (![manifestSha256, approvalSha256].every(v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)) ||
      !Number.isSafeInteger(depositId) || depositId <= 0 || versionDoi !== '10.5072/zenodo.' + depositId ||
      !Number.isFinite(end) || end <= start) throw new Error('INVALID_SYNTHETIC_BINDING');

  const {operation, accountId} = policy;
  const sessionId = randomUUID();
  const request = Object.freeze({sessionId, requestId:randomUUID(), operation, accountId,
    depositId, versionDoi, manifestSha256, approvalSha256, profileSha256:manifest, policySha256,
    validFrom:new Date(start).toISOString(), expiresAt:new Date(end).toISOString()});
  const bindingSha256 = digest(JSON.stringify(request));
  const grantHandle = 'r6a-fixture-' + sessionId.replaceAll('-', '');
  const body = JSON.stringify({id:depositId, owner:accountId, submitted:false, state:'unsubmitted'});
  const fixture = r6a.createOfflineSandboxCredentialFixture({accountId, manifestSha256,
    credentialAvailable:true, responses:[{operation, depositId, body}]});
  const host = r6a.createOfflineSandboxReadHost({
    schema:'bh.rpp.r6a.offline-grant.v1', mode:'OFFLINE_AUTHENTICATION_FIXTURE',
    origin:'https://sandbox.zenodo.org', grantHandle, accountId, manifestSha256,
    validFrom:request.validFrom, expiresAt:request.expiresAt, operations:[operation], depositIds:[depositId]
  }, fixture);

  let spent = false;
  function receipt(decision, reason) {
    return Object.freeze({mode:policy.mode, decision, reason, bindingSha256, policySha256,
      profileSha256:manifest, fixtureCalls:fixture.inspect().calls, externalVerification:'NOT_EXECUTED',
      authenticatedAccount:false, publicationAuthorityGranted:false, globalGreen:false});
  }
  const block = code => receipt('BLOCKED', code);
  async function read(serialized) {
    if (spent) return block('REPLAY_DENIED');
    spent = true;
    if (typeof serialized !== 'string' || serialized.length > 2048) return block('INVALID_REQUEST');
    let q;
    try { q = JSON.parse(serialized); } catch { return block('INVALID_REQUEST'); }
    if (!q || typeof q !== 'object' || Array.isArray(q) || JSON.stringify(q) !== serialized ||
        Object.keys(q).length !== Object.keys(request).length) return block('INVALID_REQUEST');
    for (const field of Object.keys(request)) {
      if (!Object.hasOwn(q, field) || q[field] !== request[field]) return block('BINDING_MISMATCH');
    }
    try {
      checkProfile();
      const now = Date.now();
      if (now < start || now >= end) return block('OUTSIDE_WINDOW');
      const result = await host.read({operation:q.operation, accountId:q.accountId, depositId:q.depositId,
        manifestSha256:q.manifestSha256, requestId:q.requestId, grantHandle});
      const observed = fixture.inspect();
      if (observed.calls !== 1 || observed.active !== 0 || result.status !== 'OBSERVED_OFFLINE_FIXTURE' ||
          result.operation !== operation || result.provenance !== 'OFFLINE_FIXTURE_ONLY' ||
          result.responseSha256 !== digest(body) || result.data.id !== depositId ||
          result.data.owner !== accountId || result.externalVerification !== 'NOT_EXECUTED' ||
          result.authenticatedAccount !== false || result.publicationAuthorityGranted !== false ||
          result.networkRequests !== 0 || result.remoteEffects !== 0 || Date.now() >= end)
        return block('FIXTURE_NOT_VERIFIED');
      return receipt('OBSERVED_OFFLINE_FIXTURE', null);
    } catch { return block('HOST_NOT_VERIFIED'); }
  }
  return Object.freeze({request, read});
}

module.exports = Object.freeze({openSyntheticHost});
