'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {createPreauthZenodoHostBoundary} = require('../../tools/bh-research-publisher/zenodo-preauth-host-boundary');

const DIGEST = 'a'.repeat(64);
const HANDLE = 'r5-offline-' + 'b'.repeat(32);
const ORIGIN = 'https://sandbox.zenodo.org';

function time(deltaMs) {
  return new Date(Date.now() + deltaMs).toISOString();
}
function intent(override = {}) {
  return {
    schema: 'bh.rpp.zenodo.preauth-intent.v1',
    mode: 'OFFLINE_NO_CREDENTIALS',
    origin: ORIGIN,
    grantHandle: HANDLE,
    accountId: 18,
    manifestSha256: DIGEST,
    validFrom: time(-60 * 1000),
    expiresAt: time(4 * 60 * 1000),
    operations: ['LIST_DEPOSITIONS', 'READ_DEPOSITION', 'LIST_FILES'],
    depositIds: [17, 20],
    ...override
  };
}
function request(operation = 'READ_DEPOSITION', override = {}) {
  return {
    operation, grantHandle: HANDLE, accountId: 18,
    manifestSha256: DIGEST, requestId: 'test-001',
    ...(operation === 'LIST_DEPOSITIONS' ? {} : {depositId: 17}),
    ...override
  };
}
function assertBlocked(out, reason) {
  assert.equal(out.status, 'BLOCKED');
  assert.equal(out.reason, reason);
  assert.equal(out.mode, 'OFFLINE_NO_CREDENTIALS');
  assert.equal(out.externalVerification, 'NOT_EXECUTED');
  assert.equal(out.grantAuthority, false);
  assert.equal(out.authenticatedAccount, false);
  assert.equal(out.networkRequests, 0);
  assert.equal(out.remoteEffects, 0);
  assert.equal(out.hostTransport, 'ABSENT');
  assert.ok(Object.isFrozen(out));
}
function denyIntent(value, reason) {
  assert.throws(() => createPreauthZenodoHostBoundary(value), error => error.message === reason);
}
test('admissible read intent terminates BLOCKED with no authenticated host', () => {
  const boundary = createPreauthZenodoHostBoundary(intent());
  for (const operation of ['LIST_DEPOSITIONS', 'READ_DEPOSITION', 'LIST_FILES']) {
    assertBlocked(boundary.read(request(operation)), 'BLOCKED_NO_AUTHENTICATED_HOST');
  }
});
test('capabilities describe only allowlisted GET and explicitly no powers', () => {
  const descriptor = createPreauthZenodoHostBoundary(intent()).describe();
  assert.equal(descriptor.origin, ORIGIN);
  assert.deepEqual(descriptor.methods, ['GET']);
  assert.deepEqual(descriptor.allowedOperations, ['LIST_DEPOSITIONS', 'READ_DEPOSITION', 'LIST_FILES']);
  for (const name of ['canDispatch','canAuthenticate','canWrite','canPublish','canReserveDoi']) {
    assert.equal(descriptor[name], false);
  }
  assert.ok(Object.isFrozen(descriptor));
  assert.ok(Object.isFrozen(descriptor.methods));
});
test('any request-supplied method is rejected even GET', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  for (const method of ['GET','POST','PUT','PATCH','DELETE','HEAD']) {
    assertBlocked(b.read(request('READ_DEPOSITION', {method})), 'INVALID_REQUEST');
  }
});
test('arbitrary URL or route and query never reach a transport', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  for (const key of ['url','path','origin','query','proxy','hostname','port']) {
    assertBlocked(b.read(request('READ_DEPOSITION', {[key]:'https://zenodo.org/api/other?access_token=leak'})),
      'INVALID_REQUEST');
  }
});
test('token, secrets, fetch callback, and headers are forbidden request fields', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  for (const key of ['token', 'accessToken', 'authorization', 'headers', 'secret', 'transport', 'fetch']) {
    assertBlocked(b.read(request('READ_DEPOSITION', {[key]: 'redacted-sentinel'})), 'INVALID_REQUEST');
  }
});
test('read path cannot call an installed global fetch function', () => {
  const before = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = () => { calls++; throw new Error('transport should not run'); };
    const b = createPreauthZenodoHostBoundary(intent());
    assertBlocked(b.read(request()), 'BLOCKED_NO_AUTHENTICATED_HOST');
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = before;
  }
});
test('all rejected output is fixed-schema and does not echo user content', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  const out = b.read(request('POST', {token:'TOP_SECRET_CANARY'}));
  assertBlocked(out, 'INVALID_REQUEST');
  assert.ok(!JSON.stringify(out).includes('TOP_SECRET_CANARY'));
  assert.ok(!JSON.stringify(out).includes(HANDLE));
});
test('operation outside the three allowed verbs is denied', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  for (const operation of ['POST', 'PUT', 'PATCH', 'DELETE', 'PUBLISH', 'RESERVE_DOI', 'DOWNLOAD_FILE']) {
    assertBlocked(b.read(request(operation)), 'OPERATION_NOT_ALLOWED');
  }
});
test('operation recognized but not included in intent scope is denied', () => {
  const b = createPreauthZenodoHostBoundary(intent({operations:['READ_DEPOSITION']}));
  assertBlocked(b.read(request('LIST_DEPOSITIONS')), 'OUTSIDE_INTENT_SCOPE');
  assertBlocked(b.read(request('LIST_FILES')), 'OUTSIDE_INTENT_SCOPE');
  assertBlocked(b.read(request('READ_DEPOSITION')), 'BLOCKED_NO_AUTHENTICATED_HOST');
});
test('deposit IDs must be explicit and limited to the intent', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  for (const depositId of [undefined, 0, -1, 21, '17', 2**53, 1.5]) {
    assertBlocked(b.read(request('READ_DEPOSITION', {depositId})), 'OUTSIDE_INTENT_SCOPE');
  }
});
test('list-depositions operation cannot receive a deposit ID', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  assertBlocked(b.read(request('LIST_DEPOSITIONS', {depositId:17})), 'INVALID_REQUEST');
});
test('missing deposit ID on detail or files denies before any host', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  for (const operation of ['READ_DEPOSITION', 'LIST_FILES']) {
    const r = request(operation); delete r.depositId;
    assertBlocked(b.read(r), 'OUTSIDE_INTENT_SCOPE');
  }
});
test('account, grant handle and manifest bindings must match', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  for (const change of [
    {accountId:19}, {grantHandle:'r5-offline-'+'c'.repeat(32)},
    {manifestSha256:'b'.repeat(64)}
  ]) assertBlocked(b.read(request('READ_DEPOSITION', change)), 'INTENT_BINDING_MISMATCH');
});
test('request id must be canonical, short and a string', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  for (const requestId of ['', '..abc\n', 'a'.repeat(65), 12, {toString(){throw Error('bad')}}]) {
    assertBlocked(b.read(request('READ_DEPOSITION', {requestId})), 'INVALID_REQUEST');
  }
});
test('expired intent is rejected without network', () => {
  const b = createPreauthZenodoHostBoundary(intent({validFrom:time(-120000), expiresAt:time(-60000)}));
  assertBlocked(b.read(request()), 'INTENT_NOT_CURRENT');
});
test('not-yet-active intent is rejected without network', () => {
  const b = createPreauthZenodoHostBoundary(intent({validFrom:time(60000), expiresAt:time(120000)}));
  assertBlocked(b.read(request()), 'INTENT_NOT_CURRENT');
});
test('intent longer than one hour is invalid', () => {
  denyIntent(intent({validFrom:time(-10000), expiresAt:time(3600000)}), 'INVALID_INTENT_TIME');
});
test('inconsistent or noncanonical time values are rejected', () => {
  for (const fields of [
    {validFrom:'2026-01-01T00:00:00Z'},
    {expiresAt:'garbage'}, {validFrom:time(60000), expiresAt:time(30000)},
    {validFrom:17}, {validFrom:'2026-01-01T00:00:00+00:00'}
  ]) denyIntent(intent(fields), 'INVALID_INTENT_TIME');
});
test('production origin and mode can never instantiate a host', () => {
  for (const fields of [
    {origin:'https://zenodo.org'}, {origin:'http://sandbox.zenodo.org'},
    {mode:'AUTHENTICATED_SANDBOX'}, {schema:'other'}
  ]) denyIntent(intent(fields), 'INVALID_INTENT');
});
test('real or malformed grant handles cannot be exchanged for authority', () => {
  for (const grantHandle of ['abc', 'Bearer token', '', 'r5-offline-123', 123]) {
    denyIntent(intent({grantHandle}), 'INVALID_INTENT');
  }
});
test('manifest and account are validated without coercion', () => {
  for (const fields of [
    {manifestSha256:'A'.repeat(64)}, {manifestSha256:'a'.repeat(63)},
    {accountId:'18'}, {accountId:0}, {accountId:Infinity},
  ]) denyIntent(intent(fields), 'INVALID_INTENT');
});
test('no unexpected fields in intent, including credentials or endpoint override', () => {
  for (const key of ['token','headers','credential','host','dispatch','fetch','client','url']) {
    denyIntent(intent({[key]:'sentinel'}), 'INVALID_INTENT');
  }
});
test('duplicate, sparse and oversized operations or IDs are rejected', () => {
  const sparse = new Array(1);
  const weird = [17]; weird.extra = 18;
  for (const patch of [
    {operations:['READ_DEPOSITION','READ_DEPOSITION']},
    {operations:['POST']}, {operations:sparse}, {operations:[]},
    {depositIds:[17,17]}, {depositIds:weird},
    {depositIds:new Array(101).fill(17)}, {depositIds:[17,'20']}
  ]) denyIntent(intent(patch), 'INVALID_INTENT_SCOPE');
});
test('empty IDs cannot approve detail or files, but may declare list-only', () => {
  denyIntent(intent({depositIds:[]}), 'INVALID_INTENT_SCOPE');
  const b = createPreauthZenodoHostBoundary(intent({operations:['LIST_DEPOSITIONS'],depositIds:[]}));
  assertBlocked(b.read(request('LIST_DEPOSITIONS')), 'BLOCKED_NO_AUTHENTICATED_HOST');
});
test('getter-bearing intent and request objects are rejected without calling getter', () => {
  let called = 0;
  const i = intent();
  Object.defineProperty(i, 'credential', {enumerable:true, get(){called++; return 'secret'}});
  denyIntent(i, 'INVALID_INTENT');
  const b = createPreauthZenodoHostBoundary(intent());
  const r = request();
  Object.defineProperty(r, 'method', {enumerable:true, get(){called++; return 'GET'}});
  assertBlocked(b.read(r), 'INVALID_REQUEST');
  assert.equal(called,0);
});
test('nonplain objects and symbol properties are rejected', () => {
  const i = Object.assign(Object.create({inherited:true}), intent());
  denyIntent(i, 'INVALID_INTENT');
  const b = createPreauthZenodoHostBoundary(intent());
  const r = request();
  r[Symbol('secret')] = 'secret';
  assertBlocked(b.read(r), 'INVALID_REQUEST');
});
test('defensive snapshot survives mutation of caller intent and arrays', () => {
  const p = intent({operations:['READ_DEPOSITION'], depositIds:[17]});
  const b = createPreauthZenodoHostBoundary(p);
  p.accountId = 99;
  p.operations.push('LIST_FILES');
  p.depositIds[0] = 99;
  assertBlocked(b.read(request('READ_DEPOSITION')), 'BLOCKED_NO_AUTHENTICATED_HOST');
  assertBlocked(b.read(request('LIST_FILES')), 'OUTSIDE_INTENT_SCOPE');
  assertBlocked(b.read(request('READ_DEPOSITION',{depositId:99})), 'OUTSIDE_INTENT_SCOPE');
});
test('repeated and parallel requests never produce a false PASS', async () => {
  const b = createPreauthZenodoHostBoundary(intent());
  const results = await Promise.all(Array.from({length:80},(_,i)=>
    Promise.resolve().then(()=>b.read(request('READ_DEPOSITION',{requestId:'id-'+i})))));
  assert.equal(results.length,80);
  for(const result of results) assertBlocked(result,'BLOCKED_NO_AUTHENTICATED_HOST');
});
test('throws from unknown objects fail closed without raw exception detail', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  const malicious = new Proxy({}, {getPrototypeOf(){throw new Error('LEAK_TEST_SENTINEL')}});
  const out = b.read(malicious);
  assertBlocked(out, 'BOUNDARY_FAILURE');
  assert.ok(!JSON.stringify(out).includes('LEAK_TEST_SENTINEL'));
});
test('decisions have no success authority even with an entirely valid scope', () => {
  const b = createPreauthZenodoHostBoundary(intent());
  for (const r of [request(),request('LIST_FILES'),request('LIST_DEPOSITIONS')]) {
    const out = b.read(r);
    assert.equal(out.status,'BLOCKED');
    assert.ok(!Object.hasOwn(out,'data'));
    assert.ok(!Object.hasOwn(out,'detailProof'));
    assert.ok(!Object.hasOwn(out,'Authorization'));
  }
});
