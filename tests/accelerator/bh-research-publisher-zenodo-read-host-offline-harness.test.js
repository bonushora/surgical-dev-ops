'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createOfflineSandboxCredentialFixture,
  createOfflineSandboxReadHost
} = require('../../tools/bh-research-publisher/zenodo-read-host-offline-harness');

const SHA = 'a'.repeat(64);
const HANDLE = 'r6a-fixture-' + 'b'.repeat(32);
const origin = 'https://sandbox.zenodo.org';
const FILE = 'd3e3d3e3-1234-4321-aaaa-000000000123';
const MD5 = 'md5:' + 'a'.repeat(32);
const now = () => Date.now();
const iso = n => new Date(n).toISOString();
const depo = (id=41) => ({id, owner:9, submitted:false, state:'unsubmitted'});
const file = () => ({id:FILE, filename:'paper.pdf',filesize:120,checksum:MD5});
const raw = x => JSON.stringify(x);
const baseRoutes = () => [
  {operation:'LIST_DEPOSITIONS',body:raw([depo()])},
  {operation:'READ_DEPOSITION',depositId:41,body:raw(depo())},
  {operation:'LIST_FILES',depositId:41,body:raw([file()])}
];
const grant = (changes={}) => ({
  schema:'bh.rpp.r6a.offline-grant.v1', mode:'OFFLINE_AUTHENTICATION_FIXTURE',
  origin,grantHandle:HANDLE,accountId:9,manifestSha256:SHA,
  validFrom:iso(now()-40000),expiresAt:iso(now()+200000),
  operations:['LIST_DEPOSITIONS','READ_DEPOSITION','LIST_FILES'],depositIds:[41],...changes
});
const host = (changes={}) => createOfflineSandboxCredentialFixture({
  accountId:9,manifestSha256:SHA,credentialAvailable:true,responses:baseRoutes(),...changes
});
const req = (op='LIST_DEPOSITIONS', changes={}) => ({
  operation:op,grantHandle:HANDLE,accountId:9,manifestSha256:SHA,
  requestId:'r-'+String(++sequence),
  ...(op==='LIST_DEPOSITIONS'?{}:{depositId:41}),...changes
});
let sequence=0;
const make = (grantChanges={},hostChanges={},options={}) =>
  createOfflineSandboxReadHost(grant(grantChanges),host(hostChanges),options);
async function blocked(r, code) {
  assert.equal(r.status,'BLOCKED');
  assert.equal(r.reason,code);
  assert.equal(r.externalVerification,'NOT_EXECUTED');
  assert.equal(r.authenticatedAccount,false);
  assert.equal(r.networkRequests,0);
  assert.equal(r.remoteEffects,0);
  assert.equal(r.publicationAuthorityGranted,false);
  assert.equal(JSON.stringify(r).includes('synthetic+'),false);
}

test('allowed list read is only observed in the offline fixture and never implies remote verification',async()=>{
  const r=await make().read(req());
  assert.equal(r.status,'OBSERVED_OFFLINE_FIXTURE');
  assert.equal(r.provenance,'OFFLINE_FIXTURE_ONLY');
  assert.equal(r.operation,'LIST_DEPOSITIONS');
  assert.equal(r.data.length,1);
  assert.deepEqual(r.data[0],depo());
  assert.match(r.responseSha256,/^[a-f0-9]{64}$/);
  assert.equal(r.externalVerification,'NOT_EXECUTED');
  assert.equal(r.authenticatedAccount,false);
  assert.equal(r.networkRequests,0);
  assert.equal(r.remoteEffects,0);
  assert.equal(r.publicationAuthorityGranted,false);
});

test('detail then files yields a bounded canonical projection with synthetic identity',async()=>{
  const h=make();
  const detail=await h.read(req('READ_DEPOSITION'));
  const files=await h.read(req('LIST_FILES'));
  assert.equal(detail.status,'OBSERVED_OFFLINE_FIXTURE');
  assert.equal(files.status,'OBSERVED_OFFLINE_FIXTURE');
  assert.equal(files.data.depositId,41);
  assert.equal(files.data.owner,9);
  assert.equal(files.data.files[0].checksum,MD5);
  assert.equal(files.data.files[0].filesizeEncoding,'integer');
});

test('files without a matching detail remain blocked',async()=>{
  await blocked(await make().read(req('LIST_FILES')),'WIRE_FORMAT_DENIED');
});

