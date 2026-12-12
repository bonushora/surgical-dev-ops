'use strict';

const {keys, readJson} = require('./core');
const model = require('./platform-response-model');

const {verifyPair} = require('./fp16-doi-pair-model');
const pairSchema = 'bh.rpp.synthetic-platform-fixture.v2';

// Pin the concept in the approved source, never in the observed platform data.
function conceptFor(manifest) {
  const links = manifest.metadata.relations.filter(r => /^isversionof$/i.test(r.type));
  if (!links.length) return null;
  const match = /^10\.5072\/zenodo\.([1-9][0-9]{0,14})$/.exec(links[0].doi);
  if (!match || links.length !== 1 || manifest.authors.length !== 1 ||
      manifest.metadata.relations.some(r => /^hasversion$/i.test(r.type))) {
    throw new Error('UNSUPPORTED_CONCEPT_BINDING');
  }
  return Number(match[1]);
}

function readFixture(filename, manifest) {
  const {value} = readJson(filename);
  const pair = value?.schema === pairSchema;
  if (pair !== (conceptFor(manifest) !== null)) throw new Error('PAIR_SCHEMA_MISMATCH');
  keys(value, ['schema','github','zenodo','datacite','orcid', ...(pair ? ['concept'] : [])]);
  if ((!pair && value.schema !== 'bh.rpp.synthetic-platform-fixture.v1') ||
      !Array.isArray(value.orcid) || value.orcid.length > 32) throw new Error('INVALID_PLATFORM_FIXTURE');
  if (value.github !== null) keys(value.github, ['repository','ref']);
  const unique = new Set();
  for (const account of value.orcid) {
    keys(account, ['orcid','works']);
    if (typeof account.orcid !== 'string' || unique.has(account.orcid)) throw new Error('INVALID_ORCID_FIXTURE');
    unique.add(account.orcid);
  }
  return value;
}

function pending(reason) {
  return {decision: 'PENDING', reason};
}

function verify(fixture, derived, manifest) {
  if (!fixture || !derived) {
    return {status: fixture ? 'PENDING' : 'NOT_EXECUTED',
      reason: fixture ? 'DOI_NOT_BOUND_IN_MODEL' : 'NO_PLATFORM_FIXTURE',
      externalVerification: 'NOT_EXECUTED'};
  }
  const {repository, authors} = manifest;
  const doi = derived.versionDoi;
  const recordUrl = `https://sandbox.zenodo.org/records/${derived.draftId}`;
  const github = fixture.github ? model.github({
    slug: repository.slug, ref: repository.ref, commit: repository.sourceCommit
  }, fixture.github.repository, fixture.github.ref) : pending('GITHUB_FIXTURE_NOT_OBSERVED');
  const zenodo = fixture.zenodo !== null ? model.zenodoDraft({
    environment: 'sandbox', owner: 1, draftId: Number(derived.draftId), reservedDoi: doi
  }, fixture.zenodo) : pending('ZENODO_FIXTURE_NOT_OBSERVED');
  const datacite = authors.map(({orcid}) => model.datacite({doi, orcid, recordUrl}, fixture.datacite));
  const orcid = authors.map(author => {
    const account = fixture.orcid.find(item => item.orcid === author.orcid);
    return account ? model.orcidWorks({doi, orcid: author.orcid}, account) : pending('ORCID_ACCOUNT_NOT_OBSERVED');
  });
  const results = [github, zenodo, ...datacite, ...orcid];
  const conceptId = conceptFor(manifest);
  let pair;
  if (conceptId !== null || fixture.schema === pairSchema) {
    const versionId = Number(derived.draftId);
    if (conceptId === null || fixture.schema !== pairSchema ||
        doi !== '10.5072/zenodo.' + versionId || zenodo.decision === 'BLOCKED') {
      pair = {decision: 'BLOCKED', reason: 'RESERVATION_PAIR_MISMATCH'};
    } else {
      const author = authors[0].orcid;
      pair = verifyPair({versionId, conceptId, orcid: author}, {
        version: fixture.datacite, concept: fixture.concept,
        account: fixture.orcid.find(a => a.orcid === author) ?? null
      });
      if (pair.decision === 'MATCH_IN_MODEL' && zenodo.decision !== 'MATCH_IN_MODEL') {
        pair = pending('RESERVATION_NOT_CONFIRMED');
      }
    }
    results.push(pair);
  }
  const status = results.some(result => result.decision === 'BLOCKED') ? 'BLOCKED' :
    results.every(result => result.decision === 'MATCH_IN_MODEL') ? 'MATCH_IN_MODEL' : 'PENDING';
  return {status, externalVerification: 'NOT_EXECUTED', github, zenodo, datacite, orcid, ...(pair ? {pair} : {})};
}

module.exports = Object.freeze({conceptFor, readFixture, verify});
