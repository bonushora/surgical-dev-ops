'use strict';

// BH-RPP R6A: offline qualification of a future authenticated read host.
// This code has NO HTTP, file, process or token-store integration. It must not
// be mistaken for a real credentialed host. No real account can be accessed.
const {randomBytes, createHash} = require('node:crypto');
const {setTimeout: sleep} = require('node:timers/promises');
const {performance} = require('node:perf_hooks');
const {createOfflineZenodoWireAdapter} = require('./zenodo-wire-adapter');

const ORIGIN = 'https://sandbox.zenodo.org';
const API = '/api/deposit/depositions';
const MAX_BYTES = 64 * 1024;
const MAX_ITEMS = 100;
const MAX_TIMEOUT_MS = 5000;
const MAX_WINDOW_MS = 60 * 60 * 1000;
const MODES = new Set(['LIST_DEPOSITIONS', 'READ_DEPOSITION', 'LIST_FILES']);
const SHA = /^[a-f0-9]{64}$/;
const HANDLE = /^r6a-fixture-[a-f0-9]{32}$/;
const REQUEST = /^[a-zA-Z0-9][a-zA-Z0-9:._-]{0,63}$/;
const fixtures = new WeakMap();

class Denied extends Error {
  constructor(reason) { super(reason); this.reason = reason; }
}
function deny(reason) { throw new Denied(reason); }
function plain(value, required, optional, reason) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) deny(reason);
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) deny(reason);
  const ds = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(ds);
  if (required.some(key => !Object.hasOwn(ds, key)) || keys.some(key =>
    typeof key !== 'string' || !ds[key].enumerable || !Object.hasOwn(ds[key], 'value') ||
    (!required.includes(key) && !optional.includes(key)))) deny(reason);
  return Object.fromEntries(keys.map(key => [key, ds[key].value]));
}
function array(value, max, reason) {
  if (!Array.isArray(value)) deny(reason);
  const count = Object.getOwnPropertyDescriptor(value, 'length')?.value;
  if (!Number.isSafeInteger(count) || count < 0 || count > max ||
      Reflect.ownKeys(value).length !== count + 1) deny(reason);
  return Array.from({length:count}, (_, i) => {
    const d = Object.getOwnPropertyDescriptor(value, String(i));
    if (!d || !d.enumerable || !Object.hasOwn(d, 'value')) deny(reason);
    return d.value;
  });
}
function id(value) { return Number.isSafeInteger(value) && value > 0 && value < 10 ** 15; }
function time(value) {
  if (typeof value !== 'string') deny('INVALID_TIME');
  const n = Date.parse(value);
  if (!Number.isFinite(n) || new Date(n).toISOString() !== value) deny('INVALID_TIME');
  return n;
}
function endpoint(op, depositId) {
  if (!MODES.has(op)) deny('METHOD_OR_OPERATION_DENIED');
  if (op === 'LIST_DEPOSITIONS') {
    if (depositId !== undefined) deny('INVALID_REQUEST');
    return ORIGIN + API;
  }
  if (!id(depositId)) deny('OUTSIDE_GRANT_SCOPE');
  return ORIGIN + API + '/' + depositId + (op === 'LIST_FILES' ? '/files' : '');
}
function decision(status, reason, extra = {}) {
  return Object.freeze({schema:'bh.rpp.r6a.offline-read.v1', mode:'OFFLINE_AUTHENTICATION_FIXTURE',
    status, reason, externalVerification:'NOT_EXECUTED',
    authenticatedAccount:false, publicationAuthorityGranted:false,
    networkRequests:0, remoteEffects:0, ...extra});
}

