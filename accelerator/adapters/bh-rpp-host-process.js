'use strict';

// One offline fixture per child. Correlation and process separation only.
const {createHash, randomUUID} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const hash = s => createHash('sha256').update(s).digest('hex');
const validHash = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const profileSha256 = '9100f46f924247a003881e9bccc3802574b139553e9a716c8d3922197ba124c2';
const policySha256 = 'cb3d07ac82638299695af194f10daeec210f609e14dad838d24de58a85ab70f5';
const schema = 'bh.rpp.offline-host-process.v1';
const limit = 2048;
function requireValid(ok) {
  if (!ok) throw new Error('OFFLINE_HOST_UNVERIFIED');
}

function envelope(input, nonce) {
  const {manifestSha256, approvalSha256, depositId, versionDoi, expiresAt} = input;
  requireValid(validHash(manifestSha256) && validHash(approvalSha256) &&
    Number.isSafeInteger(depositId) && depositId > 0 && versionDoi === '10.5072/zenodo.' + depositId &&
    typeof expiresAt === 'string' && Date.parse(expiresAt) > Date.now() &&
    new Date(expiresAt).toISOString() === expiresAt &&
    typeof nonce === 'string' && /^[a-f0-9-]{36}$/.test(nonce));
  return JSON.stringify({schema, nonce, manifestSha256, approvalSha256, depositId, versionDoi, expiresAt});
}

function expectedDecision(bindingSha256) {
  requireValid(validHash(bindingSha256));
  return {mode:'SYNTHETIC_ONLY', decision:'OBSERVED_OFFLINE_FIXTURE', reason:null, bindingSha256,
    policySha256, profileSha256, fixtureCalls:1, externalVerification:'NOT_EXECUTED',
    authenticatedAccount:false, publicationAuthorityGranted:false, globalGreen:false};
}

function verifyResponse(text, requestHash, childPid) {
  requireValid(typeof text === 'string' && text.length <= limit && Number.isSafeInteger(childPid) &&
    childPid > 0 && childPid !== process.pid && validHash(requestHash));
  const parsed = JSON.parse(text);
  const receipt = expectedDecision(parsed?.receipt?.bindingSha256);
  requireValid(text === JSON.stringify({schema, requestHash, childPid, receipt}));
  return Object.freeze({...receipt, boundary:'OFFLINE_CHILD_PROCESS', requestHash});
}

function readThroughChild(input) {
  try {
    const request = envelope(input, randomUUID());
    const started = Date.now();
    const child = spawnSync(process.execPath, [__filename, '--fixture-only'], {
      input:request, encoding:'utf8', timeout:5000, maxBuffer:limit, killSignal:'SIGKILL',
      shell:false, windowsHide:true, env:{}, cwd:__dirname
    });
    const finished = Date.now();
    requireValid(!child.error && child.signal === null && child.status === 0 && child.stderr === '' &&
      finished >= started && finished < Date.parse(input.expiresAt));
    return verifyResponse(child.stdout, hash(request), child.pid);
  } catch {
    return Object.freeze({mode:'SYNTHETIC_ONLY',decision:'BLOCKED',reason:'OFFLINE_HOST_UNVERIFIED',
      externalVerification:'NOT_EXECUTED', authenticatedAccount:false,
      publicationAuthorityGranted:false,globalGreen:false});
  }
}

async function executeFixture() {
  requireValid(process.argv.length === 3 && process.argv[2] === '--fixture-only');
  let text = '';
  for await (const chunk of process.stdin) {
    requireValid(chunk.length + text.length <= limit);
    text += chunk.toString('utf8');
  }
  const input = JSON.parse(text);
  requireValid(text === envelope(input,input.nonce));
  const {openSyntheticHost} = require('./bh-rpp-synthetic-host');
  const session = openSyntheticHost(input);
  const request = JSON.stringify(session.request);
  const receipt = await session.read(request);
  requireValid(JSON.stringify(receipt) === JSON.stringify(expectedDecision(hash(request))));
  process.stdout.write(JSON.stringify({schema,requestHash:hash(text),childPid:process.pid,receipt}));
}

if (require.main === module) {
  executeFixture().catch(() => { process.exitCode = 1; });
}
module.exports = Object.freeze({readThroughChild, verifyResponse});
