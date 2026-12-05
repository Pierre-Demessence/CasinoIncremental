import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import type { Point } from '@/anim/dice-roll';
import type { FeltAt } from '@/table/camera';
import type { SoundKind } from '@/table/table';

import { DIE_EDGE } from '@/anim/pose3d';
import { newEconomy } from '@/game/economy';
import { createCamera, feltAt, frameCamera, screenOf } from '@/table/camera';
import { BodyDef, CoinDef, DieDef, PopupDef } from '@/table/components';
import { tableFraming } from '@/table/floor';
import { coinSlot } from '@/table/layout';
import { Table } from '@/table/table';

/** A pointer whose felt point is the same at every height, as when looking straight down. */
const flat = (p: Point): FeltAt => () => p;

function setup(seed = 1) {
  const eco = newEconomy();
  const earned: number[] = [];
  const sounds: SoundKind[] = [];
  const table = new Table(eco, { earn: amount => earned.push(amount), sound: kind => sounds.push(kind) }, makeSeededRng(seed));
  table.sync();
  const coins = () => [...table.world.query(CoinDef)].map(([, coin]) => coin);
  return { coins, earned, eco, sounds, table };
}

function runFor(table: Table, ms: number): void {
  for (let t = 0; t < ms; t += 16)
    table.update(16);
}

describe('table', () => {
  it('pays the coin value only when a pressed coin lands on heads', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { coins, earned, eco, table } = setup(seed);
      eco.levels.coinValue = 2;
      expect(table.pressAt(flat(coinSlot(0)))).toBe(true);
      const outcome = coins()[0]!.flip!.outcome;
      runFor(table, 1200);
      expect(coins()[0]!.flip).toBeNull();
      expect(coins()[0]!.face).toBe(outcome);
      expect(earned).toEqual(outcome === 'heads' ? [3] : []);
    }
  });

  it('ignores a press on a coin already in the air', () => {
    const { table } = setup();
    expect(table.pressAt(flat(coinSlot(0)))).toBe(true);
    expect(table.pressAt(flat(coinSlot(0)))).toBe(false);
  });

  it('lets a newly hired flipper flip a coin right away', () => {
    const { coins, eco, table } = setup();
    eco.levels.flipper = 1;
    table.sync();
    table.update(16);
    expect(coins()[0]!.flip).not.toBeNull();
  });

  it('flips every coin a fast sweep crosses', () => {
    const { coins, eco, table } = setup();
    eco.levels.extraCoin = 3;
    table.sync();
    const slots = [0, 1, 2, 3].map(coinSlot);
    const left = slots.reduce((a, b) => (a.x < b.x ? a : b));
    const right = slots.reduce((a, b) => (a.x > b.x ? a : b));
    // One sweep event straight across the middle row.
    table.pressAlong(flat({ x: left.x - 60, y: left.y }), flat({ x: right.x + 60, y: left.y }));
    const crossed = slots.filter(s => Math.abs(s.y - left.y) < 30).length;
    expect(coins().filter(c => c.flip).length).toBe(crossed);
    expect(crossed).toBeGreaterThan(1);
  });

  it('pays twice the face of a die when it lands', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { earned, eco, table } = setup(seed);
      eco.levels.diceTable = 1;
      eco.levels.thrower = 1;
      table.sync();
      table.update(16);
      const [, die] = [...table.world.query(DieDef)][0]!;
      const outcome = die.roll!.outcome;
      runFor(table, 1500);
      expect(earned).toContain(outcome * 2);
    }
  });

  it('keeps one charge waiting while every coin is in the air', () => {
    const { coins, eco, table } = setup();
    eco.levels.flipper = 5;
    table.sync();
    runFor(table, 400);
    expect(coins()[0]!.flip).not.toBeNull();
    runFor(table, 1200);
    // The single coin is flipped again as soon as it lands, not five times over.
    expect(coins()[0]!.flip).not.toBeNull();
  });

  it('adds dice once the dice table is bought', () => {
    const { eco, table } = setup();
    eco.levels.diceTable = 1;
    eco.levels.extraDie = 2;
    table.sync();
    expect([...table.world.query(CoinDef)]).toHaveLength(1);
    expect([...table.world.query(DieDef)]).toHaveLength(3);
  });

  it('plays coinLand when a coin lands and diceThrow when a roll starts', () => {
    const { eco, sounds, table } = setup();
    expect(table.pressAt(flat(coinSlot(0)))).toBe(true);
    runFor(table, 100);
    expect(sounds).toEqual([]);
    runFor(table, 1100);
    expect(sounds).toEqual(['coinLand']);

    eco.levels.diceTable = 1;
    eco.levels.thrower = 1;
    table.sync();
    table.update(16);
    expect(sounds.filter(kind => kind === 'diceThrow')).toHaveLength(1);
  });

  it('rolls a die pressed on the back half of its top face, as drawn', () => {
    const { eco, table } = setup();
    eco.levels.diceTable = 1;
    table.sync();
    const [, body] = [...table.world.query(DieDef, BodyDef)].map(([id, , b]) => [id, b] as const)[0]!;
    const camera = createCamera();
    frameCamera(camera, tableFraming('dice'), 1280, 720);
    // 15 units behind the centre of the top face, where a die lying at (x, y) is drawn.
    const px = screenOf(camera, { x: body.x, y: DIE_EDGE, z: body.y - 15 }, 1280, 720);
    const at: FeltAt = height => feltAt(camera, px.x, px.y, 1280, 720, height);
    // The same pixel tested at felt height, as a flat press would, misses the die.
    expect(table.pressAt(flat(at(0)))).toBe(false);
    expect(table.pressAt(at)).toBe(true);
    expect([...table.world.query(DieDef)][0]![1].roll).not.toBeNull();
  });

  it('rolls a die swept along the back of its top face, with a real camera', () => {
    const { eco, table } = setup();
    eco.levels.diceTable = 1;
    table.sync();
    const [, body] = [...table.world.query(DieDef, BodyDef)].map(([id, , b]) => [id, b] as const)[0]!;
    const camera = createCamera();
    frameCamera(camera, tableFraming('dice'), 1280, 720);
    const pointer = (dx: number): FeltAt => {
      const px = screenOf(camera, { x: body.x + dx, y: DIE_EDGE, z: body.y - 15 }, 1280, 720);
      return height => feltAt(camera, px.x, px.y, 1280, 720, height);
    };
    // The sweep starts and ends off the die, so only the points between its ends can hit it.
    table.pressAlong(pointer(-200), pointer(200));
    expect([...table.world.query(DieDef)][0]![1].roll).not.toBeNull();
  });

  it('shows a payout popup at the paying piece, rising above it', () => {
    const { eco, table } = setup();
    eco.levels.coinValue = 2;
    const popups = () => [...table.world.query(PopupDef, BodyDef)].map(([, popup, body]) => ({ ...body, text: popup.text }));
    let attempt = 0;
    // Presses coins until one lands on heads, since only heads pays.
    while (popups().length === 0 && attempt++ < 40) {
      table.pressAt(flat(coinSlot(0)));
      runFor(table, 1200);
    }
    const [first] = popups();
    expect(first).toBeDefined();
    expect(first!.text).toBe('+$3');
    expect(first!.z).toBeGreaterThan(DIE_EDGE);
    // The coin drifts a few units sideways in flight; the popup starts where it landed.
    expect(Math.abs(first!.x - coinSlot(0).x)).toBeLessThan(10);
    expect(first!.y).toBe(coinSlot(0).y);
    runFor(table, 160);
    expect(popups()[0]!.z).toBeGreaterThan(first!.z);
  });
});
