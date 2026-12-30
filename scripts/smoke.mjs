// Exercise the portable build with a fresh temporary ledger. No network beyond loopback.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
const port = 18475;
const proc = spawn(process.execPath, ['server.mjs'], {
  env: { ...process.env, PORT: String(port), DB_PATH: ':memory:', HOST: '127.0.0.1' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const origin = 'http://127.0.0.1:' + port;
let token;
async function post(data) {
  const res = await fetch(origin + '/api/lab', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify(data),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  token = body.token ?? token;
  return body.state;
}
try {
  await once(proc.stdout, 'data', { signal: AbortSignal.timeout(8000) });
  for (const p of ['/', '/lib/pdf.min.mjs', '/lib/eng.traineddata.gz']) {
    const res = await fetch(origin + p);
    assert.equal(res.status, 200);
    await res.arrayBuffer();
  }
  const start = await post({ op: 'start', role: 'reviewer', id: 'INV-1048' });
  assert.equal(start.check.delta, 450000);
  const request = crypto.randomUUID();
  let s = await post({ op: 'approve', rev: 0, fault: 'lost', budget: 5, request });
  while (s.recovery.next) s = await post({ op: 'query', rev: s.rev, source: s.recovery.next });
  const recovery = { op: 'apply', rev: s.rev, cert: s.recovery.cert, request };
  const done = await post(recovery);
  assert.equal(done.result.net, 450000);
  assert.deepEqual((await post(recovery)).result, done.result);
  console.log('Portable HTTP build, assets, active lookup and replay passed.');
} finally {
  proc.kill();
  await sleep(50);
}
