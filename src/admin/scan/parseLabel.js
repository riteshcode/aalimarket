// Turns OCR lines from product-pack photos into a product draft.
// No AI here: plain rules for MRP, net quantity and name. Runs in the browser, costs nothing.
//
// Input:  lines = [{ text, height, confidence, photo }]
//         photo is 'front' (the main pack photo) or 'label' (back/side label)
// Output: { titleEn, titleHi, brand, unit, mrp, warnings[] }   (mrp in ₹ as a string, e.g. "28")

const HINDI = /[ऀ-ॿ]/;
const LATIN = /[A-Za-z]/;

// OCR often reads ₹ as "Z", "%", "?" or "2" — so we look for the word MRP first and the number after it.
const MRP_PATTERNS = [
  /M\s*\.?\s*R\s*\.?\s*P\s*\.?[^0-9]{0,40}?(\d{1,5}(?:[.,]\d{1,2})?)/i,
  /(?:अधिकतम\s*खुदरा\s*मूल्य|अ\.?\s*खु\.?\s*मू\.?)[^0-9]{0,40}?(\d{1,5}(?:[.,]\d{1,2})?)/,
  /(?:Rs\.?|₹|INR)\s*(\d{1,5}(?:[.,]\d{1,2})?)/i,
];

const UNIT_WORDS = 'kg|kgs|g|gm|gms|gram|grams|gr|mg|l|ltr|ltrs|litre|litres|liter|liters|ml|pc|pcs|pieces?|n';
const NET_QTY = new RegExp(
  `(?:net\\s*(?:wt|weight|qty|quantity|vol|volume|content|contents)s?\\.?|शुद्ध\\s*(?:भार|मात्रा|वजन))[^0-9]{0,20}?(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_WORDS})\\b`,
  'i'
);
const ANY_QTY = new RegExp(`\\b(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_WORDS})\\b`, 'i');

// Words that are on every pack but are never the product's name
const NOT_A_NAME = /\b(mrp|m\.r\.p|net|wt|weight|qty|incl|taxes|best before|use by|mfd|mfg|pkd|packed|batch|fssai|lic|ingredients?|nutrition|customer care|email|www|http|veg|manufactured|marketed|exp|price|usp|per\s*100)\b/i;

export function normaliseUnit(amount, word) {
  const n = String(amount).replace(',', '.');
  const w = word.toLowerCase();
  if (['kg', 'kgs'].includes(w)) return `${n} kg`;
  if (['g', 'gm', 'gms', 'gram', 'grams', 'gr'].includes(w)) return `${n} g`;
  if (w === 'mg') return `${n} mg`;
  if (w === 'ml') return `${n} ml`;
  if (['l', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters'].includes(w)) return `${n} L`;
  return `${n} pcs`;
}

export function findMrp(text) {
  for (const pattern of MRP_PATTERNS) {
    const m = text.match(pattern);
    if (m) {
      const value = Number(m[1].replace(',', '.'));
      if (value > 0 && value < 100000) return String(value);
    }
  }
  return '';
}

export function findUnit(text) {
  const m = text.match(NET_QTY) || text.match(ANY_QTY);
  return m ? normaliseUnit(m[1], m[2]) : '';
}

// "TATA" -> "Tata", keeps short all-caps words like "LG" as they are
function titleCase(s) {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
}

// Removes OCR junk around a name: stray symbols, weights, prices
function cleanName(s) {
  return s
    .replace(ANY_QTY, ' ')
    // eslint-disable-next-line no-misleading-character-class -- whole Devanagari block on purpose (keeps matras)
    .replace(/[^A-Za-z0-9ऀ-ॿ&'\- ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikeName(line, script) {
  const text = cleanName(line.text);
  if (line.confidence < 55) return false;
  if (NOT_A_NAME.test(line.text)) return false;
  const letters = (text.match(script === 'hi' ? /[ऀ-ॿ]/g : /[A-Za-z]/g) || []).length;
  return letters >= 3 && letters / text.replace(/\s/g, '').length > 0.7;
}

// Biggest text on the front of the pack is almost always the brand / product name
function pickName(lines, script) {
  const test = script === 'hi' ? HINDI : LATIN;
  const candidates = lines
    .filter((l) => l.photo === 'front' && test.test(l.text) && looksLikeName(l, script))
    .sort((a, b) => b.height - a.height);
  if (!candidates.length) return { name: '', brand: '' };

  const biggest = candidates[0];
  // Second line counts if its letters are at least 60% as tall ("TATA" big, "SALT" a bit smaller)
  const second = candidates.find((l) => l !== biggest && l.height >= biggest.height * 0.6);
  const parts = [biggest, second].filter(Boolean).sort((a, b) => a.top - b.top).map((l) => cleanName(l.text));
  const name = script === 'hi' ? parts.join(' ') : titleCase(parts.join(' '));
  const brand = script === 'hi' ? '' : titleCase(cleanName(biggest.text));
  return { name, brand };
}

export function parseLabel(lines) {
  const allText = lines.map((l) => l.text).join('\n');
  const warnings = [];

  const mrp = findMrp(allText);
  if (!mrp) warnings.push('MRP nahi mila — pack se dekh kar bharein.');

  const unit = findUnit(allText);
  if (!unit) warnings.push('Weight / pack size nahi mila.');

  const en = pickName(lines, 'en');
  const hi = pickName(lines, 'hi');
  if (!en.name) warnings.push('English naam nahi padh paaye — khud likhein.');
  if (!hi.name) warnings.push('Hindi naam pack par nahi mila — khud likhein.');

  return { titleEn: en.name, titleHi: hi.name, brand: en.brand, unit, mrp, warnings };
}
