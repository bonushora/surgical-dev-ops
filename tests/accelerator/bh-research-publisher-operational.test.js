'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {plan, sha} = require('../../tools/bh-research-publisher/core');
const {requestFor, run} = require('../../tools/bh-research-publisher/simulation');

const cli = path.resolve(__dirname, '../../tools/bh-research-publisher/bh-publish.js');
const orcid = '0000-0002-1825-0097';
const draftId = '17';
const doi = '10.5072/zenodo.17';
const observationSchema = 'bh.rpp.synthetic-observation.v1';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rpp-operational-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const journal = path.join(root,'journal');
  fs.mkdirSync(journal, {mode: 0o700});
  const manifestFile = path.join(root,'publication.json');
  const approvalFile = path.join(root,'approval.json');
  const observationFile = path.join(root,'observation.json');
  const platformsFile = path.join(root,'platforms.json');
  const files = [
    ['pt.md','pt-BR','Resultado: 42\nDOI: {{BH_DOI}}\n','CC-BY-4.0'],
    ['en.md','en','Result: 42\nDOI: {{BH_DOI}}\n','CC-BY-4.0'],
    ['CITATION.cff','citation','doi: {{BH_DOI}}\n','CC0-1.0']
  ];
  const manifest = {
    schema:'bh.research.source_manifest.v2', workId:'fixture-work', version:'1.0',
    environment:'sandbox', route:'zenodo-api',
    repository:{slug:'example/research', sourceCommit:'a'.repeat(40), ref:'refs/heads/reviewed'},
    resourceType:'publication', license:'CC-BY-4.0', reviewRef:'fixture-peer-review',
    authors:[{name:'Fixture author', orcid, orcidRef:'fixture-confirmation', affiliation:null}],
    metadata:{
      title:{'pt-BR':'Relatório',en:'Report'},
      abstract:{'pt-BR':'Resumo aprovado',en:'Approved abstract'},
      keywords:{'pt-BR':['ensaio'],en:['trial']},
      issuedOn:'2024-02-29', rightsRef:'fixture-rights-review', access:'open', relations:[]
    },
    files:files.map(([name,role,text,license]) => {
      fs.writeFileSync(path.join(root,name), text);
      return {path:name, role, sha256:sha(text), doiSlots:1, license};
    })
  };
  const write = (filename, value) => fs.writeFileSync(filename, JSON.stringify(value));
  const save = () => write(manifestFile, manifest);
  save();
  const approve = (changes = {}) => write(approvalFile, {
    ...requestFor(manifestFile).approvalRequest,
    expiresAt:new Date(Date.now() + 60_000).toISOString(),
    ...changes
  });
  const observe = (expectedPhase, kind, draft = null, reservedDoi = null) => write(observationFile,
    {schema:observationSchema, expectedPhase, kind, draftId:draft, reservedDoi});
  const execute = platforms => run(manifestFile, approvalFile, journal, observationFile, platforms);
  const journalFile = path.join(journal, plan(manifestFile).logicalKey + '.jsonl');
  const cliArgs = ['--simulate','--manifest',manifestFile,'--approval',approvalFile,'--journal',journal,'--observe',observationFile];
  return {root, journal, journalFile, manifestFile, approvalFile, observationFile, platformsFile, manifest, files,
    write, save, approve, observe, execute, cliArgs};
}

function reachDoi(f) {
  f.observe('UNBOUND','ABSENT');
  f.execute();
  f.observe('CREATE_INTENT','DRAFT',draftId);
  f.execute();
  f.observe('DRAFT_BOUND','DRAFT',draftId);
  f.execute();
  f.observe('RESERVE_INTENT','DRAFT',draftId,doi);
  return f.execute();
}

