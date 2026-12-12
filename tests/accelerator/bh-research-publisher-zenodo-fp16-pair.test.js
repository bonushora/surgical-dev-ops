'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {verifyPair} = require('../../tools/bh-research-publisher/fp16-doi-pair-model');
const expected = {versionId: 102, conceptId: 101, orcid: '0000-0000-0000-0001'};
const doi = n => '10.5072/zenodo.' + n;
function record(n, relationType, other) {
  return {data: {type: 'dois', id: doi(n), attributes: {
    doi: doi(n), url: 'https://sandbox.zenodo.org/records/' + n, state: 'findable',
    creators: [{nameIdentifiers: [{nameIdentifierScheme: 'ORCID', nameIdentifier: expected.orcid}]}],
    relatedIdentifiers: [{relationType, relatedIdentifierType: 'DOI', relatedIdentifier: doi(other)}]
  }}};
}
function work(n, other) {
  const id = (value, relation) => ({'external-id-type': 'doi', 'external-id-value': doi(value),
    'external-id-relationship': relation});
  return {source: {'source-name': {value: 'DataCite'}, 'source-client-id': {
    path: '0000-0001-8099-6984', host: 'orcid.org', uri: 'https://orcid.org/client/0000-0001-8099-6984'}},
    'external-ids': {'external-id': [id(n, 'self'), id(other, 'version-of')]}};
}
function sample() {
  return {version: record(102, 'IsVersionOf', 101), concept: record(101, 'HasVersion', 102),
    account: {orcid: expected.orcid, works: {group: [{'work-summary': [work(102, 101), work(101, 102)]}]}}};
}
function check(fixture, decision, e = expected) {
  const r = verifyPair(e, fixture);
  assert.equal(r.decision, decision, r.reason);
  assert.equal(r.authorityGranted, false);
  assert.equal(r.remoteEffects, 0);
  assert.equal(r.externalVerification, 'NOT_EXECUTED');
  assert.equal(r.mode, 'SYNTHETIC_ONLY');
}
test('FP16 reciprocal pair matches offline regardless of summary order', () => {
  const f = sample();
  check(f, 'MATCH_IN_MODEL');
  f.account.works.group[0]['work-summary'].reverse();
  f.version.data.attributes.relatedIdentifiers[0].relatedIdentifier = 'https://doi.org/10.5072/ZENODO.101';
  check(f, 'MATCH_IN_MODEL');
  check(f, 'BLOCKED', {...expected, conceptId: 102});
});
test('FP16 pending observations never authorize another deposit', () => {
  for (const key of ['version', 'concept', 'account']) check({...sample(), [key]: null}, 'PENDING');
  const f = sample();
  f.account.works.group[0]['work-summary'].pop();
  check(f, 'PENDING');
  f.concept.data.attributes.creators = [];
  check(f, 'BLOCKED');
});
test('FP16 each DataCite direction requires exact target, type, creator and identity', () => {
  for (const key of ['version', 'concept']) {
    for (const mutate of [
      a => { a.creators = []; }, a => { a.url += '1'; }, a => { a.doi = doi(999); },
      a => { a.relatedIdentifiers[0].relatedIdentifier = doi(999); },
      a => { a.relatedIdentifiers[0].relatedIdentifierType = 'URL'; },
      a => { a.relatedIdentifiers.push(a.relatedIdentifiers[0]); },
      a => { a.relatedIdentifiers[0].relationType = key === 'version' ? 'HasVersion' : 'IsVersionOf'; }
    ]) {
      const f = sample();
      mutate(f[key].data.attributes);
      check(f, 'BLOCKED');
    }
    const f = sample();
    f[key].data.attributes.state = 'registered';
    check(f, 'PENDING');
    f[key].data.attributes.state = 'findable';
    f[key].data.attributes.relatedIdentifiers = [];
    check(f, 'PENDING');
  }
});
test('FP16 ORCID client identity and account must agree for both entries', () => {
  check({...sample(), account: {...sample().account, orcid: 'other'}}, 'BLOCKED');
  for (const index of [0, 1]) {
    for (const field of ['path', 'uri', 'host']) {
      const f = sample();
      f.account.works.group[0]['work-summary'][index].source['source-client-id'][field] = 'other';
      check(f, 'BLOCKED');
    }
    const f = sample();
    f.account.works.group[0]['work-summary'][index].source['source-name'].value = 'Manual';
    check(f, 'BLOCKED');
  }
});
test('FP16 split groups, duplicate summaries and incorrect cross references are blocked', () => {
  for (const mutate of [
    (s, g) => g.push({'work-summary': [s.pop()]}), s => s.push(s[0]),
    s => { s[1] = s[0]; }, s => { s[0]['external-ids']['external-id'][1]['external-id-value'] = doi(999); },
    s => { s[1]['external-ids']['external-id'][0]['external-id-relationship'] = 'part-of'; }
  ]) {
    const f = sample();
    const groups = f.account.works.group;
    mutate(groups[0]['work-summary'], groups);
    check(f, 'BLOCKED');
  }
});
