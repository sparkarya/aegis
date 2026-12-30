import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, intent, transition, simulate, scenarios } from '../core/race.mjs';
import { cases } from '../core/invoices.mjs';

test('a read can be correct and non-final', () => {
  assert.equal(intent.cents, cases[0].extra);
  const [blind, key, guard] = simulate('late', 7);
  assert.equal(blind.trace[1].result, 'missing');
  assert.deepEqual([blind.total, key.total, guard.total], [900000, 450000, 450000]);
  assert.deepEqual(
    guard.trace.map((t) => t.result),
    ['sent', 'missing', 'posted', 'replay'],
  );
});
test('retaining a key alone can retain a stale decision or a wrong amount', () => {
  for (const mode of ['revoked', 'renewed', 'drift']) {
    const [, key, guard] = simulate(mode, 6);
    assert.equal(key.unsafe, true);
    assert.equal(guard.unsafe, false);
    assert.equal(guard.total, mode === 'drift' ? 450000 : 0);
  }
});
test('valid prior posting followed by withdrawal requires review', () => {
  for (const { review, unsafe, total } of simulate('renewed', 1)) {
    assert.ok(review);
    assert.ok(!unsafe);
    assert.equal(total, 450000);
  }
});
test('all 32 interactive schedules, including simultaneous delivery', () => {
  for (const mode of Object.keys(scenarios))
    for (let delay = 1; delay <= 8; delay++) {
      const [blind, key, guard] = simulate(mode, delay);
      assert.equal(blind.count, delay > 2 ? 2 : 1);
      assert.equal(key.count, 1);
      assert.ok(guard.trace.every((row) => !row.unsafe));
      assert.equal(guard.total, delay <= 2 || ['late', 'drift'].includes(mode) ? 450000 : 0);
    }
});
test('reject unbound writes and unsupported schedules', () => {
  const request = { kind: 'deliver', ...intent };
  for (const invalid of [{ id: '' }, { id: 'other' }, { version: NaN }, { cents: 0 }, { cents: 3.4 }])
    assert.throws(() => transition(initial(), { ...request, ...invalid }, 'guard'));
  assert.throws(() => simulate('none'));
  assert.throws(() => simulate('late', 9));
});

// Enumerate all combinations of six events up to length six. A second
// specification tracks the first eligible delivery independently.
test('guard preserves exactly the first eligible receipt on every bounded prefix', () => {
  const actions = [
    { kind: 'withdraw' },
    { kind: 'renew' },
    ...[1, 2, 3].map((version) => ({ kind: 'deliver', ...intent, version })),
    { kind: 'deliver', ...intent, cents: 450001 },
  ];
  let checked = 0;
  function visit(state, version, active, first, depth) {
    if (depth === 6) return;
    for (const event of actions) {
      const { state: next } = transition(state, event, 'guard');
      const policyChange = event.kind !== 'deliver';
      const accepted =
        first ||
        (!policyChange && active && version === event.version && event.cents === 450000 ? version : 0);
      assert.equal(next.credits.length, Number(!!accepted));
      if (accepted) {
        assert.equal(next.credits[0].version, accepted);
        assert.equal(next.credits[0].cents, 450000);
      }
      checked++;
      visit(
        next,
        version + Number(policyChange),
        policyChange ? event.kind === 'renew' : active,
        accepted,
        depth + 1,
      );
    }
  }
  visit(initial(), 1, true, 0, 0);
  assert.equal(checked, 55986);
});