function platformFixtures() {
  return {
    schema:'bh.rpp.synthetic-platform-fixture.v1',
    github:{
      repository:{full_name:'example/research'},
      ref:{ref:'refs/heads/reviewed',object:{type:'commit',sha:'a'.repeat(40)}}
    },
    zenodo:{id:17,owner:1,submitted:false,state:'unsubmitted',
      metadata:{prereserve_doi:{recid:17,doi}}},
    datacite:{data:{type:'dois',id:doi,attributes:{doi,state:'findable',
      url:'https://sandbox.zenodo.org/records/17',
      creators:[{nameIdentifiers:[{nameIdentifierScheme:'ORCID',nameIdentifier:orcid}]}]}}},
    orcid:[{orcid,works:{group:[{'work-summary':[{'external-ids':{'external-id':[
      {'external-id-type':'doi','external-id-relationship':'self','external-id-value':doi}
    ]}}]}]}}]
  };
}

function invoke(args, program = cli) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [program, ...args], {stdio:['ignore','pipe','pipe'], timeout:15000});
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', chunk => {stdout += chunk;});
    child.stderr.setEncoding('utf8').on('data', chunk => {stderr += chunk;});
    child.on('error', reject).on('close', code => resolve({code, stdout, stderr}));
  });
}

test('BH-RPP v2 binds bilingual metadata and file licenses to an immutable source digest', t => {
  const f = fixture(t);
  const before = fs.readFileSync(f.manifestFile);
  const result = plan(f.manifestFile);
  assert.equal(result.status,'PLAN_ONLY');
  assert.equal(result.publicationAuthorityGranted,false);
  assert.equal(result.metadata.title['pt-BR'],'Relatório');
  assert.deepEqual(result.metadata.keywords.en,['trial']);
  assert.equal(result.verifiedFiles[2].license,'CC0-1.0');
  assert.equal(result.manifestSha256,sha(before));
  assert.deepEqual(fs.readFileSync(f.manifestFile),before);
  assert.deepEqual(fs.readdirSync(f.journal),[]);

  f.manifest.metadata.abstract.en = 'Approved revision';
  f.save();
  assert.notEqual(plan(f.manifestFile).manifestSha256,result.manifestSha256);
  assert.equal(plan(f.manifestFile).logicalKey,result.logicalKey);
  delete f.manifest.metadata.abstract.en;
  f.save();
  assert.throws(() => plan(f.manifestFile),/INVALID_FIELDS/);
  f.manifest.metadata.abstract.en = 'Approved revision';
  f.manifest.metadata.issuedOn = '2023-02-29';
  f.save();
  assert.throws(() => plan(f.manifestFile),/INVALID_ISSUE_DATE/);
});

test('BH-RPP refuses expired or mismatched authority and production mode before opening a journal', async t => {
  const f = fixture(t);
  f.observe('UNBOUND','ABSENT');
  f.approve({expiresAt:'2000-01-01T00:00:00.000Z'});
  const expired = await invoke(f.cliArgs);
  assert.equal(expired.code,1);
  const report = JSON.parse(expired.stdout);
  assert.equal(report.status,'BLOCKED');
  assert.equal(report.reason,'APPROVAL_EXPIRED');
  assert.equal(report.remoteEffects,0);
  f.approve({additionalCostBRL:1});
  assert.throws(() => f.execute(),/APPROVAL_BINDING_MISMATCH/);
  f.approve();
  f.manifest.metadata.title.en = 'Different report';
  f.save();
  assert.throws(() => f.execute(),/APPROVAL_BINDING_MISMATCH/);
  f.manifest.environment = 'production';
  f.save();
  assert.equal(plan(f.manifestFile).status,'PLAN_ONLY');
  assert.throws(() => f.execute(),/SYNTHETIC_SANDBOX_REQUIRED/);
  assert.deepEqual(fs.readdirSync(f.journal),[]);
});

