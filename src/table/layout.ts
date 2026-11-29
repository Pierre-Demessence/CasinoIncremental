import type { Point, Rect } from '@/anim/dice-roll';

/** The table is drawn in this fixed world size, then scaled to fit the screen. */
export const WORLD_W = 1280;
export const WORLD_H = 720;
export const RIM = 30;

export const COIN_ZONE: Rect = { h: 560, w: 540, x: 70, y: 80 };
export const DICE_ZONE: Rect = { h: 560, w: 540, x: 670, y: 80 };

export const COIN_SIZE = 64;
export const DIE_SIZE = 64;
/** Coins and dice react to a press this far from their centre. */
export const HIT_RADIUS = 38;

const COLS = 4;
const ROWS = 3;

/** Grid cells ordered from the zone's centre outward, so the first coins sit in the middle. */
const SLOT_ORDER: readonly number[] = Array.from({ length: COLS * ROWS }, (_, i) => i)
  .map(i => ({ d: Math.hypot((i % COLS) - (COLS - 1) / 2, (Math.floor(i / COLS) - (ROWS - 1) / 2) * 1.2), i }))
  .sort((a, b) => a.d - b.d || a.i - b.i)
  .map(c => c.i);

export const MAX_COINS = SLOT_ORDER.length;

/** Where the coin with index `i` rests: a grid with a little hand-placed looseness. */
export function coinSlot(i: number): Point {
  const cell = SLOT_ORDER[i % MAX_COINS]!;
  const col = cell % COLS;
  const row = Math.floor(cell / COLS);
  const jitter = (n: number): number => ((Math.sin(n * 12.9898) * 43758.5453) % 1) * 12;
  return {
    x: COIN_ZONE.x + 75 + col * 130 + jitter(cell + 1),
    y: COIN_ZONE.y + 120 + row * 160 + jitter(cell + 7),
  };
}
