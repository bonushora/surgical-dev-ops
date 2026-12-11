'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createOfflineZenodoWireAdapter} = require('../../tools/bh-research-publisher/zenodo-wire-adapter');
const LIST = 'https://sandbox.zenodo.org/api/deposit/depositions';
const DETAIL = LIST + '/17';
const FILES = DETAIL + '/files';
const digest = 'a'.repeat(64);
const deposit = {id:17, owner:7, state:'unsubmitted', submitted:false};
const file = {id:'01234567-89ab-4cde-8123-456789abcdef',filename:'manuscript.md',filesize:30,
  checksum:'md5:'+'b'.repeat(32),links:{download:'https://zenodo.org/evil'}};
function grant(overrides={}) {let now=Date.now();return {mode:'SYNTHETIC_ONLY',origin:'https://sandbox.zenodo.org',accountId:7,manifestSha256:digest,allowedDepositIds:[17],operations:['LIST_DEPOSITIONS','READ_DEPOSITION','LIST_FILES'],validFrom:new Date(now-30000).toISOString(),expiresAt:new Date(now+30000).toISOString(),...overrides};}
function inp(url, value, changes={}) {return {method:'GET',url,body:Buffer.from(typeof value==='string'?value:JSON.stringify(value)),...changes};}
function good(r) {assert.equal(r.status,'ADAPTED_OFFLINE_FIXTURE');assert.equal(r.externalVerification,'NOT_EXECUTED');assert.equal(r.authorityGranted,false);assert.equal(r.remoteEffects,0);}
function deny(r,reason) {assert.equal(r.status,'BLOCKED');assert.equal(r.reason,reason);assert.equal(Object.hasOwn(r,'data'),false);}

