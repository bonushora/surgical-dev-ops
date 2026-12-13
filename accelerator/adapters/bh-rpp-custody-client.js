'use strict';

const fs = require('node:fs');
const net = require('node:net');
const {randomBytes,createHash} = require('node:crypto');
const endpoint = '/run/bh-rpp-custody.sock';
const digest = s => createHash('sha256').update(s).digest('hex');
const fail = () => new Error('CUSTODY_UNCONFIRMED');

function exchange(text) {
  const run = fs.lstatSync('/run');
  const socket = fs.lstatSync(endpoint);
  if (!run.isDirectory() || run.uid !== 0 || (run.mode & 0o022) ||
      !socket.isSocket() || socket.uid !== 0 || (socket.mode & 0o777) !== 0o660) throw fail();
  return new Promise((resolve,reject) => {
    const client = net.createConnection({path:endpoint});
    let data = Buffer.alloc(0);
    function deny() { client.destroy(); reject(fail()); }
    const deadline = setTimeout(deny, 9000);
    client.once('connect', () => client.end(text));
    client.on('data', chunk => {
      if (data.length+chunk.length > 512) return deny();
      data = Buffer.concat([data,chunk]);
    });
    client.once('error',deny);
    client.once('close', () => {
      clearTimeout(deadline);
      if (!client.readableEnded) return reject(fail());
      resolve(data.toString('utf8'));
    });
  });
}

async function consume(request,policy) {
  const policySha256 = digest(JSON.stringify(policy)+'\n');
  const text = JSON.stringify({nonce:randomBytes(16).toString('hex'),policySha256,...request});
  let answer;
  try { answer = await exchange(text); } catch { throw fail(); }
  if (answer === '{"decision":"ALREADY_CONSUMED"}') throw new Error('ALREADY_CONSUMED');
  const end = Math.min(Date.parse(request.expiresAt),Date.parse(policy.expiresAt));
  const expiresAt = new Date(end).toISOString();
  const expected = {decision:'OFFLINE_ATTEMPT_CONSUMED',requestHash:digest(text),policySha256,expiresAt};
  if (answer !== JSON.stringify(expected) || Date.now() >= end || Date.now() < Date.parse(policy.validFrom))
    throw fail();
  return Object.freeze({policySha256,expiresAt});
}
module.exports = Object.freeze({consume});
