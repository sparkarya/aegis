import { PO, SQL, cases, reconcile } from './invoices.mjs';
import { tools, recommend, decide, certificate } from './recovery.mjs';
import { verify } from './verify.mjs';

// An isolated, append-only event stream per exercise. Each effect and the event
// recording it are the same row. No external system is asked to send money.
export const faults = {
  lost: 'Reply lost after commit',
  drop: 'Request lost before commit',
  changed: 'Policy revoked · independent edit',
  dependent: 'Policy revoked · dependent edit',
  outage: 'Posting register offline',
};
export const sampleAccounts = ['reviewer', 'analyst'];
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
const elapsed = (t) => Math.round((performance.now() - t) * 100) / 100;
const uuid = () => crypto.randomUUID();
const read = async (db, sql, ...bind) =>
  (
    await db
      .prepare(sql)
      .bind(...bind)
      .all()
  ).results;
const log = (db, sid) =>
  read(db, 'SELECT rev, record, created FROM events WHERE sid = ? ORDER BY rev', sid);
async function append(db, sid, rev, event, effect = null) {
  try {
    await db
      .prepare('INSERT INTO events (sid,rev,effect,record,created) VALUES (?,?,?,?,?)')
      .bind(sid, rev, effect, JSON.stringify(event), Date.now())
      .run();
  } catch (err) {
    if (/unique|constraint/i.test(String(err)))
      fail('The record changed. Reload before approving.', 409);
    throw err;
  }
}
function decode(rows) {
  const events = rows.map((row) => ({ ...JSON.parse(row.record), rev: row.rev, at: row.created }));
  const [first, ...audit] = events;
  const state = {
    ...first,
    phase: 'open',
    evidence: {},
    spent: 0,
    edit: 'Priority',
    rev: 0,
    audit: [{ kind: 'Checked invoice', at: first.at, rev: 0 }, ...audit],
  };
  for (const event of audit) {
    state.rev = event.rev;
    if (event.kind === 'Timeout') {
      state.phase = 'pending';
      state.fault = event.fault;
      state.budget = event.budget;
    }
    if (event.source) {
      Object.assign(state.evidence, event.values);
      state.spent += tools[event.source].cost;
    }
    if (event.kind === 'Approval withdrawn') {
      state.evidence.policy = 'revoked';
      state.withdrawn = true;
    }
    if (event.kind === 'Applied' || event.kind === 'Recovered') {
      state.phase = 'done';
      state.edit = event.edit;
      state.result = event;
    }
    if (event.kind === 'Review requested' || event.kind === 'Vendor flag') {
      state.phase = 'flagged';
    }
  }
  if (state.phase === 'pending') {
    const sources = Object.keys(tools).filter((k) => !(state.fault === 'outage' && k === 'receipt'));
    const e = state.evidence;
    state.recovery = {
      ...decide(e),
      sources,
      ...recommend(e, state.budget - state.spent, sources),
      cert: certificate(e, state.trace, state.rev),
    };
  }
  // This field is a sandbox-only internal tag, never a real account identifier.
  state.routing = state.role === 'reviewer' ? 'DEMO • 0831' : '[REDACTED - RBAC]';
  return state;
}
async function start(db, b) {
  if (!sampleAccounts.includes(b.role)) fail('Select a demo role.');
  let inv = cases.find((c) => c.id === b.id);
  if (b.imported) {
    const { po, cents, unit } = b.imported;
    const order = PO.find((r) => r[0] === po);
    if (
      !order ||
      !Number.isSafeInteger(cents) ||
      cents < 1 ||
      cents > 99999999999 ||
      !['USD', 'EUR'].includes(unit)
    )
      fail('Use a sample purchase order, currency and a positive invoice total.');
    inv = {
      id: 'IMPORT',
      po,
      vendor: order[1],
      base: cents,
      extra: 0,
      description: 'Unverified document',
      unit,
      imported: true,
    };
  }
  if (!inv) fail('Unknown fixture');
  const seed = PO.find((row) => row[0] === inv.po);
  await db
    .prepare('INSERT OR IGNORE INTO orders (po,vendor,cents,unit,reference,paid) VALUES (?,?,?,?,?,?)')
    .bind(...seed)
    .run();
  const t = performance.now();
  const [order] = await read(db, SQL, inv.po);
  const sqlMs = elapsed(t);
  const check = reconcile(inv, order);
  const token = uuid();
  const first = { role: b.role, inv, check, trace: uuid(), sql: SQL, sqlMs, totalMs: elapsed(t) };
  await append(db, token, 0, first);
  return { token, state: decode(await log(db, token)) };
}
async function evidence(db, sid, state, k) {
  const observations = {};
  for (const field of tools[k].fields) {
    if (field === 'receipt') {
      // The simulated transport is already fenced. No in-flight request can arrive later.
      const posts = await read(db, "SELECT rev FROM events WHERE sid = ? AND effect = 'post'", sid);
      observations.receipt = posts.length ? 'posted' : 'absent';
    } else if (field === 'policy') {
      observations.policy =
        state.withdrawn || ['changed', 'dependent'].includes(state.fault) ? 'revoked' : 'valid';
    } else observations.origin = state.fault === 'dependent' ? 'relied' : 'independent';
  }
  return observations;
}
export async function processRequest(db, b, sid) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) fail('JSON object required.');
  if (b.op === 'start') return start(db, b);
  if (!sid || !/^[a-f0-9-]{36}$/.test(sid)) fail('Session required.', 401);
  const rows = await log(db, sid);
  if (!rows.length) fail('Session unavailable.', 401);
  const s = decode(rows);
  if (b.op === 'read') return { state: s };
  if (s.role !== 'reviewer' && !['review'].includes(b.op)) fail('Reviewer permission required.', 403);
  if (s.phase === 'done' && ['apply', 'approve'].includes(b.op) && b.request === s.result.request)
    return { state: s, replayed: true };
  if (b.rev !== s.rev) fail('Stale review. Refresh evidence before retrying.', 409);
  if (s.rev >= 32) fail('Start a new exercise.');
  let event,
    effect = null;
  if (b.op === 'export') {
    event = { kind: 'Audit exported' };
  } else if (['review', 'flag'].includes(b.op) && s.phase === 'open') {
    event = { kind: b.op === 'review' ? 'Review requested' : 'Vendor flag' };
  } else if (b.op === 'approve' && s.phase === 'open' && s.check.eligible) {
    if (typeof b.request !== 'string' || !/^[a-z0-9-]{8,64}$/i.test(b.request))
      fail('Request ID required.');
    if (b.fault === 'none') {
      event = { kind: 'Applied', request: b.request, posting: 'post', edit: s.edit, net: s.check.delta };
      effect = 'post';
    } else {
      if (!Object.hasOwn(faults, b.fault) || !Number.isInteger(b.budget) || b.budget < 1 || b.budget > 6)
        fail('Invalid fault or budget.');
      event = { kind: 'Timeout', request: b.request, fault: b.fault, budget: b.budget };
      effect = b.fault === 'drop' ? null : 'post';
    }
  } else if (b.op === 'query' && s.phase === 'pending') {
    const k = b.source;
    if (
      !s.recovery.sources.includes(k) ||
      tools[k].cost > s.budget - s.spent ||
      tools[k].fields.every((f) => s.evidence[f])
    )
      fail('Source unavailable, redundant or outside budget.');
    event = { kind: 'Read evidence', source: k, values: await evidence(db, sid, s, k) };
  } else if (
    b.op === 'withdraw' &&
    s.phase === 'pending' &&
    !s.withdrawn &&
    s.evidence.policy !== 'revoked'
  ) {
    event = { kind: 'Approval withdrawn' };
  } else if (b.op === 'apply' && s.phase === 'pending') {
    if (!b.request || b.request !== s.audit.find((x) => x.kind === 'Timeout').request)
      fail('Original request ID required.');
    if (!verify(s.evidence, s.trace, s.rev, b.cert)) fail('Recovery certificate rejected.', 409);
    const { posting, edit } = b.cert;
    effect = posting === 'retry' ? 'post' : posting === 'reverse' ? 'reverse' : null;
    event = {
      kind: 'Recovered',
      request: b.request,
      posting,
      edit: edit === 'reopen' ? 'Needs review' : s.edit,
      net: s.evidence.policy === 'valid' ? s.check.delta : 0,
      certificate: s.recovery.cert,
    };
  } else fail('Action not allowed in this state.', 409);
  await append(db, sid, s.rev + 1, event, effect);
  return { state: decode(await log(db, sid)) };
}
export async function handle(request, db) {
  const respond = (value, status = 200) =>
    Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
  try {
    if (request.method !== 'POST') return respond({ error: 'POST required' }, 405);
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
      return respond({ error: 'JSON required' }, 415);
    if (Number(request.headers.get('content-length')) > 4096)
      return respond({ error: 'Request too large' }, 413);
    const body = await request.text();
    if (body.length > 4096) return respond({ error: 'Request too large' }, 413);
    const sid = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
    return respond(await processRequest(db, JSON.parse(body), sid));
  } catch (e) {
    if (e instanceof SyntaxError) return respond({ error: 'Invalid JSON' }, 400);
    if (e.status) return respond({ error: e.message }, e.status);
    return respond({ error: 'Ledger unavailable. Refresh the session.' }, 503);
  }
}
