import { describe, expect, it } from 'vitest';

import { RateMeter } from '@/game/rate-meter';

describe('rateMeter', () => {
  it('is zero before any earning', () => {
    expect(new RateMeter().perSecond(5000)).toBe(0);
  });

  it('averages over the time played until the window is full', () => {
    const meter = new RateMeter(10_000);
    meter.add(10, 0);
    meter.add(10, 2000);
    expect(meter.perSecond(4000)).toBe(5);
  });

  it('forgets earnings older than the window', () => {
    const meter = new RateMeter(10_000);
    meter.add(100, 0);
    meter.add(20, 15_000);
    expect(meter.perSecond(20_000)).toBe(2);
  });
});
