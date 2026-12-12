#!/usr/bin/env node
'use strict';
// BH-RPP R6B-P4: Linux Bwrap namespace qualification of ONE synthetic fixture.
// --probe executes a fixed sandboxed P3 worker. It has NO real secret broker,
// Secret Service/DBus client, HTTP transport, publish capability or token API.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const BWRAP='/usr/bin/bwrap';
const P3=path.join(__dirname,'zenodo-credential-worker-offline.js');
const P2=path.join(__dirname,'zenodo-credential-broker-offline.js');
const WORKER=path.join(__dirname,'zenodo-bwrap-physical-probe-worker.js');
const SHAS=Object.freeze({
  [P3]:'2048507c1fa4344965c9545ee598f2235dfe509e631b3c5bcd54c0457ec2ed69',
  [P2]:'47efb9f4c401d569e9ec001da8f971e2a6736139b65ba207fbc1e9b816a8f264',
  [WORKER]:'ab415478bccfc24d8cc13fa25efea5c8cb40f0e4198d10fe694c5115d8a4987b'
});
const NAMES=Object.freeze(['user','mnt','pid','net','ipc','uts']);
const CHILD_SCHEMA='bh.rpp.r6b.p4.sandbox-child-result.v1';
const SCHEMA='bh.rpp.r6b.p4.physical-probe-result.v1';
const REASONS=new Set([
  'BLOCKED_PHYSICAL_PREREQUISITES', 'BLOCKED_PHYSICAL_PROBE_FAILED',
  'BLOCKED_INVALID_PHYSICAL_RECEIPT', 'BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE',
  'BLOCKED_UNSUPPORTED_OPERATOR'
]);
function report(reason){
  if(!REASONS.has(reason))reason='BLOCKED_PHYSICAL_PROBE_FAILED';
  return Object.freeze({schema:SCHEMA,status:'BLOCKED',mode:'SYNTHETIC_ONLY',
    reason,origin:'https://sandbox.zenodo.org',
    isolation:reason==='BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE'
      ?'OBSERVED_SCOPED_BWRAP_NAMESPACE_WORKLOAD':'UNVERIFIED',
    osSandbox:reason==='BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE'
      ?'SCOPED_PHYSICAL_PROBE_ONLY':'NOT_QUALIFIED',
    realSecretReads:0,networkRequests:0,remoteEffects:0,
    credentialValidity:'UNVERIFIED',authenticatedAccount:false,
    publicationAuthorityGranted:false,globalGreen:false});
}
function isSafeFile(file,owner,executable=false){
  try{const s=fs.lstatSync(file);
    return s.isFile()&&!s.isSymbolicLink()&&s.uid===owner&&
      (s.mode&0o022)===0&&(!executable||(s.mode&0o111)!==0)&&
      fs.realpathSync(file)===file;
  }catch{return false;}
}
function pinned(file,sha){
  if(!isSafeFile(file,process.getuid())||fs.statSync(file).size>65536)return false;
  try{return createHash('sha256').update(fs.readFileSync(file)).digest('hex')===sha;}
  catch{return false;}
}
function namespaces(){
  const data={};
  for(const n of NAMES){
    const v=fs.readlinkSync('/proc/self/ns/'+n);
    if(!new RegExp('^'+n+'\\:\\[[0-9]{1,20}\\]$').test(v))throw Error('INVALID_NAMESPACE');
    data[n]=v;
  }
  return data;
}
function buildArgs(nodePath){
  return Object.freeze([
    '--unshare-user','--uid','0','--gid','0',
    '--unshare-pid','--unshare-ipc','--unshare-net','--unshare-uts',
    '--new-session','--die-with-parent','--cap-drop','ALL',
    '--clearenv','--unsetenv','PWD','--setenv','PATH','/usr/bin:/bin',
    '--setenv','HOME','/nonexistent','--setenv','LANG','C',
    '--setenv','LC_ALL','C',
    '--ro-bind','/usr','/usr',
    '--symlink','usr/lib','/lib',
    '--symlink','usr/lib64','/lib64',
    '--proc','/proc','--dev','/dev',
    '--dir','/sandbox',
    '--ro-bind',nodePath,'/sandbox/node',
    '--ro-bind',P3,'/sandbox/zenodo-credential-worker-offline.js',
    '--ro-bind',P2,'/sandbox/zenodo-credential-broker-offline.js',
    '--ro-bind',WORKER,'/sandbox/zenodo-bwrap-physical-probe-worker.js',
    '--chdir','/sandbox',
    '--','/usr/bin/env','--unset=PWD','/sandbox/node','/sandbox/zenodo-bwrap-physical-probe-worker.js','--one-shot-probe'
  ]);
}
function parseChild(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>768||!raw.endsWith('\n'))return false;
  let data;
  try{data=JSON.parse(raw.slice(0,-1));}catch{return false;}
  if(!data||typeof data!=='object'||Array.isArray(data)||
     Object.keys(data).sort().join(',')!==[
      'schema','status','reason','namespaceCount','homeAndBusAbsent','usrReadOnly',
      'capabilitiesZero','syntheticWorkerObserved','realSecretReads','networkRequests',
      'remoteEffects','authenticatedAccount','publicationAuthorityGranted'
     ].sort().join(',') || JSON.stringify(data)+'\n'!==raw)return false;
  return data.schema===CHILD_SCHEMA&&data.status==='BLOCKED'&&
    data.reason==='BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE'&&
    data.namespaceCount===6&&data.homeAndBusAbsent===true&&
    data.usrReadOnly===true&&data.capabilitiesZero===true&&
    data.syntheticWorkerObserved===true&&data.realSecretReads===0&&
    data.networkRequests===0&&data.remoteEffects===0&&
    data.authenticatedAccount===false&&data.publicationAuthorityGranted===false;
}
function plan(){return Object.freeze({schema:'bh.rpp.r6b.p4.plan.v1',status:'BLOCKED',
  mode:'SYNTHETIC_ONLY',platform:process.platform,
  sandbox:'LINUX_BWRAP_EXPLICIT_NAMESPACES_PROPOSED',
  physicalExecution:'NOT_EXECUTED',realSecretReads:0,networkRequests:0,
  canReadRealSecret:false,canAuthenticate:false,canNetwork:false,canPublish:false});}
