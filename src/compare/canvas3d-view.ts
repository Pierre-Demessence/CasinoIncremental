import type { Vec3 } from '@pierre/ecs/modules/math';

import { makeCamera3D, worldToScreen } from '@pierre/ecs/modules/camera-3d';
import { quatLookRotation, quatRotate, vec3Add, vec3AddScaled, vec3Dot, vec3Negate } from '@pierre/ecs/modules/math';

import type { Pose3D } from '@/compare/pose3d';
import type { Layout, PanelView, PieceArt, Poses3D } from '@/compare/scene';

import { COIN_RADIUS, COIN_THICKNESS, DIE_EDGE, DIE_FACE_NORMALS, UP } from '@/compare/pose3d';
import { CAMERA_DISTANCE, comparePalette, drawTable, fitCanvas, TOWARD_LIGHT, towardCamera } from '@/compare/scene';
import { palette } from '@/table/palette';

const X: Vec3 = { x: 1, y: 0, z: 0 };
const Z: Vec3 = { x: 0, y: 0, z: 1 };
const NEG_X: Vec3 = { x: -1, y: 0, z: 0 };
const NEG_Y: Vec3 = { x: 0, y: -1, z: 0 };
const NEG_Z: Vec3 = { x: 0, y: 0, z: -1 };

/** For each die face, the directions its image's right and down edges run in the die's own frame. */
const FACE_AXES: Readonly<Record<number, readonly [Vec3, Vec3]>> = {
  1: [X, Z],
  2: [X, NEG_Y],
  3: [NEG_Z, NEG_Y],
  4: [Z, NEG_Y],
  5: [NEG_X, NEG_Y],
  6: [X, NEG_Z],
};

const AMBIENT = 0.6;
const RIM_SLICES = 8;
const COIN_RIM_POINTS = 24;

/** An orthographic camera is a linear map, so a world point lands at `origin + x·ex + y·ey + z·ez` device pixels. */
interface Projection {
  ex: { x: number; y: number };
  ey: { x: number; y: number };
  ez: { x: number; y: number };
  origin: { x: number; y: number };
}

/**
 * Look B: dice and coins as real 3D shapes, projected by hand onto the game's
 * Canvas2D. The camera is orthographic, so every flat face lands on screen as
 * a parallelogram and the Kenney images are drawn with a plain affine transform.
 */
export class Canvas3DView implements PanelView {
  readonly canvas: HTMLCanvasElement;
  private readonly art: PieceArt;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly layout: Layout;
  private readonly observer: ResizeObserver;
  private proj: Projection = { ex: { x: 0, y: 0 }, ey: { x: 0, y: 0 }, ez: { x: 0, y: 0 }, origin: { x: 0, y: 0 } };
  private readonly tableArt: HTMLCanvasElement;
  private readonly toCamera: Vec3;

  constructor(canvas: HTMLCanvasElement, art: PieceArt, layout: Layout, elevationDeg: number) {
    this.canvas = canvas;
    this.art = art;
    this.layout = layout;
    this.tableArt = drawTable(layout);
    this.ctx = canvas.getContext('2d')!;
    this.toCamera = towardCamera(elevationDeg);
    this.observer = fitCanvas(canvas, (w, h, dpr) => {
      this.proj = this.makeProjection(w, h, dpr);
    });
  }

  dispose(): void {
    this.observer.disconnect();
  }

  /** Measures the camera's linear map once per resize, from the engine's own projection. */
  private makeProjection(w: number, h: number, dpr: number): Projection {
    const target = this.layout.cameraTarget;
    const pose = {
      position: vec3AddScaled(target, this.toCamera, CAMERA_DISTANCE),
      rotation: quatLookRotation(vec3Negate(this.toCamera), UP),
    };
    const cam = makeCamera3D({ far: CAMERA_DISTANCE * 3, near: 1, orthoSize: this.layout.view.h / 2, projection: 'orthographic', viewportH: h, viewportW: w });
    const at = (p: Vec3): { x: number; y: number } => {
      const s = worldToScreen(p, cam, pose)!;
      return { x: s.x * dpr, y: s.y * dpr };
    };
    const o = at(target);
    const axis = (d: Vec3): { x: number; y: number } => {
      const p = at(vec3Add(target, d));
      return { x: p.x - o.x, y: p.y - o.y };
    };
    const ex = axis(X);
    const ey = axis(UP);
    const ez = axis(Z);
    return { ex, ey, ez, origin: { x: o.x - target.x * ex.x - target.y * ey.x - target.z * ez.x, y: o.y - target.x * ex.y - target.y * ey.y - target.z * ez.y } };
  }

