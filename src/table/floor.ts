import type { Point, Rect } from '@/anim/dice-roll';
import type { Economy } from '@/game/economy';
import type { FeltAt, Framing } from '@/table/camera';

import { diceCount } from '@/game/economy';
import { ELEVATION_DEG } from '@/table/camera';

/*
 * The casino floor: a grid of spots, each able to hold one table. Positions
 * are floor units (one unit is the old flat table's world unit). X runs across
 * the floor and Y towards the player; the origin is the coin table's centre.
 */

export type TableId = 'coin' | 'dice';

export const TABLE_IDS: readonly TableId[] = ['coin', 'dice'];

export interface Spot {
  col: number;
  row: number;
}

export const FLOOR_COLS = 7;
export const FLOOR_ROWS = 5;
/** Distance between two spots' centres across the floor and in depth. */
export const SPOT_W = 1700;
export const SPOT_D = 1150;

/** The table's outline (rail included); the felt sits inside it. */
export const TABLE_W = 1200;
export const TABLE_D = 660;
/** How far the felt is inset from the outline on every side. */
export const FELT_INSET = 52;
/** The body under the table is the outline inset by this much. */
export const BODY_INSET = 40;
/** The rail's width: the outline minus the felt's opening. */
export const RAIL_WIDTH = 56;
export const RAIL_BEVEL = 3;

/** Heights in floor units, from the felt's surface at 0. */
export const FLOOR_Y = -200;
export const BODY_TOP = -30;
export const FELT_BOTTOM = -20;
export const RAIL_BOTTOM = -22;
/** The rail's top: dice need a higher one than coins. */
export const RAIL_TOP: Record<TableId, number> = { coin: 16, dice: 40 };

const COIN_SPOT: Spot = { col: 3, row: 2 };
const TABLE_SPOTS: Record<TableId, Spot> = {
  coin: COIN_SPOT,
  dice: { col: 4, row: 2 },
};

/** A table view: the whole table, in screen units. */
export const TABLE_BOX = { h: 912, w: 1520 } as const;
/** Added to the owned tables' span to give the floor view's box: in width, and in height after the tilt. */
const FLOOR_MARGIN = { h: 1700, w: 3700 } as const;

const SIN_ELEVATION = Math.sin(ELEVATION_DEG * Math.PI / 180);

export function spotCentre(spot: Spot): Point {
  return { x: (spot.col - COIN_SPOT.col) * SPOT_W, y: (spot.row - COIN_SPOT.row) * SPOT_D };
}

export function allSpots(): Spot[] {
  return Array.from({ length: FLOOR_COLS * FLOOR_ROWS }, (_, i) => ({ col: i % FLOOR_COLS, row: Math.floor(i / FLOOR_COLS) }));
}

export function spotOf(id: TableId): Spot {
  return TABLE_SPOTS[id];
}

/** The tables the player has: the coin table, and the dice table once bought. */
export function ownedTables(eco: Economy): TableId[] {
  return diceCount(eco) > 0 ? ['coin', 'dice'] : ['coin'];
}

export function tableCentre(id: TableId): Point {
  return spotCentre(TABLE_SPOTS[id]);
}

function centredRect(centre: Point, w: number, h: number): Rect {
  return { h, w, x: centre.x - w / 2, y: centre.y - h / 2 };
}

/** The table's outline on the floor, rail included. */
export function tableFootprint(id: TableId): Rect {
  return centredRect(tableCentre(id), TABLE_W, TABLE_D);
}

/** The felt, where pieces rest. */
export function tableFelt(id: TableId): Rect {
  return centredRect(tableCentre(id), TABLE_W - FELT_INSET * 2, TABLE_D - FELT_INSET * 2);
}

/** The body under the table: the outline inset by {@link BODY_INSET}. */
export function tableBody(id: TableId): Rect {
  return centredRect(tableCentre(id), TABLE_W - BODY_INSET * 2, TABLE_D - BODY_INSET * 2);
}

function inRect(point: Point, r: Rect): boolean {
  return point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h;
}

/** The table whose footprint holds `point`, if any. */
export function tableAt(point: Point, ids: readonly TableId[] = TABLE_IDS): TableId | null {
  return ids.find(id => inRect(point, tableFootprint(id))) ?? null;
}

/**
 * The table a press in the floor view lands on, if any. The press point is tried at felt
 * height against the whole outline (felt and rail), and at floor height against the body
 * (its front face, which hides the floor behind it), so the bare floor around the body is
 * not a table.
 */
export function tableUnder(at: FeltAt, ids: readonly TableId[]): TableId | null {
  const onFelt = tableAt(at(0), ids);
  if (onFelt)
    return onFelt;
  const onFloor = at(FLOOR_Y);
  return ids.find(id => inRect(onFloor, tableBody(id))) ?? null;
}

/** The view of one table: its centre at felt height, in a {@link TABLE_BOX}. */
export function tableFraming(id: TableId): Framing {
  const c = tableCentre(id);
  return { box: TABLE_BOX, centre: { x: c.x, y: 0, z: c.y } };
}

/** The view of a floor holding tables at these centres: their middle, with room for the neighbouring spots. */
export function framingOfCentres(centres: readonly Point[]): Framing {
  const xs = centres.map(c => c.x);
  const ys = centres.map(c => c.y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  return {
    box: {
      h: (maxY - minY) * SIN_ELEVATION + FLOOR_MARGIN.h,
      w: (maxX - minX) + FLOOR_MARGIN.w,
    },
    centre: { x: (minX + maxX) / 2, y: 0, z: (minY + maxY) / 2 },
  };
}

/** The view of the floor: the owned tables' centre, with room for the neighbouring spots. */
export function floorFraming(owned: readonly TableId[]): Framing {
  return framingOfCentres(owned.map(tableCentre));
}
