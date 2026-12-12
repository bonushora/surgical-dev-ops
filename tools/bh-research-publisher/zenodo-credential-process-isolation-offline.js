#!/usr/bin/env node
'use strict';
// BH-RPP R6B-P3. One-shot synthetic subprocess boundary, NEVER a real token broker.
// The child has the synthetic key; the parent sees only fixed BLOCKED receipts.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');

const ORIGIN='https://sandbox.zenodo.org';
const COLLECTION='BH-RPP';
const ITEM='BH-RPP-SANDBOX-v1.1';
const CHILD=path.join(__dirname,'zenodo-credential-worker-offline.js');
const BASE=path.join(__dirname,'zenodo-credential-broker-offline.js');
const CHILD_SHA='2048507c1fa4344965c9545ee598f2235dfe509e631b3c5bcd54c0457ec2ed69';
const BASE_SHA='47efb9f4c401d569e9ec001da8f971e2a6736139b65ba207fbc1e9b816a8f264';
const OPS=['LIST_DEPOSITIONS','READ_DEPOSITION','LIST_FILES'];
const PROTOCOL='bh.rpp.r6b.p3.worker-request.v1';
const REPLY='bh.rpp.r6b.p3.worker-result.v1';
const STATUS_SCHEMA='bh.rpp.r6b.p3.isolation-result.v1';

