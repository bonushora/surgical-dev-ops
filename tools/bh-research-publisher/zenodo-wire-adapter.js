'use strict';

// BH-RPP R4 / OFFLINE synthetic wire-format adapter.
// This module does not perform network I/O, authenticate, grant authority or
// verify a Zenodo account. A real host requires independent qualification.

const ORIGIN = 'https://sandbox.zenodo.org';
const LIST = ORIGIN + '/api/deposit/depositions';
const MAX_BYTES = 64 * 1024;
const MAX_ITEMS = 100;
const STATES = new Set(['unsubmitted', 'inprogress', 'done', 'error']);
const OPS = new Set(['LIST_DEPOSITIONS', 'READ_DEPOSITION', 'LIST_FILES']);
const VALID_HEX = /^[a-f0-9]{64}$/;
const FILE_UUID = /^[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$/;
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const CHECKSUM = /^md5:[a-fA-F0-9]{32}$/;
const INTEGER_FIELDS = new Set(['id', 'owner', 'depositId', 'filesize']);

class Blocked extends Error {
  constructor(code) { super(code); this.code = code; }
}
function reject(code) { throw new Blocked(code); }
function plain(value, code) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) reject(code);
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) reject(code);
  // Require ordinary own data properties; never evaluate accessors.
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(descriptors).some(key => typeof key !== 'string' || !descriptors[key].enumerable ||
    !Object.hasOwn(descriptors[key], 'value'))) reject(code);
  return Object.fromEntries(Object.entries(descriptors).map(([k, d]) => [k, d.value]));
}
function exactly(value, required, optional, code) {
  const obj = plain(value, code);
  if (required.some(k => !Object.hasOwn(obj, k)) ||
      Object.keys(obj).some(k => !required.includes(k) && !optional.includes(k))) reject(code);
  return obj;
}
function safeArray(value, maximum, code) {
  if (!Array.isArray(value)) reject(code);
  const length = Object.getOwnPropertyDescriptor(value, 'length')?.value;
  if (!Number.isSafeInteger(length) || length < 0 || length > maximum ||
      Reflect.ownKeys(value).length !== length + 1) reject(code);
  return Array.from({length}, (_, i) => {
    const d = Object.getOwnPropertyDescriptor(value, String(i));
    if (!d || !Object.hasOwn(d, 'value') || !d.enumerable) reject(code);
    return d.value;
  });
}
function safeId(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value < 10 ** 15;
}
function canonicalTime(value) {
  if (typeof value !== 'string') reject('INVALID_GRANT_TIME');
  const n = Date.parse(value);
  if (!Number.isFinite(n) || new Date(n).toISOString() !== value) reject('INVALID_GRANT_TIME');
  return n;
}
function copyGrant(raw) {
  const g = exactly(raw, ['mode', 'origin', 'accountId', 'manifestSha256', 'allowedDepositIds',
    'operations', 'validFrom', 'expiresAt'], [], 'INVALID_GRANT');
  if (g.mode !== 'SYNTHETIC_ONLY' || g.origin !== ORIGIN || !safeId(g.accountId) ||
      typeof g.manifestSha256 !== 'string' || g.manifestSha256.length !== 64 ||
      !VALID_HEX.test(g.manifestSha256)) reject('INVALID_GRANT');
  const ids = safeArray(g.allowedDepositIds, MAX_ITEMS, 'INVALID_GRANT_SCOPE');
  const operations = safeArray(g.operations, OPS.size, 'INVALID_GRANT_SCOPE');
  if (ids.some(id => !safeId(id)) || new Set(ids).size !== ids.length ||
      !operations.length || operations.some(op => !OPS.has(op)) ||
      new Set(operations).size !== operations.length) reject('INVALID_GRANT_SCOPE');
  const from = canonicalTime(g.validFrom);
  const to = canonicalTime(g.expiresAt);
  if (from >= to) reject('INVALID_GRANT_TIME');
  return Object.freeze({accountId:g.accountId, digest:g.manifestSha256,
    ids: new Set(ids), ops: new Set(operations), from, to});
}
function scopeTime(g) {
  const now = Date.now();
  if (now < g.from || now >= g.to) reject('GRANT_NOT_CURRENT');
}
function endpoint(method, url) {
  if (method !== 'GET') reject('METHOD_NOT_ALLOWED');
  if (typeof url !== 'string' || url.length > 256) reject('URL_NOT_ALLOWED');
  if (url === LIST) return {operation:'LIST_DEPOSITIONS', id:null};
  const match = /^https:\/\/sandbox\.zenodo\.org\/api\/deposit\/depositions\/([1-9][0-9]{0,14})(\/files)?$/.exec(url);
  if (!match || match[0] !== url) reject('URL_NOT_ALLOWED');
  const id = Number(match[1]);
  if (!safeId(id)) reject('URL_NOT_ALLOWED');
  return {operation: match[2] ? 'LIST_FILES' : 'READ_DEPOSITION', id};
}
function bytesToJson(raw) {
  if (!(Buffer.isBuffer(raw) || raw instanceof Uint8Array) || raw.byteLength > MAX_BYTES) reject('INVALID_WIRE_BYTES');
  let text;
  try { text = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(raw); }
  catch { reject('INVALID_WIRE_UTF8'); }
  let decoded;
  try {
    decoded = JSON.parse(text, (key, value, context) => {
      if (INTEGER_FIELDS.has(key) && typeof value === 'number' &&
          (!Number.isSafeInteger(value) || !/^(0|[1-9][0-9]*)$/.test(context?.source || ''))) {
        reject('AMBIGUOUS_INTEGER');
      }
      return value;
    });
  } catch (error) {
    if (error instanceof Blocked) throw error;
    reject('INVALID_WIRE_JSON');
  }
  // JSON.parse would silently overwrite duplicate keys. Scan valid token stream,
  // treating quoted strings atomically so braces/colons in strings do not count.
  const tokens = /"(?:\\.|[^"\\])*"|[{}\[\]]/g;
  const stack = [];
  let token;
  while ((token = tokens.exec(text)) !== null) {
    const lexeme = token[0];
    if (lexeme === '{') stack.push(new Set());
    else if (lexeme === '[') stack.push(null);
    else if (lexeme === '}' || lexeme === ']') stack.pop();
    else {
      let i = tokens.lastIndex;
      while (/\s/.test(text[i] || '') && i < text.length) i++;
      if (text[i] === ':') {
        const keys = stack[stack.length - 1];
        if (!(keys instanceof Set)) reject('INVALID_WIRE_JSON');
        const key = JSON.parse(lexeme);
        if (keys.has(key)) reject('DUPLICATE_JSON_KEY');
        keys.add(key);
      }
    }
  }
  return decoded;
}
function assertList(value, code) {
  if (!Array.isArray(value) || value.length > MAX_ITEMS ||
      Reflect.ownKeys(value).length !== value.length + 1) reject(code);
  return value;
}
function ownData(value, names, code) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      names.some(name => !Object.hasOwn(value, name))) reject(code);
  return value;
}
function readDeposition(value, g, wantedId) {
  const {id, owner, submitted, state} = ownData(value, ['id', 'owner', 'submitted', 'state'], 'INVALID_DEPOSITION');
  if (!safeId(id) || !safeId(owner) || typeof submitted !== 'boolean' || !STATES.has(state)) reject('INVALID_DEPOSITION');
  if (owner !== g.accountId || !g.ids.has(id) || (wantedId !== null && id !== wantedId)) reject('DEPOSITION_IDENTITY_MISMATCH');
  if ((state === 'unsubmitted' && submitted) || (state === 'done' && !submitted)) reject('AMBIGUOUS_DEPOSITION_STATE');
  return Object.freeze({id, owner, submitted, state});
}
function readFiles(value, wire) {
  const files = assertList(value, 'INVALID_FILES_ARRAY').map(item => {
    const {id, filename, filesize} = ownData(item, ['id', 'filename', 'filesize'], 'INVALID_FILE');
    if (typeof id !== 'string' || id.length !== 36 || !FILE_UUID.test(id) ||
        (!wire && id !== id.toLowerCase()) || typeof filename !== 'string' ||
        filename !== filename.trim() || !FILE_NAME.test(filename)) reject('INVALID_FILE');
    if (!Number.isSafeInteger(filesize) || filesize < 0) reject('AMBIGUOUS_FILESIZE');
    const projected = {id: id.toLowerCase(), filename, filesize};
    if (wire) {
      const {checksum} = ownData(item, ['checksum'], 'INVALID_FILE');
      if (typeof checksum !== 'string' || checksum.length !== 36 || !CHECKSUM.test(checksum)) reject('INVALID_FILE');
      projected.checksum = checksum.toLowerCase();
      projected.filesizeEncoding = 'integer';
    }
    return Object.freeze(projected);
  });
  const names = files.map(f => f.filename.toLowerCase());
  const ids = files.map(f => f.id);
  if (new Set(names).size !== files.length || new Set(ids).size !== files.length) reject('DUPLICATE_FILE');
  return Object.freeze(files);
}
function blocked(code) { return Object.freeze({status:'BLOCKED', reason:code, mode:'SYNTHETIC_ONLY',
  externalVerification:'NOT_EXECUTED', authorityGranted:false, remoteEffects:0}); }

