import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import { DIE_MARGIN, DIE_SPACING, planDiceRoll, sampleDiceRoll } from '@/anim/dice-roll';

const bounds = { h: 500, w: 520, x: 700, y: 110 };

describe('dice roll', () => {
  it('starts where the die rests and stops on the outcome', () => {
    const rand = makeSeededRng(3);
    for (let i = 0; i < 100; i++) {
      const outcome = 1 + (i % 6);
      const roll = planDiceRoll({ angle: 0.2, bounds, face: 4, from: { x: 900, y: 300 }, occupied: [], outcome, rand });
      const start = sampleDiceRoll(roll, 0);
      expect(start).toMatchObject({ face: 4, lift: 0, x: 900, y: 300 });
      expect(Math.cos(start.angle)).toBeCloseTo(Math.cos(0.2));
      expect(Math.sin(start.angle)).toBeCloseTo(Math.sin(0.2));

      const end = sampleDiceRoll(roll, roll.durationMs);
      expect(end.face).toBe(outcome);
      expect(end.lift).toBe(0);
      expect(end.x).toBeCloseTo(roll.to.x);
      expect(end.y).toBeCloseTo(roll.to.y);
      expect(end.angle).toBeCloseTo(roll.endAngle);
    }
  });

  it('lands inside the zone and away from the other dice', () => {
    const rand = makeSeededRng(11);
    const occupied = [{ x: 800, y: 250 }, { x: 1000, y: 400 }, { x: 900, y: 500 }];
    for (let i = 0; i < 100; i++) {
      const roll = planDiceRoll({ angle: 0, bounds, face: 1, from: { x: 900, y: 300 }, occupied, outcome: 6, rand });
      expect(roll.to.x).toBeGreaterThanOrEqual(bounds.x + DIE_MARGIN);
      expect(roll.to.x).toBeLessThanOrEqual(bounds.x + bounds.w - DIE_MARGIN);
      expect(roll.to.y).toBeGreaterThanOrEqual(bounds.y + DIE_MARGIN);
      expect(roll.to.y).toBeLessThanOrEqual(bounds.y + bounds.h - DIE_MARGIN);
      for (const o of occupied)
        expect(Math.hypot(o.x - roll.to.x, o.y - roll.to.y)).toBeGreaterThanOrEqual(DIE_SPACING);
    }
  });

  it('never flashes the same face twice in a row while tumbling', () => {
    const roll = planDiceRoll({ angle: 0, bounds, face: 2, from: { x: 900, y: 300 }, occupied: [], outcome: 5, rand: makeSeededRng(5) });
    expect(roll.faces[0]).not.toBe(2);
    for (let i = 1; i < roll.faces.length; i++)
      expect(roll.faces[i]).not.toBe(roll.faces[i - 1]);
  });
});
