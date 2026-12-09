'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {probe}=require('../../tools/bh-research-publisher/sandbox-access');
const TOKEN='synthetic-token-not-a-secret';
function fake(status,body,headers={'content-type':'application/json'},complete=true){
  const observed=[];
  const request=(options,cb)=>{
    observed.push(options);
    const req=new EventEmitter();
    req.destroy=()=>{};
    req.end=()=>queueMicrotask(()=>{
      const res=new EventEmitter();
      Object.assign(res,{statusCode:status,headers,complete,destroy(){}});
      cb(res);
      res.emit('data',Buffer.from(body));
      res.emit('end');
    });
    return req;
  };
  return {request,observed};
}
test('sandbox access uses fixed TLS GET, no redirect or credential output',async()=>{
  const f=fake(200,JSON.stringify([{id:12,metadata:{title:'PRIVATE_FIXTURE'}}]));
  const x=await probe(TOKEN,f.request);
  assert.equal(f.observed.length,1);
  assert.equal(f.observed[0].hostname,'sandbox.zenodo.org');
  assert.equal(f.observed[0].method,'GET');
  assert.equal(f.observed[0].path,'/api/deposit/depositions?size=1&page=1');
  assert.equal(f.observed[0].rejectUnauthorized,true);
  assert.equal(f.observed[0].headers.Authorization,'Bearer '+TOKEN);
  assert.equal(x.mutationRequests,0);
  assert.equal(x.accountIdentity,'NOT_VERIFIED');
  assert.equal(x.doiReservation,'NOT_EXECUTED');
  assert.ok(!JSON.stringify(x).includes(TOKEN));
  assert.ok(!JSON.stringify(x).includes('PRIVATE_FIXTURE'));
});
test('sandbox access accepts an empty page but never establishes account identity',async()=>{
  const f=fake(200,'[]');
  const x=await probe(TOKEN,f.request);
  assert.equal(x.depositListingAccess,'OBSERVED');
  assert.equal(x.accountIdentity,'NOT_VERIFIED');
});
test('sandbox access rejects redirects, auth failures and rate limit without retry',async()=>{
  for(const [status,expected] of [[302,/REDIRECT_REFUSED/],[401,/ACCESS_DENIED/],[403,/ACCESS_DENIED/],[429,/RATE_LIMITED/],[500,/UNEXPECTED_HTTP_STATUS/]]){
    const f=fake(status,TOKEN,{'location':'https://zenodo.org/api'});
    await assert.rejects(probe(TOKEN,f.request),expected);
    assert.equal(f.observed.length,1);
  }
});
test('sandbox access refuses malformed, oversized and incomplete responses',async()=>{
  for(const [f,expected] of [
    [fake(200,'{}'),/UNEXPECTED_RESPONSE_SHAPE/],
    [fake(200,'['),/INVALID_JSON/],
    [fake(200,'[{"id":1},{"id":2}]'),/UNEXPECTED_RESPONSE_SHAPE/],
    [fake(200,'[]',{'content-type':'text/html'}),/UNEXPECTED_RESPONSE_FORMAT/],
    [fake(200,'x'.repeat(1024*1024+1)),/RESPONSE_LIMIT/],
    [fake(200,'[]',{'content-type':'application/json'},false),/RESPONSE_INCOMPLETE/]
  ]) await assert.rejects(probe(TOKEN,f.request),expected);
});
test('sandbox access refuses unsafe token before transport',async()=>{
  const f=fake(200,'[]');
  await assert.rejects(probe('bad\n'+TOKEN,f.request),/INVALID_TOKEN_FORMAT/);
  assert.equal(f.observed.length,0);
});
