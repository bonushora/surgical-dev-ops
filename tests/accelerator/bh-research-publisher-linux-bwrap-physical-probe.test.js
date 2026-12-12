'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const DIR=path.resolve(__dirname,'../../tools/bh-research-publisher');
const source=path.join(DIR,'linux-zenodo-bwrap-physical-probe.js');
const worker=path.join(DIR,'zenodo-bwrap-physical-probe-worker.js');
const p3=path.join(DIR,'zenodo-credential-worker-offline.js');
const p2=path.join(DIR,'zenodo-credential-broker-offline.js');
const {plan,parseChild,buildArgs,report}=require(source);
const {verifyParent,syntheticP3Exercise}=require(worker);
const ns=Object.fromEntries(['user','mnt','pid','net','ipc','uts'].map(x=>[x,x+':[12345]']));
const child={schema:'bh.rpp.r6b.p4.sandbox-child-result.v1',status:'BLOCKED',
  reason:'BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE',namespaceCount:6,
  homeAndBusAbsent:true,usrReadOnly:true,capabilitiesZero:true,
  syntheticWorkerObserved:true,realSecretReads:0,networkRequests:0,
  remoteEffects:0,authenticatedAccount:false,publicationAuthorityGranted:false};
const canonical=(v)=>JSON.stringify(v)+'\n';

