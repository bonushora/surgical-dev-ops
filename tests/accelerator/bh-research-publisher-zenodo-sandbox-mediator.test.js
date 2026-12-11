'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {createFixtureHost, createMediator} = require('../../tools/bh-research-publisher/zenodo-sandbox-mediator');

const ORIGIN = 'https://sandbox.zenodo.org';
const LIST = ORIGIN + '/api/deposit/depositions';
const DETAIL = LIST + '/17';
const FILES = DETAIL + '/files';
const accountId = 7;
const manifestSha256 = 'a'.repeat(64);
const deposition = {id: 17, owner: accountId, submitted: false, state: 'unsubmitted'};
const file = {id: '01234567-89ab-4cde-8123-456789abcdef', filename: 'manuscript.md', filesize: 30};
const wireFile = {...file, checksum: 'md5:' + 'b'.repeat(32)};

function authority(changes = {}) {
  const now = Date.now();
  return {mode: 'SYNTHETIC_ONLY', origin: ORIGIN, accountId, manifestSha256,
    validFrom: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 60_000).toISOString(),
    operations: ['LIST_DEPOSITIONS','READ_DEPOSITION','LIST_FILES'], depositIds: [17], ...changes};
}

function response(url, value, changes = {}) {
  return {url, body: JSON.stringify(value), ...changes};
}

function hostFor(responses, changes = {}) {
  return createFixtureHost({accountId, manifestSha256, credentialAvailable: true, responses, ...changes});
}

function request(url = DETAIL, changes = {}) {
  return {method: 'GET', url, accountId, manifestSha256, ...changes};
}

function noAuthority(result) {
  assert.equal(result.mode, 'SYNTHETIC_ONLY');
  assert.equal(result.externalVerification, 'NOT_EXECUTED');
  assert.equal(result.authorityGranted, false);
  assert.equal(result.remoteEffects, 0);
}

function blocked(result, reason) {
  assert.equal(result.status, 'BLOCKED');
  assert.equal(result.reason, reason);
  assert.equal(Object.hasOwn(result, 'data'), false);
  noAuthority(result);
}

test('Zenodo mediator returns typed fixture data for all three allowed GETs without granting authority', async () => {
  const untrusted = {...deposition, authorityGranted: true, status: 'PASS', externalVerification: 'PASS',
    links: {publish: 'https://zenodo.org/action'}, metadata: {title: 'Untrusted fixture {data}'}};
  const host = hostFor([
    response(LIST, [untrusted]),
    response(DETAIL, untrusted, {contentType: 'application/json; charset=utf-8'}),
    response(FILES, {depositId: 17, owner: accountId, files: [{...file, links: {download: 'https://zenodo.org/'}}]})
  ]);
  const mediator = createMediator(authority(), host);
  const [list, detail, inventory] = await Promise.all([LIST, DETAIL, FILES].map(url => mediator.read(request(url))));
  assert.deepEqual(list.data, [deposition]);
  assert.deepEqual(detail.data, deposition);
  assert.deepEqual(inventory.data, {depositId: 17, owner: accountId, files: [file]});
  assert.equal(inventory.provenance, 'SYNTHETIC_ENVELOPE_ONLY');
  assert.deepEqual([list.operation, detail.operation, inventory.operation],
    ['LIST_DEPOSITIONS','READ_DEPOSITION','LIST_FILES']);
  for (const result of [list, detail, inventory]) {
    assert.equal(result.status, 'OBSERVED_IN_FIXTURE');
    assert.equal(result.accountId, accountId);
    assert.equal(result.manifestSha256, manifestSha256);
    noAuthority(result);
  }
  assert(Object.isFrozen(list.data[0]));
  assert(Object.isFrozen(inventory.data.files));
  assert.equal(host.observe().calls, 3);
});

