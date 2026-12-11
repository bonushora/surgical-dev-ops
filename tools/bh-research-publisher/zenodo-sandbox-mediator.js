'use strict';

const {randomBytes} = require('node:crypto');
const {performance} = require('node:perf_hooks');
const {setTimeout: delay} = require('node:timers/promises');

const ORIGIN = 'https://sandbox.zenodo.org';
const DEPOSIT_PATH = '/api/deposit/depositions';
const MAX_RESPONSE_BYTES = 64 * 1024;
const MAX_TIMEOUT_MS = 5000;
const MAX_ITEMS = 100;
const operations = new Set(['LIST_DEPOSITIONS', 'READ_DEPOSITION', 'LIST_FILES']);
const depositStates = new Set(['unsubmitted', 'inprogress', 'done', 'error']);
const integerFields = new Set(['id', 'owner', 'depositId', 'filesize']);
const fixtureHosts = new WeakMap();
const denials = new WeakMap();

function deny(code) {
  const error = new Error(code);
  denials.set(error, code);
  throw error;
}

function fields(value, required, code, optional = []) {
  if (value === null || typeof value !== 'object') deny(code);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) deny(code);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const names = Reflect.ownKeys(descriptors);
  if (required.some(name => !Object.hasOwn(descriptors, name)) ||
      names.some(name => !required.includes(name) && !optional.includes(name)) ||
      names.some(name => !descriptors[name].enumerable || !Object.hasOwn(descriptors[name], 'value'))) deny(code);
  return Object.fromEntries(names.map(name => [name, descriptors[name].value]));
}

function items(value, code) {
  if (!Array.isArray(value)) deny(code);
  const length = Object.getOwnPropertyDescriptor(value, 'length').value;
  if (!Number.isSafeInteger(length) || length < 0 || length > MAX_ITEMS ||
      Reflect.ownKeys(value).length !== length + 1) deny(code);
  return Array.from({length}, (_, index) => {
    const entry = Object.getOwnPropertyDescriptor(value, String(index));
    if (!entry || !Object.hasOwn(entry, 'value')) deny(code);
    return entry.value;
  });
}

function validId(value) {
  return Number.isSafeInteger(value) && value > 0 && value < 10 ** 15;
}

function validDigest(value) {
  return typeof value === 'string' && value.length === 64 && /^[a-f0-9]{64}$/.test(value);
}

function isoTime(value) {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  if (!Number.isFinite(time) || new Date(time).toISOString() !== value) deny('INVALID_APPROVAL_TIME');
  return time;
}

function bindApproval(value) {
  const approval = fields(value, ['mode', 'origin', 'accountId', 'manifestSha256', 'validFrom', 'expiresAt',
    'operations', 'depositIds'], 'INVALID_APPROVAL');
  if (approval.mode !== 'SYNTHETIC_ONLY' || approval.origin !== ORIGIN ||
      !validId(approval.accountId) || !validDigest(approval.manifestSha256)) deny('INVALID_APPROVAL');
  const validFrom = isoTime(approval.validFrom);
  const expiresAt = isoTime(approval.expiresAt);
  if (validFrom >= expiresAt) deny('INVALID_APPROVAL_TIME');
  const allowed = items(approval.operations, 'INVALID_APPROVAL_SCOPE');
  const ids = items(approval.depositIds, 'INVALID_APPROVAL_SCOPE');
  if (allowed.length === 0 || allowed.some(name => !operations.has(name)) || new Set(allowed).size !== allowed.length ||
      ids.some(id => !validId(id)) || new Set(ids).size !== ids.length ||
      (ids.length === 0 && allowed.some(name => name !== 'LIST_DEPOSITIONS'))) deny('INVALID_APPROVAL_SCOPE');
  return {accountId: approval.accountId, manifestSha256: approval.manifestSha256, validFrom, expiresAt,
    allowed: new Set(allowed), ids: new Set(ids)};
}

function checkValidity(approval) {
  const now = Date.now();
  if (now < approval.validFrom || now >= approval.expiresAt) deny('APPROVAL_NOT_CURRENT');
}

function endpoint(url) {
  if (typeof url !== 'string' || url.length > 256 || !url.startsWith(ORIGIN + '/')) deny('URL_NOT_ALLOWED');
  if (url === ORIGIN + DEPOSIT_PATH) return {url, operation: 'LIST_DEPOSITIONS'};
  const match = /^(\/api\/deposit\/depositions\/([1-9][0-9]{0,14}))(\/files)?$/.exec(url.slice(ORIGIN.length));
  // Compare the raw string before a URL parser can normalize ports or path segments.
  if (!match || url !== ORIGIN + match[0]) deny('URL_NOT_ALLOWED');
  return {url, operation: match[3] ? 'LIST_FILES' : 'READ_DEPOSITION', depositId: Number(match[2])};
}