test('detail proof never transfers across separate mediator instances',async()=>{
  const h1=make(),h2=make();
  assert.equal((await h1.read(req('READ_DEPOSITION'))).status,'OBSERVED_OFFLINE_FIXTURE');
  await blocked(await h2.read(req('LIST_FILES')),'WIRE_FORMAT_DENIED');
});

test('replayed request identifier is rejected before touching the host',async()=>{
  const h=make(), q=req();
  assert.equal((await h.read(q)).status,'OBSERVED_OFFLINE_FIXTURE');
  await blocked(await h.read(q),'REQUEST_REPLAY_DENIED');
});

test('request grants are bound to account, digest and handle',async()=>{
  const h=make();
  for(const fields of [{accountId:10},{manifestSha256:'b'.repeat(64)},
    {grantHandle:'r6a-fixture-'+'c'.repeat(32)}]){
    await blocked(await h.read(req('LIST_DEPOSITIONS',fields)),'GRANT_BINDING_MISMATCH');
  }
});

test('HTTP methods, URLs, headers, secrets and callbacks are never request fields',async()=>{
  const h=make();
  for(const bad of [{method:'GET'},{method:'POST'},{url:origin},{headers:{}},
    {token:'test'},{fetch:()=>{}},{body:{}},{credential:'foo'}]){
    await blocked(await h.read(req('LIST_DEPOSITIONS',bad)),'INVALID_REQUEST');
  }
});

test('remote effects such as write, publish, DOI reserve and nonlisted operations are rejected',async()=>{
  const h=make();
  for(const op of ['POST','PUT','PATCH','DELETE','CREATE_DEPOSITION','RESERVE_DOI','PUBLISH',
    'READ_FILE','GET https://sandbox.zenodo.org']){
    await blocked(await h.read(req('LIST_DEPOSITIONS',{operation:op})),'METHOD_OR_OPERATION_DENIED');
  }
});

test('an operation recognized but absent from the scope is rejected',async()=>{
  const h=make({operations:['LIST_DEPOSITIONS']});
  await blocked(await h.read(req('READ_DEPOSITION')),'OUTSIDE_GRANT_SCOPE');
});

test('unapproved IDs cannot be observed even when the route exists',async()=>{
  const h=make();
  await blocked(await h.read(req('READ_DEPOSITION',{depositId:42})),'OUTSIDE_GRANT_SCOPE');
});

test('a list request cannot carry a deposition ID',async()=>{
  await blocked(await make().read(req('LIST_DEPOSITIONS',{depositId:41})),'INVALID_REQUEST');
});

test('missing deposit ID is rejected before any dispatch',async()=>{
  const q=req('LIST_FILES');delete q.depositId;
  await blocked(await make().read(q),'OUTSIDE_GRANT_SCOPE');
});

test('fixture credentials missing cannot be bypassed',async()=>{
  await blocked(await make({}, {credentialAvailable:false}).read(req()),'CREDENTIAL_UNAVAILABLE');
});

test('fixture account or manifest binding mismatch fails closed',async()=>{
  await blocked(await make({}, {accountId:11}).read(req()),'CREDENTIAL_BINDING_MISMATCH');
  await blocked(await make({}, {manifestSha256:'c'.repeat(64)}).read(req()),'CREDENTIAL_BINDING_MISMATCH');
});

test('response bytes are bounded during chunk iteration',async()=>{
  const h=make({}, {responses:[{operation:'LIST_DEPOSITIONS',body:'x'.repeat(65537),chunkSize:1024}]});
  await blocked(await h.read(req()),'RESPONSE_TOO_LARGE');
});

test('a multi-chunk response is reconstructed with exact SHA-256',async()=>{
  const h=make({}, {responses:[{operation:'LIST_DEPOSITIONS',body:raw([depo()]),chunkSize:1}]});
  const r=await h.read(req());
  assert.equal(r.status,'OBSERVED_OFFLINE_FIXTURE');
  assert.equal(r.data.length,1);
});

test('malformed and ambiguous wire data remain blocked',async()=>{
  for(const body of ['not-json','[{"id":41,"id":41,"owner":9,"submitted":false,"state":"unsubmitted"}]',
    '{"files":[]}']){
    const h=make({}, {responses:[{operation:'LIST_DEPOSITIONS',body}]});
    await blocked(await h.read(req()),'WIRE_FORMAT_DENIED');
  }
});

