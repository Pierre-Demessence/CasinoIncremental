import type { Vec3 } from '@pierre/ecs/modules/math';
import type { RandomFn } from '@pierre/ecs/modules/rng';

import { vec3Normalize } from '@pierre/ecs/modules/math';
import { randomFloat, randomInt } from '@pierre/ecs/modules/rng';

import type { CoinFlip } from '@/anim/coin-flip';
import type { DiceRoll, Point, Rect } from '@/anim/dice-roll';
import type { Pose3D } from '@/compare/pose3d';
import type { GameAssets } from '@/table/assets';

import { planCoinFlip } from '@/anim/coin-flip';
import { pickTarget, planDiceRoll } from '@/anim/dice-roll';
import { coinPose3D, diePose3D } from '@/compare/pose3d';
import { COIN_ATLAS, DICE_ATLAS, dieFrame } from '@/table/assets';
import { COIN_ZONE, coinSlot, DICE_ZONE, MAX_COINS, RIM, WORLD_H, WORLD_W } from '@/table/layout';
import { palette } from '@/table/palette';

/**
 * Colors only this throwaway page uses; they go with the src/compare folder
 * when it is deleted, or move to src/table/palette.ts if a 3D look is kept.
 */
export const comparePalette = {
  light: '#ffffff',
  shade: '#000000',
} as const;

const center = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** What a panel shows, in the game's world units. */
export interface Layout {
  /** Where the 3D cameras look: the table's centre, a little above the felt so airborne pieces stay in view. */
  cameraTarget: Vec3;
  coinHomes: Point[];
  coinZone: Rect;
  diceStarts: Point[];
  diceZone: Rect;
  rim: number;
  table: Rect;
  /** The world area every panel shows, so a piece has the same size in all of them. */
  view: { h: number; w: number };
}

/** One coin and one die on a small patch of felt. */
export function closeUpLayout(): Layout {
  const table = { h: 380, w: 480, x: 0, y: 0 };
  const coinZone = { h: 220, w: 140, x: 50, y: 90 };
  const diceZone = { h: 280, w: 220, x: 220, y: 60 };
  return {
    cameraTarget: { x: table.w / 2, y: 30, z: table.h / 2 },
    coinHomes: [center(coinZone)],
    coinZone,
    diceStarts: [center(diceZone)],
    diceZone,
    rim: 22,
    table,
    view: { h: 360, w: 480 },
  };
}

/**
 * The game's whole table (src/table/layout.ts). Up to the game's own limits,
 * pieces sit where the game puts them; beyond, they fill their zone in a grid
 * and overlap, which only serves to measure speed.
 */
export function fullTableLayout(coins: number, dice: number, rand: RandomFn): Layout {
  const diceStarts: Point[] = [];
  if (dice <= 6) {
    for (let i = 0; i < dice; i++)
      diceStarts.push(pickTarget(center(DICE_ZONE), DICE_ZONE, diceStarts, rand));
  }
  else {
    diceStarts.push(...grid(DICE_ZONE, dice));
  }
  return {
    cameraTarget: { x: WORLD_W / 2, y: 30, z: WORLD_H / 2 },
    coinHomes: coins <= MAX_COINS ? Array.from({ length: coins }, (_, i) => coinSlot(i)) : grid(COIN_ZONE, coins),
    coinZone: COIN_ZONE,
    diceStarts,
    diceZone: DICE_ZONE,
    rim: RIM,
    table: { h: WORLD_H, w: WORLD_W, x: 0, y: 0 },
    view: { h: WORLD_H, w: WORLD_W },
  };
}

function grid(zone: Rect, count: number): Point[] {
  const margin = 40;
  const w = zone.w - margin * 2;
  const h = zone.h - margin * 2;
  const cols = Math.max(1, Math.round(Math.sqrt(count * w / h)));
  const rows = Math.ceil(count / cols);
  return Array.from({ length: count }, (_, i) => ({
    x: zone.x + margin + (cols === 1 ? w / 2 : (i % cols) * w / (cols - 1)),
    y: zone.y + margin + (rows === 1 ? h / 2 : Math.floor(i / cols) * h / (rows - 1)),
  }));
}