test('plan describes ONLY prospective Linux synthetic confinement, never authorization',()=>{
  const p=plan();assert.equal(p.status,'BLOCKED');assert.equal(p.mode,'SYNTHETIC_ONLY');
  assert.equal(p.physicalExecution,'NOT_EXECUTED');
  assert.equal(p.canReadRealSecret,false);assert.equal(p.canNetwork,false);
  assert.equal(p.canAuthenticate,false);assert.equal(p.canPublish,false);
  assert.equal(Object.isFrozen(p),true);
});
test('pure report stays BLOCKED and never grants success or publication',()=>{
  for(const r of ['BLOCKED_PHYSICAL_PREREQUISITES', 'BLOCKED_PHYSICAL_PROBE_FAILED',
    'BLOCKED_INVALID_PHYSICAL_RECEIPT', 'BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE',
    'BLOCKED_UNSUPPORTED_OPERATOR','EVIL']){
    const v=report(r);assert.equal(v.status,'BLOCKED');assert.equal(v.mode,'SYNTHETIC_ONLY');
    assert.equal(v.authenticatedAccount,false);assert.equal(v.publicationAuthorityGranted,false);
    assert.equal(v.realSecretReads,0);assert.equal(v.networkRequests,0);
    assert.equal(v.globalGreen,false);assert.equal(Object.isFrozen(v),true);
  }
});
test('exact synthetic physical receipt is accepted but is never authenticating',()=>{
  assert.equal(parseChild(canonical(child)),true);
  assert.equal(report(child.reason).status,'BLOCKED');
});
test('fake success or real credential claims are rejected',()=>{
  for(const mutate of [
    {status:'PASS'},{reason:'PASS'},{reason:'AUTHENTICATED'},
    {realSecretReads:1},{networkRequests:1},{remoteEffects:1},
    {authenticatedAccount:true},{publicationAuthorityGranted:true},
    {namespaceCount:5},{namespaceCount:7},
    {homeAndBusAbsent:false},{usrReadOnly:false},{capabilitiesZero:false},
    {syntheticWorkerObserved:false}]){
    assert.equal(parseChild(canonical({...child,...mutate})),false);
  }
});
test('extra keys and reflected secrets cannot pass the child projection',()=>{
  assert.equal(parseChild(canonical({...child,token:'synthetic-not-a-token'})),false);
  assert.equal(parseChild(canonical({...child,headers:{Authorization:'Bearer x'}})),false);
  assert.equal(parseChild(canonical({...child,networkEndpoints:['a']})),false);
});
test('malformed noncanonical, duplicate-key, nonstring and trailing output denied',()=>{
  for(const x of ['', 'x', '{}',canonical(child).trim(),canonical(child)+'token',
    canonical(child)+canonical(child),JSON.stringify(child,null,2)+'\n',
    canonical(child).replace('"status":"BLOCKED"','"status":"BLOCKED","status":"BLOCKED"'),
    {},null,Buffer.from(canonical(child)), 'x'.repeat(900)]){
    assert.equal(parseChild(x),false);
  }
});
test('sandbox command uses mandatory Linux namespaces and immutable readonly whitelist',()=>{
  const argv=buildArgs('/safe/node');
  for(const s of ['--unshare-user','--unshare-pid','--unshare-net','--unshare-ipc',
    '--unshare-uts','--clearenv','--cap-drop','ALL','--new-session',
    '--die-with-parent','--ro-bind','--proc','--dev','--chdir'])
    assert.ok(argv.includes(s),s);
  for(const s of ['--share-net','--bind','--dev-bind','--ro-bind-try','--bind-try',
    '--unshare-user-try','--not-a-security-boundary','--setuid',
    '--args','--file','--seccomp'])assert.equal(argv.includes(s),false,s);
  // Bubblewrap --clearenv preserves PWD by design. Remove it explicitly;
  // do not weaken the child verifier's strict environment allowlist.
  const clearAt=argv.indexOf('--clearenv');
  assert.ok(clearAt>0);
  assert.deepEqual(argv.slice(clearAt,clearAt+5),
    ['--clearenv','--unsetenv','PWD','--setenv','PATH']);
  assert.equal(argv.filter(x=>x==='--unsetenv').length,1);
  assert.equal(argv.filter(x=>x==='PWD').length,1);
  assert.ok(argv.includes('/safe/node'));
  assert.equal(argv.includes('/run/user'),false);
  assert.equal(argv.includes('/home'),false);
  assert.equal(argv.includes('/root'),false);
  assert.equal(Object.isFrozen(argv),true);
});
test('only approved synthetic worker and P2 modules are mounted into sandbox',()=>{
  const a=buildArgs('/safe/node');
  const binds=a.flatMap((x,i)=>x==='--ro-bind'?[a[i+1]]:[]);
  assert.deepEqual(binds,['/usr', '/safe/node',p3,p2,worker]);
  assert.equal(a.slice(-6).join(' '),'-- /usr/bin/env --unset=PWD /sandbox/node /sandbox/zenodo-bwrap-physical-probe-worker.js --one-shot-probe');
});
test('exact historical qualified source hashes are retained',()=>{
  const hash=x=>createHash('sha256').update(fs.readFileSync(x)).digest('hex');
  assert.equal(hash(p3),'2048507c1fa4344965c9545ee598f2235dfe509e631b3c5bcd54c0457ec2ed69');
  assert.equal(hash(p2),'47efb9f4c401d569e9ec001da8f971e2a6736139b65ba207fbc1e9b816a8f264');
  assert.equal(hash(worker),'ab415478bccfc24d8cc13fa25efea5c8cb40f0e4198d10fe694c5115d8a4987b');
});
test('P3 worker real offline fixture runs without any actual token in direct JS test',()=>{
  assert.equal(syntheticP3Exercise(),true);
});
test('parent-namespace record is canonical, bounded and has six typed fields',()=>{
  assert.deepEqual(verifyParent(canonical({schema:'bh.rpp.r6b.p4.parent-namespace-input.v1',namespaces:ns})),ns);
  assert.equal(verifyParent('{}'),null);
  assert.equal(verifyParent(canonical({schema:'bh.rpp.r6b.p4.parent-namespace-input.v1',namespaces:{...ns,net:'bad'}})),null);
  assert.equal(verifyParent(canonical({schema:'bh.rpp.r6b.p4.parent-namespace-input.v1',namespaces:{...ns,extra:'extra:[1]'}})),null);
  assert.equal(verifyParent(canonical({schema:'bad',namespaces:ns})),null);
  assert.equal(verifyParent('x'.repeat(900)),null);
});
test('worker invoked without an OS sandbox never forges a physical receipt',()=>{
  const cp=spawnSync(process.execPath,[worker,'--one-shot-probe'],{
    cwd:DIR,env:{PATH:'/usr/bin:/bin'},encoding:'utf8',timeout:5000,
    maxBuffer:1024,input:canonical({schema:'bh.rpp.r6b.p4.parent-namespace-input.v1',namespaces:ns})});
  assert.equal(cp.status,0);
  assert.equal(parseChild(cp.stdout),false);
  const d=JSON.parse(cp.stdout);
  assert.equal(d.reason,'BLOCKED_UNVERIFIED_NAMESPACE_PROBE');
});
test('CLI --plan is offline and claims no physical proof',()=>{
  const cp=spawnSync(process.execPath,[source,'--plan'],{
    encoding:'utf8',timeout:5000,maxBuffer:1024,env:{PATH:'/usr/bin:/bin'}});
  assert.equal(cp.status,0);
  assert.deepEqual(JSON.parse(cp.stdout),plan());
});
test('CLI refuses arbitrary selector, keys, secret content and network modes',()=>{
  for(const a of [['--one-shot'],['--probe','--token','x'],['--sandbox','real'],['--plan','--keyring'],[],['--help']]){
    const cp=spawnSync(process.execPath,[source,...a],{
      encoding:'utf8',timeout:5000,maxBuffer:1024,env:{PATH:'/usr/bin:/bin'}});
    assert.equal(cp.status,2);
    assert.equal(cp.stdout,'');
    assert.match(cp.stderr,/BLOCKED:/);
  }
});
test('no source includes real OS secret extraction or host HTTP client',()=>{
  for(const f of [source,worker]){
    const s=fs.readFileSync(f,'utf8');
    for(const forbidden of ["require('node:net')","require('node:https')","require('node:http')",
      'GetSecrets(', 'GetSecret(', 'secret-tool lookup', 'fetch(', 'createConnection(',
      'execSync(', 'shell:true'])assert.equal(s.includes(forbidden),false,forbidden);
  }
});
test('physical probe is not implicitly called by a module import',()=>{
  const cp=spawnSync(process.execPath,['-e',`const m=require(${JSON.stringify(source)});console.log(m.plan().physicalExecution)`],{
    encoding:'utf8',timeout:5000,maxBuffer:1024,env:{PATH:'/usr/bin:/bin'}});
  assert.equal(cp.status,0);assert.equal(cp.stdout.trim(),'NOT_EXECUTED');
});

test('final Linux launcher removes only PWD and preserves unexpected keys for rejection',()=>{
  const a=buildArgs('/safe/node');
  const tail=a.slice(a.indexOf('--')+1);
  assert.deepEqual(tail,['/usr/bin/env','--unset=PWD','/sandbox/node',
    '/sandbox/zenodo-bwrap-physical-probe-worker.js','--one-shot-probe']);
  const fixed={PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C',HOME:'/nonexistent'};
  for(const extra of [{},{EXTRA_SYNTHETIC:'visible'}]){
    const r=spawnSync(tail[0],[tail[1],process.execPath,'-e',
      'process.stdout.write(JSON.stringify(process.env))'],{
      shell:false,env:{...fixed,PWD:'/sandbox',...extra},timeout:5000,encoding:'utf8'});
    assert.equal(r.status,0);
    assert.deepEqual(JSON.parse(r.stdout),{...fixed,...extra});
  }
});