function createOfflineZenodoWireAdapter(rawGrant, options = {}) {
  const grant = copyGrant(rawGrant);
  const {allowFixtureEnvelope = false} = exactly(options, [], ['allowFixtureEnvelope'], 'INVALID_ADAPTER_OPTIONS');
  if (typeof allowFixtureEnvelope !== 'boolean') reject('INVALID_ADAPTER_OPTIONS');
  const proofs = new WeakMap();
  return Object.freeze({
    adapt(input) {
      try {
        const req = exactly(input, ['method', 'url', 'body'], ['detailProof'], 'INVALID_ADAPTER_REQUEST');
        const ep = endpoint(req.method, req.url);
        if (!grant.ops.has(ep.operation) || (ep.id !== null && !grant.ids.has(ep.id))) reject('OUTSIDE_GRANT_SCOPE');
        scopeTime(grant);
        const wire = bytesToJson(req.body);
        let data, detailProof;
        let provenance = 'SYNTHETIC_HOST_BINDING_NOT_OFFICIAL_READBACK';
        if (ep.operation === 'LIST_DEPOSITIONS') {
          data = Object.freeze(assertList(wire, 'INVALID_DEPOSITION_LIST').map(item => readDeposition(item, grant, null)));
          if (new Set(data.map(d => d.id)).size !== data.length) reject('DUPLICATE_DEPOSITION');
        } else if (ep.operation === 'READ_DEPOSITION') {
          data = readDeposition(wire, grant, ep.id);
          detailProof = Object.freeze({});
          proofs.set(detailProof, Object.freeze({id:data.id, owner:data.owner, digest:grant.digest}));
        } else {
          if (allowFixtureEnvelope && !Array.isArray(wire)) {
            const {depositId, owner, files} = ownData(wire, ['depositId', 'owner', 'files'], 'INVALID_FILES_ARRAY');
            if (depositId !== ep.id || owner !== grant.accountId) reject('DEPOSITION_IDENTITY_MISMATCH');
            data = Object.freeze({depositId, owner, files: readFiles(files, false)});
            provenance = 'SYNTHETIC_ENVELOPE_ONLY';
          } else {
            if (!Array.isArray(wire)) reject('INVALID_FILES_ARRAY');
            const proof = proofs.get(req.detailProof);
            if (!proof || proof.id !== ep.id || proof.owner !== grant.accountId || proof.digest !== grant.digest) {
              reject('DETAIL_PROVENANCE_REQUIRED');
            }
            // The legacy array supplies only file fields. Identity comes from the synthetic detail.
            data = Object.freeze({depositId: proof.id, owner: proof.owner, files: readFiles(wire, true)});
          }
        }
        scopeTime(grant);
        return Object.freeze({status:'ADAPTED_OFFLINE_FIXTURE', operation:ep.operation,
          mode:'SYNTHETIC_ONLY', externalVerification:'NOT_EXECUTED', authorityGranted:false,
          remoteEffects:0, provenance,
          data, ...(detailProof ? {detailProof} : {})});
      } catch (error) {
        return blocked(error instanceof Blocked ? error.code : 'ADAPTER_FAILURE');
      }
    }
  });
}
module.exports = Object.freeze({createOfflineZenodoWireAdapter});
