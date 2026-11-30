import type { Quat } from '@pierre/ecs/modules/math';

import { quatRotate } from '@pierre/ecs/modules/math';
import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import type { CoinFace } from '@/anim/coin-flip';

import { planCoinFlip } from '@/anim/coin-flip';
import { planDiceRoll } from '@/anim/dice-roll';
import { COIN_THICKNESS, coinPose3D, coinRestPose, DIE_EDGE, diePose3D, dieRestPose, topFace, UP } from '@/anim/pose3d';

const bounds = { h: 300, w: 300, x: 0, y: 0 };

/** Angle in radians of the rotation from `a` to `b`. */
function turnBetween(a: Quat, b: Quat): number {
  const dot = Math.abs(a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z);
  return 2 * Math.acos(Math.min(1, dot));
}

function roll(startFace: number, outcome: number, seed: number) {
  return planDiceRoll({
    angle: 0.4,
    bounds,
    face: startFace,
    from: { x: 150, y: 150 },
    occupied: [],
    outcome,
    rand: makeSeededRng(seed),
  });
}

describe('diePose3D', () => {
  it('starts on the resting face and ends flat on the planned outcome', () => {
    for (let from = 1; from <= 6; from++) {
      for (let outcome = 1; outcome <= 6; outcome++) {
        const plan = roll(from, outcome, from * 7 + outcome);
        expect(topFace(diePose3D(plan, 0).rotation)).toBe(from);
        const end = diePose3D(plan, plan.durationMs);
        expect(topFace(end.rotation)).toBe(outcome);
        expect(end.position.y).toBeCloseTo(DIE_EDGE / 2);
        expect(end.position.x).toBeCloseTo(plan.to.x);
        expect(end.position.z).toBeCloseTo(plan.to.y);
      }
    }
  });

  it('turns smoothly, with no jump between frames', () => {
    const plan = roll(4, 1, 11);
    let prev = diePose3D(plan, 0).rotation;
    for (let ms = 5; ms <= plan.durationMs; ms += 5) {
      const next = diePose3D(plan, ms).rotation;
      expect(turnBetween(prev, next)).toBeLessThan(0.35);
      prev = next;
    }
  });

  it('never sinks into the felt', () => {
    const plan = roll(2, 5, 3);
    for (let ms = 0; ms <= plan.durationMs; ms += 10) {
      const pose = diePose3D(plan, ms);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const corner = quatRotate(pose.rotation, { x: sx * DIE_EDGE / 2, y: sy * DIE_EDGE / 2, z: sz * DIE_EDGE / 2 });
            expect(pose.position.y + corner.y).toBeGreaterThanOrEqual(-1e-6);
          }
        }
      }
    }
  });
});

describe('coinPose3D', () => {
  it.each<[CoinFace, CoinFace]>([['heads', 'heads'], ['heads', 'tails'], ['tails', 'heads'], ['tails', 'tails']])(
    'flips from %s and lies flat on %s',
    (from, outcome) => {
      const flip = planCoinFlip(from, outcome, makeSeededRng(5));
      const upAt = (ms: number): number => quatRotate(coinPose3D(flip, ms, { x: 0, y: 0 }).rotation, UP).y;
      expect(upAt(0)).toBeCloseTo(from === 'heads' ? 1 : -1);
      expect(upAt(flip.durationMs)).toBeCloseTo(outcome === 'heads' ? 1 : -1);
    },
  );

  it('turns smoothly, with no jump between frames', () => {
    const flip = planCoinFlip('heads', 'tails', makeSeededRng(9));
    let prev = coinPose3D(flip, 0, { x: 0, y: 0 }).rotation;
    for (let ms = 5; ms <= flip.durationMs; ms += 5) {
      const next = coinPose3D(flip, ms, { x: 0, y: 0 }).rotation;
      expect(turnBetween(prev, next)).toBeLessThan(0.35);
      prev = next;
    }
  });
});

describe('dieRestPose', () => {
  it('shows its face on top and sits on the felt', () => {
    for (let face = 1; face <= 6; face++) {
      const pose = dieRestPose(face, 0.7, { x: 40, y: 90 });
      expect(topFace(pose.rotation)).toBe(face);
      expect(pose.position).toEqual({ x: 40, y: DIE_EDGE / 2, z: 90 });
    }
  });

  it('equals the end pose of a roll', () => {
    const plan = roll(3, 5, 21);
    const end = diePose3D(plan, plan.durationMs);
    const rest = dieRestPose(5, plan.endAngle, plan.to);
    expect(rest.position.x).toBeCloseTo(end.position.x);
    expect(rest.position.y).toBeCloseTo(end.position.y);
    expect(rest.position.z).toBeCloseTo(end.position.z);
    expect(turnBetween(rest.rotation, end.rotation)).toBeCloseTo(0);
  });
});

describe('coinRestPose', () => {
  it.each<[CoinFace, CoinFace]>([['heads', 'heads'], ['heads', 'tails'], ['tails', 'heads'], ['tails', 'tails']])(
    'equals the end pose of a flip from %s to %s',
    (from, outcome) => {
      const home = { x: 120, y: 80 };
      const flip = planCoinFlip(from, outcome, makeSeededRng(5));
      const end = coinPose3D(flip, flip.durationMs, home);
      const rest = coinRestPose(outcome, home);
      expect(rest.position.x).toBeCloseTo(end.position.x);
      expect(rest.position.y).toBeCloseTo(end.position.y);
      expect(rest.position.y).toBeCloseTo(COIN_THICKNESS / 2);
      expect(rest.position.z).toBeCloseTo(end.position.z);
      expect(turnBetween(rest.rotation, end.rotation)).toBeCloseTo(0);
    },
  );
});
