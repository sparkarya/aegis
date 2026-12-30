// One geometric display list drives the SVG viewer, PDF stream and citations.
// Coordinates use a 520 × 610 point top-left origin.
export function paper(s, kind) {
  const ops = [],
    refs = [];
  const { inv: i, check: c } = s,
    o = c.order;
  const isInv = kind === 'Invoice',
    isPO = kind === 'Purchase order';
  const cash = (n, u = i.unit) =>
    (u === 'USD' ? '$' : 'EUR ') +
    (n / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dark = '#17273e',
    blue = '#2657c9',
    gray = '#55657b',
    line = '#dce1e9';
  const rect = (x, y, w, h, fill) => ops.push({ x, y, w, h, fill });
  const text = (x, y, t, size = 14, bold = false, fill = dark, align = false) =>
    ops.push({ x, y, t, size, bold, fill, align });
  const ref = (x, y, w, h, step, desc, tone = 'good') => refs.push({ x, y, w, h, step, desc, tone });
  const star = (cx, cy) => {
    for (let n = 0; n < 8; n++) {
      const a = (n * Math.PI) / 4;
      ops.push({
        x: cx + 3 * Math.cos(a),
        y: cy + 3 * Math.sin(a),
        x2: cx + 16 * Math.cos(a),
        y2: cy + 16 * Math.sin(a),
        stroke: blue,
      });
    }
  };
  rect(0, 0, 520, 610, '#ffffff');
  star(48, 49);
  text(73, 55, isPO ? 'Meridian Works' : i.vendor, 19, true);
  text(485, 54, isInv ? 'INVOICE' : isPO ? 'PURCHASE ORDER' : 'AGREEMENT', 17, true, gray, true);
  rect(34, 83, 451, 1, line);
  if (isInv) {
    text(35, 117, 'BILL TO', 12, true, gray);
    text(35, 143, 'Meridian Works', 16, true);
    text(35, 166, 'Accounts Payable', 14, false, gray);
    text(35, 187, 'San Francisco, CA', 14, false, gray);
    for (const [n, [k, v]] of [
      ['Invoice no.', i.id],
      ['Date', '08 Dec 2026'],
      ['PO number', i.po],
      ['Terms', 'Net 30'],
    ].entries()) {
      text(263, 117 + n * 24, k, 14, false, gray);
      text(484, 117 + n * 24, v, 14, true, dark, true);
    }
    ref(390, 148, 102, 23, 1, 'Purchase order');
    rect(34, 224, 452, 37, '#eff2f7');
    text(44, 247, 'DESCRIPTION', 12, true, gray);
    text(327, 247, 'QTY', 12, true, gray);
    text(476, 247, 'AMOUNT', 12, true, gray, true);
    const rows = [[i.extra ? 'Managed infrastructure' : i.description, i.base]];
    if (i.extra) rows.push([i.description, i.extra]);
    rows.forEach(([desc, value], n) => {
      const y = 292 + 45 * n;
      text(44, y, desc, 15);
      text(337, y, '1', 14);
      text(476, y, cash(value), 15, true, dark, true);
      rect(34, y + 17, 452, 1, line);
      ref(
        n ? 36 : 358,
        y - 23,
        n ? 449 : 127,
        35,
        n ? 2 : 1,
        desc,
        n ? 'bad' : i.unit === o.unit ? 'good' : 'warn',
      );
    });
    text(266, 401, 'Subtotal', 15, false, gray);
    text(477, 401, cash(c.total), 15, false, dark, true);
    text(266, 429, 'Tax', 15, false, gray);
    text(477, 429, cash(0), 15, false, dark, true);
    rect(264, 449, 222, 1, dark);
    text(35, 480, 'TOTAL DUE  /  ' + i.unit, 13, true, gray);
    text(477, 482, cash(c.total), 22, true, dark, true);
    ref(317, 455, 169, 39, 3, 'Total due', c.rule === 'Matched' ? 'good' : c.eligible ? 'bad' : 'warn');
    text(35, 540, 'PAYMENT REFERENCE', 12, true, gray);
    text(35, 565, i.id + '   /   ' + i.po, 15, true);
  } else if (isPO) {
    text(35, 136, o.po, 25, true);
    text(35, 166, 'Vendor    /    ' + o.vendor, 16);
    text(35, 192, 'Agreement    /    ' + o.reference, 16);
    text(35, 255, 'APPROVED CEILING   /   ' + o.unit, 13, true, gray);
    text(35, 298, cash(o.cents, o.unit), 28, true);
    ref(26, 267, 239, 43, 1, 'Approved ceiling');
    text(35, 360, 'Change order', 15, false, gray);
    text(480, 360, 'None on file', 16, true, dark, true);
    text(35, 398, 'Settled invoice', 15, false, gray);
    text(480, 398, o.paid, 16, true, dark, true);
    ref(350, 376, 138, 31, 4, 'Settled reference', c.rule === 'Duplicate invoice' ? 'bad' : 'good');
    text(35, 518, 'Source    /    ERP purchase order register', 15, false, gray);
  } else {
    text(35, 130, o.reference, 24, true);
    text(35, 155, 'Service agreement  /  December 2026', 15, false, gray);
    for (const [n, entry] of Object.values(s.clauses).entries()) {
      const y = 209 + n * 92;
      text(35, y, entry.id + '    ' + entry.title, 16, true);
      const words = entry.body.split(' ');
      let row = '',
        j = 0;
      for (const word of words) {
        if ((row + word).length > 58) {
          text(35, y + 22 + 19 * j++, row, 14, false, gray);
          row = '';
        }
        row += word + ' ';
      }
      text(35, y + 22 + 19 * j, row, 14, false, gray);
      if (entry.id === c.clause?.id) ref(26, y - 22, 467, 77, 2, 'Retrieved clause', 'warn');
    }
  }
  rect(34, 579, 451, 1, line);
  text(35, 598, 'SYNTHETIC RECORD', 11, true, gray);
  text(484, 598, '01 / 01', 11, true, gray, true);
  return { ops, refs };
}

// Small export for these ASCII fixtures. Imports are rendered separately.
export function pdf(ops) {
  const color = (c) =>
    c
      .slice(1)
      .match(/../g)
      .map((x) => (parseInt(x, 16) / 255).toFixed(4))
      .join(' ');
  const stream =
    ops
      .map((o) => {
        if (o.stroke)
          return (
            color(o.stroke) +
            ' RG 4 w ' +
            o.x +
            ' ' +
            (610 - o.y) +
            ' m ' +
            o.x2 +
            ' ' +
            (610 - o.y2) +
            ' l S'
          );
        const fill = color(o.fill) + ' rg ';
        if (o.w) return fill + [o.x, 610 - o.y - o.h, o.w, o.h].join(' ') + ' re f';
        const val = o.t.replace('§', 'Sec.').replace(/[()\\]/g, '\\$&');
        const xx = o.align ? o.x - val.length * o.size * 0.555 : o.x;
        return (
          fill +
          'BT /' +
          (o.bold ? 'B' : 'R') +
          ' ' +
          o.size +
          ' Tf ' +
          xx +
          ' ' +
          (610 - o.y) +
          ' Td (' +
          val +
          ') Tj ET'
        );
      })
      .join('\n') + '\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 520 610] /Resources << /Font << /R 4 0 R /B 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
  ];
  let out = '%PDF-1.4\n',
    table = '0000000000 65535 f \n';
  objects.forEach((item, i) => {
    table += String(out.length).padStart(10, '0') + ' 00000 n \n';
    out += i + 1 + ' 0 obj\n' + item + '\nendobj\n';
  });
  return (
    out +
    'xref\n0 7\n' +
    table +
    'trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n' +
    out.length +
    '\n%%EOF\n'
  );
}
