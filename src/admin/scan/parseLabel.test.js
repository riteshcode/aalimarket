import { describe, it, expect } from 'vitest';
import { parseLabel, findMrp, findUnit } from './parseLabel';

const line = (text, height, photo = 'front', top = 0, confidence = 90) => ({ text, height, photo, top, confidence });

describe('findMrp', () => {
  it('reads common MRP formats', () => {
    expect(findMrp('M.R.P. ₹ 28.00 (Incl. of all taxes)')).toBe('28');
    expect(findMrp('MRP: Rs.249/-')).toBe('249');
    expect(findMrp('M.R.P. (Incl. of all taxes) Z 95.00')).toBe('95'); // ₹ misread as Z
    expect(findMrp('अधिकतम खुदरा मूल्य ₹ 52.50')).toBe('52.5');
  });
  it('returns empty when there is no price', () => {
    expect(findMrp('Best before 6 months')).toBe('');
  });
});

describe('findUnit', () => {
  it('prefers the net quantity line', () => {
    expect(findUnit('Serve 2 g per cup\nNet Wt. 500 g')).toBe('500 g');
    expect(findUnit('NET QUANTITY: 1 kg')).toBe('1 kg');
    expect(findUnit('Net Vol 1 Ltr')).toBe('1 L');
    expect(findUnit('शुद्ध भार 200 ग्राम 200 gm')).toBe('200 g');
  });
  it('falls back to any quantity', () => {
    expect(findUnit('Amul Butter 100g')).toBe('100 g');
  });
});

describe('parseLabel', () => {
  it('builds a draft from front + back photos', () => {
    const draft = parseLabel([
      line('TATA', 120, 'front', 10),
      line('SALT', 90, 'front', 140),
      line('टाटा नमक', 60, 'front', 240),
      line('Vacuum Evaporated Iodised', 20, 'front', 300),
      line('MRP ₹ 28.00 Incl. of all taxes', 12, 'label'),
      line('Net Wt. 1 kg', 14, 'label'),
    ]);
    expect(draft.titleEn).toBe('Tata Salt');
    expect(draft.brand).toBe('Tata');
    expect(draft.titleHi).toBe('टाटा नमक');
    expect(draft.mrp).toBe('28');
    expect(draft.unit).toBe('1 kg');
    expect(draft.warnings).toEqual([]);
  });

  it('ignores low-confidence junk and label lines for the name', () => {
    const draft = parseLabel([
      line('~~%%', 200, 'front', 0, 30),
      line('MAGGI', 100, 'front', 20),
      line('INGREDIENTS WHEAT FLOUR', 150, 'label'),
    ]);
    expect(draft.titleEn).toBe('Maggi');
    expect(draft.warnings.length).toBe(3); // no MRP, no unit, no Hindi name
  });
});
