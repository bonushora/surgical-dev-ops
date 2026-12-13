#!/usr/bin/env node
'use strict';

const { plan } = require('./core');
const {requestFor, runWithHost} = require('./simulation');
const args = process.argv.slice(2);
async function main() {
  let result;
  if (args.length === 1 && args[0] === '--host-readiness') {
    result = require('../../accelerator/adapters/bh-rpp-linux-policy').readiness();
  } else if (args.length === 2 && args[0] === '--manifest' && args[1]) {
    result = plan(args[1]);
  } else if (args.length === 3 && args[0] === '--simulation-request' && args[1] === '--manifest' && args[2]) {
    result = requestFor(args[2]);
  } else if (['--simulate','--simulate-once','--simulate-custodied'].includes(args[0]) && [9,11].includes(args.length) &&
      ['--manifest','--approval','--journal','--observe'].every((flag,i) => args[i*2+1] === flag && args[i*2+2]) &&
      (args.length === 9 || (args[9] === '--platform-fixture' && args[10]))) {
    result = await runWithHost(args[2], args[4], args[6], args[8], args[10], args[0] === '--simulate-custodied' ? 'custody' : args[0] === '--simulate-once');
  } else {
    throw new Error('PLAN_ONLY_USAGE');
  }
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  if (result.status === 'BLOCKED') process.exitCode = 1;
}

main().catch(error => {
  // Do not print arbitrary exception content, filesystem paths or source text.
  const code = /^[A-Z_]{3,64}$/.test(error.message) ? error.message : 'LOCAL_VALIDATION_FAILED';
  if (['--simulate','--simulate-once','--simulate-custodied'].includes(args[0])) {
    process.stdout.write(JSON.stringify({
      schema: 'bh.rpp.synthetic-report.v1',
      mode: 'SYNTHETIC_ONLY',
      status: 'BLOCKED',
      reason: code,
      operationalStatus: 'BLOCKED',
      publicationAuthorityGranted: false,
      additionalCostBRL: 0,
      remoteEffects: 0
    }, null, 2) + '\n');
  }
  process.stderr.write('BLOCKED: ' + code + '\nUsage: node tools/bh-research-publisher/bh-publish.js --manifest publication.json\n');
  process.exitCode = 1;
});
