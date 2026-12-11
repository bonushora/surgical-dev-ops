'use strict';

const fs = require('node:fs');
const {stripVTControlCharacters} = require('node:util');

const statuses = {'✔': 'PASS', '✖': 'FAIL', '﹣': 'SKIP'};
const counts = {
  'C3-F01': {PASS: 0, FAIL: 0, SKIP: 0},
  'C3-F02': {PASS: 0, FAIL: 0, SKIP: 0}
};
const runner = process.env.RUNNER_OS;
const windows = runner === 'Windows';
const windowsSkipReason = 'POSIX permission bits are unavailable on Windows';
const lines = stripVTControlCharacters(fs.readFileSync('native-test.log', 'utf8')).split(/\r?\n/);
const summaryIndex = lines.findIndex(line => /^ℹ tests \d+$/.test(line));
const outcomes = [];
const seen = new Set();
const problems = [];

if (summaryIndex < 0) problems.push('Node spec summary is missing');
if (!['Linux', 'Windows', 'macOS'].includes(runner)) problems.push('RUNNER_OS is unknown');

// Node repeats failed cases in the diagnostics after its summary.
for (const line of lines.slice(0, Math.max(summaryIndex, 0))) {
  const match = /^(✔|✖|﹣) (C3-F0[12]) (.+) \([\d.]+ms\)(?: # (.*))?$/.exec(line);
  if (!match) continue;
  const [, mark, control, name, note] = match;
  const identifier = `${control} ${name}`;
  const status = statuses[mark];
  outcomes.push(line);
  if (seen.has(identifier)) problems.push(`Duplicate result for ${identifier}`);
  seen.add(identifier);
  if (note?.startsWith('TODO')) {
    problems.push(`TODO result for ${identifier}`);
    continue;
  }
  counts[control][status]++;
  if (status === 'SKIP' && !(windows && control === 'C3-F02' && note === windowsSkipReason)) {
    problems.push(`Unexpected SKIP for ${identifier}`);
  }
}

const f01 = counts['C3-F01'];
const f02 = counts['C3-F02'];
if (f01.PASS !== 4 || f01.FAIL !== 0 || f01.SKIP !== 0) problems.push('C3-F01 requires four PASS results');
if (f02.PASS !== Number(!windows) || f02.FAIL !== 0 || f02.SKIP !== Number(windows)) {
  problems.push(windows ? 'C3-F02 requires one POSIX SKIP' : 'C3-F02 requires one POSIX PASS');
}

const tallies = Object.entries(counts).map(([control, {PASS, FAIL, SKIP}]) =>
  `${control} PASS=${PASS} FAIL=${FAIL} SKIP=${SKIP}`);
const report = [...outcomes, ...tallies, ...problems.map(problem => `ERROR ${problem}`)].join('\n') + '\n';
fs.writeFileSync('bh-rpp-c3-native.log', report);
process.stdout.write(report);
process.exitCode = problems.length === 0 ? 0 : 1;
