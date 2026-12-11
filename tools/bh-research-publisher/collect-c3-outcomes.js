'use strict';

const fs = require('node:fs');
const path = require('node:path');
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
const primary = lines.slice(0, Math.max(summaryIndex, 0));

if (summaryIndex < 0) problems.push('Node spec summary is missing');
if (!['Linux', 'Windows', 'macOS'].includes(runner)) problems.push('RUNNER_OS is unknown');

// Node repeats failed cases in the diagnostics after its summary.
for (const line of primary) {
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

// The canonical log is otherwise private on success. Emit the individual
// skips and the two requested BH-RPP suites without running tests twice.
const focusFiles = [
  'tests/accelerator/bh-research-publisher-zenodo-sandbox-mediator.test.js',
  'tests/accelerator/bh-research-publisher-zenodo-wire-adapter.test.js'
];
const expected = new Map();
for (const file of focusFiles) {
  const source = fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
  const names = [...source.matchAll(/^test\('([^']+)',/gm)].map(match => match[1]);
  if (names.length === 0) problems.push(`No test declarations in ${file}`);
  for (const name of names) {
    if (expected.has(name)) problems.push(`Duplicate BH-RPP test declaration for ${name}`);
    expected.set(name, file);
  }
}
let skipCount = 0;
const focusSeen = new Set();
for (const line of primary) {
  const match = /^\s*(✔|✖|﹣) (.+) \([\d.]+ms\)(?: # (.*))?$/.exec(line);
  if (!match) continue;
  const [, marker, name, note] = match;
  const status = statuses[marker];
  if (status === 'SKIP') {
    skipCount++;
    process.stdout.write(`BH_RPP_NATIVE_SKIP ${JSON.stringify({name, note: note ?? null})}\n`);
  }
  if (expected.has(name)) {
    if (focusSeen.has(name) || status !== 'PASS' || note) problems.push(`Unqualified BH-RPP test result for ${name}`);
    focusSeen.add(name);
    process.stdout.write(`BH_RPP_NATIVE_TEST ${JSON.stringify({file: expected.get(name), name, status})}\n`);
  }
}
const skipTotals = lines.slice(Math.max(summaryIndex, 0)).flatMap(line => {
  const summary = /^ℹ skipped (\d+)$/.exec(line);
  return summary ? [Number(summary[1])] : [];
});
if (skipTotals.length !== 1 || skipTotals[0] !== skipCount) problems.push('Individual skips do not match the canonical summary');
if (focusSeen.size !== expected.size) problems.push('Missing individual BH-RPP suite results');
if (problems.length) process.stderr.write(problems.map(problem => `ERROR ${problem}\n`).join(''));
process.exitCode = problems.length === 0 ? 0 : 1;
