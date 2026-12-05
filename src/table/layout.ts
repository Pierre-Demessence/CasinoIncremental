import type { Point, Rect } from '@/anim/dice-roll';

import { tableCentre, tableFelt } from '@/table/floor';

/** Where each table's pieces rest: its felt, in floor units. */
export const COIN_ZONE: Rect = tableFelt('coin');
export const DICE_ZONE: Rect = tableFelt('dice');

export const COIN_SIZE = 64;
export const DIE_SIZE = 64;
/** Coins and dice react to a press this far from their centre. */
export const HIT_RADIUS = 38;

const COLS = 4;
const ROWS = 3;
/** Distance between neighbouring coin slots across the table and in depth. */
const SLOT_W = 250;
const SLOT_D = 170;

/** Grid cells ordered from the table's centre outward, so the first coins sit in the middle. */
const SLOT_ORDER: readonly number[] = Array.from({ length: COLS * ROWS }, (_, i) => i)
  .map(i => ({ d: Math.hypot((i % COLS) - (COLS - 1) / 2, (Math.floor(i / COLS) - (ROWS - 1) / 2) * 1.2), i }))
  .sort((a, b) => a.d - b.d || a.i - b.i)
  .map(c => c.i);

export const MAX_COINS = SLOT_ORDER.length;

/** Where the coin with index `i` rests: a grid around the coin table's centre with a little hand-placed looseness. */
export function coinSlot(i: number): Point {
  const cell = SLOT_ORDER[i % MAX_COINS]!;
  const col = cell % COLS;
  const row = Math.floor(cell / COLS);
  const centre = tableCentre('coin');
  const jitter = (n: number): number => ((Math.sin(n * 12.9898) * 43758.5453) % 1) * 12;
  return {
    x: centre.x + (col - (COLS - 1) / 2) * SLOT_W + jitter(cell + 1),
    y: centre.y + (row - (ROWS - 1) / 2) * SLOT_D + jitter(cell + 7),
  };
}
