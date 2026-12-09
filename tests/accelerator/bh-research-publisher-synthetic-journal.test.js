'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {step}=require('../../tools/bh-research-publisher/synthetic-journal');
const b=Object.freeze({logicalKey:'a'.repeat(64),manifestSha256:'b'.repeat(64),environment:'sandbox',accountRef:'synthetic'});
const doi='10.99999/synthetic-journal';
const obs=(kind,draftId=null,reservedDoi=null,binding=b)=>({mode:'SYNTHETIC_ONLY',binding,kind,draftId,reservedDoi});
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rpp-journal-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return {root,journal:path.join(root,b.logicalKey+'.jsonl'),lock:path.join(root,b.logicalKey+'.lock')};
}
test('synthetic journal reopens file and reconciles same draft and DOI without another intent',t=>{
  const f=fixture(t);
  const start=step(f.root,b,obs('ABSENT'));
  assert.equal(start.localFileSync,'PASS');
  assert.equal(start.records,1);
  assert.equal(step(f.root,b,obs('ABSENT')).result.decision,'BLOCKED');
  assert.equal(step(f.root,b,obs('DRAFT','d1')).records,2);
  assert.equal(step(f.root,b,obs('DRAFT','d1')).records,3);
  assert.equal(step(f.root,b,obs('DRAFT','d1')).result.decision,'BLOCKED');
  assert.equal(step(f.root,b,obs('DRAFT','d1',doi)).records,4);
  const before=fs.readFileSync(f.journal);
  const last=step(f.root,b,obs('DRAFT','d1',doi));
  assert.equal(last.result.decision,'SAME_DOI_CONFIRMED_IN_MODEL');
  assert.equal(last.result.authorityGranted,false);
  assert.equal(last.result.remoteEffects,0);
  assert.equal(last.records,4);
  assert.deepEqual(fs.readFileSync(f.journal),before);
});
test('synthetic journal blocks competing or stale lock without altering history',t=>{
  const f=fixture(t);
  step(f.root,b,obs('ABSENT'));
  const before=fs.readFileSync(f.journal);
  fs.writeFileSync(f.lock,'synthetic stale lock');
  assert.throws(()=>step(f.root,b,obs('DRAFT','d1')),/JOURNAL_LOCKED/);
  assert.deepEqual(fs.readFileSync(f.journal),before);
  assert.equal(fs.readFileSync(f.lock,'utf8'),'synthetic stale lock');
});
test('synthetic journal refuses truncated history and retains recovery lock',t=>{
  const f=fixture(t);
  step(f.root,b,obs('ABSENT'));
  fs.truncateSync(f.journal,fs.statSync(f.journal).size-1);
  assert.throws(()=>step(f.root,b,obs('DRAFT','d1')),/JOURNAL_INCOMPLETE/);
  assert.equal(fs.existsSync(f.lock),true);
});
test('synthetic journal refuses changed digest and wrong source binding',t=>{
  const f=fixture(t);
  step(f.root,b,obs('ABSENT'));
  assert.throws(()=>step(f.root,{...b,manifestSha256:'c'.repeat(64)},obs('DRAFT','d1')),/JOURNAL_TRANSITION_MISMATCH/);
  assert.equal(fs.existsSync(f.lock),true);
  // Test fixture cleanup only; no automatic recovery in the implementation.
  fs.unlinkSync(f.lock);
  const entry=JSON.parse(fs.readFileSync(f.journal,'utf8'));
  entry.hash='0'.repeat(64);
  fs.writeFileSync(f.journal,JSON.stringify(entry)+'\n');
  assert.throws(()=>step(f.root,b,obs('DRAFT','d1')),/JOURNAL_HASH_MISMATCH/);
});
test('synthetic journal refuses additional hardlink and production binding',t=>{
  const f=fixture(t);
  step(f.root,b,obs('ABSENT'));
  fs.linkSync(f.journal,path.join(f.root,'alias'));
  assert.throws(()=>step(f.root,b,obs('DRAFT','d1')),/UNSAFE_JOURNAL/);
  assert.throws(()=>step(f.root,{...b,environment:'production'},obs('ABSENT')),/INVALID_SYNTHETIC_BINDING/);
});
