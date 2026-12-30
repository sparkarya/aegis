// Three facts remain uncertain after an adjustment times out. A receipt of
// 'absent' is FINAL non-delivery under a fence, never a read replica miss.
export const domains = {
  receipt: ['posted', 'absent'],
  policy: ['valid', 'revoked'],
  origin: ['independent', 'relied'],
};
export const tools = {
  receipt: { label: 'Posting register', cost: 1, fields: ['receipt'] },
  policy: { label: 'Approval register', cost: 1, fields: ['policy'] },
  origin: { label: 'Operator attestation', cost: 3, fields: ['origin'] },
  journal: { label: 'Archived decision + receipt', cost: 3, fields: ['policy', 'receipt'] },
};
export const facts = Object.keys(domains);
const all = domains.receipt.flatMap((receipt) =>
  domains.policy.flatMap((policy) => domains.origin.map((origin) => ({ receipt, policy, origin }))),
);
export function histories(e) {
  if (
    !e ||
    typeof e !== 'object' ||
    Array.isArray(e) ||
    Object.keys(e).some((k) => !facts.includes(k) || !domains[k].includes(e[k]))
  )
    throw Error('Invalid observation');
  return all.filter((w) => facts.every((k) => !Object.hasOwn(e, k) || w[k] === e[k]));
}
export function required(w) {
  const before = Number(w.receipt === 'posted'),
    target = Number(w.policy === 'valid');
  return {
    posting: ['reverse', 'keep', 'retry'][1 + target - before],
    edit: !target && w.origin === 'relied' ? 'reopen' : 'preserve',
  };
}
const same = (a, b) => a.posting === b.posting && a.edit === b.edit;
export function decide(e) {
  const ws = histories(e),
    first = required(ws[0]);
  const witness = ws.find((w) => !same(first, required(w)));
  return witness
    ? {
        count: ws.length,
        action: null,
        conflict: [ws[0], witness].map((w) => ({ ...w, ...required(w) })),
      }
    : { count: ws.length, action: first, conflict: [] };
}

// Exact finite-horizon policy. Score the outcomes of each possible query
// across ALL consistent worlds, without reading the incident's hidden facts.
// Prefer more resolved worlds, then lower total spend, then declaration order.
const memo = new Map();
export function recommend(e, budget, available = Object.keys(tools)) {
  if (
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 8 ||
    !Array.isArray(available) ||
    available.some((k) => !Object.hasOwn(tools, k))
  )
    throw Error('Bad budget or source');
  const worlds = histories(e);
  const key = JSON.stringify([facts.map((k) => e[k]), budget, available]);
  if (memo.has(key)) return memo.get(key);
  let best = { next: null, solved: decide(e).action ? worlds.length : 0, spend: 0 };
  if (!best.solved)
    for (const k of available) {
      const t = tools[k];
      if (t.cost > budget || t.fields.every((f) => e[f])) continue;
      const branches = new Map();
      for (const w of worlds) {
        const obs = { ...e };
        for (const f of t.fields) obs[f] = w[f];
        branches.set(JSON.stringify(obs), obs);
      }
      let solved = 0,
        spend = worlds.length * t.cost;
      for (const obs of branches.values()) {
        const child = recommend(obs, budget - t.cost, available);
        solved += child.solved;
        spend += child.spend;
      }
      if (solved > best.solved || (solved === best.solved && spend < best.spend))
        best = { next: k, solved, spend };
    }
  if (memo.size > 4096) memo.clear();
  memo.set(key, Object.freeze(best));
  return best;
}
export function certificate(e, scope, revision) {
  const { action, count } = decide(e);
  return action && { scope, revision, observed: { ...e }, count, ...action };
}
