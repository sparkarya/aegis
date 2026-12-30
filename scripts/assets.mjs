import { mkdirSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const require = createRequire(import.meta.url);
const root = (p) => dirname(require.resolve(p + '/package.json'));
mkdirSync('public/lib', { recursive: true });
const pdf = root('pdfjs-dist');
for (const file of ['pdf.min.mjs', 'pdf.worker.min.mjs'])
  copyFileSync(join(pdf, 'build', file), 'public/lib/' + file);
copyFileSync(join(pdf, 'LICENSE'), 'public/lib/pdfjs-LICENSE.txt');
const face = root('@fontsource-variable/inter');
copyFileSync(join(face, 'files/inter-latin-wght-normal.woff2'), 'public/lib/inter.woff2');
copyFileSync(join(face, 'LICENSE'), 'public/lib/inter-OFL.txt');
const tess = root('tesseract.js');
for (const file of [
  'tesseract.esm.min.js',
  'worker.min.js',
  'worker.min.js.LICENSE.txt',
  'tesseract.min.js.LICENSE.txt',
])
  copyFileSync(join(tess, 'dist', file), 'public/lib/' + file);
copyFileSync(join(tess, 'LICENSE.md'), 'public/lib/tesseract-LICENSE.txt');
copyFileSync(
  join(root('tesseract.js-core'), 'tesseract-core-lstm.wasm.js'),
  'public/lib/tesseract-core-lstm.wasm.js',
);
copyFileSync(join(root('tesseract.js-core'), 'LICENSE'), 'public/lib/engine-LICENSE.txt');
copyFileSync(
  join(root('@tesseract.js-data/eng'), '4.0.0_best_int/eng.traineddata.gz'),
  'public/lib/eng.traineddata.gz',
);
