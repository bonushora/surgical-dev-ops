'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const source=path.resolve(__dirname,'../../tools/bh-research-publisher/zenodo-credential-broker-offline.js');
const {createSyntheticCredentialFixture,createOfflineCredentialBroker}=require(source);
const digest='a'.repeat(64), otherDigest='b'.repeat(64);
function now(){const t=Date.now();return {validFrom:new Date(t-1000).toISOString(),expiresAt:new Date(t+300000).toISOString()};}
function grant(extra={}){return {mode:'SYNTHETIC_ONLY',origin:'https://sandbox.zenodo.org',
  collection:'BH-RPP',itemLabel:'BH-RPP-SANDBOX-v1.1',accountId:123,
  manifestSha256:digest,...now(),operations:['LIST_DEPOSITIONS','READ_DEPOSITION','LIST_FILES'],
  depositIds:[456],...extra};}
function fixture(extra={}){return createSyntheticCredentialFixture({mode:'SYNTHETIC_ONLY',accountId:123,
  manifestSha256:digest,collectionMatches:1,itemMatches:1,itemLocked:false,
  syntheticCredential:'PRESENT',...extra});}
function req(extra={}){return {operation:'READ_DEPOSITION',accountId:123,
  manifestSha256:digest,requestId:'test-1',depositId:456,...extra};}
function assertDenied(r,reason){assert.equal(r.status,'BLOCKED'); if(reason) assert.equal(r.reason,reason);
  assert.equal(r.authenticatedAccount,false);assert.equal(r.secretReads,0);
  assert.equal(r.networkRequests,0);assert.equal(r.remoteEffects,0);
  assert.equal(r.authorityGranted,false);assert.equal(r.publicationAuthorityGranted,false);
  assert.equal(r.externalVerification,'NOT_EXECUTED');
  assert.equal(Object.isFrozen(r),true);
  assert.equal(JSON.stringify(r).includes('Bearer'),false);
}

test('valid synthetic use is still BLOCKED and never authenticates',()=>{
  const f=fixture();const b=createOfflineCredentialBroker(grant(),f);
  const r=b.attempt(req());assertDenied(r,'BLOCKED_SYNTHETIC_CREDENTIAL_ONLY');
  assert.equal(r.syntheticSecretUses,1);assert.equal(f.inspect().syntheticUses,1);f.dispose();
});
test('descriptor has no real credential or network capability',()=>{
  const b=createOfflineCredentialBroker(grant(),fixture()); const d=b.describe();
  assert.equal(d.canReadRealSecret,false);assert.equal(d.canAuthenticate,false);
  assert.equal(d.canNetwork,false);assert.equal(d.canPublish,false);assert.equal(Object.isFrozen(d),true);
});
test('fixture handle does not disclose synthetic secret or callable token',()=>{
  const f=fixture(); assert.deepEqual(Reflect.ownKeys(f),['inspect','dispose']);
  assert.equal(JSON.stringify(f),'{}');assert.equal(f.inspect().realSecretReads,0);
  assert.equal(Object.isFrozen(f),true);f.dispose();
});
test('caller cannot inject production origin',()=>assert.throws(()=>createOfflineCredentialBroker(
  grant({origin:'https://zenodo.org'}),fixture()),/INVALID_GRANT/));
test('caller cannot inject non-synthetic mode',()=>assert.throws(()=>createOfflineCredentialBroker(
  grant({mode:'PRODUCTION'}),fixture()),/INVALID_GRANT/));
