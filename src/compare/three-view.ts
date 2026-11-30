import type { BufferGeometry } from 'three';

import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Quaternion,
  RedFormat,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';

import type { Pose3D } from '@/compare/pose3d';
import type { Layout, PanelView, PieceArt, Poses3D } from '@/compare/scene';

import { COIN_RADIUS, COIN_THICKNESS, DIE_EDGE } from '@/compare/pose3d';
import { CAMERA_DISTANCE, comparePalette, drawTable, fitCanvas, TOWARD_LIGHT, towardCamera } from '@/compare/scene';
import { palette } from '@/table/palette';

/** Die faces in BoxGeometry's face order: +X, -X, +Y, -Y, +Z, -Z (see DIE_FACE_NORMALS). */
const BOX_FACES = [3, 4, 1, 6, 2, 5];
/**
 * Brightness steps of the toon shading, from the side facing away from the
 * light to the side facing it. Faces turned away get the ambient light only,
 * the same contrast as look B.
 */
const TOON_STEPS = [0, 0, 150, 255];
const AMBIENT_INTENSITY = 1.9;
const SUN_INTENSITY = 1.4;
const SHADOW_OPACITY = 0.38;
/** Keeps the felt markings sharp when the table is seen at a low angle. */
const ANISOTROPY = 8;

function texture(canvas: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = ANISOTROPY;
  return t;
}

/** The six die faces side by side, three per row, so every die draws from one texture. */
function dieAtlas(art: PieceArt): HTMLCanvasElement {
  const size = art.dieFaces[0]!.width;
  const canvas = document.createElement('canvas');
  canvas.width = size * 3;
  canvas.height = size * 2;
  const ctx = canvas.getContext('2d')!;
  art.dieFaces.forEach((face, i) => ctx.drawImage(face, (i % 3) * size, Math.floor(i / 3) * size));
  return canvas;
}

/**
 * Rim color, heads and tails side by side. A cap draws every texel, so the
 * art's see-through edge is filled with the rim color instead of turning black.
 */
function coinAtlas(art: PieceArt): HTMLCanvasElement {
  const size = art.coin.heads.width;
  const canvas = document.createElement('canvas');
  canvas.width = size * 3;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = palette.coinEmboss;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(art.coin.heads, size, 0);
  ctx.drawImage(art.coin.tails, size * 2, 0);
  return canvas;
}

/** Points each box face's UVs at its die face in {@link dieAtlas}. */
function dieGeometry(): BufferGeometry {
  const geometry = new BoxGeometry(DIE_EDGE, DIE_EDGE, DIE_EDGE);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const slot = BOX_FACES[Math.floor(i / 4)]! - 1;
    const col = slot % 3;
    const row = Math.floor(slot / 3);
    // Canvas rows run down, texture v runs up.
    uv.setXY(i, (col + uv.getX(i)) / 3, (1 - row + uv.getY(i)) / 2);
  }
  geometry.clearGroups();
  return geometry;
}

/** Points the rim at the plain slot of {@link coinAtlas} and each cap at its face, crown towards the back. */
function coinGeometry(): BufferGeometry {
  const geometry = new CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_THICKNESS, 48);
  const uv = geometry.getAttribute('uv');
  const index = geometry.getIndex()!;
  // CylinderGeometry's groups are the side, the top cap (+Y, heads), then the bottom cap.
  geometry.groups.forEach((group, slot) => {
    const vertices = new Set<number>();
    for (let i = group.start; i < group.start + group.count; i++)
      vertices.add(index.getX(i));
    for (const v of vertices) {
      if (slot === 0) {
        uv.setXY(v, 0.5 / 3, 0.5);
        continue;
      }
      // A quarter turn: the cap's own UVs put the crown on its side.
      uv.setXY(v, (slot + uv.getY(v)) / 3, 1 - uv.getX(v));
    }
  });
  geometry.clearGroups();
  return geometry;
}

/**
 * The pieces and lights of look C, shared by every camera showing the same
 * table. All dice are one instanced mesh and all coins another, so the GPU
 * draws each kind in a single call, however many there are.
 */
export class ThreeTable {
  readonly scene = new Scene();
  private readonly coins: InstancedMesh;
  private readonly dice: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly unit = new Vector3(1, 1, 1);

