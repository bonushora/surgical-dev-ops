'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const file = path.resolve(__dirname, '../../tools/bh-research-publisher/linux-secret-service-metadata-search.js');
const py = path.resolve(__dirname, '../../tools/bh-research-publisher/linux-secret-service-label-helper.py');
const {parseHelperOutput, describe} = require(file);
const schema = 'bh.rpp.r6b.p1.fixed-label-helper-result.v1';
const encode = (reason, collections=null, items=null, locked=null) => JSON.stringify({
  schema, reason, collectionMatchCount:collections, itemMatchCount:items, itemLocked:locked
});

test('unique unlocked match remains BLOCKED and only emits bounded metadata', () => {
 const d=parseHelperOutput(encode('BLOCKED_UNVERIFIED_UNIQUE_LABEL_MATCH',1,1,false));
 assert.deepEqual(d,{reason:'BLOCKED_UNVERIFIED_UNIQUE_LABEL_MATCH',collections:1,items:1,locked:false});
 assert.equal(Object.isFrozen(d),true);
});
test('unique locked match remains BLOCKED', () => {
 assert.deepEqual(parseHelperOutput(encode('BLOCKED_MATCHED_ITEM_LOCKED',1,1,true)),{
   reason:'BLOCKED_MATCHED_ITEM_LOCKED',collections:1,items:1,locked:true});
});
test('missing collection never implies absence of token', () => {
 assert.equal(parseHelperOutput(encode('BLOCKED_COLLECTION_NOT_FOUND',0)).reason,'BLOCKED_COLLECTION_NOT_FOUND');
});
test('duplicate collection is not silently selected', () => {
 assert.equal(parseHelperOutput(encode('BLOCKED_AMBIGUOUS_COLLECTION',2)).reason,'BLOCKED_AMBIGUOUS_COLLECTION');
});
test('missing item is explicit and does not expose labels', () => {
 assert.equal(parseHelperOutput(encode('BLOCKED_ITEM_NOT_FOUND',1,0)).reason,'BLOCKED_ITEM_NOT_FOUND');
});
test('duplicate item is blocked rather than picking first', () => {
 assert.equal(parseHelperOutput(encode('BLOCKED_AMBIGUOUS_ITEM',1,2)).reason,'BLOCKED_AMBIGUOUS_ITEM');
});
test('invalid metadata and host error have no extra fields', () => {
 for (const reason of ['BLOCKED_INVALID_METADATA','BLOCKED_METADATA_QUERY_FAILED'])
   assert.equal(parseHelperOutput(encode(reason)).reason,reason);
});
test('malformed, extraneous and trailing stdout fail closed', () => {
 for (const value of ['', 'not-json', '{}', encode('BLOCKED_INVALID_METADATA')+'TOKEN',
    encode('BLOCKED_INVALID_METADATA')+'\n'+encode('BLOCKED_INVALID_METADATA'),
    JSON.stringify({...JSON.parse(encode('BLOCKED_INVALID_METADATA')),secret:'abc'})])
   assert.equal(parseHelperOutput(value),null);
});
test('secret/token and unknown reason cannot appear in projection', () => {
 for (const reason of ['PASS','SUCCESS','MATCH','AUTHENTICATED','BLOCKED_TOKEN=somevalue','GetSecret'])
   assert.equal(parseHelperOutput(encode(reason,1,1,false)),null);
});
test('contradictory unlock/lock flags are rejected', () => {
 assert.equal(parseHelperOutput(encode('BLOCKED_UNVERIFIED_UNIQUE_LABEL_MATCH',1,1,true)),null);
 assert.equal(parseHelperOutput(encode('BLOCKED_MATCHED_ITEM_LOCKED',1,1,false)),null);
 assert.equal(parseHelperOutput(encode('BLOCKED_UNVERIFIED_UNIQUE_LABEL_MATCH',1,1,null)),null);
});
test('contradictory item and collection counts are rejected', () => {
 assert.equal(parseHelperOutput(encode('BLOCKED_ITEM_NOT_FOUND',1,1)),null);
 assert.equal(parseHelperOutput(encode('BLOCKED_AMBIGUOUS_COLLECTION',1)),null);
 assert.equal(parseHelperOutput(encode('BLOCKED_COLLECTION_NOT_FOUND',0,1)),null);
 assert.equal(parseHelperOutput(encode('BLOCKED_AMBIGUOUS_ITEM',1,2,false)),null);
 assert.equal(parseHelperOutput(encode('BLOCKED_METADATA_QUERY_FAILED',1)),null);
});
test('noninteger, negative, oversized counts are blocked', () => {
 for(const bad of [-1,1.2,65,'1',true,{},[]])
   assert.equal(parseHelperOutput(encode('BLOCKED_AMBIGUOUS_COLLECTION',bad)),null);
 for(const bad of [-1,2.2,257,'2',true,{},[]])
   assert.equal(parseHelperOutput(encode('BLOCKED_AMBIGUOUS_ITEM',1,bad)),null);
});
test('invalid locked types rejected', () => {
 for(const bad of ['false',0,1,[],{}])
   assert.equal(parseHelperOutput(encode('BLOCKED_MATCHED_ITEM_LOCKED',1,1,bad)),null);
});
test('nonstring and large buffer are blocked', () => {
 for (const bad of [null,{},[],Symbol('x'),Buffer.alloc(4)]) assert.equal(parseHelperOutput(bad),null);
 assert.equal(parseHelperOutput(' '.repeat(1025)),null);
});
test('plan is fixed collection+label and never approves use', () => {
 const p=describe();
 assert.equal(p.method,'org.freedesktop.DBus.Properties.Get');
 assert.equal(p.identityGuard,'org.freedesktop.DBus.GetNameOwner');
 assert.equal(p.selector,'collection=BH-RPP;item-label=BH-RPP-SANDBOX-v1.1');
 assert.equal(p.status,'BLOCKED');
 for(const k of ['secretRetrieval','canUnlock','canAuthenticate','canNetwork','canWrite','canPublish'])
  assert.equal(p[k],false);
 assert.equal(Object.isFrozen(p),true);
});
test('CLI --plan is independent of keyring availability', () => {
 const r=spawnSync(process.execPath,[file,'--plan'],{encoding:'utf8',timeout:3000});
 assert.equal(r.status,0);assert.equal(JSON.parse(r.stdout).status,'BLOCKED');
 assert.equal(r.stderr,'');
});
test('CLI refuses caller-supplied selectors, tokens and methods', () => {
 for(const args of [['--lookup'],['--search-metadata','other'],['--token','abc'],
    ['--search','*'],['--search-metadata','--unlock'],[]]) {
   const r=spawnSync(process.execPath,[file,...args],{encoding:'utf8',timeout:3000});
   assert.equal(r.status,2); assert.equal(r.stdout,'');
   assert.equal(r.stderr,'BLOCKED: USAGE_PLAN_OR_METADATA_SEARCH_ONLY\n');
 }
});
test('JS has no HTTP, secret-tool or shell execution', () => {
 const src=fs.readFileSync(file,'utf8');
 assert.match(src,/spawnSync\(PYTHON/);
 assert.match(src,/shell:false/);
 assert.doesNotMatch(src,/\bfetch\s*\(|require\(['"]node:https?['"]\)|spawnSync\(['"]secret-tool/);
 assert.doesNotMatch(src,/secret-tool lookup|GetSecrets\s*\(/);
});
test('Python metadata-only helper has fixed collection and label and no secret reading', () => {
 const src=fs.readFileSync(py,'utf8');
 assert.match(src,/COLLECTION = 'BH-RPP'/);
 assert.match(src,/ITEM = 'BH-RPP-SANDBOX-v1\.1'/);
 assert.match(src,/NO_AUTO_START/);
 assert.match(src,/GetNameOwner/);
 assert.match(src,/get_property\(matched_items\[0\], ITEM_IFACE, 'Locked'\)/);
 assert.doesNotMatch(src,/\.GetSecret\s*\(|'GetSecret'\s*,|'GetSecrets'\s*,|'Unlock'\s*,|import\s+requests|urllib\.request/);
});
test('helper CLI rejects external identifiers and raw token field', () => {
 if (process.platform === 'win32') return; // executable path is Linux-only
 if (!fs.existsSync('/usr/bin/python3')) return;
 for (const args of [[],['--token','anything'],['--query-fixed-metadata','--service','other']]) {
  const r=spawnSync('/usr/bin/python3',['-I','-B',py,...args],{encoding:'utf8',timeout:3000});
  assert.equal(r.status,2);assert.equal(r.stdout,'');
  assert.equal(r.stderr,'BLOCKED: FIXED_METADATA_QUERY_ONLY\n');
 }
});
