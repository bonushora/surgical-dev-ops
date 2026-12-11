'use strict';

// BH-RPP R5 — no-credential admission boundary.
// This module is deliberately incapable of network I/O or authenticating a
// Zenodo account. Successful admission ALWAYS ends BLOCKED_NO_AUTHENTICATED_HOST.
// It must never be interpreted as an operational approval or used as a broker.

const ORIGIN = 'https://sandbox.zenodo.org';
const PREFIX = '/api/deposit/depositions';
const OPERATIONS = new Set(['LIST_DEPOSITIONS', 'READ_DEPOSITION', 'LIST_FILES']);
const MAX_DEPOSIT_IDS = 100;
const MAX_WINDOW_MS = 60 * 60 * 1000;
const HEX64 = /^[a-f0-9]{64}$/;
const HANDLE = /^r5-offline-[a-f0-9]{32}$/;
const REQUEST_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;

class Denied extends Error {
  constructor(code) {
    super(code);
    this.name = 'Denied';
    this.code = code;
  }
}
function deny(code) { throw new Denied(code); }

// Clone ONLY own, enumerable data properties. No getter may influence the
// admission decision. Both caller objects and copied arrays remain untrusted.
function record(value, required, optional, reason) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) deny(reason);
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) deny(reason);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (keys.some(key => typeof key !== 'string' ||
      !descriptors[key].enumerable || !Object.hasOwn(descriptors[key], 'value') ||
      (!required.includes(key) && !optional.includes(key))) ||
      required.some(key => !Object.hasOwn(descriptors, key))) deny(reason);
  return Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
}
function denseArray(value, max, reason) {
  if (!Array.isArray(value)) deny(reason);
  const length = Object.getOwnPropertyDescriptor(value, 'length')?.value;
  if (!Number.isSafeInteger(length) || length < 0 || length > max ||
      Reflect.ownKeys(value).length !== length + 1) deny(reason);
  return Array.from({length}, (_, i) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
    if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) deny(reason);
    return descriptor.value;
  });
}
function id(value) {
  return Number.isSafeInteger(value) && value > 0 && value < 10 ** 15;
}
function canonicalDate(value) {
  if (typeof value !== 'string') deny('INVALID_INTENT_TIME');
  const n = Date.parse(value);
  if (!Number.isFinite(n) || new Date(n).toISOString() !== value) deny('INVALID_INTENT_TIME');
  return n;
}
function outcome(reason) {
  return Object.freeze({
    schema: 'bh.rpp.zenodo.preauth-decision.v1',
    mode: 'OFFLINE_NO_CREDENTIALS',
    status: 'BLOCKED',
    reason,
    grantAuthority: false,
    externalVerification: 'NOT_EXECUTED',
    authenticatedAccount: false,
    hostTransport: 'ABSENT',
    networkRequests: 0,
    remoteEffects: 0
  });
}

// "Intent" is not a human authorization. The handle is explicitly offline and
// cannot be exchanged for a real token or host privilege.
function createPreauthZenodoHostBoundary(rawIntent) {
  const intent = record(rawIntent,
    ['schema', 'mode', 'origin', 'grantHandle', 'accountId',
      'manifestSha256', 'validFrom', 'expiresAt', 'operations', 'depositIds'],
    [], 'INVALID_INTENT');

  if (intent.schema !== 'bh.rpp.zenodo.preauth-intent.v1' ||
      intent.mode !== 'OFFLINE_NO_CREDENTIALS' || intent.origin !== ORIGIN ||
      typeof intent.grantHandle !== 'string' || !HANDLE.test(intent.grantHandle) ||
      !id(intent.accountId) ||
      typeof intent.manifestSha256 !== 'string' || !HEX64.test(intent.manifestSha256)) {
    deny('INVALID_INTENT');
  }
  const operations = denseArray(intent.operations, OPERATIONS.size, 'INVALID_INTENT_SCOPE');
  const ids = denseArray(intent.depositIds, MAX_DEPOSIT_IDS, 'INVALID_INTENT_SCOPE');
  if (!operations.length || operations.some(x => !OPERATIONS.has(x)) ||
      new Set(operations).size !== operations.length ||
      ids.some(x => !id(x)) || new Set(ids).size !== ids.length ||
      (!ids.length && operations.some(x => x !== 'LIST_DEPOSITIONS'))) {
    deny('INVALID_INTENT_SCOPE');
  }
  const from = canonicalDate(intent.validFrom);
  const until = canonicalDate(intent.expiresAt);
  if (from >= until || until - from > MAX_WINDOW_MS) deny('INVALID_INTENT_TIME');

  const snapshot = Object.freeze({
    accountId: intent.accountId,
    manifestSha256: intent.manifestSha256,
    grantHandle: intent.grantHandle,
    from, until,
    operations: new Set(operations),
    ids: new Set(ids)
  });

  return Object.freeze({
    // No dispatch/transport/callback/credential argument is accepted.
    read(input) {
      try {
        const request = record(input,
          ['operation', 'grantHandle', 'accountId', 'manifestSha256', 'requestId'],
          ['depositId'], 'INVALID_REQUEST');
        if (request.operation === undefined || !OPERATIONS.has(request.operation)) {
          deny('OPERATION_NOT_ALLOWED');
        }
        if (typeof request.requestId !== 'string' || !REQUEST_ID.test(request.requestId)) {
          deny('INVALID_REQUEST');
        }
        if (request.grantHandle !== snapshot.grantHandle ||
            request.accountId !== snapshot.accountId ||
            request.manifestSha256 !== snapshot.manifestSha256) {
          deny('INTENT_BINDING_MISMATCH');
        }
        if (!snapshot.operations.has(request.operation)) deny('OUTSIDE_INTENT_SCOPE');
        const needsId = request.operation !== 'LIST_DEPOSITIONS';
        if (needsId) {
          if (!Object.hasOwn(request, 'depositId') || !id(request.depositId) ||
              !snapshot.ids.has(request.depositId)) deny('OUTSIDE_INTENT_SCOPE');
        } else if (Object.hasOwn(request, 'depositId')) {
          deny('INVALID_REQUEST');
        }
        const now = Date.now();
        if (now < snapshot.from || now >= snapshot.until) deny('INTENT_NOT_CURRENT');

        // Deliberate terminal boundary: no token, no HTTP, no fake PASS.
        // The canonical fixed origin and operation path are not sent anywhere.
        return outcome('BLOCKED_NO_AUTHENTICATED_HOST');
      } catch (error) {
        return outcome(error instanceof Denied ? error.code : 'BOUNDARY_FAILURE');
      }
    },
    describe() {
      return Object.freeze({
        schema: 'bh.rpp.zenodo.preauth-capabilities.v1',
        mode: 'OFFLINE_NO_CREDENTIALS',
        origin: ORIGIN,
        pathPrefix: PREFIX,
        allowedOperations: Object.freeze([...OPERATIONS]),
        methods: Object.freeze(['GET']),
        canDispatch: false,
        canAuthenticate: false,
        canWrite: false,
        canPublish: false,
        canReserveDoi: false
      });
    }
  });
}

module.exports = Object.freeze({createPreauthZenodoHostBoundary});
