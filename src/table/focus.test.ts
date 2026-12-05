import { describe, expect, it } from 'vitest';

import type { TableId } from '@/table/floor';
import type { FocusState } from '@/table/focus';

import { floorFraming, tableFraming } from '@/table/floor';
import {
  advance,
  canvasCursor,
  endsSweep,
  floorButtonShown,
  focusLook,
  isMoving,
  LAMP_FADE_MS,
  pressRoute,
  PULL_BACK_MS,
  REVEAL_MS,
  startFocus,
  startReveal,
  ZOOM_MS,
  zoomInOn,
  zoomOut,
} from '@/table/focus';

const BOTH: TableId[] = ['coin', 'dice'];

function revealAt(elapsedMs: number): FocusState {
  return { elapsedMs, phase: 'reveal' };
}

describe('the opening view', () => {
  it('shows the coin table alone, with no outline and no dice table', () => {
    const look = focusLook(startFocus(), ['coin']);
    expect(look.framing).toEqual(tableFraming('coin'));
    expect(look.lamps).toEqual({ coin: 1, dice: 0 });
    expect(look.outlines).toBe(false);
    expect(isMoving(startFocus())).toBe(false);
    expect(floorButtonShown(startFocus(), ['coin'])).toBe(false);
  });
});

describe('the reveal', () => {
  it('starts only from a table view', () => {
    expect(startReveal(startFocus())).toEqual(revealAt(0));
    expect(startReveal({ phase: 'floor' })).toEqual({ phase: 'floor' });
    expect(startReveal(revealAt(100))).toEqual(revealAt(100));
  });

  it('shows the outlines at once and pulls the camera back while the dice table stays hidden', () => {
    const start = focusLook(revealAt(0), BOTH);
    expect(start.outlines).toBe(true);
    expect(start.framing).toEqual(tableFraming('coin'));
    expect(start.lamps.dice).toBe(0);

    const mid = focusLook(revealAt(PULL_BACK_MS / 2), BOTH);
    expect(mid.framing.box.w).toBeGreaterThan(tableFraming('coin').box.w);
    expect(mid.framing.box.w).toBeLessThan(floorFraming(BOTH).box.w);
    expect(mid.lamps.dice).toBe(0);

    const pulled = focusLook(revealAt(PULL_BACK_MS), BOTH);
    expect(pulled.framing).toEqual(floorFraming(BOTH));
    expect(pulled.lamps.dice).toBe(0);
  });

  it('fades the dice lamp in over its own 0.6 s once the camera has arrived, the coin lamp staying on', () => {
    const levels = [0.25, 0.5, 0.75].map(f => focusLook(revealAt(PULL_BACK_MS + LAMP_FADE_MS * f), BOTH).lamps.dice);
    expect(levels[0]).toBeGreaterThan(0);
    expect(levels[0]).toBeLessThan(levels[1]!);
    expect(levels[1]).toBeLessThan(levels[2]!);
    expect(levels[2]).toBeLessThan(1);
    expect(focusLook(revealAt(REVEAL_MS - 1), BOTH).framing).toEqual(floorFraming(BOTH));
    for (const t of [0, PULL_BACK_MS, REVEAL_MS - 1])
      expect(focusLook(revealAt(t), BOTH).lamps.coin).toBe(1);
  });

  it('eases the camera in and out of the pull-back', () => {
    const w = (t: number): number => focusLook(revealAt(t), BOTH).framing.box.w;
    const total = w(PULL_BACK_MS) - w(0);
    expect(w(PULL_BACK_MS * 0.1) - w(0)).toBeLessThan(total * 0.1);
    expect(w(PULL_BACK_MS) - w(PULL_BACK_MS * 0.9)).toBeLessThan(total * 0.1);
  });

  it('ends on the floor view with both lamps fully on', () => {
    let state: FocusState = startReveal(startFocus());
    for (let t = 0; t < REVEAL_MS - 50; t += 50)
      state = advance(state, 50);
    expect(state.phase).toBe('reveal');
    state = advance(state, 100);
    expect(state).toEqual({ phase: 'floor' });
    const look = focusLook(state, BOTH);
    expect(look.framing).toEqual(floorFraming(BOTH));
    expect(look.lamps).toEqual({ coin: 1, dice: 1 });
    expect(look.outlines).toBe(true);
  });

  it('is a moving state', () => {
    expect(isMoving(revealAt(10))).toBe(true);
  });
});

