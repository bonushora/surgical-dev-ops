'use strict';

const {isDeepStrictEqual} = require('node:util');
const {deriveDoiText, inspectManifest, keys, readJson, sha} = require('./core');
const {assess, initial} = require('./reservation-model');
const {step} = require('./synthetic-journal');
const {conceptFor, verify, readFixture} = require('./simulation-verification');

const accountRef = 'local-fixture';
const effects = Object.freeze(['record-local-intent','reconcile-fixture','derive-text']);
const dependencies = Object.freeze({
  UNBOUND: 'OBSERVE_ABSENCE_IN_MODEL',
  CREATE_INTENT: 'RECONCILE_DRAFT_IN_MODEL',
  DRAFT_BOUND: 'OBSERVE_RESERVATION_IN_MODEL',
  RESERVE_INTENT: 'RECONCILE_RESERVATION_IN_MODEL',
  DOI_BOUND: 'VERIFY_PLATFORM_FIXTURES'
});

function approvalRequest({manifest,result}) {
  if (manifest.environment !== 'sandbox') throw new Error('SYNTHETIC_SANDBOX_REQUIRED');
  if (!manifest.metadata) throw new Error('BILINGUAL_MANIFEST_REQUIRED');
  conceptFor(manifest);
  return {
    schema: 'bh.rpp.synthetic-approval.v1',
    mode: 'SYNTHETIC_ONLY',
    profile: result.profile,
    identity: result.identity,
    manifestSha256: result.manifestSha256,
    logicalKey: result.logicalKey,
    environment: result.environment,
    accountRef,
    destination: result.route,
    effects,
    additionalCostBRL: 0
  };
}

function requestFor(manifestPath) {
  const source = inspectManifest(manifestPath);
  return {plan: source.result, approvalRequest: approvalRequest(source)};
}

function checkApproval(approval, expected) {
  keys(approval, [...Object.keys(expected), 'expiresAt']);
  for (const [key, value] of Object.entries(expected)) {
    if (!isDeepStrictEqual(approval[key], value)) throw new Error('APPROVAL_BINDING_MISMATCH');
  }
  const expires = typeof approval.expiresAt === 'string' ? Date.parse(approval.expiresAt) : NaN;
  if (!Number.isFinite(expires) || new Date(expires).toISOString() !== approval.expiresAt) {
    throw new Error('INVALID_APPROVAL_EXPIRY');
  }
  if (Date.now() >= expires) throw new Error('APPROVAL_EXPIRED');
}

function readObservation(filename, binding) {
  const {value} = readJson(filename);
  keys(value, ['schema','expectedPhase','kind','draftId','reservedDoi']);
  if (value.schema !== 'bh.rpp.synthetic-observation.v1' ||
      (value.draftId !== null && (typeof value.draftId !== 'string' || !/^[1-9][0-9]{0,14}$/.test(value.draftId))) ||
      (value.reservedDoi !== null && value.reservedDoi !== `10.5072/zenodo.${value.draftId}`)) {
    throw new Error('INVALID_SYNTHETIC_FIXTURE');
  }
  const observation = {mode: 'SYNTHETIC_ONLY', binding, kind: value.kind,
    draftId: value.draftId, reservedDoi: value.reservedDoi};
  assess(initial(binding), observation);
  return {observation, expectedPhase: value.expectedPhase};
}

function deriveFiles(sources, doi) {
  return sources.map(({file, bytes}) => {
    const final = deriveDoiText(file, bytes, doi);
    return {path: file.path, role: file.role, license: file.license, doiSlots: file.doiSlots,
      sourceSha256: final.sourceSha256, finalSha256: final.finalSha256};
  });
}

function deriveManifest(source, state, files) {
  const manifest = {
    schema: 'bh.rpp.synthetic-derived-manifest.v1',
    mode: 'SYNTHETIC_ONLY',
    sourceManifestSha256: source.result.manifestSha256,
    identity: source.result.identity,
    draftId: state.draftId,
    versionDoi: state.reservedDoi,
    transformation: 'REPLACE_DECLARED_DOI_MARKERS_IN_UTF8',
    files
  };
  return {...manifest, sha256: sha(JSON.stringify(manifest))};
}

function verifiedProfile() {
  try {
    const loader = require('../../accelerator/core/containment-profile-loader');
    const profile = loader.loadContainmentProfile();
    if (profile.state === 'VERIFIED' && profile.schema === loader.PROFILE_SCHEMA &&
        profile.profileId === loader.PROFILE_ID && profile.createsAuthority === false &&
        profile.manifest.generation === 3 && profile.components.length === 8 &&
        profile.manifest.minimumRuntime === require('../../package.json').version &&
        profile.manifest.sha256 === '9100f46f924247a003881e9bccc3802574b139553e9a716c8d3922197ba124c2') {
      return {state: profile.state, id: profile.profileId, manifestSha256: profile.manifest.sha256,
        components: profile.components.length, createsAuthority: false};
    }
  } catch {
    // Keep file paths and arbitrary loader errors out of CLI reports.
  }
  throw new Error('PROFILE_NOT_VERIFIED');
}

