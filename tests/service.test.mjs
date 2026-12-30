import test from 'node:test';
import assert from 'node:assert/strict';
import { ledger } from '../core/local.mjs';
import { processRequest, handle, faults } from '../core/service.mjs';
import { cases } from '../core/invoices.mjs';
const request = 'sample-1001';
async function start(role = 'reviewer', id = cases[0].id) {
  const db = ledger(),
    first = await processRequest(db, { op: 'start', role, id });
  const run = async (op, rev, other = {}) =>
    processRequest(db, { op, rev, request, ...other }, first.token);
  return { db, run, ...first };
}
for (const fault of Object.keys(faults))
  test('recover once after ' + fault, async () => {
    const { db, run } = await start();
    let { state: s } = await run('approve', 0, { fault, budget: 6 });
    await assert.rejects(run('apply', 1, { cert: {} }), { status: 409 });
    while (s.recovery.next) s = (await run('query', s.rev, { source: s.recovery.next })).state;
    const cert = s.recovery.cert;
    const result = await run('apply', s.rev, { cert });
    const replay = await run('apply', s.rev, { cert });
    assert.ok(replay.replayed);
    assert.deepEqual(replay.state, result.state);
    const rows = db.db
      .prepare('SELECT effect FROM events WHERE effect IS NOT NULL ORDER BY rev')
      .all()
      .map((row) => row.effect);
    const revoked = ['changed', 'dependent'].includes(fault);
    assert.deepEqual(rows, revoked ? ['post', 'reverse'] : ['post']);
    assert.equal(result.state.result.net, revoked ? 0 : 450000);
    assert.equal(result.state.edit, fault === 'dependent' ? 'Needs review' : 'Priority');
  });
test('stale certificate and changed policy', async () => {
  const { run } = await start();
  await run('approve', 0, { fault: 'lost', budget: 5 });
  await run('query', 1, { source: 'receipt' });
  const { state: s } = await run('query', 2, { source: 'policy' });
  await run('withdraw', 3);
  for (const rev of [3, 4])
    await assert.rejects(run('apply', rev, { cert: s.recovery.cert }), { status: 409 });
});
test('analyst has no privileged action and sees a redacted record', async () => {
  const { state, run } = await start('analyst');
  assert.ok(!JSON.stringify(state).includes('0831'));
  for (const op of ['flag', 'approve', 'export', 'apply'])
    await assert.rejects(run(op, 0, { role: 'reviewer' }), { status: 403 });
  assert.equal((await run('review', 0)).state.phase, 'flagged');
});
test('race on the same version creates one posting', async () => {
  const { db, run } = await start();
  const results = await Promise.allSettled(
    ['a', 'b'].map((x) => run('approve', 0, { fault: 'none', request: request + x })),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(db.db.prepare("SELECT count(*) n FROM events WHERE effect='post'").get().n, 1);
});
test('unauthorized session, mutation payload and over-budget read', async () => {
  const { run, db } = await start();
  await assert.rejects(processRequest(db, { op: 'read' }, 'bogus'), { status: 401 });
  await run('approve', 0, { fault: 'drop', budget: 1 });
  await assert.rejects(run('query', 1, { source: 'journal' }), { status: 400 });
  await assert.rejects(run('query', 1, { source: 'DELETE FROM orders' }), { status: 400 });
  assert.equal(db.db.prepare('SELECT COUNT(*) n FROM orders').get().n, 1);
});
test('non-actionable documents cannot be auto-adjusted', async () => {
  for (const index of [1, 2, 3, 5]) {
    const { run } = await start('reviewer', cases[index].id);
    await assert.rejects(run('approve', 0, { fault: 'none' }), { status: 409 });
  }
});
test('import is review-only with integer cents and known PO', async () => {
  const db = ledger();
  const submit = (cents) =>
    processRequest(db, {
      op: 'start',
      role: 'reviewer',
      imported: { po: 'PO-1088', unit: 'USD', cents },
    });
  await assert.rejects(submit(1.5));
  const res = await submit(4200000);
  assert.equal(res.state.check.delta, 400000);
  assert.equal(res.state.check.eligible, false);
});
test('HTTP API validates content type, JSON and authentication', async () => {
  const db = ledger();
  for (const [body, type, status] of [
    ['{}', 'text/plain', 415],
    ['{', 'application/json', 400],
    ['{"op":"read"}', 'application/json', 401],
  ]) {
    const r = await handle(
      new Request('https://example.test/api/lab', {
        method: 'POST',
        headers: { 'content-type': type },
        body,
      }),
      db,
    );
    assert.equal(r.status, status);
  }
});
