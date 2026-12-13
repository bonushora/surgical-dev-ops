'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {createHash,randomUUID} = require('node:crypto');
const path = require('node:path');
const worker = path.resolve(__dirname,'../../accelerator/adapters/bh-rpp-host-process.js');
const {readThroughChild, verifyResponse} = require(worker);
const hash = s => createHash('sha256').update(s).digest('hex');
const input = () => ({manifestSha256:'a'.repeat(64),approvalSha256:'b'.repeat(64),
  depositId:17,versionDoi:'10.5072/zenodo.17',expiresAt:new Date(Date.now()+60000).toISOString()});
const message = () => ({schema:'bh.rpp.offline-host-process.v1',nonce:randomUUID(),...input()});
function child(text,flag='--fixture-only') {
  return spawnSync(process.execPath,[worker,flag],{input:text,env:{},encoding:'utf8',timeout:10000});
}
function refused(r) {
  assert.equal(r.status,1);
  assert.equal(r.stdout,'');
  assert.equal(r.stderr,'');
}
test('One fixture in a separate process returns a minimal correlated receipt',() => {
  const m = message(), text = JSON.stringify(m);
  const r = child(text);
  assert.equal(r.status,0);
  assert.notEqual(r.pid,process.pid);
  const d = verifyResponse(r.stdout,hash(text),r.pid);
  assert.equal(d.fixtureCalls,1);
  assert.equal(d.decision,'OBSERVED_OFFLINE_FIXTURE');
  assert.equal(d.publicationAuthorityGranted,false);
  assert.equal(d.externalVerification,'NOT_EXECUTED');
  for (const v of [m.nonce,m.versionDoi,m.manifestSha256,m.approvalSha256]) assert.ok(!r.stdout.includes(v));
});
test('Distinct invocations have distinct request hashes and no shared read quota',() => {
  const i = input();
  const a=readThroughChild(i), b=readThroughChild(i);
  assert.equal(a.fixtureCalls,1);
  assert.equal(b.fixtureCalls,1);
  assert.notEqual(a.requestHash,b.requestHash);
});
test('A different request or child cannot supply the expected receipt',() => {
  const text=JSON.stringify(message()), r=child(text);
  assert.equal(r.status,0);
  assert.throws(() => verifyResponse(r.stdout,hash('other'),r.pid));
  assert.throws(() => verifyResponse(r.stdout,hash(text),r.pid+1));
  assert.throws(() => verifyResponse(r.stdout,hash(text),process.pid));
});
test('Only the exact single offline receipt is accepted',() => {
  const text=JSON.stringify(message()), r=child(text);
  assert.equal(r.status,0);
  const original=JSON.parse(r.stdout);
  const reject = value => assert.throws(() => verifyResponse(value,hash(text),r.pid));
  for (const value of ['',r.stdout.slice(0,-1),r.stdout+'\n',r.stdout+r.stdout,
    '{"schema":"other",'+r.stdout.slice(1),'x'.repeat(2049)]) reject(value);
  for (const patch of [{fixtureCalls:2},{publicationAuthorityGranted:true},{externalVerification:'PASS'},
    {profileSha256:hash('other')},{policySha256:hash('other')},{globalGreen:true},{extra:1}]) {
    reject(JSON.stringify({...original,receipt:{...original.receipt,...patch}}));
  }
});
test('Child rejects unrecognized mode and invalid input without reflecting data',() => {
  const m=message(),text=JSON.stringify(m);
  refused(child(text,'--other'));
  for (const bad of ['','{','x'.repeat(2049),text+text,JSON.stringify({...m,extra:1}),
    JSON.stringify({...m,expiresAt:'2000-01-01T00:00:00.000Z'}),JSON.stringify({...m,depositId:18})]) {
    refused(child(bad));
  }
});
