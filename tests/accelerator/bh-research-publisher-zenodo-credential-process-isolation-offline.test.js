'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const dir=path.resolve(__dirname,'../../tools/bh-research-publisher');
const source=path.join(dir,'zenodo-credential-process-isolation-offline.js');
const worker=path.join(dir,'zenodo-credential-worker-offline.js');
const {createOfflineCredentialProcessBridge,parseWorker,plan}=require(source);
const digest='a'.repeat(64),other='b'.repeat(64);
function window(){const n=Date.now();return {validFrom:new Date(n-2000).toISOString(),expiresAt:new Date(n+180000).toISOString()};}
function grant(extra={}){return {mode:'SYNTHETIC_ONLY',origin:'https://sandbox.zenodo.org',
  collection:'BH-RPP',itemLabel:'BH-RPP-SANDBOX-v1.1',accountId:123,
  manifestSha256:digest,...window(),operations:['LIST_DEPOSITIONS','READ_DEPOSITION','LIST_FILES'],
  depositIds:[456],...extra};}
function req(extra={}){return {operation:'READ_DEPOSITION',accountId:123,manifestSha256:digest,
  requestId:'q1',depositId:456,...extra};}
function denied(r,why){assert.equal(r.status,'BLOCKED');if(why)assert.equal(r.reason,why);
  assert.equal(r.realSecretReads,0);assert.equal(r.networkRequests,0);assert.equal(r.remoteEffects,0);
  assert.equal(r.authenticatedAccount,false);assert.equal(r.authorityGranted,false);
  assert.equal(r.publicationAuthorityGranted,false);assert.equal(r.externalVerification,'NOT_EXECUTED');
  assert.equal(Object.isFrozen(r),true);}

