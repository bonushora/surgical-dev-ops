#!/usr/bin/env node
'use strict';
// R6B-P2: synthetic-only, in-memory model of a credential broker boundary.
// This module has no Secret Service, process, file, network, or HTTP adapters.
// It cannot obtain or authenticate an actual Zenodo credential.
const {randomBytes, createHmac} = require('node:crypto');

const ORIGIN = 'https://sandbox.zenodo.org';
const COLLECTION = 'BH-RPP';
const ITEM_LABEL = 'BH-RPP-SANDBOX-v1.1';
const SCHEMA = 'bh.rpp.r6b.p2.offline-broker-result.v1';
const OPERATIONS = new Set(['LIST_DEPOSITIONS','READ_DEPOSITION','LIST_FILES']);
const fixtures = new WeakMap();

function reject(code) { throw new Error(code); }
function record(raw, names, code) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) reject(code);
  const proto = Object.getPrototypeOf(raw);
  if (proto !== Object.prototype && proto !== null) reject(code);
  const descriptors = Object.getOwnPropertyDescriptors(raw);
  const keys = Reflect.ownKeys(descriptors);
  if (keys.length !== names.length ||
      names.some(name => !Object.hasOwn(descriptors, name)) ||
      keys.some(key => typeof key !== 'string' || !names.includes(key) ||
        !descriptors[key].enumerable || !Object.hasOwn(descriptors[key], 'value'))) reject(code);
  return Object.fromEntries(names.map(name => [name, descriptors[name].value]));
}
function dense(raw, limit, code) {
  if (!Array.isArray(raw)) reject(code);
  const descriptor = Object.getOwnPropertyDescriptor(raw,'length');
  const n = descriptor?.value;
  if (!Number.isSafeInteger(n) || n > limit || n < 0 || Reflect.ownKeys(raw).length !== n+1) reject(code);
  return Array.from({length:n}, (_,i) => {
    const d = Object.getOwnPropertyDescriptor(raw,String(i));
    if (!d || !Object.hasOwn(d,'value')) reject(code);
    return d.value;
  });
}
function validId(value) { return Number.isSafeInteger(value) && value > 0 && value < 10**15; }
function validHash(value) { return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value); }
function time(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) reject('INVALID_GRANT_TIME');
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== value) reject('INVALID_GRANT_TIME');
  return ms;
}
function fixtureState(state) {
  return state.collectionMatches === 1 && state.itemMatches === 1 && state.itemLocked === false &&
    state.syntheticCredential === 'PRESENT';
}
function result(reason, fixtureUses = 0) {
  return Object.freeze({
    schema:SCHEMA, mode:'SYNTHETIC_ONLY', origin:ORIGIN,
    status:'BLOCKED', reason, credentialLocator:'UNRESOLVED',
    identityBinding:'NOT_AUTHENTICATED', credentialValidity:'UNVERIFIED',
    credentialLookup:'NOT_EXECUTED', authenticatedAccount:false,
    secretReads:0, syntheticSecretUses:fixtureUses, networkRequests:0,
    remoteEffects:0, publicationAuthorityGranted:false,
    externalVerification:'NOT_EXECUTED', authorityGranted:false
  });
}

function createSyntheticCredentialFixture(raw) {
  const f = record(raw, ['mode','accountId','manifestSha256','collectionMatches','itemMatches',
    'itemLocked','syntheticCredential'], 'INVALID_FIXTURE');
  if (f.mode !== 'SYNTHETIC_ONLY' || !validId(f.accountId) || !validHash(f.manifestSha256) ||
      !Number.isInteger(f.collectionMatches) || f.collectionMatches < 0 || f.collectionMatches > 2 ||
      !Number.isInteger(f.itemMatches) || f.itemMatches < 0 || f.itemMatches > 2 ||
      typeof f.itemLocked !== 'boolean' || !['PRESENT','MISSING'].includes(f.syntheticCredential)) {
    reject('INVALID_FIXTURE');
  }
  const state = {
    ...f,
    key:f.syntheticCredential === 'PRESENT' ? randomBytes(32) : null,
    disposed:false, uses:0
  };
  const handle = Object.freeze({
    inspect() { return Object.freeze({syntheticUses:state.uses, disposed:state.disposed, realSecretReads:0}); },
    dispose() {
      if (state.key) state.key.fill(0);
      state.key = null;
      state.disposed = true;
      return result('BLOCKED_FIXTURE_DISPOSED',state.uses);
    }
  });
  fixtures.set(handle,state);
  return handle;
}