test('BH-RPP checkpoint reconciles one draft and DOI across invocations without repeating intent', t => {
  const f = fixture(t);
  f.approve();
  f.observe('UNBOUND','DRAFT',draftId);
  assert.equal(f.execute().checkpoint.result.reason,'UNOWNED_DRAFT_REQUIRES_RECONCILIATION');
  assert.equal(fs.existsSync(f.journalFile),false);
  f.observe('UNBOUND','ABSENT');
  assert.equal(f.execute().checkpoint.records,1);
  assert.equal(f.execute().checkpoint.result.decision,'REPLAYED_IN_MODEL');
  f.observe('CREATE_INTENT','UNKNOWN');
  assert.equal(f.execute().checkpoint.result.reason,'OBSERVATION_AMBIGUOUS');
  f.observe('CREATE_INTENT','ABSENT');
  assert.equal(f.execute().checkpoint.result.reason,'CREATE_OUTCOME_UNRESOLVED');
  f.observe('CREATE_INTENT','DRAFT',draftId);
  assert.equal(f.execute().checkpoint.records,2);
  assert.equal(f.execute().checkpoint.result.decision,'REPLAYED_IN_MODEL');
  f.observe('DRAFT_BOUND','DRAFT','18');
  assert.equal(f.execute().checkpoint.result.reason,'DRAFT_IDENTITY_MISMATCH');
  f.observe('DRAFT_BOUND','DRAFT',draftId);
  assert.equal(f.execute().checkpoint.records,3);
  f.observe('RESERVE_INTENT','DRAFT',draftId);
  assert.equal(f.execute().checkpoint.result.reason,'RESERVATION_OUTCOME_UNRESOLVED');
  f.observe('RESERVE_INTENT','DRAFT',draftId,doi);
  const confirmed = f.execute();
  assert.equal(confirmed.checkpoint.records,4);
  assert.equal(confirmed.derivedManifest.versionDoi,doi);
  assert.equal(confirmed.derivedManifest.draftId,draftId);
  for (const [i,[name,,,license]] of f.files.entries()) {
    const bytes = fs.readFileSync(path.join(f.root,name));
    const derived = confirmed.derivedManifest.files[i];
    assert.equal(derived.path,name);
    assert.equal(derived.license,license);
    assert.equal(derived.sourceSha256,sha(bytes));
    assert.equal(derived.finalSha256,sha(bytes.toString().replace('{{BH_DOI}}',doi)));
  }
  const before = fs.readFileSync(f.journalFile);
  assert.deepEqual(f.execute().derivedManifest,confirmed.derivedManifest);
  assert.deepEqual(fs.readFileSync(f.journalFile),before);
  assert.equal(confirmed.publicationAuthorityGranted,false);
  assert.equal(confirmed.remoteEffects,0);
  assert.equal(confirmed.operationalStatus,'BLOCKED');
});

test('BH-RPP rejects a different approval digest and journal edits to bound requests', t => {
  const f = fixture(t);
  f.approve();
  f.observe('UNBOUND','ABSENT');
  f.execute();
  const before = fs.readFileSync(f.journalFile);
  const approval = fs.readFileSync(f.approvalFile);
  fs.appendFileSync(f.approvalFile,'\n');
  f.observe('CREATE_INTENT','DRAFT',draftId);
  assert.equal(f.execute().checkpoint.result.reason,'JOURNAL_APPROVAL_MISMATCH');
  assert.deepEqual(fs.readFileSync(f.journalFile),before);
  fs.writeFileSync(f.approvalFile,approval);
  const entry = JSON.parse(before);
  entry.request.approvalSha256 = '0'.repeat(64);
  fs.writeFileSync(f.journalFile,JSON.stringify(entry)+'\n');
  assert.throws(() => f.execute(),/JOURNAL_HASH_MISMATCH/);
  assert.equal(fs.readdirSync(f.journal).filter(name => name.endsWith('.lock')).length,1);
});

