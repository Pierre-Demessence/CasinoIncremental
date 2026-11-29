import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import { newEconomy } from '@/game/economy';
import { CoinDef, DieDef } from '@/table/components';
import { coinSlot } from '@/table/layout';
import { Table } from '@/table/table';

function setup(seed = 1) {
  const eco = newEconomy();
  const earned: number[] = [];
  const table = new Table(eco, { earn: amount => earned.push(amount), sound: () => {} }, makeSeededRng(seed));
  table.sync();
  const coins = () => [...table.world.query(CoinDef)].map(([, coin]) => coin);
  return { coins, earned, eco, table };
}

function runFor(table: Table, ms: number): void {
  for (let t = 0; t < ms; t += 16)
    table.update(16);
}

describe('table', () => {
  it('pays the coin value only when a pressed coin lands on heads', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { coins, earned, eco, table } = setup(seed);
      eco.levels.coinValue = 2;
      expect(table.pressAt(coinSlot(0))).toBe(true);
      const outcome = coins()[0]!.flip!.outcome;
      runFor(table, 1200);
      expect(coins()[0]!.flip).toBeNull();
      expect(coins()[0]!.face).toBe(outcome);
      expect(earned).toEqual(outcome === 'heads' ? [3] : []);
    }
  });

  it('ignores a press on a coin already in the air', () => {
    const { table } = setup();
    expect(table.pressAt(coinSlot(0))).toBe(true);
    expect(table.pressAt(coinSlot(0))).toBe(false);
  });

  it('lets a newly hired flipper flip a coin right away', () => {
    const { coins, eco, table } = setup();
    eco.levels.flipper = 1;
    table.sync();
    table.update(16);
    expect(coins()[0]!.flip).not.toBeNull();
  });

  it('flips every coin a fast sweep crosses', () => {
    const { coins, eco, table } = setup();
    eco.levels.extraCoin = 3;
    table.sync();
    const slots = [0, 1, 2, 3].map(coinSlot);
    const left = slots.reduce((a, b) => (a.x < b.x ? a : b));
    const right = slots.reduce((a, b) => (a.x > b.x ? a : b));
    // One sweep event straight across the middle row.
    table.pressAlong({ x: left.x - 60, y: left.y }, { x: right.x + 60, y: left.y });
    const crossed = slots.filter(s => Math.abs(s.y - left.y) < 30).length;
    expect(coins().filter(c => c.flip).length).toBe(crossed);
    expect(crossed).toBeGreaterThan(1);
  });

  it('pays twice the face of a die when it lands', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { earned, eco, table } = setup(seed);
      eco.levels.diceTable = 1;
      eco.levels.thrower = 1;
      table.sync();
      table.update(16);
      const [, die] = [...table.world.query(DieDef)][0]!;
      const outcome = die.roll!.outcome;
      runFor(table, 1500);
      expect(earned).toContain(outcome * 2);
    }
  });

  it('keeps one charge waiting while every coin is in the air', () => {
    const { coins, eco, table } = setup();
    eco.levels.flipper = 5;
    table.sync();
    runFor(table, 400);
    expect(coins()[0]!.flip).not.toBeNull();
    runFor(table, 1200);
    // The single coin is flipped again as soon as it lands, not five times over.
    expect(coins()[0]!.flip).not.toBeNull();
  });

  it('adds dice once the dice table is bought', () => {
    const { eco, table } = setup();
    eco.levels.diceTable = 1;
    eco.levels.extraDie = 2;
    table.sync();
    expect([...table.world.query(CoinDef)]).toHaveLength(1);
    expect([...table.world.query(DieDef)]).toHaveLength(3);
  });
});
