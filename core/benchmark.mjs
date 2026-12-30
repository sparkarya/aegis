import { route } from './intelligence.mjs';
import { recommend, decide, certificate, histories, tools, domains } from './recovery.mjs';
import { verify } from './verify.mjs';
export const languageTests = {
  additions: [
    'extra fee',
    'surcharge for support',
    'dispatch premium',
    'additional handling',
    'expedited processing',
    'urgent project uplift',
  ],
  base: [
    'monthly retainer',
    'data hosting',
    'cloud infrastructure',
    'network operations',
    'standard licence',
    'platform subscription',
  ],
  terms: [
    'payment deadline',
    'due upon receipt',
    'credit terms',
    'remittance schedule',
    'payment discount',
    'settlement window',
  ],
  repeat: [
    'already settled',
    'repeated reference',
    'previously posted invoice',
    'duplicate payment',
    'same number',
    'billed twice',
  ],
  unknown: [
    'XYZ-144',
    'various adjustments',
    'see annex',
    'documentation attached',
    'general expenses',
    '—',
  ],
};
export function evaluate() {
  const items = Object.entries(languageTests).flatMap(([expected, texts]) =>
    texts.map((text) => ({ text, expected, predicted: route(text).label })),
  );
  return { items, correct: items.filter((t) => t.predicted === t.expected).length };
}
const strategies = ['blind', 'passive', 'fixed', 'adaptive'];
// Exact sweep over latent facts, observation masks, outages and query budgets.
// All methods see the same initial observations. Only the fixture can read truth.
export function benchmark() {
  const rows = Object.fromEntries(
    strategies.map((k) => [k, { accepted: 0, unsafe: 0, cost: 0, held: 0 }]),
  );
  let trials = 0;
  for (const truth of histories({}))
    for (let mask = 0; mask < 8; mask++)
      for (const down of [null, ...Object.keys(tools)])
        for (let budget = 0; budget <= 6; budget++) {
          trials++;
          const available = Object.keys(tools).filter((k) => k !== down);
          for (const name of strategies) {
            const e = Object.fromEntries(
              Object.keys(domains)
                .filter((k, i) => mask & (1 << i))
                .map((k) => [k, truth[k]]),
            );
            const r = rows[name];
            let left = budget;
            if (name === 'fixed' || name === 'adaptive')
              while (!decide(e).action) {
                const src =
                  name === 'adaptive'
                    ? recommend(e, left, available).next
                    : available.find((k) => tools[k].cost <= left && tools[k].fields.some((f) => !e[f]));
                if (!src) break;
                left -= tools[src].cost;
                for (const k of tools[src].fields) e[k] = truth[k];
              }
            r.cost += budget - left;
            const c = certificate(e, 'eval', 0);
            const a =
              name === 'blind'
                ? { posting: 'retry', edit: 'preserve' }
                : verify(e, 'eval', 0, c)
                  ? c
                  : null;
            if (!a) {
              r.held++;
              continue;
            }
            r.accepted++;
            // Ground truth is used only for grading. Check final ledger and edit.
            const net =
              Number(truth.receipt === 'posted') +
              Number(a.posting === 'retry') -
              Number(a.posting === 'reverse');
            const badEdit =
              (a.edit === 'preserve') !== (truth.origin === 'independent' || truth.policy === 'valid');
            if (net !== Number(truth.policy === 'valid') || badEdit) r.unsafe++;
          }
        }
  return { trials, rows, languages: evaluate() };
}