function own(value,keys,optional=[]) {
  if (value===null || typeof value!=='object' || Array.isArray(value)) return null;
  const proto=Object.getPrototypeOf(value);
  if (proto!==Object.prototype && proto!==null) return null;
  const ds=Object.getOwnPropertyDescriptors(value);
  const found=Reflect.ownKeys(ds);
  if (keys.some(k=>!Object.hasOwn(ds,k)) || found.some(k=>
    typeof k!=='string' || ![...keys,...optional].includes(k) ||
    !ds[k].enumerable || !Object.hasOwn(ds[k],'value'))) return null;
  return Object.fromEntries(found.map(k=>[k,ds[k].value]));
}
function dense(value,max){
  if (!Array.isArray(value) || value.length>max ||
      Reflect.ownKeys(value).length!==value.length+1) return null;
  const arr=[];
  for(let i=0;i<value.length;i++){
    const d=Object.getOwnPropertyDescriptor(value,String(i));
    if(!d || !Object.hasOwn(d,'value'))return null;
    arr.push(d.value);
  }
  return arr;
}
const id=x=>Number.isSafeInteger(x)&&x>0&&x<10**15;
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function canonicalTime(x){
  if(typeof x!=='string'|| !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x)) return null;
  const t=Date.parse(x);
  return Number.isFinite(t)&&new Date(t).toISOString()===x?t:null;
}
function grantSnapshot(raw){
  const f=own(raw,['mode','origin','collection','itemLabel','accountId','manifestSha256',
    'validFrom','expiresAt','operations','depositIds']);
  if(!f || f.mode!=='SYNTHETIC_ONLY'||f.origin!==ORIGIN||f.collection!==COLLECTION||
    f.itemLabel!==ITEM||!id(f.accountId)||!digest(f.manifestSha256))throw Error('INVALID_OFFLINE_GRANT');
  const from=canonicalTime(f.validFrom),until=canonicalTime(f.expiresAt);
  if(from===null||until===null||from>=until||until-from>3600000)throw Error('INVALID_OFFLINE_GRANT');
  const operations=dense(f.operations,3),depositIds=dense(f.depositIds,32);
  if(!operations||!depositIds||!operations.length||
    operations.some(v=>!OPS.includes(v))||new Set(operations).size!==operations.length||
    depositIds.some(v=>!id(v))||new Set(depositIds).size!==depositIds.length||
    (!depositIds.length&&operations.some(v=>v!=='LIST_DEPOSITIONS')))
    throw Error('INVALID_OFFLINE_GRANT');
  return Object.freeze({mode:'SYNTHETIC_ONLY',origin:ORIGIN,collection:COLLECTION,itemLabel:ITEM,
    accountId:f.accountId,manifestSha256:f.manifestSha256,validFrom:f.validFrom,expiresAt:f.expiresAt,
    operations:Object.freeze(operations),depositIds:Object.freeze(depositIds)});
}
function requestSnapshot(raw) {
  const q=own(raw,['operation','accountId','manifestSha256','requestId'],['depositId']);
  if(!q || !OPS.includes(q.operation)||!id(q.accountId)||!digest(q.manifestSha256)||
     typeof q.requestId!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(q.requestId)||
     (q.operation==='LIST_DEPOSITIONS' ? Object.hasOwn(q,'depositId') : !id(q.depositId)))
    return null;
  return q;
}
function report(reason,observed=false){
  return Object.freeze({schema:STATUS_SCHEMA,status:'BLOCKED',mode:'SYNTHETIC_ONLY',
    reason,workerObserved:observed,realSecretReads:0,networkRequests:0,remoteEffects:0,
    authenticatedAccount:false,credentialValidity:'UNVERIFIED',
    publicationAuthorityGranted:false,authorityGranted:false,
    externalVerification:'NOT_EXECUTED'});
}
function pinned(file,sha){
  try{
    const s=fs.lstatSync(file);
    if(!s.isFile()||s.isSymbolicLink()||fs.realpathSync(file)!==file||s.size>32*1024) return false;
    const data=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
    return createHash('sha256').update(data,'utf8').digest('hex')===sha;
  }catch{return false;}
}
function parseWorker(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>512||!raw.endsWith('\n')) return null;
  let o;
  try{o=JSON.parse(raw.slice(0,-1));}catch{return null;}
  if(!own(o,['schema','status','reason','syntheticSecretUses','secretReads','networkRequests','remoteEffects'])||
     JSON.stringify(o)+'\n'!==raw || o.schema!==REPLY || o.status!=='BLOCKED'||
     o.secretReads!==0||o.networkRequests!==0||o.remoteEffects!==0 ||
     !['BLOCKED_SYNTHETIC_CHILD_ONLY','BLOCKED_OFFLINE_BROKER_DENIAL'].includes(o.reason)||
     o.syntheticSecretUses!==(o.reason==='BLOCKED_SYNTHETIC_CHILD_ONLY'?1:0))return null;
  return o.reason;
}
function childEnvironment(){
  const e={LANG:'C',LC_ALL:'C',PATH:process.platform==='win32'?'':'/usr/bin:/bin'};
  if(process.platform==='win32'){
    // Windows Node startup needs SystemRoot. No token, DBus, GH or ambient
    // application environment variable is forwarded.
    const root=process.env.SystemRoot;
    if(typeof root==='string' && /^[a-zA-Z]:\\[^\u0000\r\n]{1,200}$/.test(root)) e.SystemRoot=root;
  }
  return e;
}
function createOfflineCredentialProcessBridge(raw){
  const grant=grantSnapshot(raw),seen=new Set();
  const ops=new Set(grant.operations),ids=new Set(grant.depositIds);
  let closed=false;
  return Object.freeze({
    describe(){return Object.freeze({schema:'bh.rpp.r6b.p3.process-isolation-capability.v1',
      mode:'SYNTHETIC_ONLY',status:'BLOCKED',selector:`${COLLECTION}/${ITEM}`,
      isolation:'ONE_SHOT_CHILD_PROCESS_NOT_OS_SANDBOX',
      childUsesSyntheticCredential:true,canReadRealSecret:false,
      canAuthenticate:false,canNetwork:false,canPublish:false});},
    attempt(rawRequest){
      const q=requestSnapshot(rawRequest);
      if(!q)return report('BLOCKED_INVALID_REQUEST');
      if(closed)return report('BLOCKED_BRIDGE_CLOSED');
      if(seen.has(q.requestId))return report('BLOCKED_REPLAY');
      if(seen.size>=8)return report('BLOCKED_REQUEST_BUDGET');
      seen.add(q.requestId);
      const now=Date.now();
      if(now<Date.parse(grant.validFrom)||now>=Date.parse(grant.expiresAt))return report('BLOCKED_GRANT_NOT_CURRENT');
      if(q.accountId!==grant.accountId||q.manifestSha256!==grant.manifestSha256)
        return report('BLOCKED_BINDING_MISMATCH');
      if(!ops.has(q.operation)||(q.depositId!==undefined&&!ids.has(q.depositId)))
        return report('BLOCKED_OUTSIDE_SCOPE');
      if(!pinned(CHILD,CHILD_SHA)||!pinned(BASE,BASE_SHA))return report('BLOCKED_CODE_INTEGRITY');
      const grantWire={...grant,operations:[...grant.operations],depositIds:[...grant.depositIds]};
      const requestWire={operation:q.operation,accountId:q.accountId,manifestSha256:q.manifestSha256,
        requestId:q.requestId,...(q.depositId===undefined?{}:{depositId:q.depositId})};
      const input=JSON.stringify({schema:PROTOCOL,grant:grantWire,request:requestWire})+'\n';
      if(Buffer.byteLength(input,'utf8')>4096)return report('BLOCKED_ENVELOPE_SIZE');
      let child;
      try{
        child=spawnSync(process.execPath,[CHILD,'--one-shot'],{
          input,encoding:'utf8',cwd:__dirname,env:childEnvironment(),
          shell:false,windowsHide:true,timeout:15000,maxBuffer:1024,
          stdio:['pipe','pipe','pipe']});
      }catch{return report('BLOCKED_CHILD_FAILURE');}
      if(!child||child.error||child.signal||child.status!==0)
        return report('BLOCKED_CHILD_FAILURE');
      const why=parseWorker(child.stdout);
      return why==='BLOCKED_SYNTHETIC_CHILD_ONLY'
        ? report('BLOCKED_SYNTHETIC_PROCESS_ONLY',true)
        : report('BLOCKED_CHILD_DENIED');
    },
    close(){closed=true;return report('BLOCKED_BRIDGE_CLOSED');}
  });
}
function plan(){return Object.freeze({schema:'bh.rpp.r6b.p3.plan.v1',mode:'SYNTHETIC_ONLY',status:'BLOCKED',
  platform:process.platform,transport:'FIXED_LOCAL_SUBPROCESS_FIXTURE',
  osSandbox:'NOT_IMPLEMENTED',secretServiceAccess:'NOT_IMPLEMENTED',
  realSecretReads:0,networkRequests:0,publicationAuthorityGranted:false,
  canReadRealSecret:false,canNetwork:false,canPublish:false});}
function main(){
  if(process.argv.length!==3||process.argv[2]!=='--plan'){
    process.stderr.write('BLOCKED: PLAN_ONLY_NO_CREDENTIAL_ACCESS\n');
    process.exitCode=2;return;
  }
  process.stdout.write(JSON.stringify(plan(),null,2)+'\n');
}
if(require.main===module)main();
module.exports=Object.freeze({createOfflineCredentialProcessBridge,parseWorker,plan});
