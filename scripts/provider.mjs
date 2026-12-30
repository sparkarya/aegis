// Isolated loopback fault fixture, never part of the public HTTP server.
// Each child opens an independent connection to the same local SQLite file.
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { intent } from '../core/race.mjs';

if (!process.send) throw Error('Run via npm run drill');
const db = new DatabaseSync(process.argv[2]);
db.exec(`
 PRAGMA busy_timeout=10000;
 PRAGMA journal_mode=WAL;
 PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS approvals (
   id TEXT PRIMARY KEY, version INTEGER NOT NULL, active INTEGER NOT NULL, cents INTEGER NOT NULL
 ) STRICT;
 CREATE TABLE IF NOT EXISTS credits (
   id TEXT PRIMARY KEY REFERENCES approvals(id), version INTEGER NOT NULL,
   cents INTEGER NOT NULL, receipt TEXT NOT NULL UNIQUE
 ) STRICT;
`);
const find = db.prepare('SELECT * FROM credits WHERE id=?');
const auth = db.prepare('SELECT * FROM approvals WHERE id=?');
const add = db.prepare('INSERT INTO credits VALUES (?,?,?,?)');
const enroll = db.prepare('INSERT INTO approvals VALUES (?,1,1,?)');
const revise = db.prepare('UPDATE approvals SET version=version+1, active=? WHERE id=?');

// The authoritative policy row and actual effect share a writer lock. A check
// before acquiring it would allow a revocation to race the insert.
function decide({ action, id, version, cents }) {
  if (!/^[a-z0-9-]{1,40}$/.test(id)) return { result: 'invalid' };
  if (action === 'open') {
    enroll.run(id, intent.cents);
    return { result: 'open' };
  }
  const current = auth.get(id);
  if (!current) return { result: 'unknown' };
  if (action === 'withdraw' || action === 'renew') {
    revise.run(action === 'renew' ? 1 : 0, id);
    return { result: action === 'renew' ? 'renewed' : 'withdrawn' };
  }
  const prior = find.get(id);
  if (action === 'read')
    return { result: prior ? 'found' : 'missing', credit: prior ?? null, approval: current };
  if (
    action !== 'deliver' ||
    !Number.isSafeInteger(version) ||
    !Number.isSafeInteger(cents) ||
    cents < 1
  )
    return { result: 'invalid' };
  if (prior)
    return prior.version === version && prior.cents === cents
      ? { result: 'replay', credit: prior }
      : { result: 'conflict' };
  if (!current.active) return { result: 'revoked' };
  if (current.version !== version) return { result: 'stale' };
  if (current.cents !== cents) return { result: 'mismatch' };
  add.run(id, version, cents, crypto.randomUUID());
  return { result: 'posted', credit: find.get(id) };
}
let held;
const server = createServer(async (req, res) => {
  const send = (status, value) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(value));
  };
  try {
    if (
      req.method !== 'POST' ||
      req.url !== '/' ||
      req.headers.authorization !== process.env.DRILL_KEY
    )
      return send(403, {});
    let bytes = '';
    for await (const chunk of req) {
      bytes += chunk;
      if (bytes.length > 2048) return send(413, {});
    }
    const input = JSON.parse(bytes);
    if (input.action === 'release') {
      held?.();
      return send(200, { result: 'released' });
    }
    if (input.delay) {
      if (held) return send(409, {});
      // IPC barrier lets the driver know the request reached the server.
      await new Promise((resolve) => {
        held = resolve;
        process.send('held');
      });
      held = null;
    }
    db.exec('BEGIN IMMEDIATE');
    let reply;
    try {
      reply = decide(input);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    // Deliberately exit without cleanup or sending even the response headers.
    if (input.crash && reply.result === 'posted') process.exit(73);
    send(200, reply);
  } catch (err) {
    console.error(err.message);
    send(500, {});
  }
});
server.listen(0, '127.0.0.1', () => process.send(server.address().port));