function probe(){
  if(process.platform!=='linux'||typeof process.getuid!=='function'||process.getuid()===0)
    return report('BLOCKED_UNSUPPORTED_OPERATOR');
  const uid=process.getuid(),node=process.execPath;
  if(!isSafeFile('/usr/bin/env',0,true)||!isSafeFile(BWRAP,0,true)||!isSafeFile(node,uid,true)||
      Object.entries(SHAS).some(([file,sha])=>!pinned(file,sha)))
    return report('BLOCKED_PHYSICAL_PREREQUISITES');
  try{
    const input=JSON.stringify({schema:'bh.rpp.r6b.p4.parent-namespace-input.v1',
      namespaces:namespaces()})+'\n';
    if(Buffer.byteLength(input)>640)return report('BLOCKED_PHYSICAL_PREREQUISITES');
    const r=spawnSync(BWRAP,buildArgs(node),{
      cwd:'/',shell:false,windowsHide:true,input,encoding:'utf8',
      timeout:12000,maxBuffer:2048,stdio:['pipe','pipe','pipe'],
      env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C'}
    });
    if(!r||r.error||r.signal||r.status!==0)return report('BLOCKED_PHYSICAL_PROBE_FAILED');
    return parseChild(r.stdout)?report('BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE'):
      report('BLOCKED_INVALID_PHYSICAL_RECEIPT');
  }catch{return report('BLOCKED_PHYSICAL_PROBE_FAILED');}
}
function main(){
  if(process.argv.length!==3||!['--plan','--probe'].includes(process.argv[2])){
    process.stderr.write('BLOCKED: PLAN_OR_PHYSICAL_PROBE_ONLY\n');
    process.exitCode=2;return;
  }
  const result=process.argv[2]==='--plan'?plan():probe();
  process.stdout.write(JSON.stringify(result,null,2)+'\n');
  // BLOCKED is always safe; nonzero exit for physical unavailable means caller
  // must not misinterpret it as successful Linux confinement.
  if(process.argv[2]==='--probe'&&
     result.reason!=='BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE')process.exitCode=3;
}
if(require.main===module)main();
module.exports=Object.freeze({plan,probe,parseChild,buildArgs,namespaces,report});
