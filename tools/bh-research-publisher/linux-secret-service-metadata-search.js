#!/usr/bin/env node
'use strict';
// R6B-P1: fixed collection+item-label metadata probe only. No tokens, HTTP,
// D-Bus secret retrieval, unlock, mutation, or authority grant.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const ORIGIN = 'https://sandbox.zenodo.org';
const COLLECTION = 'BH-RPP';
const ITEM = 'BH-RPP-SANDBOX-v1.1';
const PYTHON = '/usr/bin/python3';
const HELPER = path.join(__dirname, 'linux-secret-service-label-helper.py');
const SCHEMA = 'bh.rpp.r6b.p1.fixed-label-helper-result.v1';
const ALLOWED_REASONS = new Set([
  'BLOCKED_COLLECTION_NOT_FOUND', 'BLOCKED_AMBIGUOUS_COLLECTION',
  'BLOCKED_ITEM_NOT_FOUND', 'BLOCKED_AMBIGUOUS_ITEM',
  'BLOCKED_MATCHED_ITEM_LOCKED', 'BLOCKED_UNVERIFIED_UNIQUE_LABEL_MATCH',
  'BLOCKED_INVALID_METADATA', 'BLOCKED_METADATA_QUERY_FAILED'
]);
const LABEL_HINT = `${COLLECTION}/${ITEM}`;

function status(reason, info = {}) {
  return Object.freeze({
    schema:'bh.rpp.r6b.p1.secret-service-metadata-result.v1',
    mode:'METADATA_ONLY_NO_SECRET_ACCESS', origin:ORIGIN,
    status:'BLOCKED', reason,
    locatorHint:LABEL_HINT,
    collectionMatchCount:info.collections ?? null,
    matchCount:info.items ?? null,
    itemLocked:info.locked ?? null,
    credentialLocator:'UNRESOLVED', credentialIdentity:'UNVERIFIED',
    credentialValidity:'UNVERIFIED', credentialLookup:'NOT_EXECUTED',
    authenticatedAccount:false, secretReads:0, networkRequests:0,
    remoteEffects:0, externalVerification:'NOT_EXECUTED',
    publicationAuthorityGranted:false
  });
}

function safeFile(file, expectedOwner, executable = false) {
  try {
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.isSymbolicLink() || st.uid !== expectedOwner ||
        (st.mode & 0o022) !== 0 || (executable && (st.mode & 0o111) === 0)) return false;
    return fs.realpathSync(file) === file;
  } catch { return false; }
}
function safePython() {
  try {
    const link = fs.lstatSync(PYTHON);
    if (link.uid !== 0 || !(link.isSymbolicLink() || link.isFile())) return false;
    const real = fs.realpathSync(PYTHON);
    // Debian/Ubuntu/Mint normally use /usr/bin/python3 -> python3.x.
    if (!/^\/usr\/bin\/python3(?:\.[0-9]+)?$/.test(real)) return false;
    return safeFile(real, 0, true);
  } catch { return false; }
}
function safeBus(uid) {
  const dir = `/run/user/${uid}`;
  const socket = `${dir}/bus`;
  try {
    const d = fs.lstatSync(dir);
    const b = fs.lstatSync(socket);
    return d.isDirectory() && !d.isSymbolicLink() && d.uid === uid &&
      (d.mode & 0o077) === 0 && fs.realpathSync(dir) === dir &&
      b.isSocket() && !b.isSymbolicLink() && b.uid === uid &&
      fs.realpathSync(socket) === socket;
  } catch { return false; }
}
// The helper emits ONLY fixed reason/count/lock values. Any unexpected byte
// fails closed. Do not reprint helper stdout/stderr, DBus paths or exceptions.
function parseHelperOutput(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > 1024) return null;
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.keys(data).length !== 5) return null;
  if (data.schema !== SCHEMA || !ALLOWED_REASONS.has(data.reason)) return null;
  const count = (x, max) => x === null || (Number.isInteger(x) && x >= 0 && x <= max);
  if (!count(data.collectionMatchCount, 64) || !count(data.itemMatchCount, 256) ||
      (data.itemLocked !== null && typeof data.itemLocked !== 'boolean')) return null;
  const {reason, collectionMatchCount:collections, itemMatchCount:items, itemLocked:locked} = data;
  // Do not promote malformed or contradictory reports to locator evidence.
  if (reason === 'BLOCKED_UNVERIFIED_UNIQUE_LABEL_MATCH' &&
      !(collections === 1 && items === 1 && locked === false)) return null;
  if (reason === 'BLOCKED_MATCHED_ITEM_LOCKED' &&
      !(collections === 1 && items === 1 && locked === true)) return null;
  if (reason === 'BLOCKED_COLLECTION_NOT_FOUND' &&
      !(collections === 0 && items === null && locked === null)) return null;
  if (reason === 'BLOCKED_AMBIGUOUS_COLLECTION' &&
      !(collections > 1 && items === null && locked === null)) return null;
  if (reason === 'BLOCKED_ITEM_NOT_FOUND' &&
      !(collections === 1 && items === 0 && locked === null)) return null;
  if (reason === 'BLOCKED_AMBIGUOUS_ITEM' &&
      !(collections === 1 && items > 1 && locked === null)) return null;
  if (['BLOCKED_INVALID_METADATA','BLOCKED_METADATA_QUERY_FAILED'].includes(reason) &&
      (collections !== null || items !== null || locked !== null)) return null;
  return Object.freeze({reason, collections, items, locked});
}

