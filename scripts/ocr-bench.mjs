// No remote inference or OCR service. Render deterministic invoice fixtures in
// memory, run the bundled recognition model, then use the actual browser parser.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { extract, wordsFromOCR, confirmOrders } from '../core/extract.mjs';
import assert from 'node:assert/strict';

GlobalFonts.registerFromPath('public/lib/inter.woff2', 'Fixture');
assert.ok(GlobalFonts.has('Fixture'));
const layouts = [
  ['PO-1088', 'USD', '42500.00', 'TOTAL DUE', 'Priority service surcharge', 'additions'],
  ['PO-1214', 'USD', '18500.75', 'Balance due', 'Managed network maintenance', 'base'],
  ['PO-1307', 'EUR', '6600.90', 'Amount due', 'Expedited delivery', 'additions'],
  ['PO-1430', 'USD', '9250.50', 'Grand total', 'Monthly infrastructure services', 'base'],
];
const quality = [
  ['Original', 1],
  ['Half width', 0.5],
  ['Quarter width', 0.25],
  ['Low resolution', 0.16],
];
function render(index) {
  const [po, unit, amount, label, charge] = layouts[index];
  const canvas = createCanvas(1280, 760),
    ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1280, 760);
  ctx.fillStyle = '#1c2738';
  function line(y, left, right, size = 31) {
    ctx.font = size + 'px Fixture';
    ctx.textAlign = 'left';
    ctx.fillText(left, 58, y);
    ctx.textAlign = 'right';
    ctx.fillText(right, index === 1 ? 1050 : 1210, y);
  }
  const formatted = Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2 });
  line(95, 'INVOICE', 'FINANCE LAB', 44);
  line(186, index % 2 ? 'Invoice 576' : 'Purchase order', po);
  line(290, 'DESCRIPTION', 'AMOUNT', 27);
  line(375, charge, formatted);
  line(490, 'Subtotal', formatted);
  line(548, 'Tax', '0.00');
  line(655, label + '   ' + unit, formatted, 38);
  return canvas;
}
const rows = [];
const worker = await createWorker('eng', 1, { langPath: './public/lib', cacheMethod: 'none' });
async function evaluate(canvas, title, variant, expected) {
  const { data } = await worker.recognize(canvas.toBuffer('image/png'), {}, { blocks: true });
  const input = [{ runs: wordsFromOCR(data), width: canvas.width, height: canvas.height }];
  const single = extract(input);
  const baseline = [single.po, single.unit, single.amount];
  const singleStatus = baseline.some((v, j) => v && v !== expected[j])
    ? 'wrong'
    : baseline.includes('')
      ? 'held'
      : 'exact';
  await confirmOrders(
    input[0].runs,
    worker,
    canvas.toBuffer('image/png'),
    canvas.width,
    canvas.height,
  );
  const result = extract(input);
  const actual = [result.po, result.unit, result.amount];
  const status = actual.some((v, j) => v && v !== expected[j])
    ? 'wrong'
    : actual.includes('')
      ? 'held'
      : 'exact';
  const match = result.candidates.some(
    (c) => c.clause.id === (expected[5] === 'base' ? '§ 2.1' : '§ 4.2'),
  );
  const row = {
    title,
    variant,
    singleStatus,
    expected: expected.slice(0, 3),
    actual,
    status,
    expectedRoute: expected[5],
    matched: match,
    notes: result.reasons,
  };
  rows.push(row);
  console.log(title, variant, status, actual.join(' '), match ? 'clause found' : 'clause missed');
}
try {
  const document = await getDocument({ data: new Uint8Array(readFileSync('public/sample-scan.pdf')) })
    .promise;
  try {
    const page = await document.getPage(1);
    const viewport = page.getViewport({ scale: 1440 / page.getViewport({ scale: 1 }).width });
    const canvas = createCanvas(Math.floor(viewport.width), Math.floor(viewport.height));
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
    await evaluate(canvas, 'Sample PDF', 'Original', layouts[0]);
  } finally {
    await document.destroy();
  }
  for (let i = 0; i < layouts.length; i++) {
    const source = render(i);
    for (const [variant, scale] of quality) {
      const reduced = createCanvas(
        Math.round(source.width * scale),
        Math.round(source.height * scale),
      );
      reduced.getContext('2d').drawImage(source, 0, 0, reduced.width, reduced.height);
      const canvas = createCanvas(source.width, source.height);
      canvas.getContext('2d').drawImage(reduced, 0, 0, canvas.width, canvas.height);
      await evaluate(canvas, 'Fixture ' + (i + 1), variant, layouts[i]);
    }
  }
} finally {
  await worker.terminate();
}
const summary = Object.fromEntries(
  ['exact', 'held', 'wrong'].map((s) => [s, rows.filter((r) => r.status === s).length]),
);
summary.singleExact = rows.filter((r) => r.singleStatus === 'exact').length;
summary.clauseHits = rows.filter((r) => r.matched).length;
console.log(summary);
if (process.argv.includes('--save'))
  writeFileSync('core/ocr-results.json', JSON.stringify({ summary, rows }, null, 2) + '\n');
assert.equal(rows[0].status, 'exact', 'the supplied sample PDF must parse correctly');
assert.equal(rows[0].matched, true, 'sample scan should retrieve the surcharge clause');
assert.equal(rows.length, 17);