test('caller cannot change fixed label or collection',()=>{
  for(const change of [{collection:'OTHER'},{itemLabel:'OTHER'}])
    assert.throws(()=>createOfflineCredentialBroker(grant(change),fixture()),/INVALID_GRANT/);
});
test('grant rejects token, url, callback, and transport fields',()=>{
  for(const x of [{token:'SENSITIVE'},{url:'https://evil.test'},{fetch:()=>{}},{headers:{}},
    {secret:'SENSITIVE'},{method:'POST'}])
    assert.throws(()=>createOfflineCredentialBroker(grant(x),fixture()),/INVALID_GRANT/);
});
test('requests reject token, headers, URL, method and caller-provided effects',()=>{
  for(const x of [{token:'SENSITIVE'},{headers:{Authorization:'Bearer SECRET'}},{url:'https://evil.test'},
    {method:'GET'},{transport:()=>{}},{body:'SENSITIVE'},{secret:'SENSITIVE'}]) {
    const b=createOfflineCredentialBroker(grant(),fixture());
    assertDenied(b.attempt(req(x)),'BLOCKED_INVALID_REQUEST');
  }
});
test('reject replay even though all results are denied',()=>{
  const b=createOfflineCredentialBroker(grant(),fixture());
  assertDenied(b.attempt(req()),'BLOCKED_SYNTHETIC_CREDENTIAL_ONLY');
  assertDenied(b.attempt(req()),'BLOCKED_REPLAY');
});
test('replay is instance-local and no fixture credential leaves interface',()=>{
  const f=fixture();const b1=createOfflineCredentialBroker(grant(),f);
  const b2=createOfflineCredentialBroker(grant(),f);
  assertDenied(b1.attempt(req()),'BLOCKED_SYNTHETIC_CREDENTIAL_ONLY');
  assertDenied(b2.attempt(req()),'BLOCKED_SYNTHETIC_CREDENTIAL_ONLY');
  assert.equal(f.inspect().syntheticUses,2);f.dispose();
});
test('not current and expired grant block before synthetic use',()=>{
  for(const change of [
    {validFrom:new Date(Date.now()+60000).toISOString(),expiresAt:new Date(Date.now()+120000).toISOString()},
    {validFrom:new Date(Date.now()-120000).toISOString(),expiresAt:new Date(Date.now()-60000).toISOString()}]){
    const f=fixture();const b=createOfflineCredentialBroker(grant(change),f);
    assertDenied(b.attempt(req()),'BLOCKED_GRANT_NOT_CURRENT');assert.equal(f.inspect().syntheticUses,0);f.dispose();
  }
});
test('grant above 60 minutes and inconsistent time rejected',()=>{
  const t=Date.now();for(const change of [
    {validFrom:new Date(t-1000).toISOString(),expiresAt:new Date(t+3601000).toISOString()},
    {validFrom:new Date(t+2000).toISOString(),expiresAt:new Date(t+1000).toISOString()},
    {validFrom:'tomorrow'}, {expiresAt:'2026-01-01T00:00:00Z'}])
    assert.throws(()=>createOfflineCredentialBroker(grant(change),fixture()),/INVALID_GRANT_TIME/);
});
test('binding mismatch for request or fixture denies',()=>{
  for(const x of [{accountId:99},{manifestSha256:otherDigest}]){
    const b=createOfflineCredentialBroker(grant(),fixture());
    assertDenied(b.attempt(req(x)),'BLOCKED_BINDING_MISMATCH');
  }
  const f=fixture({accountId:222});const b=createOfflineCredentialBroker(grant(),f);
  assertDenied(b.attempt(req()),'BLOCKED_BINDING_MISMATCH');f.dispose();
});
test('out-of-scope operation or deposit ID denies',()=>{
  for(const x of [{depositId:457},{operation:'LIST_FILES'}]){
    const b=createOfflineCredentialBroker(grant({operations:['READ_DEPOSITION']}),fixture());
    assertDenied(b.attempt(req(x)),'BLOCKED_OUTSIDE_SCOPE');
  }
});
test('invalid verbs cannot be accepted',()=>{
  for(const op of ['PUBLISH','DELETE','CREATE','DOI_RESERVE','POST','GET']){
    const b=createOfflineCredentialBroker(grant(),fixture());
    assertDenied(b.attempt(req({operation:op})),'BLOCKED_INVALID_REQUEST');
  }
});
test('list operation has no deposit ID',()=>{
  const b=createOfflineCredentialBroker(grant(),fixture());
  assertDenied(b.attempt(req({operation:'LIST_DEPOSITIONS'})),'BLOCKED_INVALID_REQUEST');
  const q={operation:'LIST_DEPOSITIONS',accountId:123,manifestSha256:digest,requestId:'list-1'};
  assertDenied(b.attempt(q),'BLOCKED_SYNTHETIC_CREDENTIAL_ONLY');
});
test('missing deposit ID and malformed request ID blocked',()=>{
  for(const request of [
    {operation:'READ_DEPOSITION',accountId:123,manifestSha256:digest,requestId:'x'},
    req({requestId:'a b'}),req({requestId:'-x'}),req({requestId:'x'.repeat(65)})]){
    const b=createOfflineCredentialBroker(grant(),fixture());
    assertDenied(b.attempt(request),'BLOCKED_INVALID_REQUEST');
  }
});
test('missing, ambiguous and locked synthetic item are blocked',()=>{
  for(const x of [{collectionMatches:0},{collectionMatches:2},{itemMatches:0},
    {itemMatches:2},{itemLocked:true},{syntheticCredential:'MISSING'}]){
    const f=fixture(x);const b=createOfflineCredentialBroker(grant(),f);
    assertDenied(b.attempt(req()),'BLOCKED_SYNTHETIC_ITEM_UNUSABLE');
    assert.equal(f.inspect().syntheticUses,0);f.dispose();
  }
});
test('disposal erases fixture ability; closed broker stays blocked',()=>{
  const f=fixture();const b=createOfflineCredentialBroker(grant(),f);
  assertDenied(f.dispose(),'BLOCKED_FIXTURE_DISPOSED');
  assertDenied(b.attempt(req()),'BLOCKED_FIXTURE_DISPOSED');
  assertDenied(b.close(),'BLOCKED_BROKER_CLOSED');
  assertDenied(b.attempt(req({requestId:'test-2'})),'BLOCKED_BROKER_CLOSED');
});
test('unknown and structurally corrupt fixture rejected',()=>{
  assert.throws(()=>createOfflineCredentialBroker(grant(),Object.freeze({})),/UNTRUSTED_SYNTHETIC_FIXTURE/);
  for(const x of [{token:'SENSITIVE'},{syntheticCredential:'REAL'}, {itemMatches:1.5}])
    assert.throws(()=>fixture(x),/INVALID_FIXTURE/);
});
test('reject duplicate and sparse operation/ID scopes',()=>{
  for(const x of [{operations:['READ_DEPOSITION','READ_DEPOSITION']},{depositIds:[456,456]},
    {operations:['PUBLISH']},{operations:[]},{depositIds:[]},
    {operations:Array(1)},{depositIds:Array(1)}])
    assert.throws(()=>createOfflineCredentialBroker(grant(x),fixture()),/INVALID_SCOPE/);
});
test('reject getters without executing getters',()=>{
  let called=0;
  const g=grant();Object.defineProperty(g,'accountId',{get(){called++;throw Error('EXFILTRATION')}});
  assert.throws(()=>createOfflineCredentialBroker(g,fixture()),/INVALID_GRANT/);
  const q=req();Object.defineProperty(q,'requestId',{get(){called++;throw Error('EXFILTRATION')}});
  const b=createOfflineCredentialBroker(grant(),fixture());
  assertDenied(b.attempt(q),'BLOCKED_INVALID_REQUEST');assert.equal(called,0);
});
test('reject symbols and nonplain objects',()=>{
  const g=grant();g[Symbol('secret')]='SENSITIVE';
  assert.throws(()=>createOfflineCredentialBroker(g,fixture()),/INVALID_GRANT/);
  const q=Object.create({inherited:'secret'});Object.assign(q,req());
  const b=createOfflineCredentialBroker(grant(),fixture());
  assertDenied(b.attempt(q),'BLOCKED_INVALID_REQUEST');
});
test('request count bounded at sixteen',()=>{
  const f=fixture(),b=createOfflineCredentialBroker(grant(),f);
  for(let i=0;i<16;i++)assertDenied(b.attempt(req({requestId:'q'+i})),'BLOCKED_SYNTHETIC_CREDENTIAL_ONLY');
  assertDenied(b.attempt(req({requestId:'q16'})),'BLOCKED_REQUEST_BUDGET');
  assert.equal(f.inspect().syntheticUses,16);f.dispose();
});
test('snapshot grant arrays are immune to caller mutation',()=>{
  const g=grant(),f=fixture(),b=createOfflineCredentialBroker(g,f);
  g.operations.push('PUBLISH');g.depositIds.push(457);
  assertDenied(b.attempt(req({depositId:457})),'BLOCKED_OUTSIDE_SCOPE');f.dispose();
});
test('CLI accepts only plan; no secret or transport usage',()=>{
  const ok=spawnSync(process.execPath,[source,'--plan'],{encoding:'utf8'});
  assert.equal(ok.status,0);const d=JSON.parse(ok.stdout);
  assert.equal(d.status,'BLOCKED');assert.equal(d.realSecretReads,0);assert.equal(d.networkRequests,0);
  for(const a of [[],['--read-secret'],['--plan','--token'],['--real']]){
    const r=spawnSync(process.execPath,[source,...a],{encoding:'utf8'});
    assert.equal(r.status,2);assert.equal(r.stdout,'');
  }
});
test('source excludes physical Keyring, subprocess and network adapters',()=>{
  const s=fs.readFileSync(source,'utf8');
  for(const token of ["require('node:fs')","require('node:child_process')","require('node:http')",
      "require('node:https')",'secret-tool','GetSecrets','GetSecret','OpenSession','spawnSync(',
      'execFile(', 'fetch(']) assert.equal(s.includes(token),false,token);
});