/** A planned flip, or roll, that starts at `startMs` on the shared clock. */
export interface CoinPlay {
  flip: CoinFlip;
  home: Point;
  startMs: number;
}

export interface DiePlay {
  roll: DiceRoll;
  startMs: number;
}

/** Every piece on the table and the clock they play against. */
export interface TableState {
  coins: CoinPlay[];
  dice: DiePlay[];
  nowMs: number;
}

const REST_MS = 1000;

/**
 * Keeps every piece flipping or rolling, each result picked before its
 * animation (D2). In sync mode all pieces restart together, so a single
 * result can be shown; otherwise each restarts after its own pause, as
 * hired helpers would play them.
 */
export class Simulation {
  readonly state: TableState = { coins: [], dice: [], nowMs: 0 };
  private cycleEnd = 0;
  private readonly diceZone: Rect;
  private readonly rand: RandomFn;
  private readonly synced: boolean;

  constructor(layout: Layout, rand: RandomFn, synced: boolean) {
    this.rand = rand;
    this.synced = synced;
    this.diceZone = layout.diceZone;
    const start = (): number => synced ? 0 : randomFloat(0, 2000, rand);
    this.state.coins = layout.coinHomes.map(home => ({ flip: planCoinFlip('heads', this.coinResult(), rand), home, startMs: start() }));
    // One at a time, so each first roll avoids the targets of the dice planned before it.
    for (const from of layout.diceStarts)
      this.state.dice.push({ roll: this.planRoll({ angle: 0, face: 1 + randomInt(6, rand), from }), startMs: start() });
    this.cycleEnd = this.syncedEnd(0);
  }

  advance(dtMs: number): void {
    const now = this.state.nowMs += dtMs;
    if (this.synced) {
      if (now < this.cycleEnd)
        return;
      const start = this.cycleEnd;
      for (const coin of this.state.coins)
        this.nextFlip(coin, start);
      for (const die of this.state.dice)
        this.nextRoll(die, start);
      this.cycleEnd = this.syncedEnd(start);
      return;
    }
    // A finished piece gets its next play right away, starting after a pause; until then it rests where it landed.
    for (const coin of this.state.coins) {
      const end = coin.startMs + coin.flip.durationMs;
      if (now >= end)
        this.nextFlip(coin, end + randomFloat(300, 2000, this.rand));
    }
    for (const die of this.state.dice) {
      const end = die.startMs + die.roll.durationMs;
      if (now >= end)
        this.nextRoll(die, end + randomFloat(300, 2000, this.rand));
    }
  }

  private coinResult(): 'heads' | 'tails' {
    return this.rand() < 0.5 ? 'heads' : 'tails';
  }

  private nextFlip(coin: CoinPlay, startMs: number): void {
    coin.flip = planCoinFlip(coin.flip.outcome, this.coinResult(), this.rand);
    coin.startMs = startMs;
  }

  private nextRoll(die: DiePlay, startMs: number): void {
    die.roll = this.planRoll({ angle: die.roll.endAngle, face: die.roll.outcome, from: die.roll.to });
    die.startMs = startMs;
  }

  private planRoll(from: { angle: number; face: number; from: Point }): DiceRoll {
    // As in the game, a die avoids where the others rest; with a crowd that check is skipped, it only measures speed.
    const others = this.state.dice.length <= 6 ? this.state.dice.map(d => d.roll.to) : [];
    return planDiceRoll({ ...from, bounds: this.diceZone, occupied: others, outcome: 1 + randomInt(6, this.rand), rand: this.rand });
  }

