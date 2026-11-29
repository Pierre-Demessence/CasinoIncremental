import type { RandomFn } from '@pierre/ecs/modules/rng';

import { easeOutCubic } from '@pierre/ecs/modules/easing';
import { randomFloat, randomInt } from '@pierre/ecs/modules/rng';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  h: number;
  w: number;
  x: number;
  y: number;
}

/** One hop of the die, as fractions of the whole roll. */
interface Hop {
  end: number;
  height: number;
  start: number;
}

/** One throw, planned up front so the die stops on the outcome the game already chose. */
export interface DiceRoll {
  durationMs: number;
  endAngle: number;
  /** Faces flashed while the die tumbles, one per {@link FACE_STEP_MS}. */
  faces: number[];
  from: Point;
  hops: Hop[];
  outcome: number;
  /** Radians turned over the whole roll; `endAngle + spin` is the starting angle. */
  spin: number;
  startFace: number;
  to: Point;
}

export interface DiePose {
  angle: number;
  face: number;
  lift: number;
  x: number;
  y: number;
}

const FACE_STEP_MS = 75;
/** Height of each hop as a share of the first; the last share of the roll slides on the felt. */
const HOP_SHAPE = [
  { end: 0.42, height: 1 },
  { end: 0.68, height: 0.4 },
  { end: 0.84, height: 0.13 },
];
/** From this fraction on, the die shows its final face. */
const SETTLE_AT = HOP_SHAPE.at(-1)!.end;
/** Inset of the throw target from the zone's edge, so the whole die stays inside. */
export const DIE_MARGIN = 44;
/** Smallest distance between the centres of two dice at rest. */
export const DIE_SPACING = 78;

/** Fractions of the roll at which the die hits the felt. */
export const DIE_CONTACTS: readonly number[] = HOP_SHAPE.map(h => h.end);

export function planDiceRoll(input: {
  angle: number;
  bounds: Rect;
  face: number;
  from: Point;
  occupied: readonly Point[];
  outcome: number;
  rand: RandomFn;
}): DiceRoll {
  const { angle, bounds, face, from, occupied, outcome, rand } = input;
  const durationMs = 1150 + randomInt(250, rand);
  const height = 70 + randomFloat(0, 30, rand);
  let start = 0;
  const hops = HOP_SHAPE.map((shape) => {
    const hop = { end: shape.end, height: height * shape.height, start };
    start = shape.end;
    return hop;
  });

  const faces: number[] = [];
  let last = face;
  for (let i = 0; i < Math.ceil(durationMs / FACE_STEP_MS); i++) {
    let next = 1 + randomInt(5, rand);
    if (next >= last)
      next += 1;
    faces.push(next);
    last = next;
  }

  const endAngle = randomFloat(-0.35, 0.35, rand);
  const turns = (2 + randomInt(2, rand)) * (rand() < 0.5 ? -1 : 1);
  return {
    durationMs,
    endAngle,
    faces,
    from,
    hops,
    outcome,
    spin: angle - endAngle + turns * Math.PI * 2,
    startFace: face,
    to: pickTarget(from, bounds, occupied, rand),
  };
}

export function sampleDiceRoll(roll: DiceRoll, elapsedMs: number): DiePose {
  const t = Math.min(1, Math.max(0, elapsedMs / roll.durationMs));
  const travel = easeOutCubic(t);
  let lift = 0;
  for (const hop of roll.hops) {
    if (t >= hop.start && t < hop.end) {
      const u = (t - hop.start) / (hop.end - hop.start);
      lift = hop.height * 4 * u * (1 - u);
    }
  }
  let face = roll.outcome;
  if (t === 0)
    face = roll.startFace;
  else if (t < SETTLE_AT)
    face = roll.faces[Math.min(roll.faces.length - 1, Math.floor(elapsedMs / FACE_STEP_MS))]!;
  return {
    angle: roll.endAngle + roll.spin * (1 - travel),
    face,
    lift,
    x: roll.from.x + (roll.to.x - roll.from.x) * travel,
    y: roll.from.y + (roll.to.y - roll.from.y) * travel,
  };
}

/** A spot inside `bounds`, preferably a throw's length from `from` and clear of the `occupied` dice. */
export function pickTarget(from: Point, bounds: Rect, occupied: readonly Point[], rand: RandomFn): Point {
  const minX = bounds.x + DIE_MARGIN;
  const maxX = bounds.x + bounds.w - DIE_MARGIN;
  const minY = bounds.y + DIE_MARGIN;
  const maxY = bounds.y + bounds.h - DIE_MARGIN;
  const inside = (p: Point): boolean => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
  const free = (p: Point): boolean => occupied.every(o => Math.hypot(o.x - p.x, o.y - p.y) >= DIE_SPACING);

  // A throw travels a visible distance from where the die rests.
  for (let i = 0; i < 40; i++) {
    const dir = randomFloat(0, Math.PI * 2, rand);
    const dist = randomFloat(110, 240, rand);
    const p = { x: from.x + Math.cos(dir) * dist, y: from.y + Math.sin(dir) * dist };
    if (inside(p) && free(p))
      return p;
  }
  for (let i = 0; i < 60; i++) {
    const p = { x: randomFloat(minX, maxX, rand), y: randomFloat(minY, maxY, rand) };
    if (free(p))
      return p;
  }
  return { x: Math.min(maxX, Math.max(minX, from.x)), y: Math.min(maxY, Math.max(minY, from.y)) };
}
