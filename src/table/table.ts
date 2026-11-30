import type { EntityId } from '@pierre/ecs';
import type { AnyComponentDef } from '@pierre/ecs/component-store';
import type { RandomFn } from '@pierre/ecs/modules/rng';

import { EcsWorld } from '@pierre/ecs';
import { RenderableDef, RenderOrderDef } from '@pierre/ecs/modules/render-canvas2d';
import { randomInt } from '@pierre/ecs/modules/rng';
import { PositionDef, RotationDef, ScaleDef } from '@pierre/ecs/modules/transform';

import type { Point } from '@/anim/dice-roll';
import type { Economy } from '@/game/economy';
import type { FeltAt } from '@/table/camera';
import type { Body, Coin, Die } from '@/table/components';

import { COIN_LAND_AT, planCoinFlip, sampleCoinFlip } from '@/anim/coin-flip';
import { DIE_CONTACTS, pickTarget, planDiceRoll, sampleDiceRoll } from '@/anim/dice-roll';
import { COIN_THICKNESS, DIE_EDGE } from '@/anim/pose3d';
import {
  coinCount,
  coinValue,
  diceCount,
  dieMultiplier,
  FLIPPER_INTERVAL_MS,
  flipperCount,
  headsChance,
  THROWER_INTERVAL_MS,
  throwerCount,
} from '@/game/economy';
import { COIN_ATLAS, DICE_ATLAS, dieFrame } from '@/table/assets';
import { BodyDef, CoinDef, DieDef, PopupDef, ShadowDef } from '@/table/components';
import { coinSlot, DICE_ZONE, HIT_RADIUS } from '@/table/layout';

export type SoundKind = 'coinLand' | 'diceThrow';

export interface TableEvents {
  earn: (amount: number) => void;
  sound: (kind: SoundKind) => void;
}

export const POPUP_MS = 900;
/** A popup starts this high above the piece's spot and rises by {@link POPUP_RISE}; at 60° a height unit is half a screen unit. */
const POPUP_START = 80;
const POPUP_RISE = 92;
/** Height at which a sprite looks this much bigger, as if closer to the camera. */
const PERSPECTIVE = 450;
/** Render-order offset that keeps airborne pieces above resting ones. */
const AIRBORNE_ORDER = 10_000;
/** Spacing of the points tested along a sweep; well under a coin's hit diameter. */
const SWEEP_STEP = 16;

/**
 * The coins and dice on the felt. Owns the ECS world: game rules pick each
 * result first, then the animation plays it out and pays on landing.
 */
export class Table {
  readonly world = new EcsWorld();
  private readonly coins: EntityId[] = [];
  private readonly dice: EntityId[] = [];
  private readonly eco: Economy;
  private readonly events: TableEvents;
  private flipCharge = 0;
  private hiredFlippers = 0;
  private hiredThrowers = 0;
  private readonly rand: RandomFn;
  private throwCharge = 0;

  constructor(eco: Economy, events: TableEvents, rand: RandomFn) {
    this.eco = eco;
    this.events = events;
    this.rand = rand;
    const defs: AnyComponentDef[] = [
      PositionDef,
      RenderableDef,
      RenderOrderDef,
      RotationDef,
      ScaleDef,
      BodyDef,
      CoinDef,
      DieDef,
      PopupDef,
      ShadowDef,
    ];
    for (const def of defs)
      this.world.registerComponent(def);
  }

  /** Adds the coins and dice the economy now pays for; a new helper starts on the next frame. */
  sync(): void {
    if (flipperCount(this.eco) > this.hiredFlippers)
      this.flipCharge = Math.max(this.flipCharge, 1);
    if (throwerCount(this.eco) > this.hiredThrowers)
      this.throwCharge = Math.max(this.throwCharge, 1);
    this.hiredFlippers = flipperCount(this.eco);
    this.hiredThrowers = throwerCount(this.eco);

    while (this.coins.length < coinCount(this.eco))
      this.addCoin(coinSlot(this.coins.length));
    while (this.dice.length < diceCount(this.eco)) {
      const spot = pickTarget(
        { x: DICE_ZONE.x + DICE_ZONE.w / 2, y: DICE_ZONE.y + DICE_ZONE.h / 2 },
        DICE_ZONE,
        this.dicePositions(),
        this.rand,
      );
      this.addDie(spot);
    }
  }

