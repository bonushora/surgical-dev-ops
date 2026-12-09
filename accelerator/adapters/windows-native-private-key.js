'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { defaultWindowsNativeDurabilityBridge } = require('./windows-native-durability-bridge');

const MAX_BYTES = 64 * 1024;
const KEY_NAME = 'private-key.pkcs8.pem';

function requireTarget(target) {
  if (process.platform !== 'win32' || !defaultWindowsNativeDurabilityBridge.available() ||
      typeof target !== 'string' || !path.isAbsolute(target) ||
      path.normalize(target) !== target || path.basename(target) !== KEY_NAME) {
    throw new Error('Store-integrity Windows private key helper or target is unavailable or unsafe.');
  }
  const directory = path.dirname(target);
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(directory) !== directory) {
    throw new Error('Store-integrity Windows private key parent is unsafe.');
  }
}

function invoke(operation, target, input) {
  requireTarget(target);
  const result = spawnSync(defaultWindowsNativeDurabilityBridge.helperPath, [operation, target], {
    shell: false, windowsHide: true, input,
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    timeout: 15000, maxBuffer: MAX_BYTES + 4096
  });
  if (!result || result.error || result.signal || result.status !== 0 ||
      !Buffer.isBuffer(result.stdout) || result.stdout.length === 0) {
    // Never surface subprocess output, which may contain private key material.
    throw new Error('Store-integrity private key is unavailable or unsafe (native Windows ACL).');
  }
  return result.stdout;
}

function createPrivateKey(target, bytes) {
  const payload = Buffer.from(bytes);
  try {
    if (payload.length === 0 || payload.length > MAX_BYTES) {
      throw new Error('Store-integrity private key payload is invalid.');
    }
    const result = invoke('create-private-key', target, payload);
    let receipt;
    try { receipt = JSON.parse(result.toString('utf8')); } catch {
      throw new Error('Store-integrity Windows private key creation evidence is malformed.');
    }
    if (!receipt || receipt.schema !== 'sdo.windows_private_key.v1' ||
        receipt.decision !== 'CONFIRMED' || receipt.operation !== 'CREATE_PRIVATE_KEY' ||
        receipt.subject !== target) {
      throw new Error('Store-integrity Windows private key creation evidence is unbound.');
    }
  } finally { payload.fill(0); }
}

function readPrivateKey(target) {
  const bytes = invoke('read-private-key', target);
  if (bytes.length > MAX_BYTES) {
    bytes.fill(0);
    throw new Error('Store-integrity Windows private key exceeds the size bound.');
  }
  return bytes;
}

module.exports = Object.freeze({ createPrivateKey, readPrivateKey });