test('BH-RPP CLI allows one intent when two local processes submit the same approved observation', async t => {
  const f = fixture(t);
  const requested = await invoke(['--simulation-request','--manifest',f.manifestFile]);
  assert.equal(requested.code,0,requested.stderr);
  assert.deepEqual(JSON.parse(requested.stdout),requestFor(f.manifestFile));
  const denied = await invoke(['--execute','--manifest',f.manifestFile]);
  assert.equal(denied.code,1);
  assert.match(denied.stderr,/BLOCKED/);
  f.approve();
  f.observe('UNBOUND','ABSENT');
  const attempts = await Promise.all([invoke(f.cliArgs),invoke(f.cliArgs)]);
  const outcomes = attempts.map(result => result.code === 0 ?
    JSON.parse(result.stdout).checkpoint.result.decision : result.stderr.trim().split('\n')[0]);
  assert.equal(outcomes.filter(value => value === 'PROPOSE_CREATE_INTENT').length,1);
  assert(outcomes.includes('REPLAYED_IN_MODEL') || outcomes.includes('BLOCKED: JOURNAL_LOCKED'));
  assert.equal(fs.readFileSync(f.journalFile,'utf8').trim().split('\n').length,1);
});

test('BH-RPP reports approved platform identities, pending readback and mismatches independently', async t => {
  const f = fixture(t);
  f.approve();
  const result = reachDoi(f);
  const before = fs.readFileSync(f.journalFile);
  const platforms = platformFixtures();
  f.write(f.platformsFile,platforms);
  const runResult = await invoke([...f.cliArgs,'--platform-fixture',f.platformsFile]);
  assert.equal(runResult.code,0,runResult.stderr);
  const matched = JSON.parse(runResult.stdout);
  assert.deepEqual(matched.derivedManifest,result.derivedManifest);
  assert.equal(matched.hostDecision,undefined);
  assert.equal(matched.platformVerification.status,'MATCH_IN_MODEL');
  assert.equal(matched.platformVerification.externalVerification,'NOT_EXECUTED');
  assert.equal(matched.credentialMediation,'EXTERNAL_BROKER_NOT_CONNECTED');
  assert.equal(matched.remoteEffects,0);

  platforms.datacite.data.attributes.state = 'registered';
  platforms.orcid = [];
  f.write(f.platformsFile,platforms);
  const pending = f.execute(f.platformsFile);
  assert.equal(pending.platformVerification.status,'PENDING');
  assert.equal(pending.platformVerification.datacite[0].reason,'DATACITE_NOT_FINDABLE');
  assert.equal(pending.platformVerification.orcid[0].reason,'ORCID_ACCOUNT_NOT_OBSERVED');
  platforms.github.ref.object.sha = 'b'.repeat(40);
  platforms.zenodo.owner = 2;
  f.write(f.platformsFile,platforms);
  const blocked = f.execute(f.platformsFile);
  assert.equal(blocked.status,'BLOCKED');
  assert.equal(blocked.platformVerification.github.reason,'GITHUB_IDENTITY_MISMATCH');
  assert.equal(blocked.platformVerification.zenodo.reason,'ZENODO_DRAFT_MISMATCH');
  assert.deepEqual(fs.readFileSync(f.journalFile),before);
});

const conceptDoi = '10.5072/zenodo.16';
function pairFixture(t) {
  const f = fixture(t);
  f.manifest.metadata.relations = [{type:'IsVersionOf', doi:conceptDoi}];
  f.save();
  f.approve();
  reachDoi(f);
  const data = platformFixtures();
  data.schema = 'bh.rpp.synthetic-platform-fixture.v2';
  data.concept = structuredClone(data.datacite);
  data.concept.data.id = conceptDoi;
  const link = (relationType, relatedIdentifier) => ({relationType, relatedIdentifier, relatedIdentifierType:'DOI'});
  Object.assign(data.concept.data.attributes, {doi:conceptDoi, url:'https://sandbox.zenodo.org/records/16',
    relatedIdentifiers:[link('HasVersion',doi)]});
  data.datacite.data.attributes.relatedIdentifiers = [link('IsVersionOf',conceptDoi)];
  const client = '0000-0001-8099-6984';
  const summary = (self, other) => ({
    source:{'source-name':{value:'DataCite'}, 'source-client-id':{
      path:client, uri:'https://orcid.org/client/'+client, host:'orcid.org'}},
    'external-ids':{'external-id':[self,other].map((value,index) => ({
      'external-id-type':'doi','external-id-value':value,
      'external-id-relationship':index ? 'version-of' : 'self'
    }))}
  });
  data.orcid[0].works.group[0]['work-summary'] = [summary(doi,conceptDoi),summary(conceptDoi,doi)];
  const before = fs.readFileSync(f.journalFile);
  const check = (input, status) => {
    f.write(f.platformsFile,input);
    const report = f.execute(f.platformsFile);
    assert.equal(report.platformVerification.status,status);
    assert.equal(report.operationalStatus,'BLOCKED');
    assert.equal(report.publicationAuthorityGranted,false);
    assert.equal(report.remoteEffects,0);
    assert.deepEqual(fs.readFileSync(f.journalFile),before);
    return report;
  };
  return {f,data,check};
}

