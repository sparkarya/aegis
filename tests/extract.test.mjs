import test from 'node:test';
import assert from 'node:assert/strict';
import { extract, confirmOrders } from '../core/extract.mjs';
const page = (...lines) => ({
  width: 800,
  height: 600,
  runs: lines.map((t, i) => ({ t, x: 20, y: 30 * i, w: 50, h: 12 })),
});
test('do not fill missing orders or currencies with defaults', () => {
  const { po, amount, unit } = extract([page('PO-1000', 'Amount due $3,250.25')]);
  assert.deepEqual([po, amount, unit], ['', '3250.25', '']);
});
test('multi-page disagreement forces review even when both orders exist', () => {
  const result = extract([page('PO-1088', 'Total USD 1.01'), page('PO-1214', 'Balance EUR 1.00')]);
  assert.equal(result.reasons.length, 3);
  assert.deepEqual([result.po, result.unit, result.amount], ['', '', '']);
});
test('ignore subtotals and unreliable or negative proposals', () => {
  for (const line of [
    'Tax total 123.45',
    'SUBTOTAL 554.05',
    'Total ($55.10)',
    'Total USD -$500.00',
    'Balance 10.01 11.01',
    'Total 9,0.30',
  ]) {
    assert.equal(extract([page(line)]).amount, '', line);
  }
  const input = page('USD', 'Total $999.99');
  input.runs[1].confidence = 49;
  assert.equal(extract([input]).amount, '');
});
test('geometry associates split line tokens, locates source and retrieves a clause', () => {
  const input = page(
    'PO-1430',
    'Priority service surcharge $30.10',
    'TOTAL',
    'DUE',
    'USD',
    '1,000.11',
  );
  for (let n = 2; n < 6; n++) Object.assign(input.runs[n], { y: 60, x: 20 + n * 80 });
  const result = extract([input]);
  assert.equal(result.amount, '1000.11');
  assert.equal(result.candidates[0].clause.id, '§ 4.2');
  assert.equal(result.locations[0].length, 2);
});
test('a different second OCR reading cannot override the original', async () => {
  const input = page('PO-1088');
  input.runs[0].confidence = 56;
  const model = {
    setParameters: async () => {},
    recognize: async () => ({ data: { text: 'PO-1214' } }),
  };
  await confirmOrders(input.runs, model, {}, 800, 600);
  assert.equal(extract([input]).po, '');
  model.recognize = async () => ({ data: { text: 'PO-1088\n' } });
  await confirmOrders(input.runs, model, {}, 800, 600);
  assert.equal(extract([input]).po, 'PO-1088');
});