// Only this data-driven fixture can satisfy the mediator's host capability check.
function createFixtureHost(config) {
  const {accountId, manifestSha256, credentialAvailable, responses} = fields(config,
    ['accountId', 'manifestSha256', 'credentialAvailable', 'responses'], 'INVALID_FIXTURE_HOST');
  if (!validId(accountId) || !validDigest(manifestSha256) ||
      typeof credentialAvailable !== 'boolean') deny('INVALID_FIXTURE_HOST');
  const routes = new Map();
  for (const value of items(responses, 'INVALID_FIXTURE_RESPONSES')) {
    const {url, body, status = 200, contentType = 'application/json', delayMs = 0, redirected = false,
      finalUrl = url, location = null, fault = null} = fields(value, ['url', 'body'], 'INVALID_FIXTURE_RESPONSE',
      ['status', 'contentType', 'delayMs', 'redirected', 'finalUrl', 'location', 'fault']);
    endpoint(url);
    if (routes.has(url) || (!Buffer.isBuffer(body) && typeof body !== 'string') ||
        !Number.isSafeInteger(delayMs) || delayMs < 0 || delayMs > MAX_TIMEOUT_MS ||
        ![null, 'REFLECT_CREDENTIAL', 'THROW_WITH_CREDENTIAL'].includes(fault)) deny('INVALID_FIXTURE_RESPONSE');
    const oversized = Buffer.byteLength(body) > MAX_RESPONSE_BYTES;
    routes.set(url, {body: oversized ? null : Buffer.from(body), oversized, status, contentType, delayMs,
      redirected, finalUrl, location, fault});
  }
  const credential = credentialAvailable ? 'fixture+' + randomBytes(32).toString('hex') : null;
  let calls = 0;
  let active = 0;
  let peakActive = 0;
  const handle = Object.freeze({observe: () => Object.freeze({calls, active, peakActive})});
  async function dispatch(wire, signal) {
    if (wire.method !== 'GET' || wire.redirect !== 'error' ||
        wire.headers.Authorization !== 'Bearer ' + credential) deny('INVALID_FIXTURE_WIRE_REQUEST');
    signal.throwIfAborted();
    calls++;
    active++;
    peakActive = Math.max(active, peakActive);
    try {
      const route = routes.get(wire.url);
      if (!route) deny('FIXTURE_RESPONSE_UNAVAILABLE');
      if (route.delayMs) await delay(route.delayMs, undefined, {signal});
      if (route.fault === 'THROW_WITH_CREDENTIAL') throw new Error(wire.headers.Authorization);
      const body = route.fault === 'REFLECT_CREDENTIAL'
        ? Buffer.from(JSON.stringify({message: wire.headers.Authorization}))
        : route.body;
      if (body?.includes(credential)) deny('CREDENTIAL_REFLECTED');
      return {...route, body};
    } finally {
      active--;
    }
  }
  fixtureHosts.set(handle, (request, approval, signal) => {
    if (!credential) deny('CREDENTIAL_UNAVAILABLE');
    if (accountId !== approval.accountId || manifestSha256 !== approval.manifestSha256) deny('CREDENTIAL_BINDING_MISMATCH');
    // The simulated wire request and its authorization stay inside the host.
    return dispatch({method: 'GET', url: request.url, redirect: 'error',
      headers: {Authorization: 'Bearer ' + credential}}, signal);
  });
  return handle;
}

function uniqueJson(bytes) {
  const text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes);
  const value = JSON.parse(text, (key, entry, context) => {
    if (integerFields.has(key) && typeof entry === 'number' &&
        (!Number.isSafeInteger(entry) || !/^\d+$/.test(context.source))) deny('AMBIGUOUS_JSON_RESPONSE');
    return entry;
  });
  // JSON.parse verifies syntax. Scan the valid token stream for keys it would silently overwrite.
  const objects = [];
  for (const [token, colon] of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"(?:[ \t\r\n]*(:))?|[{}\[\]]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '[') objects.push(null);
    else if (token === '}' || token === ']') objects.pop();
    else if (colon) {
      const seen = objects.at(-1);
      const key = JSON.parse(token.slice(0, -1));
      if (seen.has(key)) deny('AMBIGUOUS_JSON_RESPONSE');
      seen.add(key);
    }
  }
  return value;
}

function responseData(reply, request) {
  if (!Number.isInteger(reply.status) || reply.status < 100 || reply.status > 599 ||
      typeof reply.redirected !== 'boolean' || typeof reply.finalUrl !== 'string' ||
      (reply.location !== null && typeof reply.location !== 'string')) deny('INVALID_RESPONSE_FORMAT');
  if ((reply.status >= 300 && reply.status < 400) || reply.redirected !== false ||
      reply.finalUrl !== request.url || reply.location !== null) deny('REDIRECT_REJECTED');
  if (reply.status !== 200) deny('HTTP_RESPONSE_REJECTED');
  if (reply.oversized || reply.body?.length > MAX_RESPONSE_BYTES) deny('RESPONSE_TOO_LARGE');
  if (!Buffer.isBuffer(reply.body) || typeof reply.contentType !== 'string' ||
      !['application/json', 'application/json; charset=utf-8'].includes(reply.contentType.toLowerCase())) {
    deny('INVALID_RESPONSE_FORMAT');
  }
  try {
    return uniqueJson(reply.body);
  } catch (error) {
    deny(denials.get(error) ?? 'INVALID_RESPONSE_FORMAT');
  }
}

