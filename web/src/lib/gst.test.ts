import { describe, expect, test } from 'vitest';
import { calcDocument, formatINR, rupeesToPaise, type LineIn } from './gst';

const line = (p: Partial<LineIn>): LineIn => ({ qty: 1, ratePaise: 0, discountPct: 0, gstRate: 18, ...p });
const doc = { freightPaise: 0, packingPaise: 0, billDiscountPaise: 0, interState: false };

describe('calcDocument', () => {
  test('intra-state with freight', () => {
    const r = calcDocument({ ...doc, lines: [line({ qty: 10, ratePaise: 25000 })], freightPaise: 10000 });
    expect([r.cgst, r.sgst, r.igst]).toEqual([23400, 23400, 0]);
    expect(r.chargesRate).toBe(18);
    expect(r.taxablePaise).toBe(260000);
    expect(r.totalPaise).toBe(306800);
    expect(r.roundOffPaise).toBe(0);
  });

  test('inter-state with bill discount split proportionally', () => {
    const r = calcDocument({
      ...doc,
      interState: true,
      billDiscountPaise: 15000,
      lines: [line({ ratePaise: 100000 }), line({ ratePaise: 50000, gstRate: 12 })],
    });
    expect(r.lines.map((l) => l.taxablePaise)).toEqual([90000, 45000]);
    expect([r.cgst, r.sgst, r.igst]).toEqual([0, 0, 21600]);
    expect(r.totalPaise).toBe(156600);
  });

  test('largest remainder, ties go to earliest line', () => {
    const l = line({ ratePaise: 100, gstRate: 0 });
    const r = calcDocument({ ...doc, lines: [l, l, l], billDiscountPaise: 100 });
    expect(r.lines.map((x) => x.billDiscountPaise)).toEqual([34, 33, 33]);
  });

  test('bill discount shares always sum exactly', () => {
    const r = calcDocument({
      ...doc,
      billDiscountPaise: 1001,
      lines: [line({ ratePaise: 333 }), line({ ratePaise: 777 }), line({ ratePaise: 1234 })],
    });
    expect(r.lines.reduce((s, l) => s + l.billDiscountPaise, 0)).toBe(1001);
  });

  test('round off to nearest rupee', () => {
    const r = calcDocument({ ...doc, lines: [line({ ratePaise: 9950 })] });
    expect(r.cgst).toBe(896);
    expect(r.roundOffPaise).toBe(-42);
    expect(r.totalPaise).toBe(11700);
  });

  test('fractional qty and line discount', () => {
    const r = calcDocument({ ...doc, lines: [line({ qty: 2.5, ratePaise: 4000, discountPct: 10, gstRate: 0 })] });
    expect(r.lines[0].grossPaise).toBe(10000);
    expect(r.lines[0].taxablePaise).toBe(9000);
  });

  test('charges taxed at highest line rate; no lines means rate 0', () => {
    const r = calcDocument({ ...doc, packingPaise: 5000, lines: [line({ ratePaise: 1000, gstRate: 5 }), line({ ratePaise: 1000, gstRate: 28 })] });
    expect(r.chargesRate).toBe(28);
    expect(r.chargesCgst).toBe(700);
    expect(calcDocument({ ...doc, lines: [], freightPaise: 100 }).chargesRate).toBe(0);
  });

  test('bill discount larger than goods value is rejected', () => {
    expect(() => calcDocument({ ...doc, billDiscountPaise: 2000, lines: [line({ ratePaise: 1000 })] })).toThrow();
  });
});

describe('money helpers', () => {
  test('rupeesToPaise', () => {
    expect(rupeesToPaise('1,250.50')).toBe(125050);
    expect(rupeesToPaise('99')).toBe(9900);
    expect(rupeesToPaise('0.1')).toBe(10);
    expect(Number.isNaN(rupeesToPaise('abc'))).toBe(true);
  });
  test('formatINR uses Indian grouping', () => {
    expect(formatINR(12345678)).toBe('₹1,23,456.78');
    expect(formatINR(-5000)).toBe('-₹50');
    expect(formatINR(15600)).toBe('₹156');
    expect(formatINR(15650)).toBe('₹156.50');
    expect(formatINR(1000000000)).toBe('₹1,00,00,000');
  });
});

import { formatAmount } from './gst';

test('formatAmount has no currency symbol (PDF fonts lack ₹)', () => {
  expect(formatAmount(12345678)).toBe('1,23,456.78');
  expect(formatAmount(-42)).toBe('-0.42');
});

import { groupINR } from './gst';
test('money boxes get Indian commas while typing', () => {
  expect(groupINR('15000')).toBe('15,000');
  expect(groupINR('1500000')).toBe('15,00,000');
  expect(groupINR('15,0000')).toBe('1,50,000');
  expect(groupINR('1234.567')).toBe('1,234.56');
  expect(groupINR('999')).toBe('999');
  expect(groupINR('0.5')).toBe('0.5');
  expect(groupINR('12.')).toBe('12.');
  expect(groupINR('')).toBe('');
  expect(groupINR('₹ 2,30,500.84')).toBe('2,30,500.84');
});

test('rate from a total with GST: 150 pcs for ₹1,770 at 18% is ₹10 each', async () => {
  const { rateFromTotal, calcDocument } = await import('./gst');
  expect(rateFromTotal(177000, 150, 18, 0)).toBe(1000);
  expect(rateFromTotal(100000, 4, 0, 0)).toBe(25000); // no GST shop
  expect(rateFromTotal(1000, 0, 18, 0)).toBeNull();
  // Round trip stays within a few paise.
  const r = rateFromTotal(99999, 7, 18, 5)!;
  const d = calcDocument({ lines: [{ qty: 7, ratePaise: r, discountPct: 5, gstRate: 18 }], freightPaise: 0, packingPaise: 0, billDiscountPaise: 0, interState: false });
  expect(Math.abs(d.lines[0].taxablePaise + d.lines[0].cgst + d.lines[0].sgst - 99999)).toBeLessThan(10);
});
