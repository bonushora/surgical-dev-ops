'use strict';

// Local synthetic journal only. The caller supplies a trusted, private directory.
// This is not a hostile-host filesystem boundary, a production authorization
// store, or a power-loss durability certificate. A stale lock requires review.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {initial,assess} = require('./reservation-model');
const LIMIT = 256 * 1024;
const MAX_RECORDS = 32;
const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
function fail(code) { throw new Error(code); }
function same(a,b) { return JSON.stringify(a) === JSON.stringify(b); }
function canonicalRoot(root) {
  const absolute = path.resolve(root);
  const physical = fs.realpathSync.native(absolute);
  if (!fs.lstatSync(physical).isDirectory() || fs.lstatSync(absolute).isSymbolicLink()) fail('UNSAFE_JOURNAL_ROOT');
  return physical;
}
function names(root,binding) {
  initial(binding);
  const physical = canonicalRoot(root);
  return {journal:path.join(physical,binding.logicalKey+'.jsonl'),lock:path.join(physical,binding.logicalKey+'.lock')};
}
function readExisting(filename) {
  let before;
  try { before=fs.lstatSync(filename,{bigint:true}); }
  catch (e) { if(e.code==='ENOENT')return null; throw e; }
  if (!before.isFile() || before.isSymbolicLink() || before.nlink!==1n ||
      before.size>BigInt(LIMIT) || fs.realpathSync.native(filename)!==filename) fail('UNSAFE_JOURNAL');
  const fd=fs.openSync(filename,fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened=fs.fstatSync(fd,{bigint:true});
    if(opened.dev!==before.dev || opened.ino!==before.ino || opened.size!==before.size ||
       opened.nlink!==1n || !opened.isFile()) fail('JOURNAL_IDENTITY_CHANGED');
    const bytes=fs.readFileSync(fd);
    const after=fs.fstatSync(fd,{bigint:true});
    if(bytes.length!==Number(opened.size) || after.size!==opened.size ||
       after.mtimeNs!==opened.mtimeNs || after.ctimeNs!==opened.ctimeNs) fail('JOURNAL_CHANGED');
    return {bytes,stat:opened};
  } finally { fs.closeSync(fd); }
}
function replay(bytes,binding) {
  let current=initial(binding), prev=null, records=0;
  if(bytes===null)return {current,prev,records};
  const raw=bytes.toString('utf8');
  if(!Buffer.from(raw).equals(bytes)||!raw.endsWith('\n')||!raw.length)fail('JOURNAL_INCOMPLETE');
  const lines=raw.slice(0,-1).split('\n');
  if(lines.length>MAX_RECORDS)fail('JOURNAL_LIMIT');
  for(const line of lines) {
    let entry;
    try {entry=JSON.parse(line);}catch{fail('JOURNAL_INVALID_JSON');}
    if(!entry || typeof entry!=='object' || Array.isArray(entry) ||
       Object.keys(entry).sort().join(',')!=='hash,observation,previous,sequence,state' ||
       entry.sequence!==records+1 || entry.previous!==prev)fail('JOURNAL_CHAIN_MISMATCH');
    const decision=assess(current,entry.observation);
    if(!decision.decision.startsWith('PROPOSE_') ||
       !same(decision.proposedState,entry.state))fail('JOURNAL_TRANSITION_MISMATCH');
    const body={sequence:entry.sequence,previous:entry.previous,observation:entry.observation,state:entry.state};
    if(digest(body)!==entry.hash)fail('JOURNAL_HASH_MISMATCH');
    current=decision.proposedState;prev=entry.hash;records++;
  }
  return {current,prev,records};
}
function step(root,binding,observation) {
  const {journal,lock}=names(root,binding);
  let lockfd;
  try {lockfd=fs.openSync(lock,'wx',0o600);}
  catch(e){if(e.code==='EEXIST')fail('JOURNAL_LOCKED');throw e;}
  let safeToUnlock=false;
  try {
    const existing=readExisting(journal);
    const prior=replay(existing?.bytes ?? null,binding);
    const result=assess(prior.current,observation);
    if(!result.decision.startsWith('PROPOSE_')){
      safeToUnlock=true;
      return Object.freeze({result,records:prior.records,localFileSync:'NOT_REQUIRED',mode:'SYNTHETIC_ONLY'});
    }
    if(prior.records>=MAX_RECORDS)fail('JOURNAL_LIMIT');
    const body={sequence:prior.records+1,previous:prior.prev,observation,state:result.proposedState};
    const line=Buffer.from(JSON.stringify({...body,hash:digest(body)})+'\n');
    if((existing?.bytes.length??0)+line.length>LIMIT)fail('JOURNAL_LIMIT');
    const flags=existing ? fs.constants.O_WRONLY|fs.constants.O_APPEND|(fs.constants.O_NOFOLLOW||0) :
      fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL;
    const fd=fs.openSync(journal,flags,0o600);
    try {
      const actual=fs.fstatSync(fd,{bigint:true});
      if(!actual.isFile()||actual.nlink!==1n||
         (existing && (actual.dev!==existing.stat.dev||actual.ino!==existing.stat.ino||
           actual.size!==existing.stat.size||actual.mtimeNs!==existing.stat.mtimeNs||
           actual.ctimeNs!==existing.stat.ctimeNs)))fail('JOURNAL_IDENTITY_CHANGED');
      let written=0;
      while(written<line.length){const n=fs.writeSync(fd,line,written,line.length-written);if(n<=0)fail('JOURNAL_WRITE_FAILED');written+=n;}
      fs.fsyncSync(fd);
    } finally {fs.closeSync(fd);}
    const observed=readExisting(journal);
    const verified=replay(observed.bytes,binding);
    if(verified.records!==prior.records+1||verified.prev!==digest(body)||
       !same(verified.current,result.proposedState))fail('JOURNAL_READBACK_MISMATCH');
    safeToUnlock=true;
    return Object.freeze({result,records:verified.records,localFileSync:'PASS',mode:'SYNTHETIC_ONLY'});
  } finally {
    fs.closeSync(lockfd);
    // An uncertain write, corrupt history or process crash retains the lock.
    // Do not silently clear it on restart.
    if(safeToUnlock)fs.unlinkSync(lock);
  }
}
module.exports=Object.freeze({step});
