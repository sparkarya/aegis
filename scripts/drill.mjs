import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { intent, simulate, scenarios } from '../core/race.mjs';

const dir = mkdtempSync(join(tmpdir(), 'aegis-'));
const path = join(dir, 'provider.sqlite');
const children = new Set();
const key = crypto.randomUUID();
const next = (proc, event) => once(proc, event, { signal: AbortSignal.timeout(15000) });
const start = async () => {
  const proc = fork(new URL('./provider.mjs', import.meta.url), [path], {
    env: { ...process.env, DRILL_KEY: key },
  });
  children.add(proc);
  proc.on('exit', () => children.delete(proc));
  const [port] = await next(proc, 'message');
  return {
    proc,
    post: async (body) => {
      const res = await fetch('http://127.0.0.1:' + port + '/', {
        method: 'POST',
        headers: { authorization: key, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
      assert.equal(res.status, 200);
      return res.json();
    },
  };
};
const request = (id, action = 'deliver') => ({ ...intent, id, action });
const counts = 100;
try {
  let a = await start(),
    b = await start();
  // Delay before any lock is taken. The read is accurate but non-final.
  await a.post(request('delayed', 'open'));
  const waiting = next(a.proc, 'message');
  const late = a.post({ ...request('delayed'), delay: true });
  assert.equal((await waiting)[0], 'held');
  assert.equal((await b.post(request('delayed', 'read'))).result, 'missing');
  const first = await b.post(request('delayed'));
  assert.equal(first.result, 'posted');
  await a.post({ action: 'release' });
  assert.deepEqual(await late, { result: 'replay', credit: first.credit });
  console.log('Late original after an empty read and retry -> same receipt');

  // Open two independent writers. Every request carries the same identity.
  await a.post(request('burst', 'open'));
  const replies = await Promise.all(
    Array.from({ length: counts }, (_, i) => (i % 2 ? a : b).post(request('burst'))),
  );
  assert.equal(replies.filter((r) => r.result === 'posted').length, 1);
  assert.equal(replies.filter((r) => r.result === 'replay').length, counts - 1);
  assert.equal(new Set(replies.map((r) => r.credit.receipt)).size, 1);
  assert.equal((await a.post({ ...request('burst'), cents: 450001 })).result, 'conflict');
  console.log(
    counts +
      ' concurrent HTTP requests / two processes -> 1 insert, ' +
      (counts - 1) +
      ' replays, 1 receipt',
  );

  await b.post(request('revoked', 'open'));
  const held = next(b.proc, 'message');
  const stale = b.post({ ...request('revoked'), delay: true });
  await held;
  await a.post(request('revoked', 'withdraw'));
  assert.equal((await a.post(request('revoked'))).result, 'revoked');
  await a.post(request('revoked', 'renew'));
  await b.post({ action: 'release' });
  assert.equal((await stale).result, 'stale');
  assert.equal((await b.post(request('revoked', 'read'))).credit, null);
  console.log('Withdrawal followed by re-approval -> version 1 refused, 0 inserts');

  // Leave no surviving database connection during the crash.
  const stop = next(b.proc, 'exit');
  b.proc.kill();
  await stop;
  await a.post(request('crash', 'open'));
  const exited = next(a.proc, 'exit');
  await assert.rejects(a.post({ ...request('crash'), crash: true }), /fetch failed/);
  assert.equal((await exited)[0], 73);
  a = await start();
  const saved = await a.post(request('crash', 'read'));
  assert.equal(saved.result, 'found');
  assert.deepEqual(await a.post(request('crash')), { result: 'replay', credit: saved.credit });
  console.log('Exit after COMMIT, before response -> restart recovered original receipt');
  const audit = new DatabaseSync(path, { readOnly: true });
  const rows = audit.prepare('SELECT id,cents FROM credits ORDER BY id').all();
  audit.close();
  assert.deepEqual(
    rows.map((r) => [r.id, r.cents]),
    ['burst', 'crash', 'delayed'].map((id) => [id, 450000]),
  );

  // Run the public model's guarded traces against the independent SQL provider.
  let traces = 0;
  for (const scenario of Object.keys(scenarios))
    for (let delay = 1; delay <= 8; delay++) {
      const id = 'trace-' + ++traces;
      await a.post(request(id, 'open'));
      const run = simulate(scenario, delay).find((x) => x.policy === 'guard');
      for (const { event, result, total } of run.trace) {
        if (event.kind === 'send' || result === 'skipped') continue;
        const response = await a.post({ ...event, id, action: event.kind });
        assert.equal(response.result, result, id);
        const row = await a.post(request(id, 'read'));
        assert.equal(row.credit?.cents ?? 0, total, id);
      }
    }
  console.log(traces + ' guarded browser traces matched the independent SQL provider step by step');
} finally {
  await Promise.all(
    [...children].map((proc) => {
      const wait = next(proc, 'exit');
      proc.kill();
      return wait;
    }),
  );
  rmSync(dir, { recursive: true, force: true });
}
