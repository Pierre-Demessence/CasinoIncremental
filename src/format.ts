const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/**
 * Short money label: `999`, `1.23K`, `45.6M`. Digits are cut, not rounded, so
 * the label never shows more than the player has.
 */
export function formatMoney(value: number): string {
  if (!Number.isFinite(value))
    return '∞';
  const sign = value < 0 ? '-' : '';
  let v = Math.abs(value);
  if (v < 1000)
    return sign + String(Math.floor(v));
  let tier = 0;
  while (v >= 1000 && tier < SUFFIXES.length - 1) {
    v /= 1000;
    tier++;
  }
  if (v >= 1000)
    return sign + Math.abs(value).toExponential(2);
  const digits = v < 10 ? 2 : v < 100 ? 1 : 0;
  return `${sign}${truncate(v, digits)}${SUFFIXES[tier]}`;
}

/** Earnings per second; keeps one decimal below 100 so slow early income doesn't read as zero. */
export function formatRate(perSecond: number): string {
  if (perSecond >= 0 && perSecond < 100)
    return truncate(perSecond, 1);
  return formatMoney(perSecond);
}

/** `value` cut (not rounded) to `digits` decimals. The epsilon absorbs float error: 1.15 * 100 is 114.999…. */
function truncate(value: number, digits: number): string {
  const factor = 10 ** digits;
  return (Math.floor(value * factor + 1e-9) / factor).toFixed(digits);
}