describe('zooming between the floor and a table', () => {
  it('zooms in on a pressed table, and ignores a press outside the floor view', () => {
    expect(zoomInOn({ phase: 'floor' }, 'dice')).toEqual({ elapsedMs: 0, phase: 'zoomIn', table: 'dice' });
    expect(zoomInOn(startFocus(), 'dice')).toEqual(startFocus());
    expect(zoomInOn(revealAt(5), 'dice')).toEqual(revealAt(5));
    const zooming = zoomInOn({ phase: 'floor' }, 'coin');
    expect(zoomInOn(zooming, 'dice')).toEqual(zooming);
  });

  it('moves the camera from the floor view to the table view in 0.7 s and rests there', () => {
    const state: FocusState = zoomInOn({ phase: 'floor' }, 'dice');
    expect(focusLook(state, BOTH).framing).toEqual(floorFraming(BOTH));
    const mid = focusLook(advance(state, ZOOM_MS / 2), BOTH).framing;
    expect(mid.centre.x).toBeGreaterThan(floorFraming(BOTH).centre.x);
    expect(mid.centre.x).toBeLessThan(tableFraming('dice').centre.x);
    expect(mid.box.w).toBeLessThan(floorFraming(BOTH).box.w);
    expect(mid.box.w).toBeGreaterThan(tableFraming('dice').box.w);
    const done = advance(advance(state, ZOOM_MS - 1), 1);
    expect(done).toEqual({ phase: 'table', table: 'dice' });
    expect(focusLook(done, BOTH).framing).toEqual(tableFraming('dice'));
  });

  it('keeps both tables lit through a zoom', () => {
    for (const state of [zoomInOn({ phase: 'floor' }, 'coin'), zoomOut({ phase: 'table', table: 'coin' })])
      expect(focusLook(advance(state, 300), BOTH).lamps).toEqual({ coin: 1, dice: 1 });
  });

  it('zooms back out to the floor view, ending where the zoom in started', () => {
    const state = zoomOut({ phase: 'table', table: 'dice' });
    expect(state).toEqual({ elapsedMs: 0, phase: 'zoomOut', table: 'dice' });
    expect(focusLook(state, BOTH).framing).toEqual(tableFraming('dice'));
    expect(advance(state, ZOOM_MS)).toEqual({ phase: 'floor' });
    const mid = focusLook(advance(state, ZOOM_MS / 2), BOTH).framing;
    expect(mid).toEqual(focusLook(advance(zoomInOn({ phase: 'floor' }, 'dice'), ZOOM_MS / 2), BOTH).framing);
  });

  it('zooms out only from a table view', () => {
    expect(zoomOut({ phase: 'floor' })).toEqual({ phase: 'floor' });
    expect(zoomOut(revealAt(0))).toEqual(revealAt(0));
  });

  it('never advances a resting state', () => {
    expect(advance({ phase: 'floor' }, 5000)).toEqual({ phase: 'floor' });
    expect(advance(startFocus(), 5000)).toEqual(startFocus());
  });
});

describe('what the player may do', () => {
  it('moves are moving, resting views are not', () => {
    expect(isMoving({ phase: 'floor' })).toBe(false);
    expect(isMoving({ phase: 'table', table: 'dice' })).toBe(false);
    expect(isMoving({ elapsedMs: 0, phase: 'zoomIn', table: 'dice' })).toBe(true);
    expect(isMoving({ elapsedMs: 0, phase: 'zoomOut', table: 'dice' })).toBe(true);
  });

  it('shows the Floor button only in a table view once the dice table is owned', () => {
    expect(floorButtonShown({ phase: 'table', table: 'coin' }, ['coin'])).toBe(false);
    expect(floorButtonShown({ phase: 'table', table: 'coin' }, BOTH)).toBe(true);
    expect(floorButtonShown({ phase: 'table', table: 'dice' }, BOTH)).toBe(true);
    expect(floorButtonShown({ phase: 'floor' }, BOTH)).toBe(false);
    expect(floorButtonShown(revealAt(0), BOTH)).toBe(false);
    expect(floorButtonShown({ elapsedMs: 0, phase: 'zoomIn', table: 'dice' }, BOTH)).toBe(false);
    expect(floorButtonShown({ elapsedMs: 0, phase: 'zoomOut', table: 'dice' }, BOTH)).toBe(false);
  });
});

describe('routing a press', () => {
  const states: Record<string, FocusState> = {
    floor: { phase: 'floor' },
    reveal: revealAt(0),
    table: { phase: 'table', table: 'dice' },
    zoomIn: { elapsedMs: 0, phase: 'zoomIn', table: 'dice' },
    zoomOut: { elapsedMs: 0, phase: 'zoomOut', table: 'dice' },
  };

  it('plays pieces only in a table view, so no press in the floor view flips or rolls one', () => {
    expect(pressRoute(states.table!)).toBe('play');
    expect(pressRoute(states.floor!)).toBe('pick');
    expect(Object.keys(states).filter(k => pressRoute(states[k]!) === 'play')).toEqual(['table']);
  });

  it('ignores every press while the camera moves', () => {
    for (const k of ['reveal', 'zoomIn', 'zoomOut'])
      expect(pressRoute(states[k]!)).toBe('ignore');
  });

  it('ends a held press when the view changes, so a sweep never carries across a move', () => {
    const table: FocusState = { phase: 'table', table: 'coin' };
    const out = zoomOut(table);
    expect(endsSweep(table, out)).toBe(true);
    expect(endsSweep(out, advance(out, 100))).toBe(false);
    expect(endsSweep(out, advance(out, ZOOM_MS))).toBe(true);
    const floor = advance(out, ZOOM_MS);
    const zoomIn = zoomInOn(floor, 'coin');
    expect(endsSweep(floor, zoomIn)).toBe(true);
    expect(endsSweep(zoomIn, advance(zoomIn, ZOOM_MS))).toBe(true);
    expect(endsSweep(table, startReveal(table))).toBe(true);
    expect(endsSweep(table, table)).toBe(false);
  });

  it('shows the pointer where a press does something', () => {
    expect(canvasCursor(states.table!, false)).toBe('pointer');
    expect(canvasCursor(states.floor!, true)).toBe('pointer');
    expect(canvasCursor(states.floor!, false)).toBe('default');
    for (const k of ['reveal', 'zoomIn', 'zoomOut'])
      expect(canvasCursor(states[k]!, true)).toBe('default');
  });
});
