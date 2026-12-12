'use strict';
const test=require('node:test');
const a=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const entry='tools/bh-research-publisher/profile-bound-read-lab.js';
const root=path.resolve(__dirname,'../..');
const {session}=require(path.join(root,entry));
test('profile precedes one synthetic read, replay denied',async()=>{
  const s=session(),r=await s.read(s.request);
  a.equal(r.profile,'VERIFIED');a.equal(r.components,8);a.equal(r.authority,false);
  a.equal(r.decision,'OBSERVED_OFFLINE_FIXTURE');a.equal(r.globalGreen,false);
  a.equal(await s.read(s.request),'REPLAY_DENIED');
});
test('different session, copied request and changed operation are refused',async()=>{
  for(const q of [session().request,{...session().request},{...session().request,operation:'LIST_FILES'}]){
    const s=session();a.equal(await s.read(q),'BOUND_REQUEST_REQUIRED');
  }
});
test('a missing profile document stops the lab in a disposable tree',t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bh-profile-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const mp='protocols/v2.4/BH-CONTAINMENT-MANIFEST.json';
  const files=[entry,mp,'package.json','accelerator/core/containment-profile-loader.js',
    'tools/bh-research-publisher/zenodo-wire-adapter.js','tools/bh-research-publisher/zenodo-read-host-offline-harness.js',
    ...Object.keys(JSON.parse(fs.readFileSync(path.join(root,mp),'utf8')).components)];
  for(const f of files){
    fs.mkdirSync(path.dirname(path.join(tmp,f)),{recursive:true});fs.copyFileSync(path.join(root,f),path.join(tmp,f));
  }
  const run=()=>spawnSync(process.execPath,[path.join(tmp,entry),'--synthetic-only'],{timeout:10000,encoding:'utf8'});
  a.equal(run().status,0);
  fs.unlinkSync(path.join(tmp,'protocols/v2.4/BH-SEP.md'));
  const r=run();a.equal(r.status,3);a.equal(r.stdout,'');a.match(r.stderr,/BLOCKED_PROFILE_OR_FIXTURE/);
});
