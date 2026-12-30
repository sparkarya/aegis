import { extract, wordsFromOCR, confirmOrders } from '../core/extract.mjs';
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
  const pages = [],
    input = [];
  let worker;
  const result = {
    file,
    pages,
    po: '',
    unit: '',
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
        runs = wordsFromOCR(data);
        await confirmOrders(runs, worker, canvas, canvas.width, canvas.height);
        result.mode = 'English OCR · verify every field';
      }
      input.push({ runs, width: view.width, height: view.height });
    }
    const { locations, ...fields } = extract(input);
    pages.forEach((page, index) => (page.boxes = locations[index]));
    return { ...result, ...fields };
  } finally {
    if (worker) await worker.terminate();
    await documentPDF.destroy();
  }
}