function parseGrant(raw) {
  const g = record(raw,['mode','origin','collection','itemLabel','accountId',
    'manifestSha256','validFrom','expiresAt','operations','depositIds'],'INVALID_GRANT');
  if (g.mode !== 'SYNTHETIC_ONLY' || g.origin !== ORIGIN ||
      g.collection !== COLLECTION || g.itemLabel !== ITEM_LABEL ||
      !validId(g.accountId) || !validHash(g.manifestSha256)) reject('INVALID_GRANT');
  const start = time(g.validFrom), end = time(g.expiresAt);
  if (end <= start || end-start > 60*60*1000) reject('INVALID_GRANT_TIME');
  const ops = dense(g.operations,3,'INVALID_SCOPE');
  const ids = dense(g.depositIds,32,'INVALID_SCOPE');
  if (!ops.length || ops.some(op=>!OPERATIONS.has(op)) || new Set(ops).size!==ops.length ||
      ids.some(id=>!validId(id)) || new Set(ids).size !== ids.length ||
      (!ids.length && ops.some(op=>op!=='LIST_DEPOSITIONS'))) reject('INVALID_SCOPE');
  return Object.freeze({accountId:g.accountId, manifestSha256:g.manifestSha256,
    start,end,ops:new Set(ops),ids:new Set(ids)});
}
function parseRequest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) reject('INVALID_REQUEST');
  const d = Object.getOwnPropertyDescriptors(raw);
  const k = Reflect.ownKeys(d);
  const allowed = ['operation','accountId','manifestSha256','requestId','depositId'];
  if (k.some(key=>typeof key!=='string' || !allowed.includes(key) || !d[key].enumerable ||
    !Object.hasOwn(d[key],'value')) ||
    allowed.slice(0,4).some(key=>!Object.hasOwn(d,key))) reject('INVALID_REQUEST');
  const proto=Object.getPrototypeOf(raw);
  if (proto !== Object.prototype && proto !== null) reject('INVALID_REQUEST');
  const q=Object.fromEntries(k.map(key=>[key,d[key].value]));
  if (!OPERATIONS.has(q.operation) || !validId(q.accountId) || !validHash(q.manifestSha256) ||
    typeof q.requestId!=='string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(q.requestId) ||
    (q.operation==='LIST_DEPOSITIONS' ? Object.hasOwn(q,'depositId') : !validId(q.depositId))) reject('INVALID_REQUEST');
  return q;
}

function createOfflineCredentialBroker(rawGrant, handle) {
  const grant = parseGrant(rawGrant);
  const f = fixtures.get(handle);
  if (!f) reject('UNTRUSTED_SYNTHETIC_FIXTURE');
  const seen = new Set();
  let closed = false;
  return Object.freeze({
    describe() {
      return Object.freeze({schema:'bh.rpp.r6b.p2.offline-broker-capability.v1',
        mode:'SYNTHETIC_ONLY', status:'BLOCKED',
        selector:'BH-RPP/BH-RPP-SANDBOX-v1.1',
        externalVerification:'NOT_EXECUTED', canReadRealSecret:false,
        canAuthenticate:false, canNetwork:false, canPublish:false});
    },
    attempt(rawRequest) {
      let q;
      try { q = parseRequest(rawRequest); }
      catch { return result('BLOCKED_INVALID_REQUEST'); }
      if (closed) return result('BLOCKED_BROKER_CLOSED');
      if (f.disposed) return result('BLOCKED_FIXTURE_DISPOSED');
      if (seen.has(q.requestId)) return result('BLOCKED_REPLAY');
      if (seen.size >= 16) return result('BLOCKED_REQUEST_BUDGET');
      seen.add(q.requestId); // consume before any synthetic use, including failures
      const now=Date.now();
      if (now < grant.start || now >= grant.end) return result('BLOCKED_GRANT_NOT_CURRENT');
      if (q.accountId !== grant.accountId || q.manifestSha256 !== grant.manifestSha256 ||
          f.accountId !== grant.accountId || f.manifestSha256 !== grant.manifestSha256)
        return result('BLOCKED_BINDING_MISMATCH');
      if (!grant.ops.has(q.operation) ||
          (q.depositId !== undefined && !grant.ids.has(q.depositId))) return result('BLOCKED_OUTSIDE_SCOPE');
      if (!fixtureState(f) || !Buffer.isBuffer(f.key) || f.key.length!==32)
        return result('BLOCKED_SYNTHETIC_ITEM_UNUSABLE');
      // Exercise internal, fake-secret use only. Never return the key, the MAC,
      // a fingerprint, an Authorization header, or a success authority.
      const canonical = `${q.operation}\0${q.accountId}\0${q.manifestSha256}\0${q.requestId}\0${q.depositId??''}`;
      const mac=createHmac('sha256',f.key).update(canonical,'utf8').digest();
      const valid=mac.length===32;
      mac.fill(0);
      if (!valid) return result('BLOCKED_SYNTHETIC_INTERNAL_FAILURE');
      f.uses++;
      return result('BLOCKED_SYNTHETIC_CREDENTIAL_ONLY',1);
    },
    close() { closed=true; return result('BLOCKED_BROKER_CLOSED'); }
  });
}

function main() {
  const argv=process.argv.slice(2);
  if (argv.length!==1 || argv[0]!=='--plan') {
    process.stderr.write('BLOCKED: PLAN_ONLY_NO_CREDENTIAL_ACCESS\n');
    process.exitCode=2;
    return;
  }
  process.stdout.write(JSON.stringify({schema:'bh.rpp.r6b.p2.plan.v1',
    mode:'SYNTHETIC_ONLY', status:'BLOCKED',
    realSecretReads:0,networkRequests:0,publicationAuthorityGranted:false,
    canReadRealSecret:false,canNetwork:false,canPublish:false},null,2)+'\n');
}
if (require.main===module) main();
module.exports=Object.freeze({createSyntheticCredentialFixture,createOfflineCredentialBroker});
