#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const {probe}=require('./sandbox-access');
async function main() {
  if(process.argv.length!==2 || process.stdin.isTTY) throw new Error('PIPE_TOKEN_FROM_TRUSTED_HOST');
  const buffer=Buffer.alloc(514);
  let used=0;
  try {
    while(used<buffer.length) {
      const n=fs.readSync(0,buffer,used,buffer.length-used,null);
      if(n===0)break;
      used+=n;
    }
    if(used===buffer.length)throw new Error('TOKEN_INPUT_LIMIT');
    const token=buffer.subarray(0,used).toString('utf8').replace(/\r?\n$/,'');
    const outcome=await probe(token);
    process.stdout.write(JSON.stringify(outcome,null,2)+'\n');
  } finally { buffer.fill(0); }
}
main().catch(e=>{
  const allowed=['PIPE_TOKEN_FROM_TRUSTED_HOST','TOKEN_INPUT_LIMIT','INVALID_TOKEN_FORMAT',
    'DEADLINE_EXCEEDED','REDIRECT_REFUSED','ACCESS_DENIED','RATE_LIMITED','UNEXPECTED_HTTP_STATUS',
    'UNEXPECTED_RESPONSE_FORMAT','RESPONSE_LIMIT','RESPONSE_FAILED','RESPONSE_ABORTED',
    'RESPONSE_INCOMPLETE','INVALID_JSON','UNEXPECTED_RESPONSE_SHAPE','TRANSPORT_FAILED'];
  process.stderr.write('BLOCKED: '+(allowed.includes(e.message)?e.message:'HOST_PROBE_FAILED')+'\n');
  process.exitCode=1;
});
