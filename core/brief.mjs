import { processRequest } from './service.mjs';

// Local opt-in. A model gets one read-only tool and cannot select the invoice,
// SQL, host, adjustment amount or recipient. Its response has no path to apply().
export async function brief(request, db, chat = ollama) {
  try {
    if (request.method !== 'POST') return Response.json({ error: 'POST only' }, { status: 405 });
    const sid = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
    const { state } = await processRequest(db, { op: 'read' }, sid);
    if (state.inv.imported || !state.check.clause)
      return Response.json({ error: 'No supported clause' }, { status: 422 });
    const tools = [
      {
        type: 'function',
        function: {
          name: 'read_clause',
          description: 'Read the clause cited for this case.',
          parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
        },
      },
    ];
    const messages = [
      {
        role: 'system',
        content:
          'Use read_clause exactly once. Then write one sentence explaining what a human should verify under that clause. Do not calculate amounts, infer approval or make promises.',
      },
      { role: 'user', content: 'What evidence should a reviewer request for this invoice?' },
    ];
    const first = await chat({ messages, tools });
    const calls = first.message.tool_calls;
    if (
      calls?.length !== 1 ||
      calls[0].function.name !== 'read_clause' ||
      Object.keys(calls[0].function.arguments ?? {}).length
    )
      throw Error('Unexpected model action');
    const clause = state.check.clause;
    messages.push(first.message, {
      role: 'tool',
      tool_name: 'read_clause',
      content: JSON.stringify(clause),
    });
    const final = await chat({ messages });
    const line = final.message.content;
    if (
      final.message.tool_calls?.length ||
      typeof line !== 'string' ||
      !line.trim() ||
      line.length > 800
    )
      throw Error('Invalid answer');
    return Response.json({ text: 'Model suggestion · ' + clause.id + ' · ' + line, source: clause.id });
  } catch (err) {
    return Response.json({ error: 'No verified model response.' }, { status: err.status || 503 });
  }
}
async function ollama(input) {
  if (!process.env.OLLAMA_MODEL) throw Error('No local provider configured');
  const response = await fetch('http://127.0.0.1:11434/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(45000),
    body: JSON.stringify({ model: process.env.OLLAMA_MODEL, stream: false, think: false, ...input }),
  });
  if (!response.ok) throw Error('Local model unavailable');
  return response.json();
}
