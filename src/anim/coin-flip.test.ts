import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import type { CoinFace } from '@/anim/coin-flip';

import { planCoinFlip, sampleCoinFlip } from '@/anim/coin-flip';

const FACES: CoinFace[] = ['heads', 'tails'];

describe('coin flip', () => {
  it('starts on the current face and lands flat on the chosen outcome', () => {
    const rand = makeSeededRng(7);
    for (let i = 0; i < 50; i++) {
      for (const from of FACES) {
        for (const outcome of FACES) {
          const flip = planCoinFlip(from, outcome, rand);
          const start = sampleCoinFlip(flip, 0);
          expect(start.face).toBe(from);
          expect(start.lift).toBe(0);
          const end = sampleCoinFlip(flip, flip.durationMs);
          expect(end.face).toBe(outcome);
          expect(end.lift).toBeCloseTo(0);
          expect(end.squash).toBeCloseTo(1);
          expect(end.offsetX).toBeCloseTo(0);
        }
      }
    }
  });

  it('rises and spins in the air', () => {
    const flip = planCoinFlip('heads', 'heads', makeSeededRng(1));
    const mid = sampleCoinFlip(flip, flip.durationMs * 0.4);
    expect(mid.lift).toBeGreaterThan(flip.height * 0.8);
    const faces = new Set<CoinFace>();
    for (let ms = 0; ms < flip.durationMs; ms += 10)
      faces.add(sampleCoinFlip(flip, ms).face);
    expect(faces.size).toBe(2);
  });
});
