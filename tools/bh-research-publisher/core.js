'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MARKER = '{{BH_DOI}}';
const MAX_FILE = 2 * 1024 * 1024;
const MAX_FILES = 16;
const SCHEMA = 'bh.research.source_manifest.v1';
const METADATA_SCHEMA = 'bh.research.source_manifest.v2';

function fail(code) { throw new Error(code); }
function sha(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }
function keys(value, expected) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      JSON.stringify(Object.keys(value).sort()) !== JSON.stringify([...expected].sort())) fail('INVALID_FIELDS');
}
function nonempty(value, max = 200) {
  return typeof value === 'string' && value.length > 0 && value.length <= max &&
    value.trim() === value && !/[\u0000-\u001f\u007f]/.test(value);
}
function requireHash(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value) || value.length !== 64) fail('INVALID_SHA256');
}
function safeRelative(value) {
  if (!nonempty(value, 240) || value.split('/').some(part =>
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(part) || part.endsWith('.') ||
    /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)/i.test(part))) fail('UNSAFE_PATH');
  return value;
}
function validOrcid(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(value) || value.length !== 19) return false;
  const digits = value.replace(/-/g, '');
  let total = 0;
  for (const n of digits.slice(0, 15)) total = (total + Number(n)) * 2;
  const check = (12 - total % 11) % 11;
  return digits[15] === (check === 10 ? 'X' : String(check));
}
function parseText(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > MAX_FILE) fail('INVALID_FILE_SIZE');
  const text = bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes) || text.includes('\0')) fail('INVALID_UTF8_TEXT');
  return text;
}
function markerCount(text) { return text.split(MARKER).length - 1; }

function validateMetadata(metadata) {
  keys(metadata, ['title','abstract','keywords','issuedOn','rightsRef','access','relations']);
  for (const [value, limit] of [[metadata.title,256], [metadata.abstract,8192]]) {
    keys(value, ['pt-BR','en']);
    if (!Object.values(value).every(text => nonempty(text, limit))) fail('INVALID_BILINGUAL_METADATA');
  }
  keys(metadata.keywords, ['pt-BR','en']);
  for (const keywords of Object.values(metadata.keywords)) {
    if (!Array.isArray(keywords) || keywords.length > 32 ||
        !keywords.every(keyword => nonempty(keyword, 128))) fail('INVALID_KEYWORDS');
  }
  const date = metadata.issuedOn;
  if (date !== null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) fail('INVALID_ISSUE_DATE');
  if (!nonempty(metadata.rightsRef,512) || !['open','embargoed','restricted','closed'].includes(metadata.access)) {
    fail('INVALID_METADATA_RIGHTS');
  }
  if (!Array.isArray(metadata.relations) || metadata.relations.length > 32) fail('INVALID_DOI_RELATIONS');
  for (const relation of metadata.relations) {
    keys(relation, ['type','doi']);
    if (!nonempty(relation.type,64) || !validDoi(relation.doi)) fail('INVALID_DOI_RELATION');
  }
}

