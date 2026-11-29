import { describe, expect, it } from 'vitest';

import { formatMoney, formatRate } from '@/format';

describe('formatMoney', () => {
  it('shows whole numbers below a thousand', () => {
    expect(formatMoney(0)).toBe('0');
    expect(formatMoney(999.9)).toBe('999');
  });

  it('uses suffixes and cuts instead of rounding', () => {
    expect(formatMoney(1234)).toBe('1.23K');
    expect(formatMoney(9999)).toBe('9.99K');
    expect(formatMoney(45_678_000)).toBe('45.6M');
    expect(formatMoney(999_999)).toBe('999K');
  });

  it('does not lose a digit to float error', () => {
    expect(formatMoney(1150)).toBe('1.15K');
    expect(formatMoney(2300)).toBe('2.30K');
    expect(formatRate(0.57)).toBe('0.5');
    expect(formatRate(5.7)).toBe('5.7');
  });

  it('falls back to exponent notation past the last suffix', () => {
    expect(formatMoney(1.5e40)).toBe('1.50e+40');
  });
});

describe('formatRate', () => {
  it('keeps one decimal for slow income', () => {
    expect(formatRate(0)).toBe('0.0');
    expect(formatRate(0.46)).toBe('0.4');
    expect(formatRate(99.99)).toBe('99.9');
  });

  it('switches to money labels from 100 up', () => {
    expect(formatRate(150)).toBe('150');
    expect(formatRate(2500)).toBe('2.50K');
  });
});
