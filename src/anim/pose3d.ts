import type { Quat, Vec3 } from '@pierre/ecs/modules/math';

import { easeOutCubic } from '@pierre/ecs/modules/easing';
import { clamp, clamp01, QUAT_IDENTITY, quatFromAxisAngle, quatMul, quatRotate, vec3Cross, vec3Dot, vec3Length, vec3Normalize } from '@pierre/ecs/modules/math';

import type { CoinFace, CoinFlip } from '@/anim/coin-flip';
import type { DiceRoll } from '@/anim/dice-roll';

import { COIN_LAND_AT, sampleCoinFlip } from '@/anim/coin-flip';
import { DIE_CONTACTS, sampleDiceRoll } from '@/anim/dice-roll';

/*
 * The game's 3D world: X is the table's x, Y is the height above the felt, Z
 * is the table's y (towards the player). Seen from straight above, it matches
 * the table's 2D layout exactly.
 */

export const DIE_EDGE = 58;
export const COIN_RADIUS = 32;
export const COIN_THICKNESS = 6;

export interface Pose3D {
  position: Vec3;
  rotation: Quat;
}

export const UP: Vec3 = { x: 0, y: 1, z: 0 };
const X_AXIS: Vec3 = { x: 1, y: 0, z: 0 };

/** Outward normal of each die face in the die's own frame; opposite faces add up to 7. */
export const DIE_FACE_NORMALS: Readonly<Record<number, Vec3>> = {
  1: { x: 0, y: 1, z: 0 },
  2: { x: 0, y: 0, z: 1 },
  3: { x: 1, y: 0, z: 0 },
  4: { x: -1, y: 0, z: 0 },
  5: { x: 0, y: 0, z: -1 },
  6: { x: 0, y: -1, z: 0 },
};

/** The die face whose normal points most upward under `rotation`. */
export function topFace(rotation: Quat): number {
  let best = 1;
  let bestY = -Infinity;
  for (let face = 1; face <= 6; face++) {
    const y = quatRotate(rotation, DIE_FACE_NORMALS[face]!).y;
    if (y > bestY) {
      bestY = y;
      best = face;
    }
  }
  return best;
}

/** Shortest rotation that turns `face` to the top. */
function faceUp(face: number): Quat {
  const n = DIE_FACE_NORMALS[face]!;
  if (n.y > 0.5)
    return QUAT_IDENTITY;
  if (n.y < -0.5)
    return quatFromAxisAngle(X_AXIS, Math.PI);
  return quatFromAxisAngle(vec3Cross(n, UP), Math.PI / 2);
}

/** The flat view turns clockwise on screen for a positive angle; about +Y that is a negative turn. */
const yaw = (angle2d: number): Quat => quatFromAxisAngle(UP, -angle2d);

function toAxisAngle(q: Quat): { angle: number; axis: Vec3 } {
  const s = q.w < 0 ? -1 : 1;
  const w = clamp(q.w * s, -1, 1);
  const sinHalf = Math.sqrt(1 - w * w);
  if (sinHalf < 1e-6)
    return { angle: 0, axis: UP };
  return { angle: 2 * Math.acos(w), axis: { x: q.x * s / sinHalf, y: q.y * s / sinHalf, z: q.z * s / sinHalf } };
}

const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Distance from the centre of a rotated die to its lowest corner. */
function dieBottom(rotation: Quat): number {
  const axes = [X_AXIS, UP, { x: 0, y: 0, z: 1 }];
  return axes.reduce((sum, axis) => sum + Math.abs(quatRotate(rotation, axis).y), 0) * DIE_EDGE / 2;
}

/** A die lying flat at `at` with `face` up, turned by the flat table's `angle`; the end pose of a roll. */
export function dieRestPose(face: number, angle: number, at: { x: number; y: number }): Pose3D {
  return {
    position: { x: at.x, y: DIE_EDGE / 2, z: at.y },
    rotation: quatMul(yaw(angle), faceUp(face)),
  };
}

const SETTLE_AT = DIE_CONTACTS.at(-1)!;