test('list and detail project documented top-level array/object while stripping links',()=>{
  const a=createOfflineZenodoWireAdapter(grant());
  const ls=a.adapt(inp(LIST,[{...deposit,links:{publish:'https://zenodo.org/'}}]));
  const dt=a.adapt(inp(DETAIL,{...deposit,links:{publish:'https://zenodo.org/'}}));
  good(ls);good(dt);assert.deepEqual(ls.data,[deposit]);assert.deepEqual(dt.data,deposit);
  assert.ok(dt.detailProof);assert.equal(Object.hasOwn(dt.data,'links'),false);
});
test('legacy /files uses a top-level array, synthesized owner/id require detail proof',()=>{
  const a=createOfflineZenodoWireAdapter(grant());
  const unproven=a.adapt(inp(FILES,[file]));deny(unproven,'DETAIL_PROVENANCE_REQUIRED');
  const detail=a.adapt(inp(DETAIL,deposit));good(detail);
  const files=a.adapt(inp(FILES,[file],{detailProof:detail.detailProof}));good(files);
  assert.equal(files.data.owner,7);assert.equal(files.data.depositId,17);
  assert.equal(files.data.files[0].filesizeEncoding,'integer');
  assert.equal(Object.hasOwn(files.data.files[0],'links'),false);
  assert.equal(files.provenance,'SYNTHETIC_HOST_BINDING_NOT_OFFICIAL_READBACK');
});
test('decimal string filesize stays blocked pending evidence of that wire type',()=>{
  const a=createOfflineZenodoWireAdapter(grant());const d=a.adapt(inp(DETAIL,deposit));
  deny(a.adapt(inp(FILES,[{...file,filesize:'30'}],{detailProof:d.detailProof})),'AMBIGUOUS_FILESIZE');
});
test('reject non-GET and every unapproved host, query or path',()=>{
  const a=createOfflineZenodoWireAdapter(grant());
  for(const method of ['POST','PUT','PATCH','DELETE','HEAD','get'])deny(a.adapt(inp(DETAIL,deposit,{method})),'METHOD_NOT_ALLOWED');
  for(const url of [DETAIL.replace('sandbox.zenodo.org','zenodo.org'),DETAIL+'?access_token=x',DETAIL+'#x',DETAIL+'/actions/publish',DETAIL+'/files/upload',DETAIL.replace('https','http'),DETAIL.replace('sandbox.zenodo.org','sandbox.zenodo.org:443'),LIST+'/017',LIST+'/%31%37',DETAIL+'\n'])deny(a.adapt(inp(url,deposit)),'URL_NOT_ALLOWED');
});
test('grant authority and identity stay bound',()=>{
  const a=createOfflineZenodoWireAdapter(grant({operations:['READ_DEPOSITION']}));
  deny(a.adapt(inp(LIST,[deposit])),'OUTSIDE_GRANT_SCOPE');
  deny(a.adapt(inp(DETAIL,{...deposit,owner:8})),'DEPOSITION_IDENTITY_MISMATCH');
  deny(a.adapt(inp(DETAIL,{...deposit,id:18})),'DEPOSITION_IDENTITY_MISMATCH');
  assert.throws(()=>createOfflineZenodoWireAdapter(grant({origin:'https://zenodo.org'})),/INVALID_GRANT/);
  assert.throws(()=>createOfflineZenodoWireAdapter(grant({allowedDepositIds:[17,17]})),/INVALID_GRANT_SCOPE/);
  assert.throws(()=>createOfflineZenodoWireAdapter(grant({manifestSha256:digest+'\n'})),/INVALID_GRANT/);
});
test('reject contradictory submission state in list or detail',()=>{
  const a=createOfflineZenodoWireAdapter(grant());
  for(const d of [{...deposit,state:'done',submitted:false},{...deposit,state:'unsubmitted',submitted:true}]){
    deny(a.adapt(inp(DETAIL,d)),'AMBIGUOUS_DEPOSITION_STATE');
    deny(a.adapt(inp(LIST,[d])),'AMBIGUOUS_DEPOSITION_STATE');
  }
});
test('reject forged proof from a different adapter instance',()=>{
  const a=createOfflineZenodoWireAdapter(grant());
  const b=createOfflineZenodoWireAdapter(grant());
  const proof=b.adapt(inp(DETAIL,deposit)).detailProof;
  deny(a.adapt(inp(FILES,[file],{detailProof:proof})),'DETAIL_PROVENANCE_REQUIRED');
});
test('reject malformed and noncanonical wire identities and duplicate JSON keys',()=>{
  const a=createOfflineZenodoWireAdapter(grant());
  deny(a.adapt(inp(DETAIL,'{"id":17,"\\u0069d":17,"owner":7,"submitted":false,"state":"unsubmitted"}')),'DUPLICATE_JSON_KEY');
  deny(a.adapt(inp(DETAIL,'{"id":17.0000000000000001,"owner":7,"submitted":false,"state":"unsubmitted"}')),'AMBIGUOUS_INTEGER');
  deny(a.adapt(inp(DETAIL,'{"id":17e0,"owner":7,"submitted":false,"state":"unsubmitted"}')),'AMBIGUOUS_INTEGER');
  deny(a.adapt(inp(DETAIL,'{"bad":')),'INVALID_WIRE_JSON');
  deny(a.adapt(inp(DETAIL,Buffer.from([0xff]),{body:Buffer.from([0xff])})),'INVALID_WIRE_UTF8');
  deny(a.adapt(inp(DETAIL,deposit,{body:Buffer.alloc(65537)})),'INVALID_WIRE_BYTES');
});
test('reject malformed filesize, file IDs, checksums and repeated inventories',()=>{
  const a=createOfflineZenodoWireAdapter(grant());const proof=a.adapt(inp(DETAIL,deposit)).detailProof;
  for(const filesize of ['01','1e3','-1','9007199254740992',-1,1.5]){
    deny(a.adapt(inp(FILES,[{...file,filesize}],{detailProof:proof})),typeof filesize==='number'?'AMBIGUOUS_INTEGER':'AMBIGUOUS_FILESIZE');
  }
  for(const checksum of ['sha256:abc', undefined, [file.checksum], file.checksum+'\n']) {
    deny(a.adapt(inp(FILES,[{...file,checksum}],{detailProof:proof})),'INVALID_FILE');
  }
  for(const bad of [{...file,id:'not-a-uuid'},{...file,filename:'../secret'},{...file,filename:'manuscript.md\n'}])deny(a.adapt(inp(FILES,[bad],{detailProof:proof})),'INVALID_FILE');
  deny(a.adapt(inp(FILES,[file,file],{detailProof:proof})),'DUPLICATE_FILE');
});
test('reject fabricated fixture envelope as raw official /files array',()=>{
  const a=createOfflineZenodoWireAdapter(grant());const proof=a.adapt(inp(DETAIL,deposit)).detailProof;
  deny(a.adapt(inp(FILES,{owner:7,depositId:17,files:[file]},{detailProof:proof})),'INVALID_FILES_ARRAY');
});
test('reject unsafe grant objects without invoking accessors',()=>{
  const g=grant();let invoked=false;Object.defineProperty(g,'origin',{get(){invoked=true;return 'https://sandbox.zenodo.org';},enumerable:true});
  assert.throws(()=>createOfflineZenodoWireAdapter(g),/INVALID_GRANT/);assert.equal(invoked,false);
});
test('expire grants and reject tampered input scope despite valid wire data',()=>{
  const now=Date.now();const g=grant({validFrom:new Date(now-30000).toISOString(),expiresAt:new Date(now-10000).toISOString()});
  const a=createOfflineZenodoWireAdapter(g);deny(a.adapt(inp(DETAIL,deposit)),'GRANT_NOT_CURRENT');
});