test('string filesize and bare MD5 never silently qualify as real GET files',async()=>{
  for(const mutation of [{filesize:'120'},{checksum:'a'.repeat(32)}]){
    const h=make({}, {responses:baseRoutes().map(x=>x.operation==='LIST_FILES'?
      {...x,body:raw([{...file(),...mutation}])}:x)});
    assert.equal((await h.read(req('READ_DEPOSITION'))).status,'OBSERVED_OFFLINE_FIXTURE');
    await blocked(await h.read(req('LIST_FILES')),'WIRE_FORMAT_DENIED');
  }
});

test('redirect, changed destination and location header fail before adaptation',async()=>{
  for(const bad of [{redirected:true},{finalUrl:'https://zenodo.org/api/deposit/depositions'},
    {location:'https://evil.invalid'}]){
    const h=make({}, {responses:[{operation:'LIST_DEPOSITIONS',body:raw([depo()]),...bad}]});
    await blocked(await h.read(req()),'UNEXPECTED_RESPONSE');
  }
});

test('401, 403, 429 and server faults do not look like a successful observation',async()=>{
  for(const status of [401,403,429,500]){
    const h=make({}, {responses:[{operation:'LIST_DEPOSITIONS',body:raw([depo()]),status}]});
    await blocked(await h.read(req()),'UNEXPECTED_RESPONSE');
  }
});

test('non JSON content-types fail closed',async()=>{
  const h=make({}, {responses:[{operation:'LIST_DEPOSITIONS',body:raw([depo()]),contentType:'text/plain'}]});
  await blocked(await h.read(req()),'UNEXPECTED_RESPONSE');
});

test('fixture-reflected secret is discarded without echo',async()=>{
  const h=make({}, {responses:[{operation:'LIST_DEPOSITIONS',body:raw([depo()]),reflectToken:true}]});
  const r=await h.read(req());
  await blocked(r,'SECRET_REFLECTED');
  assert.equal(Object.keys(r).includes('data'),false);
});

test('fixture internal error does not expose raw diagnostics or secrets',async()=>{
  const h=make({}, {responses:[{operation:'LIST_DEPOSITIONS',body:raw([depo()]),abortAfterChunks:0}]});
  await blocked(await h.read(req()),'HOST_BOUNDARY_FAILURE');
});

test('slow chunk transfer aborts on deadline with no retries',async()=>{
  const fx=host({responses:[{operation:'LIST_DEPOSITIONS',body:raw([depo()]),chunkSize:1,delayMs:20}]});
  const h=createOfflineSandboxReadHost(grant(),fx,{timeoutMs:30});
  await blocked(await h.read(req()),'TIMEOUT');
  assert.equal(fx.inspect().calls,1);
});

test('not-yet-active grant is rejected without fixture calls',async()=>{
  const fx=host();
  const h=createOfflineSandboxReadHost(grant({validFrom:iso(now()+15000),expiresAt:iso(now()+40000)}),fx);
  await blocked(await h.read(req()),'GRANT_NOT_CURRENT');
  assert.equal(fx.inspect().calls,0);
});

test('expired grant is rejected without fixture calls',async()=>{
  const fx=host();
  const h=createOfflineSandboxReadHost(grant({validFrom:iso(now()-10000),expiresAt:iso(now()-2000)}),fx);
  await blocked(await h.read(req()),'GRANT_NOT_CURRENT');
  assert.equal(fx.inspect().calls,0);
});

test('production origin and every non-fixture mode are rejected during construction',()=>{
  for(const change of [{origin:'https://zenodo.org'},{mode:'AUTHENTICATED_SANDBOX_READ'},
    {mode:'PRODUCTION'},{grantHandle:'r5-offline-'+'b'.repeat(32)}]){
    assert.throws(()=>make(change),/INVALID_GRANT/);
  }
});

test('grant lifetime may not exceed one hour',()=>{
  assert.throws(()=>make({validFrom:iso(now()-2000),expiresAt:iso(now()+7200000)}),/INVALID_TIME/);
});

test('noncanonical grant time and malformed digest are rejected',()=>{
  assert.throws(()=>make({validFrom:'tomorrow'}),/INVALID_TIME/);
  assert.throws(()=>make({manifestSha256:'A'.repeat(64)}),/INVALID_GRANT/);
});

test('duplicate, sparse, invalid and oversized grant scopes are rejected',()=>{
  for(const operations of [['LIST_FILES','LIST_FILES'],['POST'],new Array(1),
    ['LIST_DEPOSITIONS','READ_DEPOSITION','LIST_FILES','LIST_FILES']]){
    assert.throws(()=>make({operations}),/INVALID_SCOPE/);
  }
  for(const ids of [[41,41],[0],[1.2],new Array(1)]){
    assert.throws(()=>make({depositIds:ids}),/INVALID_SCOPE/);
  }
});

