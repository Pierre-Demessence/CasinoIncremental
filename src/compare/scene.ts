import type { Vec3 } from '@pierre/ecs/modules/math';
import type { RandomFn } from '@pierre/ecs/modules/rng';

import { vec3Normalize } from '@pierre/ecs/modules/math';
import { randomInt } from '@pierre/ecs/modules/rng';

import type { CoinFlip } from '@/anim/coin-flip';
import type { DiceRoll, Point, Rect } from '@/anim/dice-roll';
import type { GameAssets } from '@/table/assets';

import { planCoinFlip } from '@/anim/coin-flip';
import { planDiceRoll } from '@/anim/dice-roll';
import { COIN_ATLAS, DICE_ATLAS, dieFrame } from '@/table/assets';
import { palette } from '@/table/palette';

/** Every panel shows this many world units, so a piece has the same size in all of them. */
export const VIEW_W = 480;
export const VIEW_H = 360;

/** The patch of table drawn in each panel, in the game's world units. */
export const TABLE: Rect = { h: 380, w: 480, x: 0, y: 0 };
const RIM = 22;
export const COIN_ZONE: Rect = { h: 220, w: 140, x: 50, y: 90 };
export const DICE_ZONE: Rect = { h: 280, w: 220, x: 220, y: 60 };
export const COIN_HOME: Point = { x: COIN_ZONE.x + COIN_ZONE.w / 2, y: COIN_ZONE.y + COIN_ZONE.h / 2 };
const REST_MS = 1000;

/**
 * Colors only this throwaway page uses; they go with the src/compare folder
 * when it is deleted, or move to src/table/palette.ts if a 3D look is kept.
 */
export const comparePalette = {
  light: '#ffffff',
  shade: '#000000',
} as const;

/** One coin flip and one die roll, planned before they play, as the game does (D2). */
export interface Cycle {
  durationMs: number;
  flip: CoinFlip;
  roll: DiceRoll;
}

export function nextCycle(prev: Cycle | null, rand: RandomFn): Cycle {
  const flip = planCoinFlip(prev?.flip.outcome ?? 'heads', rand() < 0.5 ? 'heads' : 'tails', rand);
  const roll = planDiceRoll({
    angle: prev?.roll.endAngle ?? 0,
    bounds: DICE_ZONE,
    face: prev?.roll.outcome ?? 1,
    from: prev?.roll.to ?? { x: DICE_ZONE.x + DICE_ZONE.w / 2, y: DICE_ZONE.y + DICE_ZONE.h / 2 },
    occupied: [],
    outcome: 1 + randomInt(6, rand),
    rand,
  });
  return { durationMs: Math.max(flip.durationMs, roll.durationMs) + REST_MS, flip, roll };
}

/** Square images each view draws from, cut once from the game's own atlases. */
export interface PieceArt {
  coin: Record<'heads' | 'tails', HTMLCanvasElement>;
  /** Die faces 1–6 made opaque: the Kenney art has round, see-through corners that would leave holes in a cube. */
  dieFaces: HTMLCanvasElement[];
  table: HTMLCanvasElement;
}

/** Texels per world unit of the cut images, so 3D faces stay sharp on high-density screens. */
const ART_SCALE = 2;

export function buildPieceArt(assets: GameAssets): PieceArt {
  const cut = (atlas: string, frame: string, size: number, fill: boolean): HTMLCanvasElement => {
    const f = assets.atlases.getFrame(atlas, frame)!;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(f.image, f.sx, f.sy, f.sw, f.sh, 0, 0, size, size);
    if (fill) {
      // The die's border color, read from the middle of its left edge, fills the corners.
      const [r, g, b] = ctx.getImageData(Math.round(size * 0.02), size / 2, 1, 1).data;
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(0, 0, size, size);
    }
    return canvas;
  };
  return {
    coin: {
      heads: cut(COIN_ATLAS, 'heads', 64 * ART_SCALE, false),
      tails: cut(COIN_ATLAS, 'tails', 64 * ART_SCALE, false),
    },
    dieFaces: [1, 2, 3, 4, 5, 6].map(face => cut(DICE_ATLAS, dieFrame(face), 68 * ART_SCALE, true)),
    table: drawTable(),
  };
}

/** The wood rim, felt and zone markings, as the game draws them, on a texture every view shares. */
function drawTable(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TABLE.w * ART_SCALE;
  canvas.height = TABLE.h * ART_SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(ART_SCALE, ART_SCALE);

  const wood = ctx.createLinearGradient(0, 0, 0, TABLE.h);
  wood.addColorStop(0, palette.woodLight);
  wood.addColorStop(1, palette.woodDark);
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, TABLE.w, TABLE.h);

  const cx = TABLE.w / 2;
  const cy = TABLE.h / 2;
  const felt = ctx.createRadialGradient(cx, cy, 40, cx, cy, TABLE.w * 0.62);
  felt.addColorStop(0, palette.feltCenter);
  felt.addColorStop(1, palette.feltEdge);
  ctx.fillStyle = felt;
  ctx.beginPath();
  ctx.roundRect(RIM, RIM, TABLE.w - RIM * 2, TABLE.h - RIM * 2, 20);
  ctx.fill();

  ctx.strokeStyle = palette.marking;
  for (const zone of [COIN_ZONE, DICE_ZONE]) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(zone.x, zone.y, zone.w, zone.h, 22);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(zone.x + 8, zone.y + 8, zone.w - 16, zone.h - 16, 16);
    ctx.stroke();
  }
  return canvas;
}

/** The point both 3D cameras look at: the patch's centre, a little above the felt so airborne pieces stay in view. */
export const CAMERA_TARGET: Vec3 = { x: TABLE.x + TABLE.w / 2, y: 30, z: TABLE.y + TABLE.h / 2 };
export const CAMERA_DISTANCE = 1000;
/** Camera tilts compared, in degrees above the felt; 90 would be today's straight-down view. */
export const ELEVATIONS = [60, 45, 30] as const;

/** Unit vector from the target towards a camera seated at the front edge of the table. */
export function towardCamera(elevationDeg: number): Vec3 {
  const e = elevationDeg * Math.PI / 180;
  return { x: 0, y: Math.sin(e), z: Math.cos(e) };
}

/** Unit vector towards the light: above, behind and to the left, so shadows fall down-right as in the game. */
export const TOWARD_LIGHT: Vec3 = vec3Normalize({ x: -0.3, y: 1, z: -0.25 });

/** A panel that draws the current cycle at a given time. */
export interface PanelView {
  draw: (cycle: Cycle, elapsedMs: number) => void;
}

/** Keeps a canvas's backing store at its CSS size times the pixel ratio; calls back after each change. */
export function fitCanvas(canvas: HTMLCanvasElement, onResize: (cssW: number, cssH: number, dpr: number) => void): void {
  const apply = (): void => {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    onResize(w, h, dpr);
  };
  new ResizeObserver(apply).observe(canvas);
  apply();
}
