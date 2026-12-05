import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import type { Framing } from '@/table/camera';
import type { TableId } from '@/table/floor';

import { planCoinFlip } from '@/anim/coin-flip';
import { DIE_MARGIN, pickTarget, planDiceRoll } from '@/anim/dice-roll';
import { COIN_RADIUS, COIN_THICKNESS, coinPose3D, DIE_EDGE, diePose3D, dieRestPose } from '@/anim/pose3d';
import { createCamera, feltAt, frameCamera, screenOf } from '@/table/camera';
import { BODY_INSET, FLOOR_Y, floorFraming, RAIL_TOP, SPOT_D, SPOT_W, TABLE_BOX, TABLE_D, TABLE_W, tableCentre, tableFootprint, tableFraming } from '@/table/floor';
import { COIN_ZONE, coinSlot, DICE_ZONE, HIT_RADIUS, MAX_COINS } from '@/table/layout';

/** Canvas sizes the game meets: the design size, a taller window, a phone portrait stage and a window wider than 16:9. */
const SIZES = [
  { h: 720, w: 1280 },
  { h: 800, w: 1280 },
  { h: 423, w: 374 },
  { h: 600, w: 1600 },
];

const TABLES: TableId[] = ['coin', 'dice'];

/** Room, in pixels, between a piece and the canvas edge. */
const EPS = 0.5;

function fitted(framing: Framing, w: number, h: number) {
  const camera = createCamera();
  frameCamera(camera, framing, w, h);
  return camera;
}

function inViewOf(w: number, h: number): (p: { x: number; y: number }) => void {
  return (p) => {
    expect(p.x).toBeGreaterThanOrEqual(-EPS);
    expect(p.x).toBeLessThanOrEqual(w + EPS);
    expect(p.y).toBeGreaterThanOrEqual(-EPS);
    expect(p.y).toBeLessThanOrEqual(h + EPS);
  };
}

/** The four corners of a table's outline, inset by `inset`. */
function corners(id: TableId, inset: number): { x: number; z: number }[] {
  const r = tableFootprint(id);
  return [r.x + inset, r.x + r.w - inset].flatMap(x => [r.y + inset, r.y + r.h - inset].map(z => ({ x, z })));
}

describe('table view', () => {
  it.each(TABLES.flatMap(id => SIZES.map(size => ({ ...size, id }))))('keeps the whole $id table in view at $w × $h', ({ h, id, w }) => {
    const camera = fitted(tableFraming(id), w, h);
    const inView = inViewOf(w, h);
    for (const c of corners(id, 0))
      inView(screenOf(camera, { x: c.x, y: RAIL_TOP[id], z: c.z }, w, h));
    for (const c of corners(id, BODY_INSET))
      inView(screenOf(camera, { x: c.x, y: FLOOR_Y, z: c.z }, w, h));
  });

  it.each(SIZES)('keeps every coin at the top of its flight in view at $w × $h', ({ h, w }) => {
    const camera = fitted(tableFraming('coin'), w, h);
    const inView = inViewOf(w, h);
    for (let seed = 1; seed <= 30; seed++) {
      const rand = makeSeededRng(seed);
      for (let i = 0; i < MAX_COINS; i++) {
        const home = coinSlot(i);
        const flip = planCoinFlip('heads', 'tails', rand);
        for (let ms = 0; ms <= flip.durationMs; ms += 20) {
          const { position } = coinPose3D(flip, ms, home);
          inView(screenOf(camera, { ...position, y: position.y + COIN_RADIUS }, w, h));
        }
      }
    }
  });

  it.each(SIZES)('keeps every die at the top of its hop in view at $w × $h', ({ h, w }) => {
    const camera = fitted(tableFraming('dice'), w, h);
    const inView = inViewOf(w, h);
    for (let seed = 1; seed <= 30; seed++) {
      const rand = makeSeededRng(seed);
      const dice: { x: number; y: number }[] = [];
      for (let i = 0; i < 6; i++) {
        const from = pickTarget({ x: DICE_ZONE.x + DICE_ZONE.w / 2, y: DICE_ZONE.y + DICE_ZONE.h / 2 }, DICE_ZONE, dice, rand);
        dice.push(from);
        const roll = planDiceRoll({ angle: 0, bounds: DICE_ZONE, face: 1, from, occupied: [], outcome: 1 + (seed + i) % 6, rand });
        for (let ms = 0; ms <= roll.durationMs; ms += 20) {
          const { position } = diePose3D(roll, ms);
          inView(screenOf(camera, { ...position, y: position.y + DIE_EDGE }, w, h));
        }
      }
    }
  });

  it('shows the whole 1520 × 912 view box without stretching, at any window size', () => {
    for (const { h, w } of SIZES) {
      const camera = fitted(tableFraming('coin'), w, h);
      const width = camera.right - camera.left;
      const height = camera.top - camera.bottom;
      expect(width / height).toBeCloseTo(w / h, 5);
      expect(width).toBeGreaterThanOrEqual(TABLE_BOX.w - EPS);
      expect(height).toBeGreaterThanOrEqual(TABLE_BOX.h - EPS);
    }
  });

  it.each(SIZES)('keeps the worst flights in view at $w × $h', ({ h, w }) => {
    // The highest coin flight (140) from the back row, and the highest die hop (100) at the back of the dice zone.
    const highestCoin = Math.min(...Array.from({ length: MAX_COINS }, (_, i) => coinSlot(i).y));
    const coinCamera = fitted(tableFraming('coin'), w, h);
    const diceCamera = fitted(tableFraming('dice'), w, h);
    const coin = screenOf(coinCamera, { x: tableCentre('coin').x, y: 140 + COIN_RADIUS * 2, z: highestCoin }, w, h);
    const die = screenOf(diceCamera, { x: tableCentre('dice').x, y: 100 + DIE_EDGE * 1.8, z: DICE_ZONE.y + DIE_MARGIN }, w, h);
    expect(coin.y).toBeGreaterThanOrEqual(0);
    expect(die.y).toBeGreaterThanOrEqual(0);
  });
});

