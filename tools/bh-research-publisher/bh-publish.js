#!/usr/bin/env node
'use strict';

const { plan } = require('./core');
const args = process.argv.slice(2);
try {
  if (args.length !== 2 || args[0] !== '--manifest' || !args[1]) throw new Error('PLAN_ONLY_USAGE');
  process.stdout.write(JSON.stringify(plan(args[1]), null, 2) + '\n');
} catch (error) {
  // Do not print arbitrary exception content, filesystem paths or source text.
  const code = /^[A-Z_]{3,64}$/.test(error.message) ? error.message : 'LOCAL_VALIDATION_FAILED';
  process.stderr.write('BLOCKED: ' + code + '\nUsage: node tools/bh-research-publisher/bh-publish.js --manifest publication.json\n');
  process.exitCode = 1;
}