test('Zenodo mediator reads a legacy files array after a matching detail read', async () => {
  const host = hostFor([response(DETAIL, deposition), response(FILES, [wireFile])]);
  const mediator = createMediator(authority(), host);
  const detail = await mediator.read(request());
  assert.equal(detail.status, 'OBSERVED_IN_FIXTURE');
  assert.deepEqual(detail.data, deposition);
  noAuthority(detail);

  const inventory = await mediator.read(request(FILES));
  assert.equal(host.observe().calls, 2);
  assert.equal(inventory.status, 'OBSERVED_IN_FIXTURE',
    `legacy /files array rejected after the successful detail read: ${inventory.reason}`);
  assert.deepEqual(inventory.data, {depositId: 17, owner: accountId,
    files: [{...wireFile, filesizeEncoding: 'integer'}]});
  assert.equal(inventory.provenance, 'SYNTHETIC_HOST_BINDING_NOT_OFFICIAL_READBACK');
  noAuthority(inventory);
  assert.equal(Object.hasOwn(detail, 'detailProof'), false);
});

test('Zenodo mediator confines wire identity to the same instance and deposit', async () => {
  const otherFiles = LIST + '/18/files';
  const claimedIdentity = {...wireFile, owner: accountId, depositId: 17};
  const host = hostFor([response(DETAIL, deposition), response(FILES, [claimedIdentity]),
    response(otherFiles, [wireFile])]);
  const approved = authority({depositIds: [17,18]});
  const mediator = createMediator(approved, host);
  blocked(await mediator.read(request(FILES)), 'DETAIL_PROVENANCE_REQUIRED');
  assert.equal((await mediator.read(request())).status, 'OBSERVED_IN_FIXTURE');
  blocked(await mediator.read(request(otherFiles)), 'DETAIL_PROVENANCE_REQUIRED');
  blocked(await createMediator(approved, host).read(request(FILES)), 'DETAIL_PROVENANCE_REQUIRED');
  blocked(await mediator.read(request(FILES, {method: 'PATCH'})), 'METHOD_NOT_ALLOWED');
  assert.equal(host.observe().calls, 4);
});

test('Zenodo mediator retires the detail proof while a newer detail read is pending', async () => {
  const host = hostFor([response(DETAIL, deposition, {delayMs: 20}), response(FILES, [wireFile])]);
  const mediator = createMediator(authority(), host);
  assert.equal((await mediator.read(request())).status, 'OBSERVED_IN_FIXTURE');
  const refresh = mediator.read(request());
  blocked(await mediator.read(request(FILES)), 'DETAIL_PROVENANCE_REQUIRED');
  assert.equal((await refresh).status, 'OBSERVED_IN_FIXTURE');
  assert.equal((await mediator.read(request(FILES))).status, 'OBSERVED_IN_FIXTURE');
});

test('Zenodo mediator rejects every non-GET before the transport', async () => {
  const host = hostFor([response(DETAIL, deposition)]);
  const mediator = createMediator(authority(), host);
  for (const method of ['POST','PUT','PATCH','DELETE','HEAD','OPTIONS','get',' GET',null]) {
    blocked(await mediator.read(request(DETAIL, {method})), 'METHOD_NOT_ALLOWED');
  }
  assert.equal(host.observe().calls, 0);
});

