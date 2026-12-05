import type { Framing } from '@/table/camera';
import type { TableId } from '@/table/floor';
import type { Look } from '@/table/scene';

import { floorFraming, tableFraming } from '@/table/floor';

/*
 * Which view the player is in, and how the camera moves between views. Pure and
 * sampled by time like `src/anim/`: a state plus the milliseconds spent in it give
 * the look to draw. Input routing, the Floor button and Escape all read the state.
 */

/** The reveal's pull-back from the coin table to the floor view; the dice table stays hidden meanwhile. */
export const PULL_BACK_MS = 1600;
/** After the pull-back, the dice lamp fades in with its table, its dice and their popups. */
export const LAMP_FADE_MS = 600;
export const REVEAL_MS = PULL_BACK_MS + LAMP_FADE_MS;
/** Zooming in on a table or back out to the floor. */
export const ZOOM_MS = 700;

export type FocusState
  = | { phase: 'floor' }
    | { phase: 'reveal'; elapsedMs: number }
    | { phase: 'table'; table: TableId }
    | { phase: 'zoomIn' | 'zoomOut'; elapsedMs: number; table: TableId };

export type FocusPhase = FocusState['phase'];

/** The game starts on the coin table alone. */
export function startFocus(): FocusState {
  return { phase: 'table', table: 'coin' };
}

/** The camera is moving: presses and sweeps do nothing, and the Floor button is hidden. */
export function isMoving(state: FocusState): boolean {
  return state.phase === 'reveal' || state.phase === 'zoomIn' || state.phase === 'zoomOut';
}

/** The dice table was bought: the camera pulls back from the coin table. Other states ignore it. */
export function startReveal(state: FocusState): FocusState {
  return state.phase === 'table' ? { elapsedMs: 0, phase: 'reveal' } : state;
}

/** A table was pressed in the floor view: the camera zooms in on it. Other states ignore it. */
export function zoomInOn(state: FocusState, table: TableId): FocusState {
  return state.phase === 'floor' ? { elapsedMs: 0, phase: 'zoomIn', table } : state;
}

/** The Floor button or Escape: the camera zooms out from a table view. Other states ignore it. */
export function zoomOut(state: FocusState): FocusState {
  return state.phase === 'table' ? { elapsedMs: 0, phase: 'zoomOut', table: state.table } : state;
}

/** Whether the Floor button shows: in a table view, once there is a floor to go back to. */
export function floorButtonShown(state: FocusState, owned: readonly TableId[]): boolean {
  return state.phase === 'table' && owned.length > 1;
}

/** What a press on the canvas does: play the piece under it, pick a table, or nothing. */
export type PressRoute = 'ignore' | 'pick' | 'play';

/** A table view plays pieces by hand, the floor view only picks a table, and a camera move ignores every press. */
export function pressRoute(state: FocusState): PressRoute {
  switch (state.phase) {
    case 'table':
      return 'play';
    case 'floor':
      return 'pick';
    case 'reveal':
    case 'zoomIn':
    case 'zoomOut':
      return 'ignore';
  }
}

/** A change of phase ends any held press's sweep, so a pointer held across a move plays nothing after it. */
export function endsSweep(from: FocusState, to: FocusState): boolean {
  return from.phase !== to.phase;
}

/** The pointer shows on the canvas where a press does something: any table view, and a table in the floor view. */
export function canvasCursor(state: FocusState, overTable: boolean): 'default' | 'pointer' {
  switch (pressRoute(state)) {
    case 'play':
      return 'pointer';
    case 'pick':
      return overTable ? 'pointer' : 'default';
    case 'ignore':
      return 'default';
  }
}

/** Moves a state forward in time; a finished move becomes its resting state. */
export function advance(state: FocusState, dtMs: number): FocusState {
  switch (state.phase) {
    case 'reveal': {
      const elapsedMs = state.elapsedMs + dtMs;
      return elapsedMs >= REVEAL_MS ? { phase: 'floor' } : { elapsedMs, phase: 'reveal' };
    }
    case 'zoomIn':
    case 'zoomOut': {
      const elapsedMs = state.elapsedMs + dtMs;
      if (elapsedMs < ZOOM_MS)
        return { ...state, elapsedMs };
      return state.phase === 'zoomIn' ? { phase: 'table', table: state.table } : { phase: 'floor' };
    }
    case 'floor':
    case 'table':
      return state;
  }
}

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function blend(from: Framing, to: Framing, t: number): Framing {
  return {
    box: { h: mix(from.box.h, to.box.h, t), w: mix(from.box.w, to.box.w, t) },
    centre: { x: mix(from.centre.x, to.centre.x, t), y: mix(from.centre.y, to.centre.y, t), z: mix(from.centre.z, to.centre.z, t) },
  };
}

/** What to draw for a state: the camera's framing, whether the empty spots are outlined, and how lit each table's lamp is. */
export function focusLook(state: FocusState, owned: readonly TableId[]): Look {
  const outlines = owned.length > 1;
  const lamps = (diceLevel: number): Look['lamps'] => ({
    coin: 1,
    dice: owned.includes('dice') ? diceLevel : 0,
  });
  switch (state.phase) {
    case 'floor':
      return { framing: floorFraming(owned), lamps: lamps(1), outlines };
    case 'reveal': {
      const pull = smoothstep(state.elapsedMs / PULL_BACK_MS);
      return {
        framing: blend(tableFraming('coin'), floorFraming(owned), pull),
        lamps: lamps(smoothstep((state.elapsedMs - PULL_BACK_MS) / LAMP_FADE_MS)),
        outlines: true,
      };
    }
    case 'table':
      return { framing: tableFraming(state.table), lamps: lamps(1), outlines };
    case 'zoomIn':
    case 'zoomOut': {
      const t = smoothstep(state.elapsedMs / ZOOM_MS);
      const [from, to] = [floorFraming(owned), tableFraming(state.table)];
      return {
        framing: state.phase === 'zoomIn' ? blend(from, to, t) : blend(to, from, t),
        lamps: lamps(1),
        outlines,
      };
    }
  }
}