test('Publisher CLI binds the verified profile, approved concept and journal reservation', async t => {
  const {f,data} = pairFixture(t);
  f.write(f.platformsFile,data);
  const result = await invoke([...f.cliArgs,'--platform-fixture',f.platformsFile]);
  assert.equal(result.code,0,result.stderr);
  const r = JSON.parse(result.stdout);
  assert.equal(r.hostDecision.decision,'OBSERVED_OFFLINE_FIXTURE');
  assert.equal(r.hostDecision.fixtureCalls,1);
  assert.equal(r.hostDecision.boundary,'OFFLINE_CHILD_PROCESS');
  assert.match(r.hostDecision.requestHash,/^[a-f0-9]{64}$/);
  assert.equal(r.hostDecision.profileSha256,r.containmentProfile.manifestSha256);
  assert.equal(r.hostDecision.externalVerification,'NOT_EXECUTED');
  assert.equal(r.hostDecision.authenticatedAccount,false);
  assert.equal(r.credentialMediation,'EXTERNAL_BROKER_NOT_CONNECTED');
  assert.equal(r.containmentProfile.state,'VERIFIED');
  assert.equal(r.containmentProfile.components,8);
  assert.equal(r.containmentProfile.createsAuthority,false);
  assert.equal(r.derivedManifest.versionDoi,doi);
  assert.equal(r.platformVerification.zenodo.reservedDoi,doi);
  assert.equal(r.platformVerification.pair.decision,'MATCH_IN_MODEL');
  assert.equal(r.platformVerification.status,'MATCH_IN_MODEL');
  assert.equal(r.operationalStatus,'BLOCKED');
  assert.equal(r.publicationAuthorityGranted,false);
  assert.equal(r.remoteEffects,0);
});

test('Publisher blocks reservation, version, concept and ORCID provenance contradictions', t => {
  const {data,check} = pairFixture(t);
  for (const change of [
    d => {d.zenodo.metadata.prereserve_doi.doi = conceptDoi;},
    d => {d.datacite.data.attributes.doi = conceptDoi;},
    d => {d.concept.data.id = doi;},
    d => {d.concept.data.attributes.relatedIdentifiers[0].relatedIdentifier = conceptDoi;},
    d => {d.datacite.data.attributes.relatedIdentifiers = null;},
    d => {d.concept.data.attributes.creators[0].nameIdentifiers[0].nameIdentifier = 'other';},
    d => {delete d.orcid[0].works.group[0]['work-summary'][1].source;},
    d => {d.orcid[0].works.group[0]['work-summary'][0].source['source-orcid'] = {path:orcid};}
  ]) {
    const copy = structuredClone(data);
    change(copy);
    assert.equal(check(copy,'BLOCKED').status,'BLOCKED');
  }
});