test('physical child fixture exercise remains BLOCKED and returns no synthetic key',()=>{
  const b=createOfflineCredentialProcessBridge(grant());
  const result=b.attempt(req());
  denied(result,'BLOCKED_SYNTHETIC_PROCESS_ONLY');
  assert.equal(result.workerObserved,true);
  for(const x of ['Bearer','secret','hmac','token','SHA256=',digest])
    assert.equal(JSON.stringify(result).includes(x),false,x);
});
test('descriptor explicitly refuses to describe child as an OS sandbox',()=>{
  const d=createOfflineCredentialProcessBridge(grant()).describe();
  assert.equal(d.isolation,'ONE_SHOT_CHILD_PROCESS_NOT_OS_SANDBOX');
  for(const k of ['canReadRealSecret','canAuthenticate','canNetwork','canPublish'])
    assert.equal(d[k],false);
  assert.equal(Object.isFrozen(d),true);
});
test('validated LIST request creates a separate synthetic child without deposit ID',()=>{
  const r=createOfflineCredentialProcessBridge(grant()).attempt({operation:'LIST_DEPOSITIONS',
    accountId:123,manifestSha256:digest,requestId:'list1'});
  denied(r,'BLOCKED_SYNTHETIC_PROCESS_ONLY');
});
test('scope mismatch is denied before child execution',()=>{
  for(const x of [{depositId:999},{operation:'LIST_FILES'}]){
    const b=createOfflineCredentialProcessBridge(grant({operations:['READ_DEPOSITION']}));
    const r=b.attempt(req(x));denied(r,'BLOCKED_OUTSIDE_SCOPE');
    assert.equal(r.workerObserved,false);
  }
});
test('account and manifest mismatch rejected before child execution',()=>{
  for(const x of [{accountId:321},{manifestSha256:other}]){
    const b=createOfflineCredentialProcessBridge(grant());
    denied(b.attempt(req(x)),'BLOCKED_BINDING_MISMATCH');
  }
});
test('replayed requests cannot spawn twice',()=>{
  const b=createOfflineCredentialProcessBridge(grant());
  denied(b.attempt(req()),'BLOCKED_SYNTHETIC_PROCESS_ONLY');
  denied(b.attempt(req()),'BLOCKED_REPLAY');
});
test('invalid and unapproved operations fail before spawn',()=>{
  for(const x of [{operation:'PUBLISH'},{operation:'DELETE'},{method:'GET'},
    {url:'https://sandbox.zenodo.org/api/deposit/depositions'},
    {token:'NO'},{headers:{Authorization:'Bearer NO'}},{secret:'NO'},
    {transport:'https'},{body:'NO'},{fetch:()=>{}},{requestId:'a b'},
    {requestId:'-a'},{requestId:'q'.repeat(65)},{depositId:0}]){
    const b=createOfflineCredentialProcessBridge(grant());
    denied(b.attempt(req(x)),'BLOCKED_INVALID_REQUEST');
  }
});
test('list with deposit ID and detail without deposit ID are refused',()=>{
  const b=createOfflineCredentialProcessBridge(grant());
  denied(b.attempt(req({operation:'LIST_DEPOSITIONS'})),'BLOCKED_INVALID_REQUEST');
  denied(b.attempt({operation:'READ_DEPOSITION',accountId:123,
    manifestSha256:digest,requestId:'q2'}),'BLOCKED_INVALID_REQUEST');
});
test('valid request is still blocked if grant is not current',()=>{
  const now=Date.now();
  const b=createOfflineCredentialProcessBridge(grant({validFrom:new Date(now-70000).toISOString(),
    expiresAt:new Date(now-60000).toISOString()}));
  denied(b.attempt(req()),'BLOCKED_GRANT_NOT_CURRENT');
});
test('grants longer than one hour, bad timestamps, and producer modes are rejected',()=>{
  const now=Date.now();
  for(const change of [
    {validFrom:new Date(now).toISOString(),expiresAt:new Date(now+3600001).toISOString()},
    {expiresAt:'tomorrow'},{validFrom:'2026-01-01T00:00:00Z'},
    {mode:'REAL'},{mode:'SANDBOX_HOST'},{origin:'https://zenodo.org'},
    {itemLabel:'OTHER'},{collection:'OTHER'}, {manifestSha256:'badsum'},
    {accountId:0},{token:'leak'},{headers:{Authorization:'bearer'}}]){
    assert.throws(()=>createOfflineCredentialProcessBridge(grant(change)),/INVALID_OFFLINE_GRANT/);
  }
});
test('duplicate, sparse, unknown or enlarged approval scopes are denied',()=>{
  for(const change of [{operations:[]},{operations:['PUBLISH']},
    {operations:['READ_DEPOSITION','READ_DEPOSITION']},
    {depositIds:[456,456]},{operations:Array(2)},
    {depositIds:Array(2)},{operations:Array.from({length:4},()=> 'READ_DEPOSITION')},
    {depositIds:Array.from({length:33},(_,i)=>i+1)}]){
    assert.throws(()=>createOfflineCredentialProcessBridge(grant(change)),/INVALID_OFFLINE_GRANT/);
  }
});
test('getters, nonplain prototypes and symbols are rejected before execution',()=>{
  let accesses=0;
  const g=grant();Object.defineProperty(g,'accountId',{get(){accesses++;throw Error('bad')}});
  assert.throws(()=>createOfflineCredentialProcessBridge(g),/INVALID_OFFLINE_GRANT/);
  const q=req();Object.defineProperty(q,'requestId',{get(){accesses++;throw Error('bad')}});
  denied(createOfflineCredentialProcessBridge(grant()).attempt(q),'BLOCKED_INVALID_REQUEST');
  const proto=Object.create({token:'bad'});Object.assign(proto,req());
  denied(createOfflineCredentialProcessBridge(grant()).attempt(proto),'BLOCKED_INVALID_REQUEST');
  const sym=req();sym[Symbol('k')]='bad';
  denied(createOfflineCredentialProcessBridge(grant()).attempt(sym),'BLOCKED_INVALID_REQUEST');
  assert.equal(accesses,0);
});
test('caller mutation of grant cannot expand access',()=>{
  const g=grant(),b=createOfflineCredentialProcessBridge(g);
  g.operations.push('PUBLISH');g.depositIds.push(999);
  denied(b.attempt(req({depositId:999})),'BLOCKED_OUTSIDE_SCOPE');
});
test('eight requests maximum regardless of child outcome',()=>{
  const b=createOfflineCredentialProcessBridge(grant({operations:['LIST_DEPOSITIONS']}));
  for(let i=0;i<8;i++){
    const r=b.attempt(req({requestId:'budget'+i}));
    denied(r,'BLOCKED_OUTSIDE_SCOPE');
  }
  denied(b.attempt(req({requestId:'budget8'})),'BLOCKED_REQUEST_BUDGET');
});
test('closed bridge stays closed',()=>{
  const b=createOfflineCredentialProcessBridge(grant());
  denied(b.close(),'BLOCKED_BRIDGE_CLOSED');
  denied(b.attempt(req()),'BLOCKED_BRIDGE_CLOSED');
});
test('child report parser rejects extra fields, injected secrets and fake PASS',()=>{
  const good={schema:'bh.rpp.r6b.p3.worker-result.v1',status:'BLOCKED',
    reason:'BLOCKED_SYNTHETIC_CHILD_ONLY',syntheticSecretUses:1,
    secretReads:0,networkRequests:0,remoteEffects:0};
  assert.equal(parseWorker(JSON.stringify(good)+'\n'),'BLOCKED_SYNTHETIC_CHILD_ONLY');
  for(const bad of [{...good,reason:'PASS'}, {...good,status:'SUCCESS'},
    {...good,Authorization:'Bearer X'},{...good,secretReads:1},
    {...good,syntheticSecretUses:0},{...good,networkRequests:1},
    {...good,remoteEffects:1}])assert.equal(parseWorker(JSON.stringify(bad)+'\n'),null);
  assert.equal(parseWorker(JSON.stringify(good)),null);
  assert.equal(parseWorker(JSON.stringify(good)+'\nDUP'),null);
  assert.equal(parseWorker('A'.repeat(1000)),null);
  assert.equal(parseWorker(JSON.stringify(good).replace('"schema":','"schema":"FAKE","schema":')+'\n'),null);
});
test('direct worker CLI denies all noncanonical invocations with no sensitive output',()=>{
  for(const argv of [[],['--plan'],['--one-shot','--token'],['--read-token']]){
    const r=spawnSync(process.execPath,[worker,...argv],{encoding:'utf8',timeout:12000});
    assert.equal(r.status,2);assert.equal(r.stdout,'');
  }
});
test('worker fails closed on malformed and duplicate-key stdin',()=>{
  for(const input of ['{}\n','not-json\n','{"schema":1,"schema":2}\n',
      JSON.stringify({schema:'test',token:'NEVER'})+'\n']){
    const r=spawnSync(process.execPath,[worker,'--one-shot'],{
      input,encoding:'utf8',timeout:12000,env:syntheticChildEnv()});
    assert.equal(r.status,0);
    assert.equal(JSON.parse(r.stdout).status,'BLOCKED');
    assert.equal(JSON.parse(r.stdout).secretReads,0);
    assert.equal(r.stdout.includes('NEVER'),false);
  }
});
test('worker with inherited sensitive ambient environment is denied',()=>{
  const r=spawnSync(process.execPath,[worker,'--one-shot'],{
    input:'{}\n',encoding:'utf8',timeout:12000,
    env:{...syntheticChildEnv(),DBUS_SESSION_BUS_ADDRESS:'unix:path=/tmp/test'}});
  assert.equal(r.status,2);assert.equal(r.stdout,'');
});
test('offline plan CLI is pure and refuses secret options',()=>{
  const d=plan();
  assert.equal(d.osSandbox,'NOT_IMPLEMENTED');
  assert.equal(d.realSecretReads,0);assert.equal(d.networkRequests,0);
  const ok=spawnSync(process.execPath,[source,'--plan'],{encoding:'utf8',timeout:12000});
  assert.equal(ok.status,0);assert.equal(JSON.parse(ok.stdout).status,'BLOCKED');
  for(const argv of [[],['--read'],['--plan','--token']]){
    const r=spawnSync(process.execPath,[source,...argv],{encoding:'utf8',timeout:12000});
    assert.equal(r.status,2);assert.equal(r.stdout,'');
  }
});
test('source contains no real secret, HTTP or DBus retrieval adapter',()=>{
  const a=fs.readFileSync(source,'utf8'),b=fs.readFileSync(worker,'utf8');
  for(const text of [a,b]){
    for(const forbidden of ["require('node:http')","require('node:https')",
      'secret-tool lookup','GetSecret(', 'GetSecrets(', 'OpenSession(',
      'org.freedesktop.Secret.Service', 'fetch(', 'execSync(', 'shell:true'])
      assert.equal(text.includes(forbidden),false,forbidden);
  }
  assert.match(a,/shell:false/);
  assert.match(a,/maxBuffer:1024/);
  assert.match(a,/timeout:15000/);
  assert.equal(a.includes('stdio:[\'inherit\'') ,false);
});
test('large direct worker input fails closed without echo',()=>{
  const input='Z'.repeat(4500)+'\n';
  const r=spawnSync(process.execPath,[worker,'--one-shot'],{
    input,encoding:'utf8',timeout:12000,maxBuffer:2048,env:syntheticChildEnv()});
  assert.equal(r.status,2);
  const d=JSON.parse(r.stdout);
  assert.equal(d.status,'BLOCKED');
  assert.equal(d.secretReads,0);
  assert.equal(d.networkRequests,0);
  assert.equal(r.stdout.includes('ZZZZ'),false);
});
test('child denies NODE_OPTIONS instead of using ambient runtime injection',()=>{
  const env={...syntheticChildEnv(),NODE_OPTIONS:'--no-warnings'};
  const r=spawnSync(process.execPath,[worker,'--one-shot'],{
    input:'{}\n',encoding:'utf8',timeout:12000,env});
  assert.equal(r.status,2);
  assert.equal(r.stdout,'');
});
test('source hash pins exact child and qualified P2 baseline',()=>{
  const {createHash}=require('node:crypto');
  const sha=p=>createHash('sha256').update(fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n')).digest('hex');
  const p2=path.join(dir,'zenodo-credential-broker-offline.js');
  const s=fs.readFileSync(source,'utf8');
  assert.ok(s.includes(sha(worker)));
  assert.ok(s.includes(sha(p2)));
});
test('denials have a closed fixed schema with no caller-controlled strings',()=>{
  const r=createOfflineCredentialProcessBridge(grant()).attempt(req({requestId:'x\nSECRET'}));
  denied(r,'BLOCKED_INVALID_REQUEST');
  assert.deepEqual(Object.keys(r).sort(),[
    'schema','status','mode','reason','workerObserved','realSecretReads',
    'networkRequests','remoteEffects','authenticatedAccount','credentialValidity',
    'publicationAuthorityGranted','authorityGranted','externalVerification'].sort());
  assert.equal(JSON.stringify(r).includes('SECRET'),false);
});
function syntheticChildEnv(){
  const env={LANG:'C',PATH:''};
  if(process.platform==='win32'&&process.env.SystemRoot)env.SystemRoot=process.env.SystemRoot;
  return env;
}