test('unknown fixture handles cannot be used as authenticated hosts',()=>{
  assert.throws(()=>createOfflineSandboxReadHost(grant(),Object.freeze({})),/UNTRUSTED_HOST_FIXTURE/);
});

test('grant and request getters cannot run',async()=>{
  let calls=0;
  const g=grant();Object.defineProperty(g,'accountId',{enumerable:true,get(){calls++;return 9;}});
  assert.throws(()=>createOfflineSandboxReadHost(g,host()),/INVALID_GRANT/);
  const q=req();Object.defineProperty(q,'requestId',{enumerable:true,get(){calls++;return 'x';}});
  await blocked(await make().read(q),'INVALID_REQUEST');
  assert.equal(calls,0);
});

test('caller mutation of grant arrays cannot expand authority',async()=>{
  const g=grant({operations:['LIST_DEPOSITIONS'],depositIds:[]});
  const h=createOfflineSandboxReadHost(g,host());
  g.operations.push('READ_DEPOSITION');g.depositIds.push(41);g.manifestSha256='b'.repeat(64);
  await blocked(await h.read(req('READ_DEPOSITION')),'OUTSIDE_GRANT_SCOPE');
});

test('request ids are bounded and canonical',async()=>{
  const h=make();
  for(const x of ['','!'.repeat(8),'a'.repeat(70),12]){
    await blocked(await h.read(req('LIST_DEPOSITIONS',{requestId:x})),'INVALID_REQUEST');
  }
});

test('simultaneous calls have independent receipts without claiming real authority',async()=>{
  const h=make();
  const all=await Promise.all([h.read(req()),h.read(req()),h.read(req())]);
  assert.equal(all.filter(x=>x.status==='OBSERVED_OFFLINE_FIXTURE').length,3);
  assert(all.every(x=>x.remoteEffects===0 && x.externalVerification==='NOT_EXECUTED'));
});

test('fixture validation rejects duplicate response routes and injected transport',()=>{
  assert.throws(()=>host({responses:[baseRoutes()[0],baseRoutes()[0]]}),/INVALID_HOST_FIXTURE/);
  assert.throws(()=>createOfflineSandboxCredentialFixture({accountId:9,manifestSha256:SHA,
    credentialAvailable:true,responses:[],dispatch:()=>{}}),/INVALID_HOST_FIXTURE/);
});

test('strict offline interfaces expose no production HTTP or token API',()=>{
  const h=make();
  assert.deepEqual(Object.keys(h),['read']);
  assert.equal(typeof h.fetch,'undefined');
  assert.equal(typeof h.authorize,'undefined');
  assert.equal(typeof h.publish,'undefined');
  assert.equal(typeof h.token,'undefined');
});

test('no more than four requests may be in flight under the offline admission gate',async()=>{
  const fx=host({responses:[{operation:'LIST_DEPOSITIONS',body:raw([depo()]),delayMs:35,chunkSize:500}]});
  const h=createOfflineSandboxReadHost(grant(),fx,{timeoutMs:500});
  const jobs=Array.from({length:5},()=>h.read(req()));
  const result=await Promise.all(jobs);
  assert.equal(result.filter(x=>x.status==='OBSERVED_OFFLINE_FIXTURE').length,4);
  assert.equal(result.filter(x=>x.reason==='CONCURRENCY_LIMIT').length,1);
  assert.equal(fx.inspect().calls,4);
  assert.equal(fx.inspect().active,0);
});

test('no streams remain active after denied HTTP envelope or oversized body',async()=>{
  const fx=host({responses:[{operation:'LIST_DEPOSITIONS',body:raw([depo()]),status:401}]});
  const h=createOfflineSandboxReadHost(grant(),fx);
  await blocked(await h.read(req()),'UNEXPECTED_RESPONSE');
  assert.equal(fx.inspect().active,0);
  const fx2=host({responses:[{operation:'LIST_DEPOSITIONS',body:'a'.repeat(65540),chunkSize:4096}]});
  const h2=createOfflineSandboxReadHost(grant(),fx2);
  await blocked(await h2.read(req()),'RESPONSE_TOO_LARGE');
  assert.equal(fx2.inspect().active,0);
});