  constructor(art: PieceArt, layout: Layout) {
    const gradientMap = new DataTexture(new Uint8Array(TOON_STEPS), TOON_STEPS.length, 1, RedFormat);
    gradientMap.minFilter = NearestFilter;
    gradientMap.magFilter = NearestFilter;
    gradientMap.needsUpdate = true;

    const { table } = layout;
    const felt = new Mesh(new PlaneGeometry(table.w, table.h), new MeshBasicMaterial({ map: texture(drawTable(layout)) }));
    felt.rotation.x = -Math.PI / 2;
    felt.position.set(table.x + table.w / 2, 0, table.y + table.h / 2);
    const shadows = new Mesh(new PlaneGeometry(table.w, table.h), new ShadowMaterial({ opacity: SHADOW_OPACITY }));
    shadows.rotation.x = -Math.PI / 2;
    shadows.position.set(felt.position.x, 0.2, felt.position.z);
    shadows.receiveShadow = true;

    this.dice = new InstancedMesh(dieGeometry(), new MeshToonMaterial({ gradientMap, map: texture(dieAtlas(art)) }), layout.diceStarts.length);
    this.coins = new InstancedMesh(coinGeometry(), new MeshToonMaterial({ gradientMap, map: texture(coinAtlas(art)) }), layout.coinHomes.length);
    for (const mesh of [this.dice, this.coins]) {
      mesh.castShadow = true;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      // The bounding sphere is the base shape's at the origin, so culling would hide pieces that are on screen.
      mesh.frustumCulled = false;
    }

    const target = layout.cameraTarget;
    const sun = new DirectionalLight(new Color(comparePalette.light), SUN_INTENSITY);
    sun.position.set(target.x + TOWARD_LIGHT.x * CAMERA_DISTANCE, target.y + TOWARD_LIGHT.y * CAMERA_DISTANCE, target.z + TOWARD_LIGHT.z * CAMERA_DISTANCE);
    sun.target.position.set(target.x, target.y, target.z);
    sun.castShadow = true;
    const reach = Math.max(table.w, table.h) * 0.6;
    Object.assign(sun.shadow.camera, { bottom: -reach, far: CAMERA_DISTANCE * 2, left: -reach, near: 1, right: reach, top: reach });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;

    this.scene.add(felt, shadows, this.dice, this.coins, sun, sun.target, new AmbientLight(new Color(comparePalette.light), AMBIENT_INTENSITY));
  }

  pose(poses: Poses3D): void {
    this.place(this.coins, poses.coins);
    this.place(this.dice, poses.dice);
  }

  private place(mesh: InstancedMesh, poses: Pose3D[]): void {
    poses.forEach((pose, i) => {
      this.position.set(pose.position.x, pose.position.y, pose.position.z);
      this.rotation.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
      mesh.setMatrixAt(i, this.matrix.compose(this.position, this.rotation, this.unit));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Look C: three.js with a fixed angled orthographic camera and toon lighting. */
export class ThreeView implements PanelView {
  readonly canvas: HTMLCanvasElement;
  private readonly camera: OrthographicCamera;
  private readonly observer: ResizeObserver;
  private readonly renderer: WebGLRenderer;
  private readonly table: ThreeTable;

  constructor(canvas: HTMLCanvasElement, table: ThreeTable, layout: Layout, elevationDeg: number) {
    this.canvas = canvas;
    this.table = table;
    const { view } = layout;
    this.camera = new OrthographicCamera(-view.w / 2, view.w / 2, view.h / 2, -view.h / 2, 1, CAMERA_DISTANCE * 3);
    this.renderer = new WebGLRenderer({ antialias: true, canvas });
    this.renderer.setClearColor(new Color(palette.woodDark));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const dir = towardCamera(elevationDeg);
    const target = layout.cameraTarget;
    this.camera.position.set(target.x + dir.x * CAMERA_DISTANCE, target.y + dir.y * CAMERA_DISTANCE, target.z + dir.z * CAMERA_DISTANCE);
    this.camera.lookAt(target.x, target.y, target.z);
    this.observer = fitCanvas(canvas, (w, h, dpr) => {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
    });
  }

  dispose(): void {
    this.observer.disconnect();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  draw(_state: unknown, poses: Poses3D): void {
    this.table.pose(poses);
    this.renderer.render(this.table.scene, this.camera);
  }
}