// A fixture host may emulate token handling, but never returns its token or
// transport to the caller. It is not a credential-resolver implementation.
function createOfflineSandboxCredentialFixture(config) {
  const g = plain(config, ['accountId', 'manifestSha256', 'credentialAvailable', 'responses'],
    [], 'INVALID_HOST_FIXTURE');
  if (!id(g.accountId) || typeof g.manifestSha256 !== 'string' || !SHA.test(g.manifestSha256) ||
      typeof g.credentialAvailable !== 'boolean') deny('INVALID_HOST_FIXTURE');
  const routes = new Map();
  for (const raw of array(g.responses, MAX_ITEMS, 'INVALID_HOST_FIXTURE')) {
    const r = plain(raw, ['operation', 'body'],
      ['depositId', 'status', 'contentType', 'redirected', 'finalUrl', 'location',
        'chunkSize', 'delayMs', 'reflectToken', 'abortAfterChunks'], 'INVALID_HOST_FIXTURE');
    const url = endpoint(r.operation, r.depositId);
    const body = typeof r.body === 'string' ? Buffer.from(r.body, 'utf8') :
      (Buffer.isBuffer(r.body) ? Buffer.from(r.body) : null);
    if (!body || routes.has(url) ||
        (r.status !== undefined && (!Number.isSafeInteger(r.status) || r.status < 100 || r.status > 599)) ||
        (r.chunkSize !== undefined && (!Number.isSafeInteger(r.chunkSize) || r.chunkSize < 1 || r.chunkSize > MAX_BYTES)) ||
        (r.delayMs !== undefined && (!Number.isSafeInteger(r.delayMs) || r.delayMs < 0 || r.delayMs > MAX_TIMEOUT_MS)) ||
        (r.abortAfterChunks !== undefined && (!Number.isSafeInteger(r.abortAfterChunks) || r.abortAfterChunks < 0)) ||
        (r.redirected !== undefined && typeof r.redirected !== 'boolean') ||
        (r.reflectToken !== undefined && typeof r.reflectToken !== 'boolean')) deny('INVALID_HOST_FIXTURE');
    routes.set(url, Object.freeze({...r, body, url}));
  }
  const token = g.credentialAvailable ? 'synthetic+' + randomBytes(32).toString('hex') : null;
  let calls = 0;
  let active = 0;
  const handle = Object.freeze({inspect: () => Object.freeze({calls, active})});
  fixtures.set(handle, async (route, accountId, manifestSha256, signal) => {
    if (!token) deny('CREDENTIAL_UNAVAILABLE');
    if (accountId !== g.accountId || manifestSha256 !== g.manifestSha256) deny('CREDENTIAL_BINDING_MISMATCH');
    if (signal.aborted) deny('TIMEOUT');
    const simulatedWire = Object.freeze({method:'GET', url:route, redirect:'error',
      authorization:'Bearer ' + token});
    if (simulatedWire.method !== 'GET' || simulatedWire.redirect !== 'error') deny('INVALID_WIRE');
    calls++;
    const response = routes.get(route);
    if (!response) deny('HOST_FIXTURE_MISSING');
    const body = response.reflectToken ? Buffer.from(token) : response.body;
    const split = response.chunkSize ?? 256;
    async function* chunks() {
      active++;
      try {
        if (body.includes(token)) deny('SECRET_REFLECTED');
        let n = 0;
        for (let i = 0; i < body.length; i += split) {
          signal.throwIfAborted();
          if (response.delayMs) await sleep(response.delayMs, undefined, {signal});
          if (response.abortAfterChunks === n++) throw Error('HOST_INTERNAL_ERROR');
          yield body.subarray(i, i + split);
        }
      } finally {
        active--;
      }
    }
    return {status:response.status ?? 200, contentType:response.contentType ?? 'application/json',
      redirected:response.redirected ?? false, finalUrl:response.finalUrl ?? route,
      location:response.location ?? null, chunks:chunks()};
  });
  return handle;
}

function validateGrant(raw) {
  const g = plain(raw, ['schema', 'mode', 'origin', 'grantHandle', 'accountId', 'manifestSha256',
    'validFrom', 'expiresAt', 'operations', 'depositIds'], [], 'INVALID_GRANT');
  if (g.schema !== 'bh.rpp.r6a.offline-grant.v1' || g.mode !== 'OFFLINE_AUTHENTICATION_FIXTURE' ||
      g.origin !== ORIGIN || typeof g.grantHandle !== 'string' || !HANDLE.test(g.grantHandle) ||
      !id(g.accountId) || typeof g.manifestSha256 !== 'string' || !SHA.test(g.manifestSha256)) deny('INVALID_GRANT');
  const ops = array(g.operations, MODES.size, 'INVALID_SCOPE');
  const ids = array(g.depositIds, MAX_ITEMS, 'INVALID_SCOPE');
  if (!ops.length || ops.some(op => !MODES.has(op)) || new Set(ops).size !== ops.length ||
      ids.some(n => !id(n)) || new Set(ids).size !== ids.length ||
      (ids.length === 0 && ops.some(op => op !== 'LIST_DEPOSITIONS'))) deny('INVALID_SCOPE');
  const from = time(g.validFrom), expires = time(g.expiresAt);
  if (expires <= from || expires - from > MAX_WINDOW_MS) deny('INVALID_TIME');
  return Object.freeze({handle:g.grantHandle, accountId:g.accountId,
    sha:g.manifestSha256, from, expires, ops:new Set(ops), ids:new Set(ids)});
}