test('Zenodo mediator accepts only the exact HTTPS origin and canonical allowlisted paths', async () => {
  const host = hostFor([response(DETAIL, deposition)]);
  const mediator = createMediator(authority(), host);
  for (const url of [
    DETAIL.replace('sandbox.zenodo.org','zenodo.org'), DETAIL.replace('sandbox.zenodo.org','example.invalid'),
    DETAIL.replace('sandbox.zenodo.org','sandbox.zenodo.org.example.invalid'), DETAIL.replace('https:', 'http:'),
    DETAIL.replace('sandbox.zenodo.org','sandbox.zenodo.org:443'), DETAIL.replace('sandbox.zenodo.org','SANDBOX.zenodo.org'),
    DETAIL.replace('sandbox.zenodo.org','user@sandbox.zenodo.org'), DETAIL.replace('sandbox.zenodo.org','sandbox.zenodo.org.'),
    '/api/deposit/depositions/17', new URL(DETAIL), DETAIL + '?page=1', DETAIL + '?access_token=',
    DETAIL + '?', DETAIL + '#fragment', DETAIL + '#', DETAIL + '/', DETAIL + '\n', DETAIL + '/actions/publish',
    DETAIL + '/files/other', DETAIL + '/files/upload', LIST + '/017', LIST + '/0', LIST + '/1e1', LIST + '/1.0',
    LIST + '/%31%37', LIST + '/../depositions/17', LIST + '/%2e%2e/depositions/17',
    LIST + '//17', LIST + '\\17', LIST + '/1000000000000000',
    ORIGIN + '/api/deposit/depositions?ids=17', ORIGIN + '/api/records/17'
  ]) {
    blocked(await mediator.read(request(url)), 'URL_NOT_ALLOWED');
  }
  let evaluated = false;
  const ambiguous = request();
  Object.defineProperty(ambiguous, 'url', {enumerable: true, get() {evaluated = true; return DETAIL;}});
  blocked(await mediator.read(ambiguous), 'INVALID_REQUEST');
  assert.equal(evaluated, false);
  blocked(await mediator.read({...request(), headers: {}}), 'INVALID_REQUEST');
  assert.equal(host.observe().calls, 0);
});

test('Zenodo mediator rejects redirects, location headers and changed final URLs without a second call', async () => {
  for (const changed of [
    {status: 302, location: '/different'}, {status: 307, location: DETAIL}, {status: 304},
    {redirected: true}, {location: DETAIL}, {finalUrl: LIST}, {finalUrl: 'https://zenodo.org/'}
  ]) {
    const host = hostFor([response(DETAIL, deposition, changed)]);
    const mediator = createMediator(authority(), host);
    blocked(await mediator.read(request()), 'REDIRECT_REJECTED');
    assert.equal(host.observe().calls, 1);
  }
});

test('Zenodo mediator denies missing or mismatched fixture credentials before dispatch', async () => {
  for (const [changes, reason] of [
    [{credentialAvailable: false},'CREDENTIAL_UNAVAILABLE'],
    [{accountId: 8},'CREDENTIAL_BINDING_MISMATCH'],
    [{manifestSha256: 'b'.repeat(64)},'CREDENTIAL_BINDING_MISMATCH']
  ]) {
    const host = hostFor([response(DETAIL, deposition)], changes);
    blocked(await createMediator(authority(), host).read(request()), reason);
    assert.equal(host.observe().calls, 0);
  }
  const host = hostFor([response(DETAIL, deposition)]);
  assert.throws(() => createMediator(authority(), {...host}), /UNTRUSTED_FIXTURE_HOST/);
  assert.throws(() => createMediator(authority(), {fetch() {assert.fail('unbranded transport ran');}}), /UNTRUSTED_FIXTURE_HOST/);
  assert.equal(host.observe().calls, 0);
});

test('Zenodo mediator confines human binding to the sandbox account, manifest, approval window and operations', async t => {
  const now = Date.now();
  let clock = now;
  t.mock.method(Date, 'now', () => clock);
  const expiresAt = new Date(now+50).toISOString();
  const host = hostFor([response(DETAIL, deposition, {delayMs: 20})]);
  const mediator = createMediator(authority({operations: ['READ_DEPOSITION'], expiresAt}), host);
  blocked(await mediator.read(request(DETAIL, {accountId: 8})), 'APPROVAL_BINDING_MISMATCH');
  blocked(await mediator.read(request(DETAIL, {manifestSha256: 'b'.repeat(64)})), 'APPROVAL_BINDING_MISMATCH');
  blocked(await mediator.read(request(LIST)), 'OUTSIDE_APPROVAL_SCOPE');
  blocked(await mediator.read(request(LIST + '/18')), 'OUTSIDE_APPROVAL_SCOPE');
  blocked(await createMediator(authority({validFrom: new Date(now+500).toISOString()}), host).read(request()),
    'APPROVAL_NOT_CURRENT');
  assert.throws(() => createMediator(authority({origin: 'https://zenodo.org'}), host), /INVALID_APPROVAL/);
  assert.throws(() => createMediator(authority({depositIds: [17,17]}), host), /INVALID_APPROVAL_SCOPE/);
  assert.throws(() => createMediator(authority({validFrom: expiresAt, expiresAt}), host), /INVALID_APPROVAL_TIME/);
  assert.throws(() => createMediator(authority({operations: ['PUBLISH']}), host), /INVALID_APPROVAL_SCOPE/);
  assert.equal(host.observe().calls, 0);
  const pending = mediator.read(request());
  clock = now + 50;
  blocked(await pending, 'APPROVAL_NOT_CURRENT');
  blocked(await mediator.read(request()), 'APPROVAL_NOT_CURRENT');
  assert.equal(host.observe().calls, 1);
});

