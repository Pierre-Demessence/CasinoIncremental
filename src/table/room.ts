import type { Material } from 'three';

import {
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Path,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
} from 'three';

import type { Spot, TableId } from '@/table/floor';

import {
  allSpots,
  BODY_INSET,
  BODY_TOP,
  FELT_BOTTOM,
  FELT_INSET,
  FLOOR_Y,
  RAIL_BEVEL,
  RAIL_BOTTOM,
  RAIL_TOP,
  RAIL_WIDTH,
  spotCentre,
  TABLE_D,
  TABLE_W,
} from '@/table/floor';
import { palette } from '@/table/palette';
import { texture } from '@/table/pieces';

const FELT_COLOR: Record<TableId, string> = { coin: palette.feltCoin, dice: palette.feltDice };

/** A plank texture tile of this many floor units repeats across the floor. */
const PLANK_TILE = 600;
const PLANK_PX = 512;
const PLANK_ROW = 64;
/** The floor plane is far wider than any view. */
const FLOOR_SIZE = 30000;

const SPOT_PLANE = { h: TABLE_D, w: TABLE_W } as const;
const SPOT_RECT = { h: 640, r: 140, w: 1180 } as const;

/** A rounded rectangle centred on the origin. */
function roundedRect<T extends Path>(w: number, h: number, r: number, path: T): T {
  const x = -w / 2;
  const y = -h / 2;
  const radius = Math.min(r, w / 2, h / 2);
  path.moveTo(x + radius, y);
  path.lineTo(x + w - radius, y);
  path.quadraticCurveTo(x + w, y, x + w, y + radius);
  path.lineTo(x + w, y + h - radius);
  path.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  path.lineTo(x + radius, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - radius);
  path.lineTo(x, y + radius);
  path.quadraticCurveTo(x, y, x + radius, y);
  return path;
}

/** The table's outline, inset by `inset` on every side; corners tighten as the outline shrinks. */
function outline<T extends Path>(inset: number, path: T): T {
  return roundedRect(TABLE_W - inset * 2, TABLE_D - inset * 2, Math.max(20, 150 - inset), path);
}

/** Extrudes a flat shape between two heights; the shape's +Y ends up pointing away from the player (towards -Z). */
function slab(shape: Shape, bottom: number, top: number, bevel = 0): ExtrudeGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    bevelEnabled: bevel > 0,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 12,
    depth: top - bottom - bevel * 2,
  });
  geometry.translate(0, 0, bottom + bevel);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

function shaped(inset: number): Shape {
  return outline(inset, new Shape());
}

/** The rail: the table's outline with the felt's opening cut out; the bevel grows the solid by its size on both edges. */
function railShape(): Shape {
  const shape = shaped(RAIL_BEVEL);
  shape.holes.push(outline(RAIL_WIDTH - RAIL_BEVEL, new Path()));
  return shape;
}

const materials = {
  body: new MeshLambertMaterial({ color: palette.body }),
  feltCoin: new MeshLambertMaterial({ color: FELT_COLOR.coin }),
  feltDice: new MeshLambertMaterial({ color: FELT_COLOR.dice }),
  rail: new MeshLambertMaterial({ color: palette.rail }),
} satisfies Record<string, Material>;

/**
 * A table at the origin: body, felt and rail. Place its group at the table's centre.
 * Only the felt receives shadows (the pieces'); the table casts none, since a lamp straight
 * above would throw a black halo of the rail onto the floor around it.
 */
export function createTable(id: TableId): Group {
  const body = new Mesh(slab(shaped(BODY_INSET), FLOOR_Y, BODY_TOP), materials.body);
  const felt = new Mesh(slab(shaped(FELT_INSET), FELT_BOTTOM, 0), id === 'coin' ? materials.feltCoin : materials.feltDice);
  const rail = new Mesh(slab(railShape(), RAIL_BOTTOM, RAIL_TOP[id], RAIL_BEVEL), materials.rail);
  felt.receiveShadow = true;
  const group = new Group();
  group.add(body, felt, rail);
  return group;
}

/** Eight plank rows of alternating shade, with a joint in each row that steps along from row to row. */
function drawPlanks(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PLANK_PX;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = palette.floorBase;
  ctx.fillRect(0, 0, PLANK_PX, PLANK_PX);
  const rows = PLANK_PX / PLANK_ROW;
  for (let row = 0; row < rows; row++) {
    const y = row * PLANK_ROW;
    ctx.fillStyle = row % 2 === 0 ? palette.floorPlankLight : palette.floorPlankDark;
    ctx.fillRect(0, y, PLANK_PX, PLANK_ROW);
    ctx.fillStyle = palette.floorJoint;
    ctx.fillRect(0, y, PLANK_PX, 3);
    ctx.fillRect((row * 197) % PLANK_PX, y, 3, PLANK_ROW);
  }
  return canvas;
}

/** The floor: one plane, lit by the lamps, receiving the tables' shadows. */
export function createFloor(): Mesh {
  const map = texture(drawPlanks());
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(FLOOR_SIZE / PLANK_TILE, FLOOR_SIZE / PLANK_TILE);
  const floor = new Mesh(new PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE), new MeshLambertMaterial({ map }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  return floor;
}

function drawSpotOutline(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SPOT_PLANE.w;
  canvas.height = SPOT_PLANE.h;
  const ctx = canvas.getContext('2d')!;
  ctx.strokeStyle = palette.spotOutline;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect((SPOT_PLANE.w - SPOT_RECT.w) / 2, (SPOT_PLANE.h - SPOT_RECT.h) / 2, SPOT_RECT.w, SPOT_RECT.h, SPOT_RECT.r);
  ctx.stroke();
  return canvas;
}

/** The outlines of the spots without a table: one instanced mesh, the plane just above the floor. */
export class SpotOutlines {
  readonly mesh: InstancedMesh;
  private free: Spot[] = [];
  private readonly matrix = new Matrix4();
  private shownKey: string | null = null;

  constructor() {
    const material = new MeshBasicMaterial({ depthWrite: false, map: texture(drawSpotOutline()), transparent: true });
    const geometry = new PlaneGeometry(SPOT_PLANE.w, SPOT_PLANE.h);
    geometry.rotateX(-Math.PI / 2);
    this.mesh = new InstancedMesh(geometry, material, allSpots().length);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }

  /**
   * Outlines every spot except `taken`, or none when `visible` is false. The mesh itself stays
   * visible and only its count drops to 0: three.js compiles a shader when an object is first
   * drawn, even an empty one, so the reveal would stall if the mesh were hidden until then.
   * The matrices are rebuilt only when `taken` changes.
   */
  show(taken: readonly Spot[], visible: boolean): void {
    const key = taken.map(s => `${s.col},${s.row}`).join(';');
    if (key !== this.shownKey) {
      this.shownKey = key;
      this.free = allSpots().filter(s => !taken.some(t => t.col === s.col && t.row === s.row));
      this.free.forEach((spot, i) => {
        const c = spotCentre(spot);
        this.mesh.setMatrixAt(i, this.matrix.makeTranslation(c.x, FLOOR_Y + 1, c.y));
      });
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    this.mesh.count = visible ? this.free.length : 0;
  }
}
