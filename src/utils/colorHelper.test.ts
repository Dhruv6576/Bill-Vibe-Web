import { describe, it, expect } from 'vitest';
import { convertOklchToRgb } from './colorHelper';

describe('convertOklchToRgb', () => {
  it('passes through non-oklch strings', () => {
    expect(convertOklchToRgb('#ffffff')).toBe('#ffffff');
    expect(convertOklchToRgb('rgb(15, 23, 42)')).toBe('rgb(15, 23, 42)');
    expect(convertOklchToRgb('transparent')).toBe('transparent');
  });

  it('converts basic oklch color to rgb string', () => {
    const res = convertOklchToRgb('oklch(0.208 0.042 265.755)');
    expect(res).toMatch(/^rgb\(\d+,\s*\d+,\s*\d+\)$/);
  });

  it('converts oklch color with percentage lightness to rgb string', () => {
    const res = convertOklchToRgb('oklch(60% 0.15 180)');
    expect(res).toMatch(/^rgb\(\d+,\s*\d+,\s*\d+\)$/);
  });

  it('converts oklch color with alpha to rgba string', () => {
    const res = convertOklchToRgb('oklch(0.511 0.262 276.966 / 0.5)');
    expect(res).toMatch(/^rgba\(\d+,\s*\d+,\s*\d+,\s*0\.5(?:00)?\)$/);
  });

  it('handles oklab without throwing', () => {
    const res = convertOklchToRgb('oklab(0.5 0.1 0.1)');
    expect(typeof res).toBe('string');
  });
});