test('Zenodo mediator suppresses generated credentials reflected in responses or errors', async t => {
  const captured = [];
  const capture = chunk => {captured.push(String(chunk)); return true;};
  const stdout = t.mock.method(process.stdout, 'write', capture);
  const stderr = t.mock.method(process.stderr, 'write', capture);
  const observed = [];
  try {
    for (const fault of ['REFLECT_CREDENTIAL','THROW_WITH_CREDENTIAL']) {
      const host = hostFor([response(DETAIL, deposition, {fault})]);
      observed.push({result: await createMediator(authority(), host).read(request()), audit: host.observe()});
    }
  } finally {
    stdout.mock.restore();
    stderr.mock.restore();
  }
  const emitted = JSON.stringify({observed, captured});
  assert.equal(/fixture\+[a-f0-9]{64}|Bearer /.test(emitted), false, 'fixture credential escaped');
  blocked(observed[0].result, 'CREDENTIAL_REFLECTED');
  blocked(observed[1].result, 'MEDIATOR_FAILURE');
  assert(observed.every(entry => entry.audit.calls === 1 && entry.audit.active === 0));
});

test('Zenodo mediator rejects malformed, ambiguous or oversized read responses', async () => {
  for (const [changes, reason] of [
    [{body: '{'}, 'INVALID_RESPONSE_FORMAT'],
    [{body: Buffer.from([34,0xff,34])}, 'INVALID_RESPONSE_FORMAT'],
    [{body: 'x'.repeat(64*1024+1)}, 'RESPONSE_TOO_LARGE'],
    [{contentType: 'text/html'}, 'INVALID_RESPONSE_FORMAT'],
    [{status: '200'}, 'INVALID_RESPONSE_FORMAT'],
    [{status: 401}, 'HTTP_RESPONSE_REJECTED'],
    [{body: '{"id":18,"\\u0069d":17,"owner":7,"submitted":false,"state":"unsubmitted"}'}, 'AMBIGUOUS_JSON_RESPONSE'],
    [{body: '{"id":17.0000000000000001,"owner":7,"submitted":false,"state":"unsubmitted"}'}, 'AMBIGUOUS_JSON_RESPONSE'],
    [{body: '{"id":17,"owner":7,"submitted":"false","state":"unsubmitted"}'}, 'INVALID_RESPONSE_DATA'],
    [{body: 'null'}, 'INVALID_RESPONSE_DATA']
  ]) {
    const host = hostFor([response(DETAIL, deposition, changes)]);
    blocked(await createMediator(authority(), host).read(request()), reason);
    assert.equal(host.observe().calls, 1);
  }
});

test('Zenodo mediator cancels an expired request and performs no retries or writes', async () => {
  const host = hostFor([response(DETAIL, deposition, {delayMs: 40})]);
  const mediator = createMediator(authority(), host, {timeoutMs: 5});
  blocked(await mediator.read(request()), 'TIMEOUT');
  assert.deepEqual(host.observe(), {calls: 1, active: 0, peakActive: 1});
  assert.throws(() => createMediator(authority(), host, {timeoutMs: 0}), /INVALID_TIMEOUT/);
  assert.throws(() => createMediator(authority(), host, {timeoutMs: 5001}), /INVALID_TIMEOUT/);
});