function describe() {
  return Object.freeze({
    schema:'bh.rpp.r6b.p1.metadata-search-capability.v2',
    origin:ORIGIN, status:'BLOCKED',
    method:'org.freedesktop.DBus.Properties.Get',
    identityGuard:'org.freedesktop.DBus.GetNameOwner',
    selector:'collection=BH-RPP;item-label=BH-RPP-SANDBOX-v1.1',
    requiresLocalOperatorAction:true, secretRetrieval:false,
    canUnlock:false, canAuthenticate:false,
    canNetwork:false, canWrite:false, canPublish:false
  });
}
function runMetadataSearch() {
  if (process.platform !== 'linux' || typeof process.getuid !== 'function' ||
      process.getuid() === 0) return status('BLOCKED_UNSUPPORTED_OPERATOR');
  const uid = process.getuid();
  if (!safePython() || !safeFile(HELPER, uid) || !safeBus(uid))
    return status('BLOCKED_UNVERIFIED_LOCAL_PREREQUISITES');
  let result;
  try {
    // The child is local, non-root, isolated from ambient env, with a hard
    // timeout and fixed inputs. No token, selector, URL or user fields in argv.
    result = spawnSync(PYTHON, ['-I','-B',HELPER,'--query-fixed-metadata'], {
      cwd:'/', shell:false, windowsHide:true, encoding:'utf8',
      timeout:8000, maxBuffer:1024,
      env:{DBUS_SESSION_BUS_ADDRESS:`unix:path=/run/user/${uid}/bus`,
        XDG_RUNTIME_DIR:`/run/user/${uid}`, LC_ALL:'C', LANG:'C',
        PATH:'/usr/bin:/bin', PYTHONDONTWRITEBYTECODE:'1'}
    });
  } catch { return status('BLOCKED_METADATA_SEARCH_FAILED'); }
  if (!result || result.error || result.signal || result.status !== 0 ||
      typeof result.stdout !== 'string') return status('BLOCKED_METADATA_SEARCH_FAILED');
  const projected = parseHelperOutput(result.stdout);
  if (!projected) return status('BLOCKED_UNRECOGNIZED_METADATA_RESPONSE');
  return status(projected.reason, projected);
}
function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--plan', '--search-metadata'].includes(args[0])) {
    process.stderr.write('BLOCKED: USAGE_PLAN_OR_METADATA_SEARCH_ONLY\n');
    process.exitCode = 2;
    return;
  }
  process.stdout.write(JSON.stringify(args[0] === '--plan' ? describe() : runMetadataSearch(),null,2)+'\n');
}
if (require.main === module) main();
module.exports = Object.freeze({parseHelperOutput, describe, runMetadataSearch});
