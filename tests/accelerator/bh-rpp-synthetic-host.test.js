'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {openSyntheticHost} = require('../../accelerator/adapters/bh-rpp-synthetic-host');
function open(changes = {}) {
  return openSyntheticHost({manifestSha256:'a'.repeat(64), approvalSha256:'b'.repeat(64),
    depositId:17, versionDoi:'10.5072/zenodo.17', expiresAt:new Date(Date.now()+90000).toISOString(),
    ...changes});
}

function denied(result, reason) {
  assert.equal(result.decision,'BLOCKED');
  assert.equal(result.reason,reason);
  assert.equal(result.fixtureCalls,0);
  assert.equal(result.publicationAuthorityGranted,false);
  assert.equal(result.authenticatedAccount,false);
}

test('A serialized request crosses the in-process host boundary exactly once',async () => {
  const s = open();
  const q = JSON.stringify(structuredClone(s.request));
  const [first,second] = await Promise.all([s.read(q),s.read(q)]);
  assert.equal(first.decision,'OBSERVED_OFFLINE_FIXTURE');
  assert.equal(first.fixtureCalls,1);
  assert.equal(first.globalGreen,false);
  assert.equal(first.externalVerification,'NOT_EXECUTED');
  assert.equal(second.reason,'REPLAY_DENIED');
  assert.equal((await s.read(q)).fixtureCalls,1);
  assert.equal(JSON.stringify(first).includes(s.request.sessionId),false);
});

const mutations = {sessionId:'different',requestId:'different',operation:'LIST_FILES',accountId:2,
  depositId:18,versionDoi:'10.5072/zenodo.18',manifestSha256:'f'.repeat(64),approvalSha256:'e'.repeat(64),
  profileSha256:'d'.repeat(64),policySha256:'c'.repeat(64),validFrom:'2001-01-01T00:00:00.000Z',
  expiresAt:'2099-01-01T00:00:00.000Z'};
for (const [field,value] of Object.entries(mutations)) {
  test('Host refuses only '+field+' changed within the same session before fixture dispatch', async () => {
    const s = open();
    assert.deepEqual(Object.keys(s.request).sort(),Object.keys(mutations).sort());
    const changed = {...s.request,[field]:value};
    denied(await s.read(JSON.stringify(changed)),'BINDING_MISMATCH');
    denied(await s.read(JSON.stringify(s.request)),'REPLAY_DENIED');
  });
}

test('Host denies foreign session, malformed, duplicate or extended input', async () => {
  denied(await open().read(JSON.stringify(open().request)),'BINDING_MISMATCH');
  for (const build of [q => q, () => '{', q => JSON.stringify({...q,extra:true}),
    q => '{"accountId":1,' + JSON.stringify(q).slice(1), () => 'x'.repeat(2049)]) {
    const s = open();
    denied(await s.read(build(s.request)),'INVALID_REQUEST');
  }
});

test('Host enforces the earlier of approval expiry and the one-minute local limit',async t => {
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,11,12)});
  for (const ms of [5000,90000]) {
    const s = open({expiresAt:new Date(Date.now()+ms).toISOString()});
    assert.equal(Date.parse(s.request.expiresAt)-Date.now(),Math.min(ms,60000));
    t.mock.timers.tick(Math.min(ms,60000));
    denied(await s.read(JSON.stringify(s.request)),'OUTSIDE_WINDOW');
  }
});

test('Host denies a backward clock before the first read',async t => {
  const now = Date.UTC(2026,11,12);
  t.mock.timers.enable({apis:['Date'],now});
  const s = open();
  t.mock.timers.setTime(now-1);
  denied(await s.read(JSON.stringify(s.request)),'OUTSIDE_WINDOW');
});

test('Session excludes an expired approval and a different or production DOI',() => {
  for (const changes of [{expiresAt:'2000-01-01T00:00:00.000Z'},{depositId:42},
    {versionDoi:'10.5281/zenodo.17'},{approvalSha256:'invalid'}]) {
    assert.throws(() => open(changes),/INVALID_SYNTHETIC_BINDING/);
  }
});

test('Host checks the protected profile again after session creation before dispatch',async t => {
  const fs = require('node:fs');
  const path = require('node:path');
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'bh-host-'));
  t.after(() => fs.rmSync(tmp,{recursive:true,force:true}));
  const entry = 'accelerator/adapters/bh-rpp-synthetic-host.js';
  for (const file of [entry,'package.json','protocols/v2.4','accelerator/core/containment-profile-loader.js',
    'tools/bh-research-publisher/zenodo-read-host-offline-harness.js',
    'tools/bh-research-publisher/zenodo-wire-adapter.js']) {
    fs.cpSync(path.resolve(__dirname,'../..',file),path.join(tmp,file),{recursive:true});
  }
  const isolated = require(path.join(tmp,entry));
  const s = isolated.openSyntheticHost(open().request);
  fs.appendFileSync(path.join(tmp,'protocols/v2.4/BH-SEP.md'),'changed');
  denied(await s.read(JSON.stringify(s.request)),'HOST_NOT_VERIFIED');
});
