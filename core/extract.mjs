import { PO } from './invoices.mjs';
import { route, clauses } from './intelligence.mjs';

// Normalize Tesseract's nested output at the boundary. Confidence is a word
// score from the recognizer and is never interpreted as a probability.
export function wordsFromOCR(data) {
  return (data.blocks ?? [])
    .flatMap((block) => block.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
    .map(({ text: t, bbox: b, confidence }) => ({
      t,
      x: b.x0,
      y: b.y0,
      w: b.x1 - b.x0,
      h: b.y1 - b.y0,
      confidence,
    }));
}
const center = (r) => r.y + r.h / 2;
const reliable = (r) => r.confidence === undefined || r.confidence >= 70;

export function extract(pages) {
  const values = { po: new Set(), amount: new Set(), unit: new Set() };
  const uncertain = new Set();
  const candidates = [];
  function add(key, value, words) {
    values[key].add(value);
    if (!words.every((r) => reliable(r) || (key === 'po' && r.corroborated))) uncertain.add(key);
  }
  const locations = pages.map(({ runs, width, height }, index) => {
    const boxes = [];
    const mark = (r, step) =>
      boxes.push({
        label: r.t,
        step,
        x: (100 * r.x) / width,
        y: (100 * r.y) / height,
        w: (100 * r.w) / width,
        h: (100 * r.h) / height,
      });
    const rows = [];
    for (const r of [...runs].sort((a, b) => center(a) - center(b))) {
      if (!r.t.trim()) continue;
      const row = rows.at(-1);
      if (!row || Math.abs(center(row[0]) - center(r)) > 0.62 * Math.max(1, r.h, row[0].h))
        rows.push([r]);
      else row.push(r);
    }
    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);
      const line = row.map((r) => r.t.trim()).join(' ');
      for (const match of line.matchAll(/\bPO\s*[- ]?\s*(\d{3,12})\b/gi)) {
        const words = row.filter((r) => r.t.includes(match[1]) || /\bPO\b/i.test(r.t));
        add('po', 'PO-' + match[1], words);
        words.forEach((r) => mark(r, 1));
      }
      for (const r of row) {
        if (/\bEUR\b|€/i.test(r.t)) add('unit', 'EUR', [r]);
        if (/\bUSD\b/i.test(r.t)) add('unit', 'USD', [r]);
      }
      const anchor =
        /\b(total|balance|amount due)\b/i.test(line) &&
        !/\b(sub\s*total|tax total|total tax|page total|previous balance)\b/i.test(line);
      const amounts = [
        ...line.matchAll(/(?:^|[\s$€])((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})(?![\d.,)])/g),
      ];
      if (anchor) {
        // A negative or malformed value must never be turned into a positive proposal.
        if (!amounts.length || /[-−(]\s*[$€]?\s*\d|\d\.\d\d\s*[-−]|\bcredit\b/i.test(line))
          uncertain.add('amount');
        for (const m of amounts) {
          add('amount', m[1].replaceAll(',', ''), row);
          row.filter((r) => r.t.includes(m[1])).forEach((r) => mark(r, 3));
        }
      } else if (amounts.length && !/\b(sub\s*total|tax|balance|total)\b/i.test(line)) {
        const prediction = route(line);
        if (clauses[prediction.label] && row.every(reliable)) {
          candidates.push({
            page: index + 1,
            source: line.slice(0, 130),
            clause: clauses[prediction.label],
            score: prediction.score,
          });
        }
      }
    }
    return boxes;
  });
  const fields = {},
    reasons = [];
  for (const [key, set] of Object.entries(values)) {
    const label = { po: 'Order', amount: 'Total', unit: 'Currency' }[key];
    const value = [...set][0];
    let problem =
      set.size > 1
        ? 'conflicting values'
        : !set.size
          ? 'missing'
          : uncertain.has(key)
            ? 'uncertain reading'
            : null;
    if (key === 'po' && !problem && !PO.some((row) => row[0] === value))
      problem = 'outside sample register';
    if (problem) reasons.push(label + ' · ' + problem);
    fields[key] = problem ? '' : value;
  }
  return {
    ...fields,
    locations,
    reasons,
    candidates: candidates.sort((a, b) => b.score - a.score).slice(0, 3),
  };
}

// Re-read at most four low-scoring order references with word segmentation.
// Keep the first pass intact on disagreement. Matching reads are correlated.
export async function confirmOrders(runs, worker, image, width, height) {
  const targets = runs
    .filter((r) => /^PO-\d{3,12}$/i.test(r.t) && r.confidence >= 40 && r.confidence < 70)
    .slice(0, 4);
  if (!targets.length) return;
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '8' });
    for (const r of targets) {
      const left = Math.max(0, r.x - 6),
        top = Math.max(0, r.y - 6);
      const rectangle = {
        left,
        top,
        width: Math.min(width - left, r.w + 12),
        height: Math.min(height - top, r.h + 12),
      };
      const { data } = await worker.recognize(image, { rectangle });
      r.corroborated = data.text.trim() === r.t;
    }
  } finally {
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
  }
}