test('Publisher keeps partial observations pending and preserves the same reservation', t => {
  const {data,check} = pairFixture(t);
  for (const partial of [{concept:null},{zenodo:null},{datacite:null},{orcid:[]}]) {
    const r = check({...data,...partial},'PENDING');
    assert.equal(r.platformVerification.pair.decision,'PENDING');
    assert.equal(r.derivedManifest.versionDoi,doi);
  }
  data.concept.data.attributes.creators[0].nameIdentifiers[0].nameIdentifier = 'https://orcid.org/'+orcid;
  check(data,'MATCH_IN_MODEL');
});

test('Publisher requires the pair schema for an approved concept and rejects an unapproved pair', t => {
  const {f,data} = pairFixture(t);
  f.write(f.platformsFile,platformFixtures());
  assert.throws(() => f.execute(f.platformsFile),/PAIR_SCHEMA_MISMATCH/);
  const other = fixture(t);
  other.approve();
  other.observe('UNBOUND','ABSENT');
  other.write(other.platformsFile,data);
  assert.throws(() => other.execute(other.platformsFile),/PAIR_SCHEMA_MISMATCH/);
  assert.deepEqual(fs.readdirSync(other.journal),[]);
});

test('Publisher CLI refuses a changed runtime component before creating journal files', async t => {
  const f = fixture(t);
  f.approve();
  f.observe('UNBOUND','ABSENT');
  const root = path.resolve(__dirname,'../..');
  const copy = path.join(f.root,'copy');
  for (const name of ['package.json','protocols/v2.4','accelerator/core/containment-profile-loader.js',
    'tools/bh-research-publisher']) {
    fs.cpSync(path.join(root,name),path.join(copy,name),{recursive:true});
  }
  fs.appendFileSync(path.join(copy,'protocols/v2.4/BH-SEP.md'),'changed');
  const result = await invoke(f.cliArgs,path.join(copy,path.relative(root,cli)));
  assert.equal(result.code,1);
  assert.equal(JSON.parse(result.stdout).reason,'PROFILE_NOT_VERIFIED');
  assert.deepEqual(fs.readdirSync(f.journal),[]);
});

test('Publisher excludes ambiguous or production concepts before requesting simulation approval', t => {
  const f = fixture(t);
  const relation = {type:'IsVersionOf',doi:conceptDoi};
  for (const links of [[relation,relation],[{...relation,doi:'10.5281/zenodo.16'}],
    [relation,{type:'HasVersion',doi}]]) {
    f.manifest.metadata.relations = links;
    f.save();
    assert.throws(() => requestFor(f.manifestFile),/UNSUPPORTED_CONCEPT_BINDING/);
  }
  assert.deepEqual(fs.readdirSync(f.journal),[]);
});

test('Publisher CLI omits synthetic host dispatch for partial or contradictory pairs', async t => {
  const {f,data} = pairFixture(t);
  for (const [concept,status] of [[null,'PENDING'],[data.datacite,'BLOCKED']]) {
    f.write(f.platformsFile,{...data,concept});
    const result = await invoke([...f.cliArgs,'--platform-fixture',f.platformsFile]);
    const report = JSON.parse(result.stdout);
    assert.equal(report.platformVerification.status,status);
    assert.equal(report.hostDecision,undefined);
    assert.equal(report.operationalStatus,'BLOCKED');
  }
});

test('Publisher blocks child failure without retrying locally or rewriting the bound journal', async t => {
  const {f,data} = pairFixture(t);
  f.write(f.platformsFile,data);
  const journal = fs.readFileSync(f.journalFile);
  const root = path.resolve(__dirname,'../..');
  const copy = path.join(f.root,'isolated');
  for (const name of ['package.json','protocols/v2.4','accelerator/core/containment-profile-loader.js',
    'accelerator/adapters/bh-rpp-host-process.js','tools/bh-research-publisher']) {
    fs.cpSync(path.join(root,name),path.join(copy,name),{recursive:true});
  }
  // The child cannot load the missing fixture adapter. The parent must refuse.
  const result = await invoke([...f.cliArgs,'--platform-fixture',f.platformsFile],path.join(copy,path.relative(root,cli)));
  assert.equal(result.code,1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.platformVerification.status,'MATCH_IN_MODEL');
  assert.equal(report.hostDecision.reason,'OFFLINE_HOST_UNVERIFIED');
  assert.equal(report.status,'BLOCKED');
  assert.equal(report.publicationAuthorityGranted,false);
  assert.deepEqual(fs.readFileSync(f.journalFile),journal);
});

