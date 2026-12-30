// A tiny reproducible supervised model. Only routes text to a clause.
// Neither scores nor text can execute a write or alter a numeric field.
export const corpus = {
  additions: [
    'unauthorized service surcharge',
    'rush dispatch fee',
    'extra professional support',
    'out of scope services',
    'manual handling charge',
    'additional service request',
    'processing premium',
    'expedited delivery',
    'unscheduled visit',
    'supplemental work',
    'after hours support',
    'emergency logistics fee',
  ],
  base: [
    'monthly infrastructure services',
    'recurring platform allocation',
    'fixed service retainer',
    'managed network maintenance',
    'reserved computing capacity',
    'baseline cloud operations',
    'contract package',
    'standard support plan',
    'hosting subscription',
    'annual licence',
    'core warehouse rental',
    'data storage',
  ],
  terms: [
    'payment due',
    'payment window',
    'late remittance',
    'settlement date',
    'credit period',
    'outstanding balance due',
    'net days',
    'bank transfer terms',
    'payment schedule',
    'early payment discount',
  ],
  repeat: [
    'duplicate billing',
    'previously paid',
    'repeated invoice',
    'payment already made',
    'reuse of reference',
    'duplicate vendor invoice',
    'settled reference',
    'same invoice number',
    'already posted',
  ],
};
const tokens = (text) => text.toLowerCase().match(/[a-z]+/g) ?? [];
// Multinomial naive Bayes with a symmetric class prior and additive smoothing.
const vocab = new Set();
const models = Object.entries(corpus).map(([label, examples]) => {
  const counts = new Map();
  const words = tokens(examples.join(' '));
  for (const word of words) {
    vocab.add(word);
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return { label, counts, n: words.length };
});
export function route(text) {
  const words = tokens(text).filter((w) => vocab.has(w));
  if (!words.length) return { label: 'unknown', score: 0, words: [] };
  const scores = models
    .map(({ counts, label, n }) => ({
      label,
      log: words.reduce(
        (s, w) => s + Math.log(((counts.get(w) ?? 0) + 0.25) / (n + 0.25 * vocab.size)),
        0,
      ),
    }))
    .sort((a, b) => b.log - a.log);
  const score = 1 / scores.reduce((s, m) => s + Math.exp(m.log - scores[0].log), 0);
  return { label: score < 0.55 ? 'unknown' : scores[0].label, score, words };
}
export const clauses = {
  base: {
    id: '§ 2.1',
    title: 'Recurring services',
    body: 'The base charge cannot exceed the approved purchase order for the billing period.',
  },
  additions: {
    id: '§ 4.2',
    title: 'Additional charges',
    body: 'Any surcharge or additional service requires a signed change order before billing.',
  },
  terms: {
    id: '§ 5.1',
    title: 'Payment window',
    body: 'Payment is due within 30 days after receipt of a verified invoice.',
  },
  repeat: {
    id: '§ 6.3',
    title: 'Unique references',
    body: 'A previously settled vendor invoice number cannot be submitted a second time.',
  },
};
