import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import { closeUpLayout, fullTableLayout, Simulation } from '@/compare/scene';
import { COIN_ZONE, DICE_ZONE } from '@/table/layout';

function inside(p: { x: number; y: number }, r: { h: number; w: number; x: number; y: number }): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

describe('fullTableLayout', () => {
  it.each([[12, 6], [500, 500]])('places %i coins and %i dice inside their zones', (coins, dice) => {
    const layout = fullTableLayout(coins, dice, makeSeededRng(1));
    expect(layout.coinHomes).toHaveLength(coins);
    expect(layout.diceStarts).toHaveLength(dice);
    expect(layout.coinHomes.every(p => inside(p, COIN_ZONE))).toBe(true);
    expect(layout.diceStarts.every(p => inside(p, DICE_ZONE))).toBe(true);
  });
});

describe('simulation', () => {
  it('starts each new play now or later, never partway through', () => {
    const sim = new Simulation(fullTableLayout(12, 6, makeSeededRng(2)), makeSeededRng(3), false);
    const plays = new Map<object, number>();
    for (let step = 0; step < 1500; step++) {
      sim.advance(16);
      const { coins, dice, nowMs } = sim.state;
      for (const [i, plan] of [...coins.map(c => c.flip), ...dice.map(d => d.roll)].entries()) {
        if (plays.get(plan) === undefined) {
          plays.set(plan, i);
          const startMs = i < coins.length ? coins[i]!.startMs : dice[i - coins.length]!.startMs;
          if (step > 0)
            expect(startMs).toBeGreaterThanOrEqual(nowMs);
        }
      }
    }
    expect(plays.size).toBeGreaterThan(18 * 5);
  });

  it('restarts every piece together in sync mode, from where it stopped', () => {
    const sim = new Simulation(closeUpLayout(), makeSeededRng(4), true);
    const before = sim.state.dice[0]!.roll;
    let now = 0;
    while (sim.state.dice[0]!.roll === before) {
      sim.advance(16);
      now += 16;
      expect(now).toBeLessThan(5000);
    }
    const { coins, dice } = sim.state;
    expect(coins[0]!.startMs).toBe(dice[0]!.startMs);
    expect(dice[0]!.roll.from).toEqual(before.to);
    expect(dice[0]!.roll.startFace).toBe(before.outcome);
  });
});
