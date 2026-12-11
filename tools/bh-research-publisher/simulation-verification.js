'use strict';

const {keys, readJson} = require('./core');
const model = require('./platform-response-model');

function readFixture(filename) {
  const {value} = readJson(filename);
  keys(value, ['schema','github','zenodo','datacite','orcid']);
  if (value.schema !== 'bh.rpp.synthetic-platform-fixture.v1' ||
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
  const status = results.some(result => result.decision === 'BLOCKED') ? 'BLOCKED' :
    results.every(result => result.decision === 'MATCH_IN_MODEL') ? 'MATCH_IN_MODEL' : 'PENDING';
  return {status, externalVerification: 'NOT_EXECUTED', github, zenodo, datacite, orcid};
}

module.exports = Object.freeze({readFixture, verify});