function validateManifest(m) {
  const withMetadata = m?.schema === METADATA_SCHEMA;
  const fields = ['schema','workId','version','environment','route','repository','resourceType','license','authors','reviewRef','files'];
  if (withMetadata) fields.push('metadata');
  keys(m, fields);
  if ((!withMetadata && m.schema !== SCHEMA) || !nonempty(m.workId) || !nonempty(m.version, 64) ||
      !['sandbox','production'].includes(m.environment) || m.route !== 'zenodo-api' ||
      !['publication','dataset','software','other'].includes(m.resourceType) ||
      !nonempty(m.license, 64) || !nonempty(m.reviewRef, 512)) fail('INVALID_MANIFEST');
  keys(m.repository, withMetadata ? ['slug','sourceCommit','ref'] : ['slug','sourceCommit']);
  if (typeof m.repository.slug !== 'string' || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(m.repository.slug) ||
      m.repository.slug.split('/').some(s => s === '.' || s === '..') ||
      typeof m.repository.sourceCommit !== 'string' || m.repository.sourceCommit.length !== 40 ||
      !/^[a-f0-9]{40}$/.test(m.repository.sourceCommit)) fail('INVALID_REPOSITORY');
  if (withMetadata && (!nonempty(m.repository.ref,240) || !m.repository.ref.startsWith('refs/heads/') ||
      m.repository.ref.slice('refs/heads/'.length).split('/').some(part =>
        !/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(part) || part.includes('..') ||
        part.endsWith('.') || part.endsWith('.lock')))) fail('INVALID_GITHUB_REF');
  if (!Array.isArray(m.authors) || m.authors.length < 1 || m.authors.length > 32) fail('INVALID_AUTHORS');
  for (const author of m.authors) {
    keys(author, withMetadata ? ['name','orcid','orcidRef','affiliation'] : ['name','orcid']);
    if (!nonempty(author.name) || !validOrcid(author.orcid)) fail('INVALID_AUTHOR');
    if (withMetadata) {
      if (!nonempty(author.orcidRef,512)) fail('INVALID_ORCID_CONFIRMATION_REF');
      if (author.affiliation !== null) {
        keys(author.affiliation,['name','confirmationRef']);
        if (!nonempty(author.affiliation.name) || !nonempty(author.affiliation.confirmationRef,512)) {
          fail('INVALID_AFFILIATION');
        }
      }
    }
  }
  if (new Set(m.authors.map(a => a.orcid)).size !== m.authors.length) fail('DUPLICATE_AUTHOR');
  if (!Array.isArray(m.files) || m.files.length < 2 || m.files.length > MAX_FILES) fail('INVALID_FILE_COUNT');
  const seen = new Set();
  const languages = new Set();
  for (const file of m.files) {
    keys(file, withMetadata ? ['path','role','sha256','doiSlots','license'] : ['path','role','sha256','doiSlots']);
    safeRelative(file.path);
    if (!/\.(?:md|txt|cff|json)$/i.test(file.path)) fail('UNSUPPORTED_SOURCE_FORMAT');
    if (seen.has(file.path.toLowerCase())) fail('DUPLICATE_PATH');
    seen.add(file.path.toLowerCase());
    requireHash(file.sha256);
    if (withMetadata && !nonempty(file.license,128)) fail('INVALID_FILE_LICENSE');
    if (!['pt-BR','en','citation','metadata','readme'].includes(file.role) ||
        !Number.isInteger(file.doiSlots) || file.doiSlots < 1 || file.doiSlots > 20) fail('INVALID_FILE_ROLE_OR_SLOTS');
    if (file.role === 'pt-BR' || file.role === 'en') languages.add(file.role);
  }
  if (languages.size !== 2) fail('BILINGUAL_REQUIRED');
  if (withMetadata) validateMetadata(m.metadata);
  return m;
}

function readLocal(root, relative, limit = MAX_FILE) {
  safeRelative(relative);
  let current = root;
  const parts = relative.split('/');
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink() || (i < parts.length - 1 ? !stat.isDirectory() : !stat.isFile())) fail('UNSAFE_FILE');
    if (fs.realpathSync.native(current) !== current) fail('NONCANONICAL_FILE');
  }
  const before = fs.lstatSync(current, { bigint: true });
  if (before.nlink !== 1n || before.size > BigInt(limit)) fail('UNSAFE_FILE_SIZE_OR_LINK');
  const fd = fs.openSync(current, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(fd, { bigint: true });
    if (!opened.isFile() || opened.nlink !== 1n || opened.dev !== before.dev ||
        opened.ino !== before.ino || opened.size !== before.size || opened.size > BigInt(limit)) fail('FILE_IDENTITY_CHANGED');
    const bytes = Buffer.alloc(Number(opened.size));
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!count) fail('FILE_CHANGED');
      offset += count;
    }
    const after = fs.fstatSync(fd, { bigint: true });
    const currentStat = fs.lstatSync(current, { bigint: true });
    if (after.size !== opened.size || after.mtimeNs !== opened.mtimeNs ||
        after.ctimeNs !== opened.ctimeNs || currentStat.isSymbolicLink() ||
        currentStat.dev !== opened.dev || currentStat.ino !== opened.ino ||
        fs.realpathSync.native(current) !== current) fail('FILE_CHANGED');
    return bytes;
  } finally { fs.closeSync(fd); }
}

