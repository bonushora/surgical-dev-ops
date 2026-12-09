'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { plan, deriveDoiText } = require('../../tools/bh-research-publisher/core');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rpp-plan-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const files = [['pt.md','pt-BR','Resultado: 42\nDOI: {{BH_DOI}}\n'],['en.md','en','Result: 42\nDOI: {{BH_DOI}}\n']];
  const m = {
    schema: 'bh.research.source_manifest.v1', workId: 'synthetic', version: '1',
    environment: 'sandbox', route: 'zenodo-api',
    repository: { slug: 'example/research', sourceCommit: 'a'.repeat(40) },
    resourceType: 'publication', license: 'CC-BY-4.0',
    authors: [{ name: 'Synthetic fixture', orcid: '0000-0002-1825-0097' }],
    reviewRef: 'synthetic reference only',
    files: files.map(([name,role,content]) => {
      fs.writeFileSync(path.join(root,name),content);
      return {path:name,role,sha256:sha(Buffer.from(content)),doiSlots:1};
    })
  };
  const target = path.join(root,'publication.json');
  function save() { fs.writeFileSync(target,JSON.stringify(m)); }
  save();
  return {root,m,target,save};
}

test('RPP read-only plan validates bilingual source hashes without granting authority', t => {
  const f = fixture(t);
  const before = fs.readFileSync(f.target);
  const p = plan(f.target);
  assert.equal(p.status,'PLAN_ONLY');
  assert.equal(p.localSourceValidation,'PASS');
  assert.equal(p.publicationAuthorityGranted,false);
  assert.equal(p.remoteEffects,0);
  assert.equal(p.repositoryIdentity,'NOT_VERIFIED');
  assert.equal(p.scientificReview,'NOT_VERIFIED');
  assert.equal(p.doiReservation,'NOT_EXECUTED');
  assert.equal(p.orcidVerification,'NOT_EXECUTED');
  assert.equal(p.manifestSha256,sha(before));
  assert.deepEqual(fs.readFileSync(f.target),before);
  assert.equal(fs.readdirSync(f.root).length,3);
});

test('RPP rejects a changed source and incorrect DOI slot declaration', t => {
  const f = fixture(t);
  const target = path.join(f.root,'pt.md');
  fs.appendFileSync(target,'unapproved change');
  assert.throws(() => plan(f.target), /SOURCE_HASH_MISMATCH/);
  f.m.files[0].sha256 = sha(fs.readFileSync(target));
  f.m.files[0].doiSlots = 2;
  f.save();
  assert.throws(() => plan(f.target), /DOI_SLOT_MISMATCH/);
});

test('RPP rejects unsafe paths, duplicate paths, wrong routes and unsupported PDF sources', t => {
  const f = fixture(t);
  for (const [field,value,expected] of [
    ['path','../outside.md',/UNSAFE_PATH/],
    ['path','en.md',/DUPLICATE_PATH/],
    ['path','paper.pdf',/UNSUPPORTED_SOURCE_FORMAT/],
    ['path','NUL.txt',/UNSAFE_PATH/],
    ['role','readme',/BILINGUAL_REQUIRED/]
  ]) {
    const saved = f.m.files[0][field];
    f.m.files[0][field] = value;
    f.save();
    assert.throws(() => plan(f.target), expected);
    f.m.files[0][field] = saved;
  }
  f.m.route = 'github-webhook'; f.save();
  assert.throws(() => plan(f.target), /INVALID_MANIFEST/);
});

test('RPP validates ORCID checksum and refuses unknown authority fields', t => {
  const f = fixture(t);
  f.m.authors[0].orcid = '0000-0002-1825-0098'; f.save();
  assert.throws(() => plan(f.target), /INVALID_AUTHOR/);
  f.m.authors[0].orcid = '0000-0002-1825-0097';
  f.m.authorityGranted = true; f.save();
  assert.throws(() => plan(f.target), /INVALID_FIELDS/);
});

test('RPP deterministic synthetic DOI substitution preserves all other source bytes', t => {
  const f = fixture(t);
  const file = f.m.files[0];
  const bytes = fs.readFileSync(path.join(f.root,file.path));
  const doi = '10.99999/synthetic-rpp-test';
  const derived = deriveDoiText(file,bytes,doi);
  assert.equal(derived.bytes.toString(),'Resultado: 42\nDOI: '+doi+'\n');
  assert.equal(derived.sourceSha256,sha(bytes));
  assert.equal(derived.finalSha256,sha(derived.bytes));
  assert.deepEqual(fs.readFileSync(path.join(f.root,file.path)),bytes);
  assert.throws(() => deriveDoiText(file,bytes,'10.99999/a\nextra'), /INVALID_DOI/);
  assert.throws(() => deriveDoiText(file,Buffer.from('changed'),doi), /SOURCE_HASH_MISMATCH/);
});

test('RPP CLI refuses execution flags and does not publish', t => {
  const f = fixture(t);
  const cli = path.resolve(__dirname,'../../tools/bh-research-publisher/bh-publish.js');
  const good = spawnSync(process.execPath,[cli,'--manifest',f.target],{encoding:'utf8',timeout:15000});
  assert.equal(good.status,0,good.stderr);
  assert.equal(JSON.parse(good.stdout).remoteEffects,0);
  const denied = spawnSync(process.execPath,[cli,'--manifest',f.target,'--execute'],{encoding:'utf8',timeout:15000});
  assert.notEqual(denied.status,0);
  assert.match(denied.stderr,/BLOCKED/);
});

test('RPP rejects an additional hardlink to a source file', t => {
  const f = fixture(t);
  fs.linkSync(path.join(f.root,'pt.md'),path.join(f.root,'extra.md'));
  assert.throws(() => plan(f.target), /UNSAFE_FILE_SIZE_OR_LINK/);
});
