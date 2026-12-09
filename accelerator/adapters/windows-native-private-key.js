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
  const stat = fs.lstatSync(directory, { bigint: true });
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(directory) !== directory) {
    throw new Error('Store-integrity Windows private key parent is unsafe.');
  }
  // Win32's normalized handle name may use different on-disk component spelling.
  // Use the same native canonicalization as the helper, without accepting a
  // different physical directory or bypassing the existing alias rejection.
  const physical = fs.realpathSync.native(directory);
  const observed = fs.lstatSync(physical, { bigint: true });
  if (!/^[A-Za-z]:\\/.test(physical) || !observed.isDirectory() ||
      observed.isSymbolicLink() || stat.ino === 0n ||
      stat.dev !== observed.dev || stat.ino !== observed.ino ||
      fs.realpathSync.native(physical) !== physical) {
    throw new Error('Store-integrity Windows private key parent identity is unsafe.');
  }
  return path.join(physical, KEY_NAME);
}

function invoke(operation, target, input) {
  const physicalTarget = requireTarget(target);
  const helper = defaultWindowsNativeDurabilityBridge.helperPath;
  if (!helper) throw new Error('Store-integrity Windows private key helper is unavailable or unsafe.');
  const result = spawnSync(helper, [operation, physicalTarget], {
    shell: false, windowsHide: true, input,
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    timeout: 15000, maxBuffer: MAX_BYTES + 4096
  });
  if (!result || result.error || result.signal || result.status !== 0 ||
      !Buffer.isBuffer(result.stdout) || result.stdout.length === 0) {
    // Accept only a fixed diagnostic category from a bounded failure receipt.
    // Never surface raw subprocess output or key bytes.
    let stage = 'UNCLASSIFIED';
    if (result?.status === 2 && Buffer.isBuffer(result.stdout) && result.stdout.length <= 512) {
      try {
        const receipt = JSON.parse(result.stdout.toString('utf8'));
        const allowed = operation === 'create-private-key'
          ? ['CREATE_PRIVATE_KEY_PARENT', 'CREATE_PRIVATE_KEY_OPEN', 'CREATE_PRIVATE_KEY_PATH', 'CREATE_PRIVATE_KEY_ACL']
          : ['READ_PRIVATE_KEY_PARENT', 'READ_PRIVATE_KEY_OPEN', 'READ_PRIVATE_KEY_PATH', 'READ_PRIVATE_KEY_ACL'];
        if (receipt.schema === 'sdo.windows_native_durability_helper.v1' &&
            receipt.decision === 'FAILED' && allowed.includes(receipt.operation)) stage = receipt.operation;
      } catch {}
    }
    if (Buffer.isBuffer(result?.stdout)) result.stdout.fill(0);
    throw new Error('Store-integrity private key is unavailable or unsafe (native Windows ACL; ' + stage + ').');
  }
  return { bytes: result.stdout, physicalTarget };
}

function createPrivateKey(target, bytes) {
  const payload = Buffer.from(bytes);
  try {
    if (payload.length === 0 || payload.length > MAX_BYTES) {
      throw new Error('Store-integrity private key payload is invalid.');
    }
    const { bytes: result, physicalTarget } = invoke('create-private-key', target, payload);
    let receipt;
    try { receipt = JSON.parse(result.toString('utf8')); } catch {
      throw new Error('Store-integrity Windows private key creation evidence is malformed.');
    }
    if (!receipt || receipt.schema !== 'sdo.windows_private_key.v1' ||
        receipt.decision !== 'CONFIRMED' || receipt.operation !== 'CREATE_PRIVATE_KEY' ||
        receipt.subject !== physicalTarget) {
      throw new Error('Store-integrity Windows private key creation evidence is unbound.');
    }
  } finally { payload.fill(0); }
}

function readPrivateKey(target) {
  const { bytes } = invoke('read-private-key', target);
  if (bytes.length > MAX_BYTES) {
    bytes.fill(0);
    throw new Error('Store-integrity Windows private key exceeds the size bound.');
  }
  return bytes;
}

module.exports = Object.freeze({ createPrivateKey, readPrivateKey });
