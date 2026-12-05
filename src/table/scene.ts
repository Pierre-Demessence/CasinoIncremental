import type { Camera, Group, MeshBasicMaterial, MeshToonMaterial, WebGLRenderer } from 'three';

import {
  AmbientLight,
  Color,
  DirectionalLight,
  Scene,
  SpotLight,
} from 'three';

import type { Point } from '@/anim/dice-roll';
import type { GameAssets } from '@/table/assets';
import type { Framing } from '@/table/camera';
import type { TableId } from '@/table/floor';

import { UPGRADES } from '@/game/economy';
import { CAMERA_DISTANCE, ELEVATION_DEG, TOWARD_LIGHT } from '@/table/camera';
import { spotOf, TABLE_IDS, tableCentre } from '@/table/floor';
import { MAX_COINS } from '@/table/layout';
import { palette } from '@/table/palette';
import { Pieces } from '@/table/pieces';
import { createFloor, createTable, SpotOutlines } from '@/table/room';

const AMBIENT_INTENSITY = 0.07;
const SUN_INTENSITY = 0.15;
const LAMP_INTENSITY = 5.5;
/** How dark a shadow gets (1 is full): the sun's and a lamp's overlap, and two full shadows turn the felt black. */
const SHADOW_INTENSITY = 0.5;
/** How high a lamp hangs above its table's centre. */
const LAMP_HEIGHT = 1500;
const LAMP_SHADOW_NEAR = 300;
const LAMP_SHADOW_FAR = 2500;
/** The most dice the economy allows: the first one plus every extra die. */
const MAX_DICE = 1 + UPGRADES.find(u => u.id === 'extraDie')!.maxLevel;

/** What the room shows: the camera's framing, how lit each table's lamp is (0 to 1; a table shows only while above 0) and whether the empty spots are outlined. */
export interface Look {
  framing: Framing;
  lamps: Record<TableId, number>;
  outlines: boolean;
}

/** The room, its tables, their lamps and the pieces. */
export interface TableScene {
  pieces: Pieces;
  scene: Scene;
  /** Applies a look: table visibility, lamp levels, outlines and the sun's shadow box. */
  apply: (look: Look) => void;
  /**
   * Compiles every material's shader, hidden meshes included, and uploads the piece and outline
   * textures, so no purchase stalls a frame. The shadow pass's shader is built by the coin table's
   * first frame, which the dice reuse.
   */
  warmUp: (renderer: WebGLRenderer, camera: Camera) => void;
  /** Whether each lamp casts its own shadow; the sun's shadow stays. Changing it recompiles shaders once. */
  setLampShadows: (on: boolean) => void;
}

/** A table's lamp, hanging above its centre, at full intensity and casting its own shadow. */
export function createLamp(centre: Point): SpotLight {
  const lamp = new SpotLight(new Color(palette.lamp), LAMP_INTENSITY, 0, 0.44, 0.7, 0);
  lamp.position.set(centre.x, LAMP_HEIGHT, centre.y);
  lamp.target.position.set(centre.x, 0, centre.y);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.bias = -0.0005;
  lamp.shadow.intensity = SHADOW_INTENSITY;
  lamp.shadow.camera.near = LAMP_SHADOW_NEAR;
  lamp.shadow.camera.far = LAMP_SHADOW_FAR;
  return lamp;
}

/** Whether a lamp casts its own shadow; turning it off frees the 2048² shadow map, which three.js creates again if shadows come back. */
export function setLampCastsShadow(lamp: SpotLight, on: boolean): void {
  lamp.castShadow = on;
  if (!on)
    lamp.shadow.dispose();
}

export function createScene(assets: GameAssets): TableScene {
  const pieces = new Pieces(assets, MAX_COINS, MAX_DICE);
  const light = new Color(palette.light);

  const sun = new DirectionalLight(light, SUN_INTENSITY);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.intensity = SHADOW_INTENSITY;

  const scene = new Scene();
  scene.add(createFloor(), sun, sun.target, new AmbientLight(new Color(palette.ambient), AMBIENT_INTENSITY));

  // Every table and lamp exists from the start, a lamp at intensity 0 until its table is shown: three.js
  // compiles a shader per count of lights and of shadow-casting lights, so adding one later would stall.
  const tables = {} as Record<TableId, { group: Group; lamp: SpotLight }>;
  for (const id of TABLE_IDS) {
    const centre = tableCentre(id);
    const group = createTable(id);
    group.position.set(centre.x, 0, centre.y);
    const lamp = createLamp(centre);
    tables[id] = { group, lamp };
    scene.add(group, lamp, lamp.target);
  }
  const outlines = new SpotOutlines();
  scene.add(outlines.mesh, pieces.dice, pieces.coins);

  let sunReach = 0;
  const apply = (look: Look): void => {
    const lit: TableId[] = [];
    for (const id of TABLE_IDS) {
      const level = look.lamps[id];
      tables[id].group.visible = level > 0;
      tables[id].lamp.intensity = LAMP_INTENSITY * level;
      if (level > 0)
        lit.push(id);
    }
    pieces.dice.visible = look.lamps.dice > 0;
    pieces.coins.visible = look.lamps.coin > 0;
    outlines.show(lit.map(spotOf), look.outlines);

    // The sun's shadow box follows the framing: the visible floor, with a margin.
    const { box, centre } = look.framing;
    sun.position.set(
      centre.x + TOWARD_LIGHT.x * CAMERA_DISTANCE,
      centre.y + TOWARD_LIGHT.y * CAMERA_DISTANCE,
      centre.z + TOWARD_LIGHT.z * CAMERA_DISTANCE,
    );
    sun.target.position.set(centre.x, centre.y, centre.z);
    const reach = Math.max(box.w, box.h / Math.sin(ELEVATION_DEG * Math.PI / 180)) * 0.6;
    if (reach !== sunReach) {
      sunReach = reach;
      Object.assign(sun.shadow.camera, { bottom: -reach, far: CAMERA_DISTANCE * 2, left: -reach, near: 1, right: reach, top: reach });
      sun.shadow.camera.updateProjectionMatrix();
    }
  };

  const warmUp = (renderer: WebGLRenderer, camera: Camera): void => {
    renderer.compile(scene, camera);
    for (const mesh of [pieces.dice, pieces.coins, outlines.mesh]) {
      const { map } = mesh.material as MeshBasicMaterial | MeshToonMaterial;
      if (map)
        renderer.initTexture(map);
    }
  };

  const setLampShadows = (on: boolean): void => {
    for (const id of TABLE_IDS) {
      setLampCastsShadow(tables[id].lamp, on);
    }
  };

  return { apply, pieces, scene, setLampShadows, warmUp };
}
