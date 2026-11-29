import type { ComponentDef } from '@pierre/ecs';

import type { CoinFace, CoinFlip } from '@/anim/coin-flip';
import type { DiceRoll, Point } from '@/anim/dice-roll';

/** Ground position plus height above the felt; sprites draw at `y - z`, shadows at `y`. */
export interface Body {
  x: number;
  y: number;
  z: number;
}

export interface Coin {
  elapsedMs: number;
  face: CoinFace;
  flip: CoinFlip | null;
  home: Point;
  paid: boolean;
}

export interface Die {
  angle: number;
  elapsedMs: number;
  face: number;
  paid: boolean;
  roll: DiceRoll | null;
}

/** Floating "+$3" text over a payout. */
export interface Popup {
  elapsedMs: number;
  text: string;
}

export interface Shadow {
  radius: number;
}

/**
 * The table is rebuilt from the economy on every load and never saved through
 * the world, so these components only need a plain copy to satisfy the
 * `ComponentDef` contract.
 */
function objectComponent<T>(name: string): ComponentDef<T> {
  return {
    name,
    deserialize: raw => structuredClone(raw) as T,
    serialize: value => structuredClone(value),
  };
}

export const BodyDef = objectComponent<Body>('body');
export const CoinDef = objectComponent<Coin>('coin');
export const DieDef = objectComponent<Die>('die');
export const PopupDef = objectComponent<Popup>('popup');
export const ShadowDef = objectComponent<Shadow>('shadow');