test('Linux guarded simulation checks the policy before consuming and refuses another launch',
  {skip:process.platform !== 'linux' || process.geteuid() === 0}, async t => {
  const {f,data} = pairFixture(t);
  f.write(f.platformsFile,data);
  const {runWithHost} = require('../../tools/bh-research-publisher/simulation');
  const before = fs.readFileSync(f.journalFile);
  const dir = path.join(f.root,'private');
  fs.mkdirSync(dir,{mode:0o700});
  const policyPath = path.join(f.root,'readonly.json');
  const p = {schema:'bh.rpp.linux.offline-policy.v1',contract:'BH-RPP-LINUX-READ-01',
    operation:'READ_DEPOSITION',externalEgress:false,accountId:1,
    profileSha256:'9100f46f924247a003881e9bccc3802574b139553e9a716c8d3922197ba124c2',
    hostUid:process.geteuid(),manifestSha256:sha(fs.readFileSync(f.manifestFile)),
    approvalSha256:sha(fs.readFileSync(f.approvalFile)),depositId:17,
    validFrom:new Date(Date.now()-1000).toISOString(),expiresAt:new Date(Date.now()+60000).toISOString()};
  // Model the administrator's directory metadata without touching system paths.
  const external='/etc/bonushora/bh-rpp/read-once.json';
  const state='/var/lib/bonushora/bh-rpp';
  const parents = new Set(['/','/var','/var/lib','/etc','/etc/bonushora/bh-rpp','/etc/bonushora','/var/lib/bonushora']);
  const local = name => typeof name==='string' && (name===state || name.startsWith(state+'/')) ?
    dir+name.slice(state.length) : name;
  const {lstatSync,openSync,fstatSync} = fs;
  let policyFd, admin = false;
  t.mock.method(fs,'lstatSync',(name,...args)=>parents.has(name) ?
    {uid:0,mode:0o755,isDirectory:()=>true} : lstatSync(local(name),...args));
  t.mock.method(fs,'openSync',(name,...args)=>{
    const fd = openSync(name===external ? policyPath : local(name),...args);
    policyFd = name===external ? fd : undefined;
    return fd;
  });
  t.mock.method(fs,'fstatSync',(fd,...args)=>{
    const info = fstatSync(fd,...args);
    if (fd===policyFd && admin) { info.uid=0; info.mode=0o100644; }
    return info;
  });
  const runGuarded = () => runWithHost(f.manifestFile,f.approvalFile,f.journal,
    f.observationFile,f.platformsFile,true);
  fs.writeFileSync(policyPath,JSON.stringify(p)+'\n');
  await assert.rejects(runGuarded,/HOST_POLICY_UNVERIFIED/);
  admin = true;
  require("../../accelerator/adapters/bh-rpp-linux-policy").inspect();
  fs.writeFileSync(policyPath,JSON.stringify({...p,depositId:18})+'\n');
  await assert.rejects(runGuarded,/HOST_BINDING_MISMATCH/);
  assert.deepEqual(fs.readdirSync(dir),[]);
  fs.writeFileSync(policyPath,JSON.stringify(p)+'\n');
  const result = await runGuarded();
  assert.equal(result.offlineConsumption.status,'ATTEMPT_CONSUMED');
  assert.equal(result.hostDecision.fixtureCalls,1);
  assert.equal(result.operationalStatus,'BLOCKED');
  assert.equal(result.publicationAuthorityGranted,false);
  await assert.rejects(runGuarded,/ALREADY_CONSUMED/);
  assert.deepEqual(fs.readFileSync(f.journalFile),before);
});
