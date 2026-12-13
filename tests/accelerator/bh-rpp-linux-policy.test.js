'use strict';
const test = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFile} = require('node:child_process');
const adapter = require.resolve('../../accelerator/adapters/bh-rpp-linux-policy');
const {parsePolicy,claimOnce} = require(adapter);
const now = Date.now();
const policy = {schema:'bh.rpp.linux.offline-policy.v1',contract:'BH-RPP-LINUX-READ-01',
  operation:'READ_DEPOSITION',externalEgress:false,accountId:1,
  profileSha256:'9100f46f924247a003881e9bccc3802574b139553e9a716c8d3922197ba124c2',
  hostUid:1000,manifestSha256:'a'.repeat(64),approvalSha256:'b'.repeat(64),depositId:17,
  validFrom:new Date(now-1000).toISOString(),expiresAt:new Date(now+120000).toISOString()};
const request = {manifestSha256:policy.manifestSha256,approvalSha256:policy.approvalSha256,
  depositId:17,versionDoi:'10.5072/zenodo.17',expiresAt:new Date(now+240000).toISOString()};
const encode = obj => JSON.stringify(obj)+'\n';
function dir(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(),'bh-policy-'));
  t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
  return d;
}
test('Only canonical offline policy for one bounded operation is accepted',()=>{
  a.deepEqual(parsePolicy(encode(policy),now),policy);
  for (const patch of [{contract:'OTHER'},{externalEgress:true},{accountId:2},{hostUid:0},
    {operation:'LIST_FILES'},{extra:true},{profileSha256:'a'.repeat(64)},{depositId:0},
    {expiresAt:new Date(now+3600000).toISOString()}])
    a.throws(()=>parsePolicy(encode({...policy,...patch}),now));
  a.throws(()=>parsePolicy('{"accountId":1,'+encode(policy).slice(1),now));
  for (const time of [now-2000,now+120000]) a.throws(()=>parsePolicy(encode(policy),time));
});
const linux = {skip:process.platform!=='linux'};
test('Binding errors leave state untouched and successful claims cap the deadline',linux,t=>{
  const d = dir(t);
  for (const patch of [{depositId:16},{manifestSha256:'c'.repeat(64)},{approvalSha256:'c'.repeat(64)},
    {versionDoi:'10.5281/zenodo.17'},{expiresAt:new Date(0).toISOString()}])
    a.throws(()=>claimOnce(d,policy,{...request,...patch}));
  a.deepEqual(fs.readdirSync(d),[]);
  a.equal(claimOnce(d,policy,request).expiresAt,policy.expiresAt);
  const changed = {approvalSha256:'c'.repeat(64)};
  a.throws(()=>claimOnce(d,{...policy,...changed},{...request,...changed}),/ALREADY_CONSUMED/);
});
test('A partial record left by interruption conservatively blocks consumption',linux,t=>{
  const d = dir(t);
  fs.writeFileSync(path.join(d,policy.contract+'.consumed'),'');
  a.throws(()=>claimOnce(d,policy,request),/ALREADY_CONSUMED/);
});
test('Independent processes compete for one slot and later launches stay blocked',linux,async t=>{
  const d=dir(t);
  const script = `
    const [modulePath,dir,policy,request] = process.argv.slice(1);
    try {
      require(modulePath).claimOnce(dir,JSON.parse(policy),JSON.parse(request));
      console.log('CONSUMED');
    } catch (e) { console.log(e.message); }
  `;
  const launch = () => new Promise((resolve,reject)=>execFile(process.execPath,
    ['-e',script,adapter,d,encode(policy),encode(request)],{timeout:10000,env:{}},
    (err,out)=>err?reject(err):resolve(out.trim())));
  a.deepEqual((await Promise.all([launch(),launch()])).sort(),['ALREADY_CONSUMED','CONSUMED']);
  a.equal(await launch(),'ALREADY_CONSUMED');
  a.equal(fs.readdirSync(d).length,1);
});
test('A failed flush never returns a claim or permits a retry',linux,t=>{
  const d=dir(t);
  const original=fs.fsyncSync;
  try {
    fs.fsyncSync=()=>{throw new Error('simulated flush failure');};
    a.throws(()=>claimOnce(d,policy,request),/HOST_STATE_UNVERIFIED/);
  } finally { fs.fsyncSync=original; }
  a.throws(()=>claimOnce(d,policy,request),/ALREADY_CONSUMED/);
});
