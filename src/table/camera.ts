import type { Vec3 } from '@pierre/ecs/modules/math';

import { vec3Normalize } from '@pierre/ecs/modules/math';
import { OrthographicCamera, Vector3 } from 'three';

import type { Point } from '@/anim/dice-roll';

import { WORLD_H, WORLD_W } from '@/table/layout';

/** The felt point under the pointer for a point that high above the felt. */
export type FeltAt = (height: number) => Point;

/** Tilt of the camera above the felt, in degrees; 90 would look straight down. */
export const ELEVATION_DEG = 60;
export const CAMERA_DISTANCE = 3000;
/** Where the camera looks: the table's centre, a little above the felt so airborne pieces stay in view. */
export const CAMERA_TARGET: Vec3 = { x: WORLD_W / 2, y: 30, z: WORLD_H / 2 };

/** Unit vector from the target towards a camera seated at the front edge of the table. */
const TOWARD_CAMERA: Vec3 = {
  x: 0,
  y: Math.sin(ELEVATION_DEG * Math.PI / 180),
  z: Math.cos(ELEVATION_DEG * Math.PI / 180),
};

/** Unit vector towards the light: above, behind and to the left, so shadows fall down-right. */
export const TOWARD_LIGHT: Vec3 = vec3Normalize({ x: -0.3, y: 1, z: -0.25 });

/**
 * The one camera that draws the table, picks pieces and places popups, so the
 * pointer can never disagree with the picture. Its math needs no WebGL.
 */
export function createCamera(): OrthographicCamera {
  const camera = new OrthographicCamera(-WORLD_W / 2, WORLD_W / 2, WORLD_H / 2, -WORLD_H / 2, 1, CAMERA_DISTANCE * 3);
  camera.position.set(
    CAMERA_TARGET.x + TOWARD_CAMERA.x * CAMERA_DISTANCE,
    CAMERA_TARGET.y + TOWARD_CAMERA.y * CAMERA_DISTANCE,
    CAMERA_TARGET.z + TOWARD_CAMERA.z * CAMERA_DISTANCE,
  );
  camera.lookAt(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);
  camera.updateMatrixWorld();
  return camera;
}

/**
 * Fits a canvas of `cssW` × `cssH` pixels: the frustum holds the whole
 * 1280 × 720 view box and grows on the other axis, so the table is letterboxed.
 */
export function fitCamera(camera: OrthographicCamera, cssW: number, cssH: number): void {
  const aspect = cssW / cssH;
  const halfH = aspect >= WORLD_W / WORLD_H ? WORLD_H / 2 : WORLD_W / 2 / aspect;
  const halfW = halfH * aspect;
  Object.assign(camera, { bottom: -halfH, left: -halfW, right: halfW, top: halfH });
  camera.updateProjectionMatrix();
}

/**
 * The felt point (table x, table y) under canvas pixel (`px`, `py`) for a
 * point `height` above the felt. A press tests a piece at its own mid-height,
 * so the hit area sits where the piece is drawn.
 */
export function feltAt(camera: OrthographicCamera, px: number, py: number, cssW: number, cssH: number, height: number): Point {
  const origin = new Vector3((px / cssW) * 2 - 1, 1 - (py / cssH) * 2, 0).unproject(camera);
  const dir = camera.getWorldDirection(new Vector3());
  const t = (height - origin.y) / dir.y;
  return { x: origin.x + dir.x * t, y: origin.z + dir.z * t };
}

/** Canvas pixel (CSS pixels) where `point` is drawn. */
export function screenOf(camera: OrthographicCamera, point: Vec3, cssW: number, cssH: number): Point {
  const ndc = new Vector3(point.x, point.y, point.z).project(camera);
  return { x: (ndc.x + 1) / 2 * cssW, y: (1 - ndc.y) / 2 * cssH };
}