test('Zenodo mediator keeps concurrent requests within the original immutable grant', async () => {
  const approved = authority({operations: ['READ_DEPOSITION']});
  const source = Buffer.from(JSON.stringify(deposition));
  const host = hostFor([
    response(DETAIL, deposition, {body: source, delayMs: 30}),
    response(LIST, [deposition]),
    response(LIST + '/18', {...deposition, id: 18})
  ]);
  const mediator = createMediator(approved, host);
  const mutableRequest = request();
  const first = mediator.read(mutableRequest);
  approved.operations.push('LIST_DEPOSITIONS');
  approved.depositIds.push(18);
  approved.accountId = 8;
  mutableRequest.url = LIST + '/18';
  source.fill(0);
  const [original, second, widenedId, widenedOperation, write] = await Promise.all([
    first, mediator.read(request()), mediator.read(mutableRequest), mediator.read(request(LIST)),
    mediator.read(request(DETAIL, {method: 'POST'}))
  ]);
  assert.deepEqual(original.data, deposition);
  assert.deepEqual(second.data, deposition);
  for (const result of [original, second]) noAuthority(result);
  blocked(widenedId, 'OUTSIDE_APPROVAL_SCOPE');
  blocked(widenedOperation, 'OUTSIDE_APPROVAL_SCOPE');
  blocked(write, 'METHOD_NOT_ALLOWED');
  assert.deepEqual(host.observe(), {calls: 2, active: 0, peakActive: 2});
});

test('Zenodo mediator refuses divergent deposit identities and ambiguous account inventories', async () => {
  for (const [url, model, reason] of [
    [DETAIL,{...deposition,id:18},'DEPOSITION_IDENTITY_MISMATCH'],
    [DETAIL,{...deposition,owner:8},'DEPOSITION_IDENTITY_MISMATCH'],
    [LIST,[deposition,{...deposition,id:18}],'DEPOSITION_IDENTITY_MISMATCH'],
    [LIST,[deposition,deposition],'AMBIGUOUS_RESPONSE_DATA'],
    [LIST,Array.from({length:101},() => deposition),'INVALID_RESPONSE_DATA'],
    [FILES,{depositId:18,owner:accountId,files:[file]},'DEPOSITION_IDENTITY_MISMATCH'],
    [FILES,{depositId:17,owner:8,files:[file]},'DEPOSITION_IDENTITY_MISMATCH'],
    [FILES,[file],'DETAIL_PROVENANCE_REQUIRED'],
    [FILES,{depositId:17,owner:accountId,files:[file,{...file,filename:'second.md'}]},'AMBIGUOUS_RESPONSE_DATA']
  ]) {
    const host = hostFor([response(url, model)]);
    blocked(await createMediator(authority(), host).read(request(url)), reason);
    assert.equal(host.observe().calls, 1);
  }
});

test('Zenodo mediator blocks contradictory submission states in detail and list responses', async () => {
  const contradictions = [
    {...deposition, submitted: true, state: 'unsubmitted'},
    {...deposition, submitted: false, state: 'done'}
  ];
  const results = [];
  for (const value of contradictions) {
    const host = hostFor([response(DETAIL, value), response(LIST, [deposition, {...value, id: 18}])]);
    const mediator = createMediator(authority({depositIds: [17,18]}), host);
    results.push(await mediator.read(request()), await mediator.read(request(LIST)));
    assert.equal(host.observe().calls, 2);
  }
  assert.deepEqual(results.map(result => result.status), ['BLOCKED','BLOCKED','BLOCKED','BLOCKED']);
  for (const result of results) blocked(result, 'AMBIGUOUS_DEPOSITION_STATE');

  for (const value of [{...deposition, submitted: true, state: 'done'},
    {...deposition, submitted: true, state: 'inprogress'}]) {
    const host = hostFor([response(DETAIL, value)]);
    const result = await createMediator(authority(), host).read(request());
    assert.equal(result.status, 'OBSERVED_IN_FIXTURE');
    assert.deepEqual(result.data, value);
    noAuthority(result);
  }
});
