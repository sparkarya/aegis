// Never post raw OCR text or file bytes. Bounding boxes are normalized to each page.
export async function parseUpload(file, notify) {
  if (file.size > 5 * 1024 * 1024) throw Error('too large');
  const library = '/lib/pdf.min.mjs';
  const pdf = await import(/* @vite-ignore */ library);
  pdf.GlobalWorkerOptions.workerSrc = '/lib/pdf.worker.min.mjs';
  const documentPDF = await pdf.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
    useSystemFonts: true,
    maxImageSize: 12000000,
    enableXfa: false,
  }).promise;
  const pages = [];
  let worker;
  const result = {
    file,
    pages,
    po: '',
    unit: 'USD',
    amount: '',
    mode: 'PDF text · check the extracted fields',
  };
  try {
    if (documentPDF.numPages > 3) throw Error('too many pages');
    for (let n = 1; n <= documentPDF.numPages; n++) {
      const page = await documentPDF.getPage(n);
      const initial = page.getViewport({ scale: 1 });
      const view = page.getViewport({ scale: Math.min(1440 / initial.width, 1850 / initial.height) });
      const canvas = document.createElement('canvas');
      canvas.width = view.width;
      canvas.height = view.height;
      await page.render({ canvas, viewport: view }).promise;
      const { items } = await page.getTextContent();
      const boxes = [];
      pages.push({ img: canvas.toDataURL('image/jpeg', 0.88), boxes });
      let runs = items
        .filter((x) => x.str?.trim())
        .map((x) => {
          const m = pdf.Util.transform(view.transform, x.transform),
            h = Math.hypot(m[2], m[3]);
          return { t: x.str, x: m[4], y: m[5] - h, w: x.width * view.scale, h: h * 1.2 };
        });
      if (!runs.length) {
        notify('Recognizing scanned page ' + n + ' locally…');
        const resource = '/lib/tesseract.esm.min.js';
        const { default: tess } = await import(/* @vite-ignore */ resource);
        const path = location.origin + '/lib';
        worker ??= await tess.createWorker('eng', 1, {
          workerPath: path + '/worker.min.js',
          langPath: path,
          corePath: path + '/tesseract-core-lstm.wasm.js',
          workerBlobURL: false,
        });
        const { data } = await worker.recognize(canvas, {}, { blocks: true });
        runs = (data.blocks || [])
          .flatMap((block) => block.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
          .map(({ text: t, bbox: b }) => ({ t, x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 }));
        result.mode = 'English OCR · verify every field';
      }
      // Match monetary tokens by baseline geometry rather than OCR reading order.
      // This still requires human confirmation for multi-column and multi-total PDFs.
      const anchors = runs.filter((r) => /\b(total|balance|amount due)\b/i.test(r.t));
      let best = Infinity;
      for (const r of runs) {
        const t = r.t.trim();
        const ref = t.match(/\bPO[- ]?(1088|1214|1307|1430)\b/i);
        if (ref) result.po = 'PO-' + ref[1];
        if (/EUR|€/.test(t)) result.unit = 'EUR';

        const match = t.match(/(?:^|[$€\s])(\d{1,3}(?:,\d{3})+|\d+)\.\d{2}\b/);
        const score = match
          ? Math.min(
              ...anchors
                .filter((a) => a.x <= r.x + r.w)
                .map((a) => Math.abs(a.y + a.h / 2 - (r.y + r.h / 2)) / Math.max(1, a.h, r.h)),
            )
          : Infinity;
        const value = score < 1.4;
        if (value && score <= best) {
          result.amount = match[0].replace(/[^\d.]/g, '');
          best = score;
        }
        if (ref || value)
          boxes.push({
            label: t,
            step: ref ? 1 : 3,
            x: (r.x / view.width) * 100,
            y: (r.y / view.height) * 100,
            w: (r.w / view.width) * 100,
            h: (r.h / view.height) * 100,
          });
      }
    }
    return result;
  } finally {
    if (worker) await worker.terminate();
    await documentPDF.destroy();
  }
}
