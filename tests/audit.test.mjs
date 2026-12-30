import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ledger } from '../core/local.mjs';
import { faults, processRequest } from '../core/service.mjs';

for (const fault of Object.keys(faults))
  test('independent Python replay · ' + fault, () => {
    return exported(fault).then((data) => {
      const directory = mkdtempSync('.audit-check-');
      try {
        const file = join(directory, 'export.json');
        function validate() {
          writeFileSync(file, JSON.stringify(data));
          return spawnSync(
            process.platform === 'win32' ? 'python' : 'python3',
            ['scripts/check_audit.py', file],
            { encoding: 'utf8' },
          );
        }
        const result = validate();
        assert.equal(result.status, 0, result.stderr);
        // Change both copies, so the monetary invariant must catch the error.
        data.result.net += 1;
        data.audit.find((e) => e.kind === 'Recovered').net = data.result.net;
        const altered = validate();
        assert.equal(altered.status, 1);
        assert.match(altered.stderr, /Unsafe net credit/);
      } finally {
        rmSync(directory, { force: true, recursive: true });
      }
    });
  });

async function exported(fault) {
  const db = ledger();
  let { token, state } = await processRequest(db, { op: 'start', id: 'INV-1048', role: 'reviewer' });
  const request = crypto.randomUUID();
  async function step(op, extra = {}) {
    const r = await processRequest(db, { op, request, rev: state.rev, ...extra }, token);
    state = r.state;
  }
  await step('approve', { fault, budget: 6 });
  while (state.recovery.next) await step('query', { source: state.recovery.next });
  await step('apply', { cert: state.recovery.cert });
  await step('export');
  db.db.close();
  return JSON.parse(JSON.stringify(state));
}