function createOfflineSandboxReadHost(grant, fixtureHost, opts = {}) {
  const g = validateGrant(grant);
  const dispatch = fixtures.get(fixtureHost);
  if (!dispatch) deny('UNTRUSTED_HOST_FIXTURE');
  const options = plain(opts, [], ['timeoutMs'], 'INVALID_OPTIONS');
  const timeout = options.timeoutMs ?? 1000;
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > MAX_TIMEOUT_MS) deny('INVALID_OPTIONS');
  const adapter = createOfflineZenodoWireAdapter({
    mode:'SYNTHETIC_ONLY', origin:ORIGIN, accountId:g.accountId,
    manifestSha256:g.sha, validFrom:new Date(g.from).toISOString(),
    expiresAt:new Date(g.expires).toISOString(),
    allowedDepositIds:[...g.ids], operations:[...g.ops]
  }, {allowFixtureEnvelope:false});
  const proofs = new Map();
  const seen = new Set();
  let inFlight = 0;
  return Object.freeze({
    async read(input) {
      const ctrl = new AbortController();
      let timer;
      try {
        const q = plain(input, ['operation','grantHandle','accountId','manifestSha256','requestId'],
          ['depositId'], 'INVALID_REQUEST');
        if (!MODES.has(q.operation)) deny('METHOD_OR_OPERATION_DENIED');
        if (typeof q.requestId !== 'string' || !REQUEST.test(q.requestId)) deny('INVALID_REQUEST');
        if (q.grantHandle !== g.handle || q.accountId !== g.accountId ||
            q.manifestSha256 !== g.sha) deny('GRANT_BINDING_MISMATCH');
        if (!g.ops.has(q.operation)) deny('OUTSIDE_GRANT_SCOPE');
        const url = endpoint(q.operation, q.depositId);
        if (q.depositId !== undefined && !g.ids.has(q.depositId)) deny('OUTSIDE_GRANT_SCOPE');
        const now = Date.now();
        if (now < g.from || now >= g.expires) deny('GRANT_NOT_CURRENT');
        if (seen.has(q.requestId)) deny('REQUEST_REPLAY_DENIED');
        if (inFlight >= 4) deny('CONCURRENCY_LIMIT');
        seen.add(q.requestId);
        inFlight++;
        const proofMarker = q.operation === 'READ_DEPOSITION' ? {} : null;
        if (proofMarker) proofs.set(q.depositId, proofMarker);
        const proofBefore = proofs.get(q.depositId)?.proof;
        const deadline = performance.now() + timeout;
        timer = setTimeout(() => ctrl.abort(), timeout);
        const reply = await dispatch(url, g.accountId, g.sha, ctrl.signal);
        if (reply.status !== 200 || reply.redirected !== false || reply.finalUrl !== url ||
            reply.location !== null || !['application/json','application/json; charset=utf-8'].includes(
              typeof reply.contentType === 'string' ? reply.contentType.toLowerCase() : '')) {
          deny('UNEXPECTED_RESPONSE');
        }
        let bytes = 0;
        const chunks = [];
        for await (const chunk of reply.chunks) {
          ctrl.signal.throwIfAborted();
          if (!Buffer.isBuffer(chunk)) deny('INVALID_STREAM');
          bytes += chunk.length;
          if (bytes > MAX_BYTES) deny('RESPONSE_TOO_LARGE');
          chunks.push(chunk);
        }
        if (ctrl.signal.aborted || performance.now() >= deadline) deny('TIMEOUT');
        if (Date.now() >= g.expires) deny('GRANT_NOT_CURRENT');
        const body = Buffer.concat(chunks);
        const current = proofs.get(q.depositId)?.proof;
        const adapted = adapter.adapt({method:'GET', url, body,
          detailProof: current === proofBefore ? proofBefore : undefined});
        if (adapted.status !== 'ADAPTED_OFFLINE_FIXTURE') deny('WIRE_FORMAT_DENIED');
        if (proofMarker && proofs.get(q.depositId) === proofMarker) proofMarker.proof = adapted.detailProof;
        return decision('OBSERVED_OFFLINE_FIXTURE', null, Object.freeze({
          operation:q.operation, responseSha256:createHash('sha256').update(body).digest('hex'),
          data:adapted.data, provenance:'OFFLINE_FIXTURE_ONLY'
        }));
      } catch (error) {
        return decision('BLOCKED', ctrl.signal.aborted ? 'TIMEOUT' :
          (error instanceof Denied ? error.reason : 'HOST_BOUNDARY_FAILURE'));
      } finally {
        clearTimeout(timer);
        if (timer !== undefined) inFlight--;
      }
    }
  });
}
module.exports = Object.freeze({createOfflineSandboxCredentialFixture, createOfflineSandboxReadHost});
