'use strict';

// Host-side, operator-invoked sandbox access probe. No mutation, publication,
// arbitrary URL, redirect, credential store or agent-side invocation.
const https = require('node:https');
const MAX_RESPONSE = 1024 * 1024;
const DEADLINE_MS = 15000;
const HOST = 'sandbox.zenodo.org';
const PATH = '/api/deposit/depositions?size=1&page=1';
const fail = code => new Error(code);
function validToken(token) {
  return typeof token === 'string' && token.length >= 16 && token.length <= 512 &&
    /^[A-Za-z0-9._~+/-]+={0,2}$/.test(token) && token.trim() === token;
}

function probe(token, request = https.request) {
  if (!validToken(token)) return Promise.reject(fail('INVALID_TOKEN_FORMAT'));
  return new Promise((resolve,reject) => {
    let req, response, settled = false;
    const timer = setTimeout(() => finish('DEADLINE_EXCEEDED'), DEADLINE_MS);
    function finish(code, result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code) {
        response?.destroy();
        req?.destroy();
        reject(fail(code));
      } else resolve(result);
    }
    try {
      req = request({
        protocol:'https:', hostname:HOST, port:443, path:PATH, method:'GET',
        agent:false, rejectUnauthorized:true, minVersion:'TLSv1.2',
        headers:{Authorization:'Bearer '+token,Accept:'application/json',
          'Accept-Encoding':'identity','User-Agent':'BH-ResearchPublisher/1 sandbox-access-probe'}
      }, res => {
        response = res;
        res.on('error', () => finish('RESPONSE_FAILED'));
        res.on('aborted', () => finish('RESPONSE_ABORTED'));
        if (res.statusCode >= 300 && res.statusCode < 400) return finish('REDIRECT_REFUSED');
        if (res.statusCode === 401 || res.statusCode === 403) return finish('ACCESS_DENIED');
        if (res.statusCode === 429) return finish('RATE_LIMITED');
        if (res.statusCode !== 200) return finish('UNEXPECTED_HTTP_STATUS');
        if (typeof res.headers['content-type'] !== 'string' ||
            !/^application\/json(?:\s*;|$)/i.test(res.headers['content-type']) ||
            (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity'))
          return finish('UNEXPECTED_RESPONSE_FORMAT');
        let size = 0;
        const chunks = [];
        res.on('data', chunk => {
          if (settled) return;
          size += chunk.length;
          if (size > MAX_RESPONSE) return finish('RESPONSE_LIMIT');
          chunks.push(chunk);
        });
        res.on('end', () => {
          if (settled) return;
          if (!res.complete) return finish('RESPONSE_INCOMPLETE');
          let items;
          try {
            const bytes = Buffer.concat(chunks);
            const text = bytes.toString('utf8');
            if (!Buffer.from(text).equals(bytes)) return finish('INVALID_JSON');
            items = JSON.parse(text);
          } catch { return finish('INVALID_JSON'); }
          if (!Array.isArray(items) || items.length > 1 ||
              items.some(x => !x || typeof x !== 'object' || Array.isArray(x) ||
                !Number.isSafeInteger(x.id) || x.id <= 0))
            return finish('UNEXPECTED_RESPONSE_SHAPE');
          // No record content, account IDs, request headers or token in output.
          finish(null,Object.freeze({
            mode:'HOST_SANDBOX_READ_ONLY',
            destination:HOST,
            httpStatus:200,
            depositListingAccess:'OBSERVED',
            accountIdentity:'NOT_VERIFIED',
            credentialScopes:'NOT_VERIFIED',
            productionAuthorization:false,
            doiReservation:'NOT_EXECUTED',
            publication:'NOT_EXECUTED',
            mutationRequests:0
          }));
        });
      });
      req.on('error', () => finish('TRANSPORT_FAILED'));
      req.end();
    } catch { finish('TRANSPORT_FAILED'); }
  });
}

module.exports = Object.freeze({probe});