/**
 * The die's 3D pose during a planned roll. It follows the flat roll's path,
 * hops and timing, tumbles forward along its path, and lies flat on the
 * planned outcome from the last contact on.
 */
export function diePose3D(roll: DiceRoll, elapsedMs: number): Pose3D {
  const flat = sampleDiceRoll(roll, elapsedMs);
  const t = clamp01(elapsedMs / roll.durationMs);
  const plan = tumblePlan(roll);
  const tumbleLeft = 1 - easeOutCubic(Math.min(1, t / SETTLE_AT));
  const angle2d = roll.endAngle + plan.yawLeft * (1 - easeOutCubic(t));
  const settled = quatMul(yaw(angle2d), faceUp(roll.outcome));
  const tumble = quatMul(
    quatFromAxisAngle(plan.rollAxis, Math.PI * 2 * plan.turns * tumbleLeft),
    quatFromAxisAngle(plan.undo.axis, plan.undo.angle * tumbleLeft),
  );
  const rotation = quatMul(tumble, settled);
  return {
    position: { x: flat.x, y: flat.lift + dieBottom(rotation), z: flat.y },
    rotation,
  };
}

interface TumblePlan {
  rollAxis: Vec3;
  turns: number;
  /** The turn that brings the settled pose back to the resting start pose. */
  undo: { angle: number; axis: Vec3 };
  yawLeft: number;
}

/** What a roll's tumble needs, worked out once per roll instead of once per frame. */
const tumblePlans = new WeakMap<DiceRoll, TumblePlan>();

function tumblePlan(roll: DiceRoll): TumblePlan {
  const cached = tumblePlans.get(roll);
  if (cached)
    return cached;
  // The flat plan spins the die several times in the plane; with a real tumble, the shortest turn is enough.
  const startYaw = roll.endAngle + roll.spin;
  const start = quatMul(yaw(startYaw), faceUp(roll.startFace));
  const startSettled = quatMul(yaw(startYaw), faceUp(roll.outcome));
  const dir = { x: roll.to.x - roll.from.x, y: 0, z: roll.to.y - roll.from.y };
  const dist = vec3Length(dir);
  const plan: TumblePlan = {
    rollAxis: dist > 1e-6 ? vec3Normalize(vec3Cross(UP, dir)) : X_AXIS,
    // Rolling without slipping covers four edges per turn; the hops add one more.
    turns: 1 + Math.round(dist / (4 * DIE_EDGE)),
    undo: toAxisAngle(quatMul(start, { w: startSettled.w, x: -startSettled.x, y: -startSettled.y, z: -startSettled.z })),
    yawLeft: wrapAngle(startYaw - roll.endAngle),
  };
  tumblePlans.set(roll, plan);
  return plan;
}

const coinBase = (face: CoinFace): Quat => face === 'heads' ? QUAT_IDENTITY : quatFromAxisAngle(X_AXIS, Math.PI);

/**
 * The coin's 3D pose during a planned flip: the flat flip's height and drift,
 * spinning about the table's left-right axis. Heads is the coin's +Y side.
 */
export function coinPose3D(flip: CoinFlip, elapsedMs: number, home: { x: number; y: number }): Pose3D {
  const flat = sampleCoinFlip(flip, elapsedMs);
  const t = clamp01(elapsedMs / flip.durationMs);
  const angle = Math.PI * flip.halfTurns * Math.min(1, t / COIN_LAND_AT);
  const rotation = quatMul(quatFromAxisAngle(X_AXIS, angle), coinBase(flip.from));
  const ny = vec3Dot(quatRotate(rotation, UP), UP);
  const bottom = COIN_RADIUS * Math.sqrt(Math.max(0, 1 - ny * ny)) + COIN_THICKNESS / 2 * Math.abs(ny);
  return {
    position: { x: home.x + flat.offsetX, y: flat.lift + bottom, z: home.y },
    rotation,
  };
}

/** A coin lying flat at `home` with `face` up; the end pose of a flip. */
export function coinRestPose(face: CoinFace, home: { x: number; y: number }): Pose3D {
  return {
    position: { x: home.x, y: COIN_THICKNESS / 2, z: home.y },
    rotation: coinBase(face),
  };
}
