import type { Vec3 } from '@pierre/ecs/modules/math';

import { vec3Normalize } from '@pierre/ecs/modules/math';
import { OrthographicCamera, Vector3 } from 'three';

import type { Point } from '@/anim/dice-roll';

/** The felt point under the pointer for a point that high above the felt. */
export type FeltAt = (height: number) => Point;

/** What the camera shows: it looks at `centre` (at felt height) and keeps `box`, in screen units, whole in view. */
export interface Framing {
  box: { h: number; w: number };
  centre: Vec3;
}

/** Tilt of the camera above the felt, in degrees; 90 would look straight down. */
export const ELEVATION_DEG = 60;
export const CAMERA_DISTANCE = 3000;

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
 * pointer can never disagree with the picture. Its math needs no WebGL; place
 * it with {@link frameCamera}.
 */
export function createCamera(): OrthographicCamera {
  return new OrthographicCamera(-1, 1, 1, -1, 1, CAMERA_DISTANCE * 3);
}

/**
 * Points the camera at `framing` for a canvas of `cssW` × `cssH` pixels: the
 * frustum holds the whole view box and grows on the other axis, so the box is
 * letterboxed. The camera sits {@link CAMERA_DISTANCE} from the centre at the
 * fixed tilt.
 */
export function frameCamera(camera: OrthographicCamera, framing: Framing, cssW: number, cssH: number): void {
  const { box, centre } = framing;
  const aspect = cssW / cssH;
  const halfH = aspect >= box.w / box.h ? box.h / 2 : box.w / 2 / aspect;
  const halfW = halfH * aspect;
  Object.assign(camera, { bottom: -halfH, left: -halfW, right: halfW, top: halfH });
  camera.position.set(
    centre.x + TOWARD_CAMERA.x * CAMERA_DISTANCE,
    centre.y + TOWARD_CAMERA.y * CAMERA_DISTANCE,
    centre.z + TOWARD_CAMERA.z * CAMERA_DISTANCE,
  );
  camera.lookAt(centre.x, centre.y, centre.z);
  camera.updateMatrixWorld();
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
