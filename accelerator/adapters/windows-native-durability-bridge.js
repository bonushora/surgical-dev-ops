'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const HELPER_SCHEMA = 'sdo.windows_native_durability_helper.v1';
const HELPER_NAME = 'sdo-fs-durability.exe';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

function canonicalHelperPath() {
  return path.join(__dirname, '..', 'native', 'windows', HELPER_NAME);
}

function requireAbsoluteDirectory(directory, fsPort) {
  if (typeof directory !== 'string' || !directory || !path.win32.isAbsolute(directory)) {
    throw new Error('Windows native durability directory is malformed.');
  }
  const lexical = path.win32.normalize(directory);
  let physical;
  try {
    const lexicalStat = fsPort.lstatSync(lexical);
    if (!lexicalStat.isDirectory() || lexicalStat.isSymbolicLink()) {
      throw new Error('unsafe lexical directory');
    }
    physical = fsPort.realpathSync.native
      ? fsPort.realpathSync.native(lexical)
      : fsPort.realpathSync(lexical);
  } catch {
    throw new Error('Windows native durability directory cannot be physically resolved safely.');
  }
  const stat = fsPort.lstatSync(physical);
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error('Windows native durability directory is unsafe or ambiguous.');
  }
  return physical;
}

function parseHelperEvidence(stdout, expectedDirectory) {
  let evidence;
  try {
    evidence = JSON.parse(String(stdout || '').trim());
  } catch {
    throw new Error('Windows native durability helper returned malformed evidence.');
  }
  if (!evidence || evidence.schema !== HELPER_SCHEMA || evidence.decision !== 'CONFIRMED' ||
      evidence.operation !== 'FLUSH_DIRECTORY' ||
      evidence.primitive !== 'CreateFileW+FlushFileBuffers' ||
      evidence.subject !== expectedDirectory ||
      !Number.isSafeInteger(evidence.volumeSerialNumber) || evidence.volumeSerialNumber < 0 ||
      typeof evidence.fileIndex !== 'string' || !/^\d+$/.test(evidence.fileIndex)) {
    throw new Error('Windows native durability helper evidence is invalid or unbound.');
  }
  return deepFreeze(evidence);
}

function createWindowsNativeDurabilityBridge({
  platform = process.platform,
  fsPort = fs,
  processPort = childProcess
} = {}) {
  const resolvedHelper = path.resolve(canonicalHelperPath());

  function resolveHelperPath() {
    if (platform !== 'win32') return null;
    try {
      const realpath = fsPort.realpathSync.native || fsPort.realpathSync;
      const physical = realpath(resolvedHelper);
      if (!path.isAbsolute(physical) || path.normalize(physical) !== physical ||
          path.basename(physical) !== HELPER_NAME || realpath(physical) !== physical) return null;
      // Accept a native long-name spelling only when every component still
      // identifies the same non-link object. Do not accept junctions, symlinks,
      // hardlinked helpers, or an unrelated physical location.
      let lexical = resolvedHelper;
      let canonical = physical;
      let file = true;
      for (;;) {
        const left = fsPort.lstatSync(lexical, { bigint: true });
        const right = fsPort.lstatSync(canonical, { bigint: true });
        if (left.isSymbolicLink() || right.isSymbolicLink() ||
            (file ? (!left.isFile() || !right.isFile() || left.nlink !== 1n || right.nlink !== 1n)
                  : (!left.isDirectory() || !right.isDirectory())) ||
            typeof left.ino !== 'bigint' || typeof right.ino !== 'bigint' ||
            typeof left.dev !== 'bigint' || typeof right.dev !== 'bigint' ||
            left.dev !== right.dev || left.ino !== right.ino ||
            (lexical !== canonical && left.ino === 0n)) return null;
        const nextLexical = path.dirname(lexical);
        const nextCanonical = path.dirname(canonical);
        if (nextLexical === lexical || nextCanonical === canonical) {
          if (nextLexical !== lexical || nextCanonical !== canonical) return null;
          break;
        }
        lexical = nextLexical;
        canonical = nextCanonical;
        file = false;
      }
      return physical;
    } catch {
      return null;
    }
  }

  function available() {
    return resolveHelperPath() !== null;
  }

  function flushDirectory(directory) {
    if (platform !== 'win32') {
      throw new Error(`Windows native durability bridge is unavailable on ${platform}.`);
    }
    const physicalHelper = resolveHelperPath();
    if (!physicalHelper) {
      throw new Error('Windows native durability helper is unavailable.');
    }
    const physicalDirectory = requireAbsoluteDirectory(directory, fsPort);
    const result = processPort.spawnSync(
      physicalHelper,
      ['flush-directory', physicalDirectory],
      {
        shell: false,
        windowsHide: true,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 15000,
        maxBuffer: 64 * 1024
      }
    );
    if (!result || result.error || result.status !== 0 || result.signal ||
        typeof result.stdout !== 'string') {
      throw new Error('Windows native directory durability primitive failed closed.');
    }
    return parseHelperEvidence(result.stdout, physicalDirectory);
  }

  return deepFreeze({
    schema: 'sdo.windows_native_durability_bridge.v1',
    platform,
    provider: 'WIN32_CREATEFILE_FLUSHFILEBUFFERS_V1',
    get helperPath() { return resolveHelperPath(); },
    available,
    flushDirectory
  });
}

const defaultWindowsNativeDurabilityBridge = createWindowsNativeDurabilityBridge();

module.exports = {
  createWindowsNativeDurabilityBridge,
  defaultWindowsNativeDurabilityBridge
};
