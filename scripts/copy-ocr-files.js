// Copies the OCR engine + English/Hindi language files into public/ocr,
// so "Scan product" loads them from our own site (no CDN, cached after first use).
// Runs automatically before `npm run dev` and `npm run build`.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'ocr');
const mod = (p) => join(root, 'node_modules', p);

const files = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  // tesseract.js picks one of these depending on what the phone's browser supports
  ['tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
  ['@tesseract.js-data/hin/4.0.0_best_int/hin.traineddata.gz', 'hin.traineddata.gz'],
];

mkdirSync(out, { recursive: true });
for (const [from, to] of files) {
  const src = mod(from);
  if (!existsSync(src)) {
    console.error(`OCR file missing: ${from} — run npm install`);
    process.exit(1);
  }
  copyFileSync(src, join(out, to));
}
console.log(`OCR files ready in public/ocr (${files.length} files)`);
