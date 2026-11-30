import type { Material } from 'three';

import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  RedFormat,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';

import type { Pose3D } from '@/compare/pose3d';
import type { Cycle, PanelView, PieceArt } from '@/compare/scene';

import { COIN_RADIUS, COIN_THICKNESS, coinPose3D, DIE_EDGE, diePose3D } from '@/compare/pose3d';
import {
  CAMERA_DISTANCE,
  CAMERA_TARGET,
  COIN_HOME,
  comparePalette,
  fitCanvas,
  TABLE,
  TOWARD_LIGHT,
  towardCamera,
  VIEW_H,
  VIEW_W,
} from '@/compare/scene';
import { palette } from '@/table/palette';

/** Die faces in BoxGeometry's material order: +X, -X, +Y, -Y, +Z, -Z (see DIE_FACE_NORMALS). */
const BOX_FACES = [3, 4, 1, 6, 2, 5];
/** Brightness steps of the toon shading, from the side away from the light to the side facing it. */
const TOON_STEPS = [110, 190, 255];
const AMBIENT_INTENSITY = 1.9;
const SUN_INTENSITY = 1.4;
const SHADOW_OPACITY = 0.38;
/** Keeps the felt markings sharp when the table is seen at a low angle. */
const ANISOTROPY = 8;
const CAP_TURN = Math.PI / 2;

/**
 * The pieces and lights of look C, shared by the three cameras. One scene can
 * be drawn by several renderers; each uploads its own copy of the textures.
 */
export class ThreeTable {
  readonly scene = new Scene();
  private readonly coin: Mesh;
  private readonly die: Mesh;

  constructor(art: PieceArt) {
    const texture = (canvas: HTMLCanvasElement): CanvasTexture => {
      const t = new CanvasTexture(canvas);
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = ANISOTROPY;
      return t;
    };
    // A cap draws every texel, so the art's see-through edge would turn black; the rim color shows there instead.
    const opaqueCap = (image: HTMLCanvasElement): HTMLCanvasElement => {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = palette.coinEmboss;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0);
      return canvas;
    };
    // CylinderGeometry lays a cap's texture on its side; turn it so the crown faces the back of the table, as in B.
    const capTexture = (image: HTMLCanvasElement): CanvasTexture => {
      const t = texture(opaqueCap(image));
      t.center.set(0.5, 0.5);
      t.rotation = CAP_TURN;
      return t;
    };
    const gradientMap = new DataTexture(new Uint8Array(TOON_STEPS), TOON_STEPS.length, 1, RedFormat);
    gradientMap.minFilter = NearestFilter;
    gradientMap.magFilter = NearestFilter;
    gradientMap.needsUpdate = true;
    const toon = (options: { color: string } | { map: CanvasTexture }): Material =>
      new MeshToonMaterial('color' in options ? { color: new Color(options.color), gradientMap } : { gradientMap, map: options.map });

    const felt = new Mesh(new PlaneGeometry(TABLE.w, TABLE.h), new MeshBasicMaterial({ map: texture(art.table) }));
    felt.rotation.x = -Math.PI / 2;
    felt.position.set(TABLE.x + TABLE.w / 2, 0, TABLE.y + TABLE.h / 2);
    const shadows = new Mesh(new PlaneGeometry(TABLE.w, TABLE.h), new ShadowMaterial({ opacity: SHADOW_OPACITY }));
    shadows.rotation.x = -Math.PI / 2;
    shadows.position.set(felt.position.x, 0.2, felt.position.z);
    shadows.receiveShadow = true;

    this.die = new Mesh(new BoxGeometry(DIE_EDGE, DIE_EDGE, DIE_EDGE), BOX_FACES.map(face => toon({ map: texture(art.dieFaces[face - 1]!) })));
    this.die.castShadow = true;
    // CylinderGeometry's materials are side, top cap (+Y, heads), bottom cap.
    this.coin = new Mesh(new CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_THICKNESS, 48), [
      toon({ color: palette.coinEmboss }),
      toon({ map: capTexture(art.coin.heads) }),
      toon({ map: capTexture(art.coin.tails) }),
    ]);
    this.coin.castShadow = true;

    const sun = new DirectionalLight(new Color(comparePalette.light), SUN_INTENSITY);
    sun.position.set(
      CAMERA_TARGET.x + TOWARD_LIGHT.x * CAMERA_DISTANCE,
      CAMERA_TARGET.y + TOWARD_LIGHT.y * CAMERA_DISTANCE,
      CAMERA_TARGET.z + TOWARD_LIGHT.z * CAMERA_DISTANCE,
    );
    sun.target.position.set(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { bottom: -300, far: CAMERA_DISTANCE * 2, left: -300, near: 1, right: 300, top: 300 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;

    this.scene.add(felt, shadows, this.die, this.coin, sun, sun.target, new AmbientLight(new Color(comparePalette.light), AMBIENT_INTENSITY));
  }

  pose(cycle: Cycle, elapsedMs: number): void {
    place(this.coin, coinPose3D(cycle.flip, elapsedMs, COIN_HOME));
    place(this.die, diePose3D(cycle.roll, elapsedMs));
  }
}

function place(mesh: Mesh, pose: Pose3D): void {
  mesh.position.set(pose.position.x, pose.position.y, pose.position.z);
  mesh.quaternion.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
}

/** Look C: three.js with a fixed angled orthographic camera and toon lighting. */
export class ThreeView implements PanelView {
  private readonly camera = new OrthographicCamera(-VIEW_W / 2, VIEW_W / 2, VIEW_H / 2, -VIEW_H / 2, 1, CAMERA_DISTANCE * 3);
  private readonly renderer: WebGLRenderer;
  private readonly table: ThreeTable;

  constructor(canvas: HTMLCanvasElement, table: ThreeTable, elevationDeg: number) {
    this.table = table;
    this.renderer = new WebGLRenderer({ antialias: true, canvas });
    this.renderer.setClearColor(new Color(palette.woodDark));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const dir = towardCamera(elevationDeg);
    this.camera.position.set(
      CAMERA_TARGET.x + dir.x * CAMERA_DISTANCE,
      CAMERA_TARGET.y + dir.y * CAMERA_DISTANCE,
      CAMERA_TARGET.z + dir.z * CAMERA_DISTANCE,
    );
    this.camera.lookAt(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);
    fitCanvas(canvas, (w, h, dpr) => {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
    });
  }

  draw(cycle: Cycle, elapsedMs: number): void {
    this.table.pose(cycle, elapsedMs);
    this.renderer.render(this.table.scene, this.camera);
  }
}
