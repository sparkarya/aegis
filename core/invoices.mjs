import { route, clauses } from './intelligence.mjs';

export const PO = [
  ['PO-1088', 'Northstar Data', 3800000, 'USD', 'MSA-2026-14', 'INV-0872'],
  ['PO-1214', 'Atlas Compute', 1850000, 'USD', 'MSA-2026-22', 'INV-0926'],
  ['PO-1307', 'Kite Networks', 660000, 'USD', 'MSA-2026-35', 'INV-1049'],
  ['PO-1430', 'Juniper Freight', 925000, 'USD', 'MSA-2026-48', 'INV-1060'],
];
export const cases = [
  {
    id: 'INV-1048',
    po: 'PO-1088',
    vendor: 'Northstar Data',
    base: 3800000,
    extra: 450000,
    description: 'Priority service surcharge',
    unit: 'USD',
  },
  {
    id: 'INV-1121',
    po: 'PO-1214',
    vendor: 'Atlas Compute',
    base: 1850000,
    extra: 0,
    description: 'Reserved computing plan',
    unit: 'USD',
  },
  {
    id: 'INV-1049',
    po: 'PO-1307',
    vendor: 'Kite Networks',
    base: 660000,
    extra: 0,
    description: 'Network maintenance',
    unit: 'USD',
  },
  {
    id: 'INV-1186',
    po: 'PO-1430',
    vendor: 'Juniper Freight',
    base: 925000,
    extra: 74000,
    description: 'Expedited handling fee',
    unit: 'EUR',
  },
  {
    id: 'INV-1213',
    po: 'PO-1214',
    vendor: 'Atlas Compute',
    base: 1850000,
    extra: 25000,
    description: 'After hours dispatch',
    unit: 'USD',
  },
  {
    id: 'INV-1225',
    po: 'PO-1088',
    vendor: 'Northstar Data',
    base: 3800000,
    extra: 31000,
    description: 'XFR adjustment',
    unit: 'USD',
  },
];
export const SQL = 'SELECT po, vendor, cents, unit, reference, paid FROM orders WHERE po = ?';
export function reconcile(inv, order) {
  const { base, extra, unit, vendor, id, po } = inv;
  if (![base, extra].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 99999999999) || !base)
    throw Error('Invalid cents');
  const total = base + extra;
  const duplicate = order?.vendor === vendor && order?.paid === id;
  const model = route(duplicate ? 'Previously settled invoice' : inv.description);
  const clause = clauses[model.label] ?? null;
  const good = order && order.vendor === vendor && order.unit === unit && order.po === po;
  const delta = good ? total - order.cents : null;
  let rule;
  if (!good)
    rule =
      !order || order.po !== po
        ? 'PO missing'
        : vendor !== order.vendor
          ? 'Vendor mismatch'
          : 'Currency mismatch';
  else if (duplicate) rule = 'Duplicate invoice';
  else if (!clause || inv.imported || base !== order.cents || (extra && model.label !== 'additions'))
    rule = 'Manual review';
  else rule = delta > 0 ? 'Overbilling' : 'Matched';
  return { total, delta, rule, model, clause, order: order ?? null, eligible: rule === 'Overbilling' };
}
