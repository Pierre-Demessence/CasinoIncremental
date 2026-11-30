import {
  AmbientLight,
  Color,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
} from 'three';

import type { GameAssets } from '@/table/assets';

import { UPGRADES } from '@/game/economy';
import { CAMERA_DISTANCE, CAMERA_TARGET, TOWARD_LIGHT } from '@/table/camera';
import { drawFeltTexture, drawLockedZone } from '@/table/felt';
import { DICE_ZONE, MAX_COINS, WORLD_H, WORLD_W } from '@/table/layout';
import { palette } from '@/table/palette';
import { Pieces, texture } from '@/table/pieces';

const AMBIENT_INTENSITY = 1.9;
const SUN_INTENSITY = 1.4;
const SHADOW_OPACITY = 0.38;
/** The most dice the economy allows: the first one plus every extra die. */
const MAX_DICE = 1 + UPGRADES.find(u => u.id === 'extraDie')!.maxLevel;

/** The felt, the pieces and the lights. */
export interface TableScene {
  /** The veil and lock icon over the dice zone, shown until the dice table is bought. */
  lockedZone: Mesh;
  pieces: Pieces;
  scene: Scene;
}

export function createScene(assets: GameAssets): TableScene {
  const felt = new Mesh(new PlaneGeometry(WORLD_W, WORLD_H), new MeshBasicMaterial({ map: texture(drawFeltTexture()) }));
  felt.rotation.x = -Math.PI / 2;
  felt.position.set(WORLD_W / 2, 0, WORLD_H / 2);
  const shadows = new Mesh(new PlaneGeometry(WORLD_W, WORLD_H), new ShadowMaterial({ opacity: SHADOW_OPACITY }));
  shadows.rotation.x = -Math.PI / 2;
  shadows.position.set(WORLD_W / 2, 0.2, WORLD_H / 2);
  shadows.receiveShadow = true;

  const lockedZone = new Mesh(
    new PlaneGeometry(DICE_ZONE.w, DICE_ZONE.h),
    new MeshBasicMaterial({ depthWrite: false, map: texture(drawLockedZone(assets.lock)), transparent: true }),
  );
  // Transparent objects sort by depth; the shadow plane writes depth and would hide a veil drawn after it.
  lockedZone.renderOrder = -1;
  lockedZone.rotation.x = -Math.PI / 2;
  lockedZone.position.set(DICE_ZONE.x + DICE_ZONE.w / 2, 0.1, DICE_ZONE.y + DICE_ZONE.h / 2);

  const pieces = new Pieces(assets, MAX_COINS, MAX_DICE);

  const light = new Color(palette.light);
  const sun = new DirectionalLight(light, SUN_INTENSITY);
  sun.position.set(
    CAMERA_TARGET.x + TOWARD_LIGHT.x * CAMERA_DISTANCE,
    CAMERA_TARGET.y + TOWARD_LIGHT.y * CAMERA_DISTANCE,
    CAMERA_TARGET.z + TOWARD_LIGHT.z * CAMERA_DISTANCE,
  );
  sun.target.position.set(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);
  sun.castShadow = true;
  const reach = Math.max(WORLD_W, WORLD_H) * 0.6;
  Object.assign(sun.shadow.camera, { bottom: -reach, far: CAMERA_DISTANCE * 2, left: -reach, near: 1, right: reach, top: reach });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;

  const scene = new Scene();
  scene.add(felt, lockedZone, shadows, pieces.dice, pieces.coins, sun, sun.target, new AmbientLight(light, AMBIENT_INTENSITY));
  return { lockedZone, pieces, scene };
}
