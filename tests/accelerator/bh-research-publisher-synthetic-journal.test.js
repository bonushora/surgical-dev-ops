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
  const base=path.join(root,b.logicalKey);
  return {root,journal:base+'.jsonl',witness:base+'.witness',lock:base+'.lock'};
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
  const witnessBefore=fs.readFileSync(f.witness);
  const last=step(f.root,b,obs('DRAFT','d1',doi));
  assert.equal(last.result.decision,'SAME_DOI_CONFIRMED_IN_MODEL');
  assert.equal(last.result.authorityGranted,false);
  assert.equal(last.result.remoteEffects,0);
  assert.equal(last.records,4);
  assert.deepEqual(fs.readFileSync(f.journal),before);
  assert.deepEqual(fs.readFileSync(f.witness),witnessBefore);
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
test('C3-F01 refuses loss of complete final journal records',t=>{
  const f=fixture(t);
  step(f.root,b,obs('ABSENT'));
  step(f.root,b,obs('DRAFT','d1'));
  const prefix=fs.readFileSync(f.journal);
  step(f.root,b,obs('DRAFT','d1'));
  step(f.root,b,obs('DRAFT','d1',doi));
  fs.truncateSync(f.journal,prefix.length);
  assert.throws(()=>step(f.root,b,obs('DRAFT','d1')),/JOURNAL_WITNESS_MISMATCH/);
  assert.equal(fs.existsSync(f.lock),true);
  assert.deepEqual(fs.readFileSync(f.journal),prefix);
});
test('C3-F01 refuses a missing journal when its witness survives',t=>{
  const f=fixture(t);
  step(f.root,b,obs('ABSENT'));
  fs.unlinkSync(f.journal);
  assert.throws(()=>step(f.root,b,obs('ABSENT')),/JOURNAL_WITNESS_MISMATCH/);
  assert.equal(fs.existsSync(f.lock),true);
  assert.equal(fs.existsSync(f.journal),false);
});
test('C3-F01 refuses existing journal history without a witness',t=>{
  const f=fixture(t);
  step(f.root,b,obs('ABSENT'));
  const before=fs.readFileSync(f.journal);
  fs.rmSync(f.witness,{force:true});
  assert.throws(()=>step(f.root,b,obs('DRAFT','d1')),/JOURNAL_WITNESS_MISMATCH/);
  assert.equal(fs.existsSync(f.lock),true);
  assert.deepEqual(fs.readFileSync(f.journal),before);
  assert.equal(fs.existsSync(f.witness),false);
});
test('C3-F01 refuses an incomplete witness for a complete journal',t=>{
  const f=fixture(t);
  step(f.root,b,obs('ABSENT'));
  const before=fs.readFileSync(f.journal);
  fs.truncateSync(f.witness,fs.statSync(f.witness).size-1);
  assert.throws(()=>step(f.root,b,obs('ABSENT')),/JOURNAL_WITNESS_MISMATCH/);
  assert.equal(fs.existsSync(f.lock),true);
  assert.deepEqual(fs.readFileSync(f.journal),before);
});
test('C3-F02 refuses POSIX roots accessible to group or others',{
  skip:process.platform==='win32' && 'POSIX permission bits are unavailable on Windows'
},t=>{
  const f=fixture(t);
  for(const mode of [0o750,0o707]){
    fs.chmodSync(f.root,mode);
    assert.equal(fs.statSync(f.root).mode & 0o777,mode);
    assert.throws(()=>step(f.root,b,obs('ABSENT')),/UNSAFE_JOURNAL_ROOT/);
    assert.deepEqual(fs.readdirSync(f.root),[]);
  }
  fs.chmodSync(f.root,0o700);
  assert.equal(step(f.root,b,obs('ABSENT')).records,1);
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