function inspectSource(file, bytes) {
  requireHash(file.sha256);
  if (sha(bytes) !== file.sha256) fail('SOURCE_HASH_MISMATCH');
  const text = parseText(bytes);
  if (markerCount(text) !== file.doiSlots) fail('DOI_SLOT_MISMATCH');
  return text;
}

function validDoi(doi) {
  return typeof doi === 'string' && doi.length <= 200 &&
    /^10\.\d{4,9}\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(doi) && doi.trim() === doi && !doi.includes('..');
}

// Pure text derivation. The caller binds the reservation and approval.
function deriveDoiText(file, bytes, doi) {
  if (!validDoi(doi)) fail('INVALID_DOI');
  const source = inspectSource(file, bytes);
  const result = Buffer.from(source.split(MARKER).join(doi), 'utf8');
  if (markerCount(parseText(result)) !== 0) fail('UNRESOLVED_DOI_SLOT');
  return { bytes: result, sourceSha256: file.sha256, finalSha256: sha(result), doi };
}

function readJson(filename) {
  const absolute = path.resolve(filename);
  const root = fs.realpathSync.native(path.dirname(absolute));
  const name = path.basename(absolute);
  const bytes = readLocal(root, name, 256 * 1024);
  return {root, name, value: JSON.parse(parseText(bytes)), sha256: sha(bytes)};
}

function inspectManifest(manifestPath) {
  const {root, name, value, sha256} = readJson(manifestPath);
  const m = validateManifest(value);
  if (m.files.some(f => f.path.toLowerCase() === name.toLowerCase())) fail('MANIFEST_AS_SOURCE');
  const sources = m.files.map(file => {
    const bytes = readLocal(root, file.path);
    inspectSource(file, bytes);
    const {path, role, sha256, doiSlots, license} = file;
    const verified = {path, role, sha256, doiSlots};
    if (license !== undefined) verified.license = license;
    return {file: verified, bytes};
  });
  const result = {
    schema: 'bh.research.plan.v1',
    profile: 'BH-RPP-v1.1',
    mode: 'READ_ONLY',
    manifestSha256: sha256,
    logicalKey: sha(Buffer.from(JSON.stringify([m.workId,m.version,m.environment,m.repository.slug.toLowerCase(),'zenodo-api']))),
    environment: m.environment,
    route: m.route,
    localSourceValidation: 'PASS',
    verifiedFiles: sources.map(source => source.file),
    repositoryIdentity: 'NOT_VERIFIED',
    scientificReview: 'NOT_VERIFIED',
    rendererQualification: 'NOT_EXECUTED',
    accountIntegration: 'NOT_VERIFIED',
    doiReservation: 'NOT_EXECUTED',
    githubPublication: 'NOT_EXECUTED',
    zenodoPublication: 'NOT_EXECUTED',
    dataciteVerification: 'NOT_EXECUTED',
    orcidVerification: 'NOT_EXECUTED',
    publicationAuthorityGranted: false,
    remoteEffects: 0,
    status: 'PLAN_ONLY'
  };
  if (m.metadata) {
    result.identity = {workId: m.workId, version: m.version, repository: m.repository};
    result.metadata = { ...m.metadata, resourceType: m.resourceType, license: m.license, authors: m.authors };
  }
  return {manifest: m, result, sources};
}

function plan(manifestPath) {
  return inspectManifest(manifestPath).result;
}

module.exports = Object.freeze({plan, deriveDoiText, inspectManifest, readJson, sha, keys});