  draw(_state: unknown, poses: Poses3D): void {
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = palette.woodDark;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.imageSmoothingQuality = 'high';

    const { table } = this.layout;
    const origin = { x: table.x, y: 0, z: table.y };
    this.affine(origin, vec3AddScaled(origin, X, table.w), vec3AddScaled(origin, Z, table.h), this.tableArt.width, this.tableArt.height);
    ctx.drawImage(this.tableArt, 0, 0);

    for (const die of poses.dice)
      this.drawShadow(dieCorners(die), die.position.y);
    for (const coin of poses.coins)
      this.drawShadow(coinRim(coin), coin.position.y);

    // Painter's order: the farthest piece first.
    const pieces = [
      ...poses.coins.map(pose => ({ coin: true, depth: -vec3Dot(pose.position, this.toCamera), pose })),
      ...poses.dice.map(pose => ({ coin: false, depth: -vec3Dot(pose.position, this.toCamera), pose })),
    ].sort((a, b) => b.depth - a.depth);
    for (const piece of pieces) {
      if (piece.coin)
        this.drawCoin(piece.pose);
      else
        this.drawDie(piece.pose);
    }
  }

  private project(p: Vec3): { x: number; y: number } {
    const { ex, ey, ez, origin } = this.proj;
    return { x: origin.x + p.x * ex.x + p.y * ey.x + p.z * ez.x, y: origin.y + p.x * ex.y + p.y * ey.y + p.z * ez.y };
  }

  /** Maps an image of `w × h` pixels onto the 3D parallelogram `p0`, `p0 → pu`, `p0 → pv`. */
  private affine(p0: Vec3, pu: Vec3, pv: Vec3, w: number, h: number): void {
    const a = this.project(p0);
    const u = this.project(pu);
    const v = this.project(pv);
    this.ctx.setTransform((u.x - a.x) / w, (u.y - a.y) / w, (v.x - a.x) / h, (v.y - a.y) / h, a.x, a.y);
  }

