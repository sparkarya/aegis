import test from 'node:test';
import assert from 'node:assert/strict';
import { histories, certificate, decide, domains, recommend } from '../core/recovery.mjs';
import { verify } from '../core/verify.mjs';
import { benchmark } from '../core/benchmark.mjs';
import { readFileSync } from 'node:fs';

const set = (values) => [undefined, ...values];
for (const receipt of set(domains.receipt))
  for (const policy of set(domains.policy))
    for (const origin of set(domains.origin)) {
      const e = JSON.parse(JSON.stringify({ receipt, policy, origin }));
      test('verify all candidate transitions ' + JSON.stringify(e), () => {
        const c = certificate(e, 'X', 1);
        let possible = 0;
        for (const posting of ['keep', 'retry', 'reverse'])
          for (const edit of ['preserve', 'reopen']) {
            const candidate = {
              posting,
              edit,
              count: histories(e).length,
              observed: e,
              scope: 'X',
              revision: 1,
            };
            if (verify(e, 'X', 1, candidate)) {
              possible++;
              assert.deepEqual(c, candidate);
            }
          }
        assert.equal(possible, Number(!!c));
        if (c) {
          assert.equal(verify(e, 'Y', 1, c), false);
          assert.equal(verify(e, 'X', 2, c), false);
          assert.equal(verify(e, 'X', 1, { ...c, count: 0 }), false);
        } else assert.equal(decide(e).conflict.length, 2);
      });
    }
test('evidence can be incomplete yet sufficient', () => {
  const e = { receipt: 'posted', policy: 'valid' };
  assert.equal(decide(e).count, 2);
  assert.deepEqual(decide(e).action, { posting: 'keep', edit: 'preserve' });
  assert.equal(recommend(e, 5).next, null);
  assert.equal(recommend({}, 1).next, null);
  assert.equal(recommend({}, 3, ['journal']).next, 'journal');
  assert.throws(() => histories({ receipt: 'pending' }));
});
test('exhaustive benchmark matches artifact', () => {
  const result = benchmark();
  assert.deepEqual(result, JSON.parse(readFileSync(new URL('../core/results.json', import.meta.url))));
  assert.equal(result.rows.adaptive.unsafe, 0);
});
