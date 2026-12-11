#!/usr/bin/env node
'use strict';

// BH-RPP R6B — strict Linux Secret Service presence/preflight boundary.
// This module NEVER looks up, unlocks, exports, stores or clears a secret.
// It never invokes secret-tool or DBus. Do not interpret a capability hint
// as a permission grant or as proof of a usable credential.
const fs = require('node:fs');

const ORIGIN = 'https://sandbox.zenodo.org';
const SCHEMA = 'bh.rpp.r6b.secret-service-preflight.v1';
const MODE = 'METADATA_ONLY_NO_SECRET_ACCESS';
const TOOL = '/usr/bin/secret-tool';
const FORBIDDEN_KEYS = new Set([
  'token','password','secret','credential','apiKey','authorization','bearer',
  'endpoint','method','headers','url','callback','fetch','transport','command'
]);

function snapshot(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('INVALID_PREFLIGHT_CONFIG');
  const proto = Object.getPrototypeOf(raw);
  if (proto !== Object.prototype && proto !== null) throw Error('INVALID_PREFLIGHT_CONFIG');
  const descriptors = Object.getOwnPropertyDescriptors(raw);
  const keys = Reflect.ownKeys(descriptors);
  const expected = ['schema','mode','origin','credentialLocator'];
  if (keys.some(key => typeof key !== 'string' || !expected.includes(key) ||
      FORBIDDEN_KEYS.has(key) || !descriptors[key].enumerable ||
      !Object.hasOwn(descriptors[key], 'value')) ||
      expected.some(key => !Object.hasOwn(descriptors, key))) {
    throw Error('INVALID_PREFLIGHT_CONFIG');
  }
  const c = Object.fromEntries(expected.map(key => [key, descriptors[key].value]));
  if (c.schema !== SCHEMA || c.mode !== MODE || c.origin !== ORIGIN ||
      c.credentialLocator !== 'UNRESOLVED') throw Error('INVALID_PREFLIGHT_CONFIG');
  return Object.freeze(c);
}

function readableStat(path) {
  try { return fs.statSync(path); } catch { return null; }
}
function indicators() {
  if (process.platform !== 'linux' || typeof process.getuid !== 'function') {
    return {platform:'UNSUPPORTED', tool:'UNOBSERVED', sessionBus:'UNOBSERVED'};
  }
  const uid = process.getuid();
  const toolStat = readableStat(TOOL);
  const toolAvailable = Boolean(toolStat && toolStat.isFile() && (toolStat.mode & 0o111));
  // Only a socket's existence is observed; no bus names, session contents or
  // credentials are queried. Does not prove org.freedesktop.secrets is active.
  const socketStat = readableStat(`/run/user/${uid}/bus`);
  const busAvailable = Boolean(socketStat && socketStat.isSocket());
  return {
    platform:'LINUX',
    tool:toolAvailable ? 'PRESENT_UNVERIFIED' : 'NOT_OBSERVED',
    sessionBus:busAvailable ? 'SOCKET_PRESENT_UNVERIFIED' : 'NOT_OBSERVED'
  };
}
function response(reason, observed) {
  return Object.freeze({
    schema:'bh.rpp.r6b.secret-service-preflight-result.v1',
    mode:MODE, origin:ORIGIN, status:'BLOCKED', reason,
    keyringTool:observed.tool, sessionBus:observed.sessionBus,
    platform:observed.platform,
    credentialLocator:'UNRESOLVED', credentialLookup:'NOT_EXECUTED',
    credentialValid:'UNVERIFIED', authenticatedAccount:false,
    externalVerification:'NOT_EXECUTED', transport:'ABSENT',
    authorityGranted:false, publicationAuthorityGranted:false,
    secretReads:0, networkRequests:0, remoteEffects:0
  });
}
function createLinuxKeyringPreflight(raw) {
  snapshot(raw);
  return Object.freeze({
    probe() {
      const s = indicators();
      return response(s.platform === 'UNSUPPORTED' ? 'BLOCKED_PLATFORM_NOT_LINUX' :
        (s.tool === 'PRESENT_UNVERIFIED' && s.sessionBus === 'SOCKET_PRESENT_UNVERIFIED'
          ? 'BLOCKED_SECRET_LOOKUP_NOT_AUTHORIZED' : 'BLOCKED_KEYRING_PREREQUISITES_UNVERIFIED'), s);
    },
    read() {
      return response('BLOCKED_SECRET_LOOKUP_NOT_AUTHORIZED', {
        platform:process.platform === 'linux' ? 'LINUX' : 'UNSUPPORTED',
        tool:'UNOBSERVED', sessionBus:'UNOBSERVED'
      });
    }
  });
}
function main() {
  // CLI has no option for token/secret lookup; unexpected arguments fail closed.
  if (process.argv.length !== 3 || process.argv[2] !== '--preflight') {
    process.stderr.write('BLOCKED: USAGE_ONLY_PREFLIGHT\n');
    process.exitCode = 2;
    return;
  }
  const b = createLinuxKeyringPreflight({
    schema:SCHEMA, mode:MODE, origin:ORIGIN, credentialLocator:'UNRESOLVED'
  });
  process.stdout.write(JSON.stringify(b.probe(),null,2)+'\n');
}
if (require.main === module) main();
module.exports = Object.freeze({createLinuxKeyringPreflight});