  /** Casts the points along the light onto the felt and fills their outline. */
  private drawShadow(points: Vec3[], height: number): void {
    const { ctx } = this;
    const onFelt = points.map(p => ({ x: p.x - TOWARD_LIGHT.x * p.y / TOWARD_LIGHT.y, y: p.z - TOWARD_LIGHT.z * p.y / TOWARD_LIGHT.y }));
    const hull = convexHull(onFelt);
    const origin = { x: 0, y: 0, z: 0 };
    this.affine(origin, X, Z, 1, 1);
    ctx.fillStyle = palette.shadow;
    ctx.globalAlpha = Math.max(0.25, 1 - height / 250);
    ctx.beginPath();
    for (const p of hull)
      ctx.lineTo(p.x, p.y);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private drawDie(die: Pose3D): void {
    const { ctx } = this;
    const half = DIE_EDGE / 2;
    // A hair larger than the cube, so neighbouring faces overlap instead of leaving a seam.
    const grow = 1.012;
    for (let face = 1; face <= 6; face++) {
      const n = quatRotate(die.rotation, DIE_FACE_NORMALS[face]!);
      if (vec3Dot(n, this.toCamera) <= 1e-3)
        continue;
      const [ul, vl] = FACE_AXES[face]!;
      const u = quatRotate(die.rotation, ul);
      const v = quatRotate(die.rotation, vl);
      const center = vec3AddScaled(die.position, n, half);
      const corner = vec3AddScaled(vec3AddScaled(center, u, -half * grow), v, -half * grow);
      const image = this.art.dieFaces[face - 1]!;
      this.affine(corner, vec3AddScaled(corner, u, DIE_EDGE * grow), vec3AddScaled(corner, v, DIE_EDGE * grow), image.width, image.height);
      ctx.drawImage(image, 0, 0);
      this.shade(n, image.width, image.height);
    }
  }

  private drawCoin(coin: Pose3D): void {
    const { ctx } = this;
    const n = quatRotate(coin.rotation, UP);
    const a1 = quatRotate(coin.rotation, X);
    const a2 = quatRotate(coin.rotation, Z);
    // Draw from the far cap to the near one, so the visible cap ends on top of the rim.
    const towardViewer = vec3Dot(n, this.toCamera) >= 0 ? 1 : -1;
    // The image's down edge runs along a2 on the heads side and against it on the tails side, so neither cap is mirrored.
    const down = towardViewer > 0 ? a2 : vec3Negate(a2);
    const disc = (offset: number): [Vec3, Vec3, Vec3] => {
      const c = vec3AddScaled(coin.position, n, offset);
      const corner = vec3AddScaled(vec3AddScaled(c, a1, -COIN_RADIUS), down, -COIN_RADIUS);
      return [corner, vec3AddScaled(corner, a1, COIN_RADIUS * 2), vec3AddScaled(corner, down, COIN_RADIUS * 2)];
    };
    for (let i = 0; i < RIM_SLICES; i++) {
      const offset = towardViewer * COIN_THICKNESS * (i / RIM_SLICES - 0.5);
      this.affine(...disc(offset), 2, 2);
      ctx.fillStyle = palette.coinEmboss;
      ctx.beginPath();
      ctx.arc(1, 1, 1, 0, Math.PI * 2);
      ctx.fill();
    }
    const image = this.art.coin[towardViewer > 0 ? 'heads' : 'tails'];
    this.affine(...disc(towardViewer * COIN_THICKNESS / 2), image.width, image.height);
    ctx.drawImage(image, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.arc(image.width / 2, image.height / 2, image.width / 2, 0, Math.PI * 2);
    ctx.clip();
    this.shade(towardViewer > 0 ? n : vec3Negate(n), image.width, image.height);
    ctx.restore();
  }

  /** Darkens a face turned away from the light; the transform must already map the face to `w × h`. */
  private shade(normal: Vec3, w: number, h: number): void {
    const light = AMBIENT + (1 - AMBIENT) * Math.max(0, vec3Dot(normal, TOWARD_LIGHT));
    this.ctx.globalAlpha = 1 - light;
    this.ctx.fillStyle = comparePalette.shade;
    this.ctx.fillRect(0, 0, w, h);
    this.ctx.globalAlpha = 1;
  }
}

function dieCorners(die: Pose3D): Vec3[] {
  const half = DIE_EDGE / 2;
  const corners: Vec3[] = [];
  for (const x of [-half, half]) {
    for (const y of [-half, half]) {
      for (const z of [-half, half])
        corners.push(vec3Add(die.position, quatRotate(die.rotation, { x, y, z })));
    }
  }
  return corners;
}

function coinRim(coin: Pose3D): Vec3[] {
  const points: Vec3[] = [];
  for (const y of [-COIN_THICKNESS / 2, COIN_THICKNESS / 2]) {
    for (let i = 0; i < COIN_RIM_POINTS; i++) {
      const a = i / COIN_RIM_POINTS * Math.PI * 2;
      points.push(vec3Add(coin.position, quatRotate(coin.rotation, { x: Math.cos(a) * COIN_RADIUS, y, z: Math.sin(a) * COIN_RADIUS })));
    }
  }
  return points;
}

/** Andrew's monotone chain: the outline of a point cloud, in order. */
function convexHull(points: { x: number; y: number }[]): { x: number; y: number }[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: { x: number; y: number }[]): { x: number; y: number }[] => {
    const out: { x: number; y: number }[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out.at(-2)!, out.at(-1)!, p) <= 0)
        out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}