  private syncedEnd(start: number): number {
    let longest = 0;
    for (const coin of this.state.coins)
      longest = Math.max(longest, coin.flip.durationMs);
    for (const die of this.state.dice)
      longest = Math.max(longest, die.roll.durationMs);
    return start + longest + REST_MS;
  }
}

/** The 3D pose of every piece at the state's time; B and C both draw from it. */
export interface Poses3D {
  coins: Pose3D[];
  dice: Pose3D[];
}

export function poses3D(state: TableState): Poses3D {
  return {
    coins: state.coins.map(c => coinPose3D(c.flip, state.nowMs - c.startMs, c.home)),
    dice: state.dice.map(d => diePose3D(d.roll, state.nowMs - d.startMs)),
  };
}

/** Square images each view draws from, cut once from the game's own atlases. */
export interface PieceArt {
  coin: Record<'heads' | 'tails', HTMLCanvasElement>;
  /** Die faces 1–6 made opaque: the Kenney art has round, see-through corners that would leave holes in a cube. */
  dieFaces: HTMLCanvasElement[];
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
  };
}

/** The wood rim, felt and zone markings, as the game draws them, on a texture every view shares. */
export function drawTable(layout: Layout): HTMLCanvasElement {
  const { rim, table } = layout;
  const canvas = document.createElement('canvas');
  canvas.width = table.w * ART_SCALE;
  canvas.height = table.h * ART_SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(ART_SCALE, ART_SCALE);
  ctx.translate(-table.x, -table.y);

  const wood = ctx.createLinearGradient(0, table.y, 0, table.y + table.h);
  wood.addColorStop(0, palette.woodLight);
  wood.addColorStop(1, palette.woodDark);
  ctx.fillStyle = wood;
  ctx.fillRect(table.x, table.y, table.w, table.h);

  const { x: cx, y: cy } = center(table);
  const felt = ctx.createRadialGradient(cx, cy, 40, cx, cy, table.w * 0.62);
  felt.addColorStop(0, palette.feltCenter);
  felt.addColorStop(1, palette.feltEdge);
  ctx.fillStyle = felt;
  ctx.beginPath();
  ctx.roundRect(table.x + rim, table.y + rim, table.w - rim * 2, table.h - rim * 2, 24);
  ctx.fill();

  ctx.strokeStyle = palette.marking;
  for (const zone of [layout.coinZone, layout.diceZone]) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(zone.x, zone.y, zone.w, zone.h, 24);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(zone.x + 9, zone.y + 9, zone.w - 18, zone.h - 18, 18);
    ctx.stroke();
  }
  return canvas;
}

export const CAMERA_DISTANCE = 3000;
/** Camera tilts compared, in degrees above the felt; 90 would be today's straight-down view. */
export const ELEVATIONS = [60, 45, 30] as const;

/** Unit vector from the target towards a camera seated at the front edge of the table. */
export function towardCamera(elevationDeg: number): Vec3 {
  const e = elevationDeg * Math.PI / 180;
  return { x: 0, y: Math.sin(e), z: Math.cos(e) };
}

/** Unit vector towards the light: above, behind and to the left, so shadows fall down-right as in the game. */
export const TOWARD_LIGHT: Vec3 = vec3Normalize({ x: -0.3, y: 1, z: -0.25 });

/** A panel that draws the table. */
export interface PanelView {
  readonly canvas: HTMLCanvasElement;
  /** Releases the GPU context, if any; the page rebuilds its panels when the view changes. */
  dispose: () => void;
  draw: (state: TableState, poses: Poses3D) => void;
}

/** Keeps a canvas's backing store at its CSS size times the pixel ratio; calls back after each change. */
export function fitCanvas(canvas: HTMLCanvasElement, onResize: (cssW: number, cssH: number, dpr: number) => void): ResizeObserver {
  const apply = (): void => {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    onResize(w, h, dpr);
  };
  const observer = new ResizeObserver(apply);
  observer.observe(canvas);
  apply();
  return observer;
}
