'use strict';

// Offline reservation recovery model. Inputs are synthetic observations, NOT
// authenticated Zenodo receipts. No credential, network, disk or effect access.
// A proposed intent is never an authorization or a command to execute.
const phases = Object.freeze(['UNBOUND','CREATE_INTENT','DRAFT_BOUND','RESERVE_INTENT','DOI_BOUND']);
const bindingKeys = ['logicalKey','manifestSha256','environment','accountRef'];
function fail(code) { throw new Error(code); }
function exact(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      JSON.stringify(Object.keys(value).sort()) !== JSON.stringify([...keys].sort())) fail('INVALID_SHAPE');
}
function hash(value) {
  return typeof value === 'string' && value.length === 64 && /^[a-f0-9]{64}$/.test(value);
}
function textId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128 &&
    /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value) && value.trim() === value;
}
function doi(value) {
  return typeof value === 'string' && value.length <= 200 &&
    /^10\.\d{4,9}\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(value) &&
    !value.includes('..') && value.trim() === value;
}
function validateBinding(b) {
  exact(b, bindingKeys);
  if (!hash(b.logicalKey) || !hash(b.manifestSha256) || b.environment !== 'sandbox' ||
      !textId(b.accountRef)) fail('INVALID_SYNTHETIC_BINDING');
}
function sameBinding(a,b) {
  return bindingKeys.every(key => a[key] === b[key]);
}
function state(binding, phase, draftId = null, reservedDoi = null) {
  return Object.freeze({schema:'bh.rpp.reservation_model.v1', mode:'SYNTHETIC_ONLY',
    binding:Object.freeze({...binding}), phase, draftId, reservedDoi});
}
function initial(binding) {
  validateBinding(binding);
  return state(binding,'UNBOUND');
}
function validateState(s) {
  exact(s,['schema','mode','binding','phase','draftId','reservedDoi']);
  validateBinding(s.binding);
  if (s.schema !== 'bh.rpp.reservation_model.v1' || s.mode !== 'SYNTHETIC_ONLY' ||
      !phases.includes(s.phase)) fail('INVALID_STATE');
  if (['UNBOUND','CREATE_INTENT'].includes(s.phase) ? s.draftId !== null : !textId(s.draftId)) fail('INVALID_DRAFT_ID');
  if (s.phase === 'DOI_BOUND' ? !doi(s.reservedDoi) : s.reservedDoi !== null) fail('INVALID_RESERVED_DOI');
}
function validateObservation(o) {
  exact(o,['mode','binding','kind','draftId','reservedDoi']);
  validateBinding(o.binding);
  if (o.mode !== 'SYNTHETIC_ONLY' || !['ABSENT','DRAFT','UNKNOWN','MULTIPLE','PUBLISHED'].includes(o.kind)) fail('INVALID_OBSERVATION');
  if (['DRAFT','PUBLISHED'].includes(o.kind)) {
    if (!textId(o.draftId) || (o.reservedDoi !== null && !doi(o.reservedDoi))) fail('INVALID_OBSERVATION_IDENTITY');
  } else if (o.draftId !== null || o.reservedDoi !== null) fail('INVALID_OBSERVATION_IDENTITY');
}
function assess(s,o) {
  validateState(s);
  validateObservation(o);
  const result = (decision, reason, next = s) => Object.freeze({
    mode:'SYNTHETIC_ONLY', decision, reason, proposedState:state(next.binding,next.phase,next.draftId,next.reservedDoi),
    authorityGranted:false, remoteEffects:0, productionReservation:'NOT_EXECUTED'
  });
  if (!sameBinding(s.binding,o.binding)) return result('BLOCKED','BINDING_MISMATCH');
  if (o.kind === 'UNKNOWN' || o.kind === 'MULTIPLE') return result('BLOCKED','OBSERVATION_AMBIGUOUS');
  if (o.kind === 'PUBLISHED') return result('BLOCKED','PUBLISHED_REQUIRES_SEPARATE_VERIFICATION');
  if (s.draftId !== null && (o.kind !== 'DRAFT' || o.draftId !== s.draftId))
    return result('BLOCKED','DRAFT_IDENTITY_MISMATCH');
  if (s.phase === 'UNBOUND') {
    if (o.kind !== 'ABSENT') return result('BLOCKED','UNOWNED_DRAFT_REQUIRES_RECONCILIATION');
    return result('PROPOSE_CREATE_INTENT','NO_EFFECT_AUTHORIZED',state(s.binding,'CREATE_INTENT'));
  }
  if (s.phase === 'CREATE_INTENT') {
    // A crash can happen before or after a create. Never propose another create.
    if (o.kind !== 'DRAFT') return result('BLOCKED','CREATE_OUTCOME_UNRESOLVED');
    return result('PROPOSE_BIND_DRAFT','RECONCILED_SYNTHETIC_DRAFT',
      o.reservedDoi ? state(s.binding,'DOI_BOUND',o.draftId,o.reservedDoi) : state(s.binding,'DRAFT_BOUND',o.draftId));
  }
  if (s.phase === 'DRAFT_BOUND') {
    if (o.reservedDoi) return result('PROPOSE_BIND_DOI','EXISTING_SYNTHETIC_RESERVATION',state(s.binding,'DOI_BOUND',s.draftId,o.reservedDoi));
    return result('PROPOSE_RESERVE_INTENT','NO_EFFECT_AUTHORIZED',state(s.binding,'RESERVE_INTENT',s.draftId));
  }
  if (s.phase === 'RESERVE_INTENT') {
    // No retry of reservation after an ambiguous effect; only readback.
    if (!o.reservedDoi) return result('BLOCKED','RESERVATION_OUTCOME_UNRESOLVED');
    return result('PROPOSE_BIND_DOI','RECONCILED_SYNTHETIC_RESERVATION',state(s.binding,'DOI_BOUND',s.draftId,o.reservedDoi));
  }
  if (o.reservedDoi !== s.reservedDoi) return result('BLOCKED','DOI_IDENTITY_MISMATCH');
  return result('SAME_DOI_CONFIRMED_IN_MODEL','NO_NEW_EFFECT');
}

module.exports = Object.freeze({initial,assess});
