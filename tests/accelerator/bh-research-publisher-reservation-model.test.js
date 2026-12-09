'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {initial,assess} = require('../../tools/bh-research-publisher/reservation-model');
const binding = Object.freeze({logicalKey:'a'.repeat(64),manifestSha256:'b'.repeat(64),environment:'sandbox',accountRef:'synthetic-account'});
const exampleDoi = '10.99999/synthetic-rpp-only';
const obs = (kind,draftId=null,reservedDoi=null,b=binding) =>
  ({mode:'SYNTHETIC_ONLY',binding:b,kind,draftId,reservedDoi});
const createIntent = () => assess(initial(binding),obs('ABSENT')).proposedState;
const bound = () => assess(createIntent(),obs('DRAFT','draft-1')).proposedState;
const reserveIntent = () => assess(bound(),obs('DRAFT','draft-1')).proposedState;
test('RPP model proposes intent but never grants effect authority',()=>{
  const x=assess(initial(binding),obs('ABSENT'));
  assert.equal(x.decision,'PROPOSE_CREATE_INTENT');
  assert.equal(x.proposedState.phase,'CREATE_INTENT');
  assert.equal(x.authorityGranted,false);
  assert.equal(x.remoteEffects,0);
  assert.equal(x.productionReservation,'NOT_EXECUTED');
  assert.ok(Object.isFrozen(x.proposedState.binding));
});
test('RPP interrupted creation never proposes duplicate creation',()=>{
  const s=createIntent();
  for(const k of ['ABSENT','UNKNOWN','MULTIPLE']){
    const x=assess(s,obs(k));
    assert.equal(x.decision,'BLOCKED');
    assert.equal(x.proposedState.phase,'CREATE_INTENT');
  }
  assert.equal(assess(s,obs('DRAFT','draft-1')).proposedState.draftId,'draft-1');
});
test('RPP interrupted reservation reconciles the same draft and DOI',()=>{
  const s=reserveIntent();
  assert.equal(assess(s,obs('DRAFT','draft-1')).decision,'BLOCKED');
  const x=assess(s,obs('DRAFT','draft-1',exampleDoi));
  assert.equal(x.decision,'PROPOSE_BIND_DOI');
  const reopened=JSON.parse(JSON.stringify(x.proposedState));
  const replay=assess(reopened,obs('DRAFT','draft-1',exampleDoi));
  assert.equal(replay.decision,'SAME_DOI_CONFIRMED_IN_MODEL');
  assert.equal(replay.remoteEffects,0);
  assert.equal(replay.proposedState.reservedDoi,exampleDoi);
});
test('RPP refuses mismatched draft, DOI, account, manifest and logical key',()=>{
  const s=assess(reserveIntent(),obs('DRAFT','draft-1',exampleDoi)).proposedState;
  for(const o of [obs('DRAFT','draft-2',exampleDoi),obs('DRAFT','draft-1','10.99999/other'),
    obs('DRAFT','draft-1'),obs('ABSENT'),
    ...['accountRef','manifestSha256','logicalKey'].map(k=>obs('DRAFT','draft-1',exampleDoi,
      {...binding,[k]:k==='accountRef'?'other':'c'.repeat(64)}))]){
    const x=assess(s,o);
    assert.equal(x.decision,'BLOCKED');
    assert.equal(x.proposedState.reservedDoi,exampleDoi);
  }
});
test('RPP refuses unowned drafts and does not treat published state as reservation success',()=>{
  assert.equal(assess(initial(binding),obs('DRAFT','draft-1')).decision,'BLOCKED');
  assert.equal(assess(createIntent(),obs('PUBLISHED','draft-1',exampleDoi)).decision,'BLOCKED');
});
test('RPP model rejects production bindings and injected authority or invalid states',()=>{
  assert.throws(()=>initial({...binding,environment:'production'}),/INVALID_SYNTHETIC_BINDING/);
  assert.throws(()=>assess({...createIntent(),authorityGranted:true},obs('ABSENT')),/INVALID_SHAPE/);
  assert.throws(()=>assess({...bound(),reservedDoi:exampleDoi},obs('DRAFT','draft-1')),/INVALID_RESERVED_DOI/);
  assert.throws(()=>assess(createIntent(),obs('DRAFT','draft-1','invalid')),/INVALID_OBSERVATION_IDENTITY/);
  assert.throws(()=>assess(createIntent(),{...obs('ABSENT'),mode:'REAL'}),/INVALID_OBSERVATION/);
});