  /**
   * Flips the coin or rolls the die under the pointer; returns whether one
   * started. Each piece is tested at its own mid-height, so the hit area sits
   * where the piece is drawn.
   */
  pressAt(at: FeltAt): boolean {
    const coinPoint = at(COIN_THICKNESS / 2);
    for (const id of this.coins) {
      const coin = this.coin(id);
      if (!coin.flip && Math.hypot(coin.home.x - coinPoint.x, coin.home.y - coinPoint.y) <= HIT_RADIUS) {
        this.startFlip(coin);
        return true;
      }
    }
    const diePoint = at(DIE_EDGE / 2);
    for (const id of this.dice) {
      const die = this.die(id);
      const body = this.body(id);
      if (!die.roll && Math.hypot(body.x - diePoint.x, body.y - diePoint.y) <= HIT_RADIUS) {
        this.startRoll(id);
        return true;
      }
    }
    return false;
  }

  /**
   * Presses every piece along the segment the pointer swept since its last
   * event, so a fast flick doesn't skip the coins between two samples. Both
   * ends are interpolated per height, which is exact for an orthographic camera.
   */
  pressAlong(from: FeltAt, to: FeltAt): void {
    const a = from(0);
    const b = to(0);
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / SWEEP_STEP));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      this.pressAt((height) => {
        const p = from(height);
        const q = to(height);
        return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
      });
    }
  }

  update(dtMs: number): void {
    this.runHelpers(dtMs);
    for (const id of this.coins)
      this.updateCoin(id, dtMs);
    for (const id of this.dice)
      this.updateDie(id, dtMs);
    this.updatePopups(dtMs);
  }

  private runHelpers(dtMs: number): void {
    this.flipCharge += dtMs * flipperCount(this.eco) / FLIPPER_INTERVAL_MS;
    while (this.flipCharge >= 1) {
      const idle = this.coins.filter(id => !this.coin(id).flip);
      if (idle.length === 0) {
        this.flipCharge = 1;
        break;
      }
      this.startFlip(this.coin(idle[randomInt(idle.length, this.rand)]!));
      this.flipCharge -= 1;
    }

    this.throwCharge += dtMs * throwerCount(this.eco) / THROWER_INTERVAL_MS;
    while (this.throwCharge >= 1) {
      const idle = this.dice.filter(id => !this.die(id).roll);
      if (idle.length === 0) {
        this.throwCharge = 1;
        break;
      }
      this.startRoll(idle[randomInt(idle.length, this.rand)]!);
      this.throwCharge -= 1;
    }
  }

  private startFlip(coin: Coin): void {
    const outcome = this.rand() < headsChance(this.eco) ? 'heads' : 'tails';
    coin.flip = planCoinFlip(coin.face, outcome, this.rand);
    coin.elapsedMs = 0;
    coin.paid = false;
  }

  private startRoll(id: EntityId): void {
    const die = this.die(id);
    const body = this.body(id);
    die.roll = planDiceRoll({
      angle: die.angle,
      bounds: DICE_ZONE,
      face: die.face,
      from: { x: body.x, y: body.y },
      occupied: this.dicePositions(id),
      outcome: 1 + randomInt(6, this.rand),
      rand: this.rand,
    });
    die.elapsedMs = 0;
    die.paid = false;
    this.events.sound('diceThrow');
  }

  private updateCoin(id: EntityId, dtMs: number): void {
    const coin = this.coin(id);
    const body = this.body(id);
    if (coin.flip) {
      coin.elapsedMs += dtMs;
      const pose = sampleCoinFlip(coin.flip, coin.elapsedMs);
      body.x = coin.home.x + pose.offsetX;
      body.z = pose.lift;
      coin.face = pose.face;
      if (!coin.paid && coin.elapsedMs >= coin.flip.durationMs * COIN_LAND_AT) {
        coin.paid = true;
        this.events.sound('coinLand');
        if (coin.flip.outcome === 'heads')
          this.pay(coinValue(this.eco), body);
      }
      if (coin.elapsedMs >= coin.flip.durationMs) {
        coin.face = coin.flip.outcome;
        coin.flip = null;
      }
    }
    const pose = coin.flip ? sampleCoinFlip(coin.flip, coin.elapsedMs) : { squash: 1 };
    const grow = 1 + body.z / PERSPECTIVE;
    this.world.getStore(PositionDef).set(id, { x: body.x, y: body.y - body.z });
    this.world.getStore(ScaleDef).set(id, { x: grow, y: grow * pose.squash });
    this.world.getStore(RenderableDef).set(id, { atlas: COIN_ATLAS, frame: coin.face, kind: 'sprite' });
    this.world.getStore(RenderOrderDef).set(id, { value: body.y + (body.z > 0 ? AIRBORNE_ORDER : 0) });
  }

  private updateDie(id: EntityId, dtMs: number): void {
    const die = this.die(id);
    const body = this.body(id);
    if (die.roll) {
      die.elapsedMs += dtMs;
      const pose = sampleDiceRoll(die.roll, die.elapsedMs);
      body.x = pose.x;
      body.y = pose.y;
      body.z = pose.lift;
      die.angle = pose.angle;
      die.face = pose.face;
      if (!die.paid && die.elapsedMs >= die.roll.durationMs * DIE_CONTACTS.at(-1)!) {
        die.paid = true;
        this.pay(die.roll.outcome * dieMultiplier(this.eco), body);
      }
      if (die.elapsedMs >= die.roll.durationMs)
        die.roll = null;
    }
    const grow = 1 + body.z / PERSPECTIVE;
    this.world.getStore(PositionDef).set(id, { x: body.x, y: body.y - body.z });
    this.world.getStore(RotationDef).set(id, { angle: die.angle });
    this.world.getStore(ScaleDef).set(id, { x: grow, y: grow });
    this.world.getStore(RenderableDef).set(id, { atlas: DICE_ATLAS, frame: dieFrame(die.face), kind: 'sprite' });
    this.world.getStore(RenderOrderDef).set(id, { value: body.y + (body.z > 0 ? AIRBORNE_ORDER : 0) });
  }

  private updatePopups(dtMs: number): void {
    const done: EntityId[] = [];
    for (const [id, popup, body] of this.world.query(PopupDef, BodyDef)) {
      popup.elapsedMs += dtMs;
      body.z = POPUP_START + POPUP_RISE * Math.min(1, popup.elapsedMs / POPUP_MS);
      if (popup.elapsedMs >= POPUP_MS)
        done.push(id);
    }
    for (const id of done)
      this.world.destroyEntity(id);
  }

  private pay(amount: number, at: Body): void {
    this.events.earn(amount);
    const id = this.world.createEntity();
    this.world.getStore(BodyDef).set(id, { x: at.x, y: at.y, z: POPUP_START });
    this.world.getStore(PopupDef).set(id, { elapsedMs: 0, text: `+$${amount}` });
  }

  private addCoin(home: Point): void {
    const id = this.world.createEntity();
    this.world.getStore(BodyDef).set(id, { x: home.x, y: home.y, z: 0 });
    this.world.getStore(CoinDef).set(id, { elapsedMs: 0, face: 'heads', flip: null, home, paid: true });
    this.world.getStore(ShadowDef).set(id, { radius: 30 });
    this.coins.push(id);
    this.updateCoin(id, 0);
  }

  private addDie(at: Point): void {
    const id = this.world.createEntity();
    this.world.getStore(BodyDef).set(id, { x: at.x, y: at.y, z: 0 });
    this.world.getStore(DieDef).set(id, { angle: 0, elapsedMs: 0, face: 1 + randomInt(6, this.rand), paid: true, roll: null });
    this.world.getStore(ShadowDef).set(id, { radius: 36 });
    this.dice.push(id);
    this.updateDie(id, 0);
  }

  /** Where each die rests, or will rest once its roll ends. */
  private dicePositions(except?: EntityId): Point[] {
    return this.dice.filter(id => id !== except).map((id) => {
      const roll = this.die(id).roll;
      const body = this.body(id);
      return roll ? roll.to : { x: body.x, y: body.y };
    });
  }

  private body(id: EntityId): Body {
    return this.world.getStore(BodyDef).get(id)!;
  }

  private coin(id: EntityId): Coin {
    return this.world.getStore(CoinDef).get(id)!;
  }

  private die(id: EntityId): Die {
    return this.world.getStore(DieDef).get(id)!;
  }
}
