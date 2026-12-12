'use strict';

// Offline RPP-07 reference case. Exactly one version, one concept, one creator.
// Source metadata is synthetic evidence and cannot authenticate a caller.
const model = require('./platform-response-model');
const client = '0000-0001-8099-6984';
const normalize = value => typeof value === 'string'
  ? value.replace(/^https:\/\/doi\.org\//i, '').toLowerCase() : null;
const report = (decision, reason) => Object.freeze({
  decision, reason, mode: 'SYNTHETIC_ONLY', externalVerification: 'NOT_EXECUTED',
  authorityGranted: false, remoteEffects: 0
});
const block = reason => report('BLOCKED', reason);
const pending = reason => report('PENDING', reason);

function checkRecord(expected, record, relation, target) {
  const match = model.datacite(expected, record);
  if (match.decision === 'BLOCKED' || record === null) return match;
  const links = record.data.attributes.relatedIdentifiers;
  if (links === undefined) return pending('RELATION_NOT_OBSERVED');
  if (!Array.isArray(links) || links.some(link => typeof link?.relationType !== 'string'))
    return block('INVALID_RELATIONS');
  const pair = links.filter(link => ['IsVersionOf', 'HasVersion'].includes(link.relationType));
  if (!pair.length) return pending('RELATION_NOT_OBSERVED');
  if (pair.length !== 1 || pair[0].relationType !== relation ||
      pair[0].relatedIdentifierType !== 'DOI' || normalize(pair[0].relatedIdentifier) !== target)
    return block('PAIR_RELATION_MISMATCH');
  return match;
}

function checkGroup(account, version, concept) {
  const visibility = model.orcidWorks(version, account);
  if (visibility.decision === 'BLOCKED') return visibility;
  const seen = new Set();
  let sharedGroup;
  for (const group of account.works.group) {
    for (const work of group['work-summary']) {
      const ids = work['external-ids']['external-id'].filter(x => x?.['external-id-type'] === 'doi');
      const value = id => normalize(id['external-id-value']);
      if (!ids.some(id => [version.doi, concept.doi].includes(value(id)))) continue;
      const source = work.source;
      const id = source?.['source-client-id'];
      if (source?.['source-name']?.value !== 'DataCite' || source['source-orcid'] != null ||
          id?.path !== client || id.host !== 'orcid.org' || id.uri !== 'https://orcid.org/client/' + client)
        return block('SOURCE_MISMATCH');
      const self = ids.filter(x => x['external-id-relationship'] === 'self');
      const related = ids.filter(x => x['external-id-relationship'] === 'version-of');
      if (ids.length !== 2 || self.length !== 1 || related.length !== 1 ||
          new Set(ids.map(value)).size !== 2 ||
          !ids.every(x => [version.doi, concept.doi].includes(value(x))))
        return block('ORCID_PAIR_MISMATCH');
      if ((sharedGroup && sharedGroup !== group) || seen.has(value(self[0])))
        return block('AMBIGUOUS_ORCID_PAIR');
      sharedGroup = group;
      seen.add(value(self[0]));
    }
  }
  return seen.size === 2 ? report('MATCH_IN_MODEL', 'GROUP_IN_MODEL') : pending('INCOMPLETE_GROUP');
}

function verifyPair(expected, fixture) {
  const {versionId, conceptId, orcid} = expected || {};
  if (![versionId, conceptId].every(x => Number.isSafeInteger(x) && x > 0) ||
      versionId === conceptId || !fixture) return block('INVALID_PAIR');
  const identity = id => ({doi: '10.5072/zenodo.' + id, orcid,
    recordUrl: 'https://sandbox.zenodo.org/records/' + id});
  const version = identity(versionId);
  const concept = identity(conceptId);
  const checks = [
    checkRecord(version, fixture.version, 'IsVersionOf', concept.doi),
    checkRecord(concept, fixture.concept, 'HasVersion', version.doi),
    fixture.account === null ? pending('NO_ACCOUNT') : checkGroup(fixture.account, version, concept)
  ];
  return checks.find(x => x.decision === 'BLOCKED') ||
    checks.find(x => x.decision === 'PENDING') || report('MATCH_IN_MODEL', 'FP16_PAIR_IN_MODEL');
}

module.exports = Object.freeze({verifyPair});
