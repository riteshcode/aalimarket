// Reads text from product photos on the phone itself (Tesseract.js). No server, no AI, no cost.
// The OCR library (~3 MB + language files) is loaded only when someone opens "Scan product",
// so customers never download it.

let workerPromise = null;
let onProgress = () => {};

async function getWorker() {
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(({ createWorker }) =>
      createWorker(['eng', 'hin'], 1, {
        // served from our own site (public/ocr, copied by scripts/copy-ocr-files.js)
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr/',
        langPath: '/ocr',
        logger: (m) => {
          if (m.status === 'recognizing text') onProgress(m.progress);
        },
      })
    );
    // If loading fails (no internet), let the next try start fresh
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Photo khul nahi payi. Dusri photo try karein.')); };
    img.src = url;
  });
}

// Shrinks a phone photo (4–8 MB) to a sensible size. grey=true also boosts contrast for OCR.
export async function shrinkPhoto(file, { maxSide = 1600, grey = false, type = 'image/jpeg', quality = 0.85 } = {}) {
  const img = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // transparent PNGs get a white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  if (grey) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = pixels.data;
    let min = 255;
    let max = 0;
    for (let i = 0; i < d.length; i += 4) {
      const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      d[i] = g;
      if (g < min) min = g;
      if (g > max) max = g;
    }
    // stretch so the darkest pixel is black and the lightest is white
    const range = Math.max(1, max - min);
    for (let i = 0; i < d.length; i += 4) {
      const g = ((d[i] - min) * 255) / range;
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    ctx.putImageData(pixels, 0, 0);
  }

  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

// photos: [{ file, kind: 'front' | 'label' }]
// Returns OCR lines: [{ text, height, top, confidence, photo }]
export async function readPhotos(photos, progress = () => {}) {
  const worker = await getWorker();
  const lines = [];

  for (let i = 0; i < photos.length; i++) {
    onProgress = (p) => progress((i + p) / photos.length);
    const image = await shrinkPhoto(photos[i].file, { maxSide: 2000, grey: true, type: 'image/png' });
    const { data } = await worker.recognize(image, {}, { blocks: true, text: true });

    for (const block of data.blocks || []) {
      for (const para of block.paragraphs) {
        for (const line of para.lines) {
          const text = line.text.trim();
          if (!text) continue;
          lines.push({
            text,
            height: line.bbox.y1 - line.bbox.y0,
            top: line.bbox.y0,
            confidence: line.confidence,
            photo: photos[i].kind,
          });
        }
      }
    }
  }
  progress(1);
  return lines;
}