function prepare(manifestPath, approvalFile, journalRoot, observationFile, platformFile, hostPolicy = null) {
  const containmentProfile = verifiedProfile();
  const source = inspectManifest(manifestPath);
  const expected = approvalRequest(source);
  const binding = {manifestSha256: expected.manifestSha256, logicalKey: expected.logicalKey,
    environment: expected.environment, accountRef: expected.accountRef};
  const {observation, expectedPhase} = readObservation(observationFile, binding);
  const fixture = platformFile ? readFixture(platformFile, source.manifest) : null;
  const approval = readJson(approvalFile);
  checkApproval(approval.value, expected);
  if (hostPolicy && (hostPolicy.manifestSha256 !== binding.manifestSha256 ||
      hostPolicy.approvalSha256 !== approval.sha256 ||
      fixture?.schema !== 'bh.rpp.synthetic-platform-fixture.v2' ||
      observation.draftId !== String(hostPolicy.depositId) ||
      observation.reservedDoi !== '10.5072/zenodo.' + hostPolicy.depositId)) {
    throw new Error('HOST_BINDING_MISMATCH');
  }
  // Validate derivation size and slots before recording the modeled DOI.
  const files = observation.reservedDoi && deriveFiles(source.sources, observation.reservedDoi);

  const checkpoint = step(journalRoot, binding, observation,
    {expectedPhase, approvalSha256: approval.sha256});
  const state = checkpoint.result.proposedState;
  const blocked = checkpoint.result.decision === 'BLOCKED';
  const derivedManifest = !blocked && state.phase === 'DOI_BOUND' ? deriveManifest(source, state, files) : null;
  const platformVerification = verify(fixture, derivedManifest, source.manifest);
  const report = {
    schema: 'bh.rpp.synthetic-report.v1',
    mode: 'SYNTHETIC_ONLY',
    status: blocked || platformVerification.status === 'BLOCKED' ? 'BLOCKED' : 'SYNTHETIC_RECORDED',
    containmentProfile,
    plan: source.result,
    approvalSha256: approval.sha256,
    checkpoint,
    derivedManifest,
    platformVerification,
    nextLocalAction: platformVerification.status === 'MATCH_IN_MODEL' ? 'NONE' : dependencies[state.phase],
    operationalStatus: 'BLOCKED',
    nextOperationalAction: 'QUALIFY_MEDIATED_SANDBOX_ACCESS',
    credentialMediation: 'EXTERNAL_BROKER_NOT_CONNECTED',
    publicationAuthorityGranted: false,
    additionalCostBRL: 0,
    remoteEffects: 0
  };
  return {report, expiresAt:approval.value.expiresAt};
}

function run(...args) {
  return prepare(...args).report;
}

async function runWithHost(source, approval, journal, observation, fixture, once = false) {
  const guard = once ? require('../../accelerator/adapters/bh-rpp-linux-policy') : null;
  let policy = null;
  const separate = once === 'custody';
  if (separate) {
    policy = guard.inspectPublisher();
  } else if (guard) {
    const ready = guard.readiness();
    if (ready.status !== 'OFFLINE_POLICY_OBSERVED') throw new Error(ready.reason);
    policy = guard.inspect();
  }
  const {report, expiresAt} = prepare(source, approval, journal, observation, fixture, policy);
  const v = report.platformVerification;
  if (report.status !== 'SYNTHETIC_RECORDED' || v.status !== 'MATCH_IN_MODEL' ||
      v.pair?.decision !== 'MATCH_IN_MODEL') return report;
  const derived = report.derivedManifest;
  if (!derived || derived.sourceManifestSha256 !== report.plan.manifestSha256 ||
      derived.versionDoi !== v.zenodo.reservedDoi) throw new Error('HOST_INPUT_MISMATCH');
  const {readThroughChild} = require('../../accelerator/adapters/bh-rpp-host-process');
  const request = {manifestSha256:derived.sourceManifestSha256,
    approvalSha256:report.approvalSha256, depositId:Number(derived.draftId),
    versionDoi:derived.versionDoi, expiresAt};
  if (guard) {
    const claim = separate ?
      await require('../../accelerator/adapters/bh-rpp-custody-client').consume(request, policy) :
      guard.consume(request, policy);
    request.expiresAt = claim.expiresAt;
    report.offlineConsumption = {status:'ATTEMPT_CONSUMED',policySha256:claim.policySha256,
      boundary: separate ? 'LOCAL_CUSTODY_SERVICE' : 'SAME_USER'};
  }
  const hostDecision = readThroughChild(request);
  if (hostDecision.decision !== 'OBSERVED_OFFLINE_FIXTURE') {
    return {...report, hostDecision, status:'BLOCKED', nextLocalAction:'REVIEW_HOST_DECISION'};
  }
  return {...report, hostDecision};
}

module.exports = Object.freeze({requestFor, run, runWithHost});
