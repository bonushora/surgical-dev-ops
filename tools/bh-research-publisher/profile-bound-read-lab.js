'use strict';
// Synthetic lab only. No provider, URL, transport or loader can be supplied by callers.
const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomBytes} = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const pins = {
  "protocols/v2.4/BH-CONTAINMENT-MANIFEST.json": "9100f46f924247a003881e9bccc3802574b139553e9a716c8d3922197ba124c2",
  "package.json": "1866545f13bcbff7e43e5265397de88ce115a563784a685c4b3a8f5b65fc919d",
  "accelerator/core/containment-profile-loader.js": "65f99b7abe7841440fc34cfb7bca867662678852cb3735cf380ccf76e00202ed",
  "tools/bh-research-publisher/zenodo-wire-adapter.js": "fcc050f0041c0793c4a378f101f85c4ecff3c13140a5387fd3aa8d1505b427e1",
  "tools/bh-research-publisher/zenodo-read-host-offline-harness.js": "790a2729f3577174f793e7555f1c536ff49e265a94181f8dd77110fc48e3c94d",
  "protocols/v2.4/BH-SEP.md": "37fc8a3d114d0150ab5d5e107e3ccce239873b5ff73a5fb3184f67ee2219e963",
  "protocols/v2.4/BH-SDP.md": "e1c606178fab7116ab4ea83361f4cd77b3430418fae57ae15ce2ac9aaa4fbf20",
  "protocols/v2.4/BH-SEP_EN.md": "e0dfbf04e2fcc9a7e38a2fd57759ef88f405547433f9610d48b4de27b4a2acbc",
  "protocols/v2.4/BH-SDP_EN.md": "fb671d04c4039c4096a3b830cdc7acd4a18582fefc88bba1bad9c5c847e94fd8",
  "protocols/v2.4/BH-PROTOCOLS.md": "24fbf31213f3cab4a50c33fc85801ba0a7b90dbcc955f575815821b6cc946a80",
  "protocols/v2.4/BH-PROTOCOLS_EN.md": "fd3acd391e00d94cc490fa1b30b0b8ca1200ea998585fcf72285c2e5856d9a09",
  "protocols/v2.4/BH-CONTAINMENT-PROFILE.md": "2ed90c3d1da42d962d43f681aa7eec76668373684c8314dca3314e741015d2f9",
  "protocols/v2.4/BH-CONTAINMENT-PROFILE_EN.md": "44369d98bb88e0da6bf86e79e4c062b13a2f90af428fee2bfcc488fb63749d03"
};
const hash = b => createHash('sha256').update(b).digest('hex');
function requireState(ok) { if (!ok) throw new Error('UNVERIFIED'); }
function profile() {
  for (const [name, expected] of Object.entries(pins)) {
    const f = path.join(root, name);
    requireState(fs.realpathSync(f) === f && fs.lstatSync(f).isFile() && hash(fs.readFileSync(f)) === expected);
  }
  const loader = require('../../accelerator/core/containment-profile-loader.js');
  const p = loader.loadContainmentProfile();
  requireState(p.state === 'VERIFIED' && p.schema === loader.PROFILE_SCHEMA &&
    p.profileId === loader.PROFILE_ID && Object.isFrozen(p) && p.createsAuthority === false &&
    p.manifest.generation === 3 && p.manifest.minimumRuntime === require('../../package.json').version &&
    p.manifest.sha256 === pins[loader.MANIFEST_PATH] && p.components.length === 8);
  return p;
}
function session() {
  const handle = 'r6a-fixture-' + randomBytes(16).toString('hex');
  const now = Date.now();
  const op = 'READ_DEPOSITION';
  const grant = Object.freeze({schema:'bh.rpp.r6a.offline-grant.v1',mode:'OFFLINE_AUTHENTICATION_FIXTURE',
    origin:'https://sandbox.zenodo.org',grantHandle:handle,accountId:123,
    manifestSha256:hash(JSON.stringify([pins,handle,op,123,456,now])),
    validFrom:new Date(now-1000).toISOString(),expiresAt:new Date(now+59000).toISOString(),
    operations:Object.freeze([op]),depositIds:Object.freeze([456])});
  const request = Object.freeze({operation:op,accountId:123,depositId:456,manifestSha256:grant.manifestSha256,
    requestId:'lab-read-1',grantHandle:handle});
  let spent = false;
  async function read(q) {
    if (spent) return 'REPLAY_DENIED';
    spent = true;
    const p = profile();
    if (q !== request || Date.now() >= now+59000 || Date.now() < now-1000) return 'BOUND_REQUEST_REQUIRED';
    const host = require('./zenodo-read-host-offline-harness.js');
    const detail = {id:456,owner:123,submitted:false,state:'unsubmitted'};
    const fixture = host.createOfflineSandboxCredentialFixture({accountId:123,manifestSha256:grant.manifestSha256,
      credentialAvailable:true,responses:[{operation:op,depositId:456,body:JSON.stringify(detail)}]});
    const decision = await host.createOfflineSandboxReadHost(grant,fixture).read(q);
    requireState(decision.status === 'OBSERVED_OFFLINE_FIXTURE' && decision.provenance === 'OFFLINE_FIXTURE_ONLY' &&
      decision.operation === op && decision.data.id === 456 && decision.data.owner === 123 &&
      decision.responseSha256 === hash(JSON.stringify(detail)) && decision.externalVerification === 'NOT_EXECUTED' &&
      decision.networkRequests === 0 && decision.remoteEffects === 0 && decision.authenticatedAccount === false &&
      decision.publicationAuthorityGranted === false);
    return Object.freeze({schema:'bh.rpp.profile-bound-lab.v1',profileId:p.profileId,generation:p.manifest.generation,
      manifest:p.manifest.sha256,components:p.components.length,profile:p.state,operation:op,
      decision:decision.status,authority:false,networkRequests:0,remoteEffects:0,globalGreen:false});
  }
  return Object.freeze({request,read});
}
module.exports = Object.freeze({session});
if (require.main === module) {
  (async () => {
    requireState(process.argv.length===3 && process.argv[2]==='--synthetic-only');
    const lab=session();
    console.log(JSON.stringify(await lab.read(lab.request)));
  })().catch(()=>{console.error('BLOCKED_PROFILE_OR_FIXTURE');process.exitCode=3;});
}
