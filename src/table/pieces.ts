import type { BufferGeometry } from 'three';

import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DataTexture,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshToonMaterial,
  NearestFilter,
  Quaternion,
  RedFormat,
  SRGBColorSpace,
  Vector3,
} from 'three';

import type { Pose3D } from '@/anim/pose3d';
import type { GameAssets } from '@/table/assets';

import { COIN_RADIUS, COIN_THICKNESS, DIE_EDGE } from '@/anim/pose3d';
import { COIN_ATLAS, DICE_ATLAS, dieFrame } from '@/table/assets';
import { palette } from '@/table/palette';

/** Die faces in BoxGeometry's face order: +X, -X, +Y, -Y, +Z, -Z (see DIE_FACE_NORMALS). */
const BOX_FACES = [3, 4, 1, 6, 2, 5];
/**
 * Brightness steps of the toon shading, from the side facing away from the
 * light to the side facing it. Faces turned away get the ambient light only.
 */
const TOON_STEPS = [0, 0, 150, 255];
/** Texels per world unit of the cut art, so 3D faces stay sharp on high-density screens. */
const ART_SCALE = 2;
/** Keeps faces and markings sharp when seen at a low angle. */
const ANISOTROPY = 8;

/** Square images cut once from the game's own atlases. */
interface PieceArt {
  coin: Record<'heads' | 'tails', HTMLCanvasElement>;
  /** Die faces 1–6 made opaque: the Kenney art has round, see-through corners that would leave holes in a cube. */
  dieFaces: HTMLCanvasElement[];
}

function buildPieceArt(assets: GameAssets): PieceArt {
  const cut = (atlas: string, frame: string, size: number, fill: boolean): HTMLCanvasElement => {
    const f = assets.atlases.getFrame(atlas, frame)!;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(f.image, f.sx, f.sy, f.sw, f.sh, 0, 0, size, size);
    if (fill) {
      // The die's border color, read from the middle of its left edge, fills the corners.
      const [r, g, b] = ctx.getImageData(Math.round(size * 0.02), size / 2, 1, 1).data;
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(0, 0, size, size);
    }
    return canvas;
  };
  return {
    coin: {
      heads: cut(COIN_ATLAS, 'heads', 64 * ART_SCALE, false),
      tails: cut(COIN_ATLAS, 'tails', 64 * ART_SCALE, false),
    },
    dieFaces: [1, 2, 3, 4, 5, 6].map(face => cut(DICE_ATLAS, dieFrame(face), 68 * ART_SCALE, true)),
  };
}

export function texture(canvas: HTMLCanvasElement): CanvasTexture {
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

/** Points each box face's UVs at its die face in the die atlas. */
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

/** Points the rim at the plain slot of the coin atlas and each cap at its face, crown towards the back. */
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
 * All dice are one instanced mesh and all coins another, so the GPU draws each
 * kind in a single call, however many there are. Each mesh has room for the
 * most pieces the economy allows and draws only the ones set.
 */
export class Pieces {
  readonly coins: InstancedMesh;
  readonly dice: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly unit = new Vector3(1, 1, 1);

  constructor(assets: GameAssets, maxCoins: number, maxDice: number) {
    const art = buildPieceArt(assets);
    const gradientMap = new DataTexture(new Uint8Array(TOON_STEPS), TOON_STEPS.length, 1, RedFormat);
    gradientMap.minFilter = NearestFilter;
    gradientMap.magFilter = NearestFilter;
    gradientMap.needsUpdate = true;
    this.dice = new InstancedMesh(dieGeometry(), new MeshToonMaterial({ gradientMap, map: texture(dieAtlas(art)) }), maxDice);
    this.coins = new InstancedMesh(coinGeometry(), new MeshToonMaterial({ gradientMap, map: texture(coinAtlas(art)) }), maxCoins);
    for (const mesh of [this.dice, this.coins]) {
      mesh.castShadow = true;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      // The bounding sphere is the base shape's at the origin, so culling would hide pieces that are on screen.
      mesh.frustumCulled = false;
    }
  }

  setCoins(poses: readonly Pose3D[]): void {
    this.place(this.coins, poses);
  }

  setDice(poses: readonly Pose3D[]): void {
    this.place(this.dice, poses);
  }

  private place(mesh: InstancedMesh, poses: readonly Pose3D[]): void {
    mesh.count = poses.length;
    poses.forEach((pose, i) => {
      this.position.set(pose.position.x, pose.position.y, pose.position.z);
      this.rotation.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
      mesh.setMatrixAt(i, this.matrix.compose(this.position, this.rotation, this.unit));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}
