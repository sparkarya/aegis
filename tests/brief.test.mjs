import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processRequest } from '../core/service.mjs';
import { brief } from '../core/brief.mjs';
import { ledger } from '../core/local.mjs';

for (const tool of ['read_clause', 'post_credit'])
  test('model boundary · ' + tool, async () => {
    const db = ledger();
    const { token } = await processRequest(db, { op: 'start', role: 'analyst', id: 'INV-1048' });
    const req = new Request('http://localhost/api/brief', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token },
    });
    let n = 0;
    const response = await brief(req, db, async (payload) => {
      n++;
      assert.equal(JSON.stringify(payload).includes(token), false);
      if (n === 1)
        return {
          message: { role: 'assistant', tool_calls: [{ function: { name: tool, arguments: {} } }] },
        };
      assert.equal(payload.messages.at(-1).role, 'tool');
      assert.ok(payload.messages.at(-1).content.includes('signed change order'));
      return { message: { content: 'Ask for a signed change order.' } };
    });
    assert.equal(response.status, tool === 'read_clause' ? 200 : 503);
    assert.equal(n, tool === 'read_clause' ? 2 : 1);
    assert.equal((await processRequest(db, { op: 'read' }, token)).state.rev, 0);
  });
