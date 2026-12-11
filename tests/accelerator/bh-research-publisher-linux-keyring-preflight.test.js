'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createLinuxKeyringPreflight} = require('../../tools/bh-research-publisher/linux-keyring-preflight');
const target = path.resolve(__dirname,'../../tools/bh-research-publisher/linux-keyring-preflight.js');
const config = () => ({schema:'bh.rpp.r6b.secret-service-preflight.v1',
  mode:'METADATA_ONLY_NO_SECRET_ACCESS',origin:'https://sandbox.zenodo.org',
  credentialLocator:'UNRESOLVED'});
const boundary = () => createLinuxKeyringPreflight(config());
const checkResult = (v) => {
  assert.equal(v.status,'BLOCKED');
  assert.equal(v.origin,'https://sandbox.zenodo.org');
  assert.equal(v.credentialLocator,'UNRESOLVED');
  assert.equal(v.credentialLookup,'NOT_EXECUTED');
  assert.equal(v.credentialValid,'UNVERIFIED');
  assert.equal(v.authenticatedAccount,false);
  assert.equal(v.externalVerification,'NOT_EXECUTED');
  assert.equal(v.transport,'ABSENT');
  assert.equal(v.authorityGranted,false);
  assert.equal(v.publicationAuthorityGranted,false);
  assert.equal(v.secretReads,0);
  assert.equal(v.networkRequests,0);
  assert.equal(v.remoteEffects,0);
};
test('Linux metadata probe never claims credential or authorization',()=>checkResult(boundary().probe()));
test('read always denies secret access',()=>checkResult(boundary().read()));
test('read cannot be changed by caller method or secret payload',()=>{
  const b=boundary();
  checkResult(b.read({method:'GET',token:'secret',url:'https://zenodo.org'}));
  checkResult(b.read({method:'POST',transport:()=>{throw Error('must not call');}}));
});
test('probe only uses local presence indicators, never claims keyring is unlocked',()=>{
  const r=boundary().probe();
  assert.ok(['LINUX','UNSUPPORTED'].includes(r.platform));
  assert.ok(['PRESENT_UNVERIFIED','NOT_OBSERVED','UNOBSERVED'].includes(r.keyringTool));
  assert.ok(['SOCKET_PRESENT_UNVERIFIED','NOT_OBSERVED','UNOBSERVED'].includes(r.sessionBus));
  assert.notEqual(r.reason,'PASS');
});
test('constructor blocks production origin',()=>assert.throws(()=>createLinuxKeyringPreflight({...config(),origin:'https://zenodo.org'}),/INVALID_PREFLIGHT_CONFIG/));
test('constructor blocks any active secret locator',()=>assert.throws(()=>createLinuxKeyringPreflight({...config(),credentialLocator:'Zenodo Sandbox'}),/INVALID_PREFLIGHT_CONFIG/));
test('constructor blocks non-offline mode',()=>assert.throws(()=>createLinuxKeyringPreflight({...config(),mode:'AUTHENTICATED'}),/INVALID_PREFLIGHT_CONFIG/));
test('constructor blocks secret in config',()=>assert.throws(()=>createLinuxKeyringPreflight({...config(),token:'dont-print-me'}),/INVALID_PREFLIGHT_CONFIG/));
test('constructor blocks HTTP fields',()=>{
  for(const field of ['method','headers','url','fetch','command'])
    assert.throws(()=>createLinuxKeyringPreflight({...config(),[field]:'x'}),/INVALID_PREFLIGHT_CONFIG/);
});
test('constructor blocks inherited custom prototypes',()=>assert.throws(()=>createLinuxKeyringPreflight(Object.assign(Object.create({secret:'x'}),config())),/INVALID_PREFLIGHT_CONFIG/));
test('constructor blocks arrays/null',()=>{
  for(const input of [null,[],undefined])assert.throws(()=>createLinuxKeyringPreflight(input),/INVALID_PREFLIGHT_CONFIG/);
});
test('constructor rejects getter without invoking it',()=>{
  let called=0;const c=config();Object.defineProperty(c,'origin',{enumerable:true,get(){called++;throw Error('leak')}});
  assert.throws(()=>createLinuxKeyringPreflight(c),/INVALID_PREFLIGHT_CONFIG/);
  assert.equal(called,0);
});
test('constructor rejects symbol properties',()=>assert.throws(()=>createLinuxKeyringPreflight({...config(),[Symbol('hidden')]:'x'}),/INVALID_PREFLIGHT_CONFIG/));
test('constructor requires complete schema',()=>{
  for(const k of Object.keys(config())){const c=config();delete c[k];assert.throws(()=>createLinuxKeyringPreflight(c),/INVALID_PREFLIGHT_CONFIG/);}
});
test('returned boundary and results are frozen',()=>{
  const b=boundary();assert.equal(Object.isFrozen(b),true);
  assert.equal(Object.isFrozen(b.probe()),true);assert.equal(Object.isFrozen(b.read()),true);
});
test('CLI preflight outputs fixed schema without credentials',()=>{
  const p=spawnSync(process.execPath,[target,'--preflight'],{encoding:'utf8',timeout:5000});
  assert.equal(p.status,0);assert.equal(p.stderr,'');
  const result=JSON.parse(p.stdout);checkResult(result);
  assert.equal(p.stdout.includes('Bearer '),false);
  assert.equal(p.stdout.includes('ZENODO_TOKEN'),false);
});
test('CLI refuses unsupported arguments without revealing secrets',()=>{
  for(const args of [['--lookup'],['--preflight','token'],['--read'],[]]){
    const p=spawnSync(process.execPath,[target,...args],{encoding:'utf8',timeout:5000});
    assert.equal(p.status,2);assert.equal(p.stdout,'');
    assert.match(p.stderr,/BLOCKED: USAGE_ONLY_PREFLIGHT/);
  }
});
test('source contains no command spawn, secret retrieval, fetch or HTTP dependencies',()=>{
  const source=fs.readFileSync(target,'utf8');
  assert.doesNotMatch(source,/require\(['"]node:(?:child_process|https?|net|tls|dgram)['"]\)/);
  assert.doesNotMatch(source,/\bspawnSync\s*\(|\bexecFile\s*\(|\bfetch\s*\(/);
  assert.doesNotMatch(source,/secret-tool\s+lookup|secret-tool\s+search|GetSecrets\s*\(/);
});
test('repeated and simultaneous probes remain blocked',async()=>{
  const b=boundary(); const rr=await Promise.all(Array.from({length:12},()=>Promise.resolve().then(()=>b.probe())));
  for(const r of rr)checkResult(r);
});
test('all deny results omit any input fields and exception text',()=>{
  const b=boundary();const secret='danger-no-echo-012345';
  const s=JSON.stringify(b.read({token:secret,method:'PUT',url:'https://evil.invalid',toString(){throw Error(secret)}}));
  assert.equal(s.includes(secret),false);
});
