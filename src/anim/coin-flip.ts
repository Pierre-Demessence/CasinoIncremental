import type { RandomFn } from '@pierre/ecs/modules/rng';

import { randomFloat, randomInt } from '@pierre/ecs/modules/rng';

export type CoinFace = 'heads' | 'tails';

/** One toss, planned up front so the coin lands on the outcome the game already chose. */
export interface CoinFlip {
  driftX: number;
  durationMs: number;
  from: CoinFace;
  /** Half turns in the air; odd when the coin must land on the other face. */
  halfTurns: number;
  height: number;
  outcome: CoinFace;
}

export interface CoinPose {
  face: CoinFace;
  /** Height above the table, in world pixels. */
  lift: number;
  offsetX: number;
  /** Visible height of the coin's face: 1 when flat, near 0 when seen edge-on. */
  squash: number;
}

/** Fraction of the flip at which the coin first hits the table; a small bounce follows. */
export const COIN_LAND_AT = 0.82;
const BOUNCE_HEIGHT = 0.08;
const MIN_SQUASH = 0.06;

export const otherFace = (face: CoinFace): CoinFace => face === 'heads' ? 'tails' : 'heads';

export function planCoinFlip(from: CoinFace, outcome: CoinFace, rand: RandomFn): CoinFlip {
  let halfTurns = 6 + randomInt(3, rand);
  const mustChangeFace = from !== outcome;
  if ((halfTurns % 2 === 1) !== mustChangeFace)
    halfTurns += 1;
  return {
    driftX: randomFloat(-14, 14, rand),
    durationMs: 850 + randomInt(150, rand),
    from,
    halfTurns,
    height: 110 + randomFloat(0, 30, rand),
    outcome,
  };
}

export function sampleCoinFlip(flip: CoinFlip, elapsedMs: number): CoinPose {
  const t = Math.min(1, Math.max(0, elapsedMs / flip.durationMs));
  let lift: number;
  if (t < COIN_LAND_AT) {
    const u = t / COIN_LAND_AT;
    lift = flip.height * 4 * u * (1 - u);
  }
  else {
    const u = (t - COIN_LAND_AT) / (1 - COIN_LAND_AT);
    lift = flip.height * BOUNCE_HEIGHT * 4 * u * (1 - u);
  }
  // The spin ends exactly on a whole half turn when the coin lands, so it lies flat.
  const angle = Math.PI * flip.halfTurns * Math.min(1, t / COIN_LAND_AT);
  const cos = Math.cos(angle);
  return {
    face: cos >= 0 ? flip.from : otherFace(flip.from),
    lift,
    offsetX: flip.driftX * Math.sin(Math.PI * t),
    squash: Math.max(MIN_SQUASH, Math.abs(cos)),
  };
}