describe('floor view', () => {
  const owned: TableId[][] = [['coin'], ['coin', 'dice']];

  it.each(owned.flatMap(ids => SIZES.map(size => ({ ...size, ids }))))('keeps $ids whole, with part of each neighbouring spot, in view at $w × $h', ({ h, ids, w }) => {
    const camera = fitted(floorFraming(ids), w, h);
    const inView = inViewOf(w, h);
    for (const id of ids) {
      for (const c of corners(id, 0))
        inView(screenOf(camera, { x: c.x, y: RAIL_TOP[id], z: c.z }, w, h));
      for (const c of corners(id, BODY_INSET))
        inView(screenOf(camera, { x: c.x, y: FLOOR_Y, z: c.z }, w, h));
      // The near edge of the spot to the left, to the right, behind and in front of the table.
      const centre = tableCentre(id);
      for (const [dx, dz] of [
        [-SPOT_W + TABLE_W / 2, 0],
        [SPOT_W - TABLE_W / 2, 0],
        [0, -SPOT_D + TABLE_D / 2],
        [0, SPOT_D - TABLE_D / 2],
      ] as const)
        inView(screenOf(camera, { x: centre.x + dx, y: FLOOR_Y, z: centre.y + dz }, w, h));
    }
  });
});

describe('picking', () => {
  it('turns a drawn point back into the felt point under it, at any height', () => {
    const camera = fitted(tableFraming('coin'), 1280, 720);
    for (const height of [0, COIN_THICKNESS / 2, DIE_EDGE / 2, 100]) {
      const spot = { x: 133, y: 144 };
      const px = screenOf(camera, { x: spot.x, y: height, z: spot.y }, 1280, 720);
      const back = feltAt(camera, px.x, px.y, 1280, 720, height);
      expect(back.x).toBeCloseTo(spot.x, 3);
      expect(back.y).toBeCloseTo(spot.y, 3);
    }
  });

  it('puts the hit area of a die where it is drawn, not at its base', () => {
    const camera = fitted(tableFraming('dice'), 1280, 720);
    const at = { x: DICE_ZONE.x + 200, y: DICE_ZONE.y + 300 };
    const pose = dieRestPose(1, 0, at);
    // A spot 15 units behind the centre of the top face, as drawn.
    const top = screenOf(camera, { x: at.x, y: DIE_EDGE, z: at.y - 15 }, 1280, 720);
    const distanceAt = (height: number): number => {
      const p = feltAt(camera, top.x, top.y, 1280, 720, height);
      return Math.hypot(p.x - at.x, p.y - at.y);
    };
    expect(pose.position.y).toBe(DIE_EDGE / 2);
    expect(distanceAt(pose.position.y)).toBeLessThanOrEqual(HIT_RADIUS);
    expect(distanceAt(0)).toBeGreaterThan(HIT_RADIUS);
  });

  it('keeps coins centred on where they are drawn', () => {
    const camera = fitted(tableFraming('coin'), 1280, 720);
    const home = { x: COIN_ZONE.x + 100, y: COIN_ZONE.y + 100 };
    const px = screenOf(camera, { x: home.x, y: COIN_THICKNESS / 2, z: home.y }, 1280, 720);
    const p = feltAt(camera, px.x, px.y, 1280, 720, 0);
    expect(Math.hypot(p.x - home.x, p.y - home.y)).toBeLessThan(HIT_RADIUS / 4);
  });

  it('picks the felt point a drawn point sits over in the floor view too', () => {
    const camera = fitted(floorFraming(['coin', 'dice']), 1280, 720);
    const spot = { x: DICE_ZONE.x + 150, y: DICE_ZONE.y + 90 };
    const px = screenOf(camera, { x: spot.x, y: COIN_THICKNESS / 2, z: spot.y }, 1280, 720);
    const p = feltAt(camera, px.x, px.y, 1280, 720, COIN_THICKNESS / 2);
    expect(p.x).toBeCloseTo(spot.x, 3);
    expect(p.y).toBeCloseTo(spot.y, 3);
  });
});
