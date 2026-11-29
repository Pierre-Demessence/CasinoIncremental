import { describe, expect, it } from 'vitest';

import { coinCount, newEconomy, upgradeDef } from '@/game/economy';
import { COIN_SIZE, COIN_ZONE, coinSlot, MAX_COINS } from '@/table/layout';

describe('coin slots', () => {
  it('has a slot for every coin the shop can sell', () => {
    const eco = newEconomy();
    eco.levels.extraCoin = upgradeDef('extraCoin').maxLevel;
    expect(coinCount(eco)).toBe(MAX_COINS);
  });

  it('keeps every coin inside the zone and apart from the others', () => {
    const slots = Array.from({ length: MAX_COINS }, (_, i) => coinSlot(i));
    for (const [i, s] of slots.entries()) {
      expect(s.x - COIN_SIZE / 2).toBeGreaterThan(COIN_ZONE.x);
      expect(s.x + COIN_SIZE / 2).toBeLessThan(COIN_ZONE.x + COIN_ZONE.w);
      expect(s.y - COIN_SIZE / 2).toBeGreaterThan(COIN_ZONE.y);
      expect(s.y + COIN_SIZE / 2).toBeLessThan(COIN_ZONE.y + COIN_ZONE.h);
      for (const other of slots.slice(i + 1))
        expect(Math.hypot(other.x - s.x, other.y - s.y)).toBeGreaterThan(COIN_SIZE * 1.5);
    }
  });

  it('puts the first coin near the middle of the zone', () => {
    const first = coinSlot(0);
    const centre = { x: COIN_ZONE.x + COIN_ZONE.w / 2, y: COIN_ZONE.y + COIN_ZONE.h / 2 };
    expect(Math.hypot(first.x - centre.x, first.y - centre.y)).toBeLessThan(110);
  });
});
