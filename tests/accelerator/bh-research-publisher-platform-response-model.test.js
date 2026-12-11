'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../../tools/bh-research-publisher/platform-response-model');
const doi='10.5072/zenodo.123';
const orcid='0000-0002-1825-0097';
const recordUrl='https://sandbox.zenodo.org/records/123';
test('RPP GitHub fixture requires exact repository, ref and commit',()=>{
 const e={slug:'example/research',ref:'refs/heads/main',commit:'a'.repeat(40)};
 const repo={full_name:e.slug},ref={ref:e.ref,object:{type:'commit',sha:e.commit}};
 assert.equal(api.github(e,repo,ref).decision,'MATCH_IN_MODEL');
 assert.equal(api.github(e,repo,{...ref,object:{...ref.object,sha:'b'.repeat(40)}}).decision,'BLOCKED');
 assert.equal(api.github(e,{full_name:'other/research'},ref).decision,'BLOCKED');
});
test('RPP Zenodo fixture binds reservation to exact sandbox draft and owner',()=>{
 const e={environment:'sandbox',owner:9,draftId:123};
 const d={id:123,owner:9,state:'unsubmitted',submitted:false,metadata:{prereserve_doi:{doi,recid:123}}};
 assert.equal(api.zenodoDraft(e,d).reservedDoi,doi);
 for(const x of [{...d,owner:10},{...d,submitted:true},{...d,id:124},
   {...d,metadata:{prereserve_doi:{doi:'10.5281/zenodo.123',recid:123}}},
   {...d,metadata:{prereserve_doi:{doi,recid:124}}}])
   assert.equal(api.zenodoDraft(e,x).decision,'BLOCKED');
 assert.equal(api.zenodoDraft({...e,environment:'production'},d).decision,'BLOCKED');
 assert.equal(api.zenodoDraft(e,{...d,metadata:{}}).decision,'PENDING');
 assert.equal(api.zenodoDraft({...e,reservedDoi:'10.5072/zenodo.124'},d).decision,'BLOCKED');
});
test('RPP DataCite fixture requires findable DOI, exact URL and creator ORCID',()=>{
 const e={doi,orcid,recordUrl};
 const a={doi,url:recordUrl,state:'findable',creators:[{nameIdentifiers:[{nameIdentifierScheme:'ORCID',nameIdentifier:'https://orcid.org/'+orcid}]}]};
 const wrap=attributes=>({data:{type:'dois',id:doi,attributes}});
 assert.equal(api.datacite(e,wrap(a)).decision,'MATCH_IN_MODEL');
 assert.equal(api.datacite(e,wrap({...a,state:'registered'})).decision,'PENDING');
 assert.equal(api.datacite(e,wrap({...a,url:'https://other.invalid'})).decision,'BLOCKED');
 assert.equal(api.datacite(e,wrap({...a,creators:[]})).decision,'BLOCKED');
 assert.equal(api.datacite(e,null).decision,'PENDING');
});
test('RPP ORCID fixture requires same account and self DOI, not related DOI',()=>{
 const e={doi,orcid};
 const wrap=(relationship,value=doi)=>({orcid,works:{group:[{'work-summary':[{'external-ids':{'external-id':[{'external-id-type':'doi','external-id-value':value,'external-id-relationship':relationship}]}}]}]}});
 const match=api.orcidWorks(e,wrap('self','https://doi.org/'+doi));
 assert.equal(match.decision,'MATCH_IN_MODEL');
 assert.equal(match.externalVerification,'NOT_EXECUTED');
 assert.equal(match.remoteEffects,0);
 assert.equal(match.authorityGranted,false);
 assert.equal(api.orcidWorks(e,wrap('part-of')).decision,'PENDING');
 assert.equal(api.orcidWorks(e,{...wrap('self'),orcid:'other'}).decision,'BLOCKED');
 assert.equal(api.orcidWorks(e,{orcid,works:{group:[]}}).decision,'PENDING');
});
