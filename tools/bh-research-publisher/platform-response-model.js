'use strict';

// Narrow response validators for synthetic fixtures. No HTTP, credentials,
// authorization, file writes or claims of external observation.
const result=(decision,reason,extra={})=>Object.freeze({
  mode:'SYNTHETIC_ONLY',decision,reason,authorityGranted:false,remoteEffects:0,
  externalVerification:'NOT_EXECUTED',...extra
});
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string'&&x.length>0&&x.length<=512&&x.trim()===x;
const hash=x=>typeof x==='string'&&x.length===40&&/^[a-f0-9]{40}$/.test(x);
const doi=x=>str(x)&&/^10\.\d{4,9}\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(x)&&!x.includes('..');
const orcid=x=>typeof x==='string'&&x.length===19&&/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(x);
const normalizeDoi=x=>typeof x==='string'?x.replace(/^https:\/\/doi\.org\//i,'').toLowerCase():null;
const positive=x=>Number.isSafeInteger(x)&&x>0;
const block=reason=>result('BLOCKED',reason);
const pending=reason=>result('PENDING',reason);

function github(expected,repo,ref){
  if(!object(expected)||!str(expected.slug)||!hash(expected.commit)||!str(expected.ref)||
     !object(repo)||!object(ref)||!object(ref.object))return block('INVALID_GITHUB_FIXTURE');
  if(repo.full_name!==expected.slug||ref.ref!==expected.ref||ref.object.type!=='commit'||
     ref.object.sha!==expected.commit)return block('GITHUB_IDENTITY_MISMATCH');
  return result('MATCH_IN_MODEL','EXACT_REF_AND_COMMIT');
}

function zenodoDraft(expected,response){
  if(!object(expected)||expected.environment!=='sandbox'||!positive(expected.owner)||
     !positive(expected.draftId)||!object(response))return block('INVALID_ZENODO_FIXTURE');
  if(response.id!==expected.draftId||response.owner!==expected.owner||
     response.submitted!==false||response.state!=='unsubmitted')return block('ZENODO_DRAFT_MISMATCH');
  if(!object(response.metadata))return block('INVALID_ZENODO_METADATA');
  const reservation=response.metadata.prereserve_doi;
  if(reservation===undefined||reservation===null||reservation===false)
    return pending('RESERVATION_NOT_OBSERVED');
  if(!object(reservation)||reservation.recid!==expected.draftId||!doi(reservation.doi)||
     !reservation.doi.startsWith('10.5072/zenodo.')||reservation.doi!=='10.5072/zenodo.'+expected.draftId||
     (expected.reservedDoi!==undefined&&expected.reservedDoi!==reservation.doi))
    return block('ZENODO_RESERVATION_MISMATCH');
  return result('MATCH_IN_MODEL','SAME_SYNTHETIC_DRAFT_AND_DOI',{reservedDoi:reservation.doi});
}

function datacite(expected,response){
  if(!object(expected)||!doi(expected.doi)||!orcid(expected.orcid)||!str(expected.recordUrl))
    return block('INVALID_DATACITE_EXPECTATION');
  if(response===null)return pending('DOI_NOT_OBSERVED');
  const data=response?.data,a=data?.attributes;
  if(!object(data)||data.type!=='dois'||!object(a))return block('INVALID_DATACITE_FIXTURE');
  if(normalizeDoi(data.id)!==expected.doi.toLowerCase()||normalizeDoi(a.doi)!==expected.doi.toLowerCase()||
     a.url!==expected.recordUrl)return block('DATACITE_IDENTITY_MISMATCH');
  if(a.state!=='findable')return pending('DATACITE_NOT_FINDABLE');
  if(!Array.isArray(a.creators))return block('INVALID_DATACITE_CREATORS');
  const found=a.creators.some(c=>Array.isArray(c?.nameIdentifiers)&&c.nameIdentifiers.some(n=>
    n?.nameIdentifierScheme==='ORCID'&&[expected.orcid,'https://orcid.org/'+expected.orcid].includes(n.nameIdentifier)));
  return found?result('MATCH_IN_MODEL','FINDABLE_WITH_EXPECTED_CREATOR'):block('DATACITE_CREATOR_MISMATCH');
}

function orcidWorks(expected,response){
  if(!object(expected)||!doi(expected.doi)||!orcid(expected.orcid)||!object(response)||
     response.orcid!==expected.orcid||!Array.isArray(response.works?.group))return block('INVALID_ORCID_FIXTURE');
  // The envelope's account identity is synthetic. A real adapter must bind it
  // to the authenticated request; the works endpoint itself is not that proof.
  let found=false;
  for(const group of response.works.group){
    if(!Array.isArray(group?.['work-summary']))return block('INVALID_ORCID_GROUP');
    for(const work of group['work-summary']){
      const ids=work?.['external-ids']?.['external-id'];
      if(!Array.isArray(ids))return block('INVALID_ORCID_IDENTIFIERS');
      if(ids.some(x=>x?.['external-id-type']==='doi'&&x['external-id-relationship']==='self'&&
         normalizeDoi(x['external-id-value'])===expected.doi.toLowerCase()))found=true;
    }
  }
  return found?result('MATCH_IN_MODEL','SELF_DOI_IN_EXPECTED_WORKS'):pending('ORCID_WORK_NOT_OBSERVED');
}
module.exports=Object.freeze({github,zenodoDraft,datacite,orcidWorks});
