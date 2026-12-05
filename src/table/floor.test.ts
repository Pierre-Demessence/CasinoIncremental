import { describe, expect, it } from 'vitest';

import { newEconomy } from '@/game/economy';
import {
  allSpots,
  FLOOR_COLS,
  FLOOR_ROWS,
  floorFraming,
  ownedTables,
  SPOT_D,
  SPOT_W,
  spotCentre,
  spotOf,
  TABLE_BOX,
  TABLE_D,
  TABLE_W,
  tableAt,
  tableCentre,
  tableFelt,
  tableFootprint,
  tableFraming,
} from '@/table/floor';

describe('floor spots', () => {
  it('lays out 7 × 5 spots on a regular grid', () => {
    expect(allSpots()).toHaveLength(FLOOR_COLS * FLOOR_ROWS);
    expect(spotCentre({ col: 4, row: 2 }).x - spotCentre({ col: 3, row: 2 }).x).toBe(SPOT_W);
    expect(spotCentre({ col: 3, row: 3 }).y - spotCentre({ col: 3, row: 2 }).y).toBe(SPOT_D);
  });

  it('puts the coin table in the centre spot and the dice table to its right', () => {
    expect(spotOf('coin')).toEqual({ col: 3, row: 2 });
    expect(spotOf('dice')).toEqual({ col: 4, row: 2 });
    expect(tableCentre('dice').x - tableCentre('coin').x).toBe(SPOT_W);
    expect(tableCentre('dice').y).toBe(tableCentre('coin').y);
  });

  it('owns the dice table only once it is bought', () => {
    const eco = newEconomy();
    expect(ownedTables(eco)).toEqual(['coin']);
    eco.levels.diceTable = 1;
    expect(ownedTables(eco)).toEqual(['coin', 'dice']);
  });
});

describe('table footprints', () => {
  it('centres the outline and the felt on the table', () => {
    for (const id of ['coin', 'dice'] as const) {
      const c = tableCentre(id);
      const outline = tableFootprint(id);
      const felt = tableFelt(id);
      expect(outline.x + outline.w / 2).toBe(c.x);
      expect(outline.y + outline.h / 2).toBe(c.y);
      expect([outline.w, outline.h]).toEqual([TABLE_W, TABLE_D]);
      expect([felt.w, felt.h]).toEqual([1096, 556]);
      expect(felt.x + felt.w / 2).toBe(c.x);
      expect(felt.y + felt.h / 2).toBe(c.y);
    }
  });

  it('finds the table under a floor point, and none between tables', () => {
    const coin = tableCentre('coin');
    const dice = tableCentre('dice');
    expect(tableAt(coin)).toBe('coin');
    expect(tableAt({ x: dice.x + TABLE_W / 2 - 1, y: dice.y + TABLE_D / 2 - 1 })).toBe('dice');
    expect(tableAt({ x: (coin.x + dice.x) / 2, y: coin.y })).toBeNull();
    expect(tableAt(dice, ['coin'])).toBeNull();
  });
});

describe('framings', () => {
  it('frames one table in the table view box, centred at felt height', () => {
    const framing = tableFraming('dice');
    expect(framing.box).toEqual(TABLE_BOX);
    expect(framing.centre).toEqual({ x: tableCentre('dice').x, y: 0, z: tableCentre('dice').y });
  });

  it('frames the owned tables together, centred between them', () => {
    const both = floorFraming(['coin', 'dice']);
    expect(both.centre.x).toBe(SPOT_W / 2);
    expect(both.centre.z).toBe(0);
    expect(both.box.w).toBe(SPOT_W + 3700);
    // Same row, so no depth span: only the margin.
    expect(both.box.h).toBe(1700);
    expect(floorFraming(['coin']).box.w).toBe(3700);
  });
});