function ownData(value, names) {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      names.some(name => !Object.hasOwn(value, name))) deny('INVALID_RESPONSE_DATA');
  return value;
}

function deposit(value, approval, requestedId) {
  const {id, owner, submitted, state} = ownData(value, ['id', 'owner', 'submitted', 'state']);
  if (!validId(id) || !validId(owner) || typeof submitted !== 'boolean' || !depositStates.has(state)) {
    deny('INVALID_RESPONSE_DATA');
  }
  if (owner !== approval.accountId || !approval.ids.has(id) || (requestedId !== undefined && id !== requestedId)) {
    deny('DEPOSITION_IDENTITY_MISMATCH');
  }
  if ((state === 'unsubmitted' && submitted) || (state === 'done' && !submitted)) {
    deny('AMBIGUOUS_DEPOSITION_STATE');
  }
  return Object.freeze({id, owner, submitted, state});
}

function uniqueItems(values, key) {
  if (new Set(values.map(key)).size !== values.length) deny('AMBIGUOUS_RESPONSE_DATA');
  return Object.freeze(values);
}

function project(data, request, approval) {
  if (request.operation === 'READ_DEPOSITION') return deposit(data, approval, request.depositId);
  if (request.operation === 'LIST_DEPOSITIONS') {
    return uniqueItems(items(data, 'INVALID_RESPONSE_DATA').map(value => deposit(value, approval)), value => value.id);
  }
  // Fixture-only binding envelope. A future host must establish file-list provenance independently.
  const {depositId, owner, files} = ownData(data, ['depositId', 'owner', 'files']);
  if (depositId !== request.depositId || owner !== approval.accountId) deny('DEPOSITION_IDENTITY_MISMATCH');
  const inventory = items(files, 'INVALID_RESPONSE_DATA').map(value => {
    const {id, filename, filesize} = ownData(value, ['id', 'filename', 'filesize']);
    if (typeof id !== 'string' || id.length !== 36 ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
        typeof filename !== 'string' || filename !== filename.trim() ||
        !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(filename) ||
        !Number.isSafeInteger(filesize) || filesize < 0) deny('INVALID_RESPONSE_DATA');
    return Object.freeze({id, filename, filesize});
  });
  uniqueItems(inventory, file => file.filename.toLowerCase());
  return Object.freeze({depositId, owner, files: uniqueItems(inventory, file => file.id)});
}

function result(value) {
  return Object.freeze({...value, mode: 'SYNTHETIC_ONLY', externalVerification: 'NOT_EXECUTED',
    authorityGranted: false, remoteEffects: 0});
}

function createMediator(value, host, options = {}) {
  const approval = bindApproval(value);
  const dispatch = fixtureHosts.get(host);
  if (!dispatch) deny('UNTRUSTED_FIXTURE_HOST');
  const {timeoutMs = 1000} = fields(options, [], 'INVALID_OPTIONS', ['timeoutMs']);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) deny('INVALID_TIMEOUT');
  return Object.freeze({
    async read(input) {
      const controller = new AbortController();
      let timer;
      try {
        const {method, url, accountId, manifestSha256} = fields(input,
          ['method', 'url', 'accountId', 'manifestSha256'], 'INVALID_REQUEST');
        if (method !== 'GET') deny('METHOD_NOT_ALLOWED');
        const request = endpoint(url);
        if (accountId !== approval.accountId || manifestSha256 !== approval.manifestSha256) deny('APPROVAL_BINDING_MISMATCH');
        if (!approval.allowed.has(request.operation) ||
            (request.depositId !== undefined && !approval.ids.has(request.depositId))) deny('OUTSIDE_APPROVAL_SCOPE');
        checkValidity(approval);
        const deadline = performance.now() + timeoutMs;
        timer = setTimeout(() => controller.abort(), timeoutMs);
        const reply = await dispatch(request, approval, controller.signal);
        const data = project(responseData(reply, request), request, approval);
        if (controller.signal.aborted || performance.now() >= deadline) deny('TIMEOUT');
        checkValidity(approval);
        return result({status: 'OBSERVED_IN_FIXTURE', operation: request.operation,
          accountId: approval.accountId, manifestSha256: approval.manifestSha256, data});
      } catch (error) {
        return result({status: 'BLOCKED', reason: controller.signal.aborted ? 'TIMEOUT' :
          (denials.get(error) ?? 'MEDIATOR_FAILURE')});
      } finally {
        clearTimeout(timer);
      }
    }
  });
}

module.exports = Object.freeze({createFixtureHost, createMediator});
