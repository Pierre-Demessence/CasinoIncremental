import type { SpotLight } from 'three';

import { AssetLoader } from '@pierre/ecs/modules/asset-loader';
import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { Color, PCFShadowMap, WebGLRenderer } from 'three';

import type { CoinFlip } from '@/anim/coin-flip';
import type { DiceRoll, Point } from '@/anim/dice-roll';
import type { Pose3D } from '@/anim/pose3d';
import type { Framing } from '@/table/camera';
import type { Spot, TableId } from '@/table/floor';
import type { QualityLevel } from '@/table/quality';

import { COIN_LAND_AT, planCoinFlip } from '@/anim/coin-flip';
import { DIE_CONTACTS, planDiceRoll } from '@/anim/dice-roll';
import { coinPose3D, diePose3D } from '@/anim/pose3d';
import { loadAssets } from '@/table/assets';
import { createCamera, frameCamera } from '@/table/camera';
import { allSpots, framingOfCentres, spotCentre, spotOf, tableCentre, tableFelt, tableFraming } from '@/table/floor';
import { coinSlot, MAX_COINS } from '@/table/layout';
import { palette } from '@/table/palette';
import { Pieces } from '@/table/pieces';
import { lampShadowsAt, MAX_QUALITY, pixelRatioFor } from '@/table/quality';
import { createTable } from '@/table/room';
import { createLamp, createScene, setLampCastsShadow } from '@/table/scene';

/*
 * Dev-only speed bench (bench.html, not part of the build). It renders the real
 * scene with every piece moving, times frames with a pixel read after each so the
 * GPU work counts (a synchronous frame time, a little above the game's pipelined
 * one), and prints the GPU's name and the frame times of the table
 * view and the floor view. Params: quality (0-3), w and h (the canvas in CSS
 * pixels, so the drawing buffer at level 0 and dpr 1), dpr, tables (lit spots,
 * 2 to 35; the first two are the game's own tables).
 */

const WARMUP_FRAMES = 30;
const MEASURED_FRAMES = 200;
const FRAME_MS = 1000 / 60;
const COINS_PER_TABLE = MAX_COINS;
const DICE_PER_TABLE = 6;
/** Where each of a dice table's dice starts, from its centre. */
const DIE_HOMES: readonly Point[] = [-260, 0, 260].flatMap(x => [-110, 110].map(y => ({ x, y })));

interface Params {
  dpr: number;
  h: number;
  quality: QualityLevel;
  tables: number;
  w: number;
}

function readParams(): Params {
  const query = new URLSearchParams(location.search);
  const number = (name: string, fallback: number, min: number, max: number): number => {
    const value = Number(query.get(name) ?? fallback);
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  };
  return {
    dpr: number('dpr', 1, 0.5, 4),
    h: Math.round(number('h', 1080, 100, 8192)),
    quality: Math.round(number('quality', 0, 0, MAX_QUALITY)) as QualityLevel,
    tables: Math.round(number('tables', 2, 2, allSpots().length)),
    w: Math.round(number('w', 1920, 100, 8192)),
  };
}

interface Animated {
  durationMs: number;
  pose: (elapsedMs: number) => Pose3D;
}

function coinsAround(centre: Point, rand: () => number): Animated[] {
  const origin = tableCentre('coin');
  return Array.from({ length: COINS_PER_TABLE }, (_, i) => {
    const slot = coinSlot(i);
    const home = { x: centre.x + slot.x - origin.x, y: centre.y + slot.y - origin.y };
    const flip: CoinFlip = planCoinFlip('heads', 'tails', rand);
    // Only the airborne part of the flip, so the coin never rests.
    return { durationMs: flip.durationMs * COIN_LAND_AT, pose: t => coinPose3D(flip, t, home) };
  });
}

function diceAround(centre: Point, felt: { h: number; w: number; x: number; y: number }, rand: () => number): Animated[] {
  return DIE_HOMES.slice(0, DICE_PER_TABLE).map((offset) => {
    const from = { x: centre.x + offset.x, y: centre.y + offset.y };
    const roll: DiceRoll = planDiceRoll({ angle: 0, bounds: felt, face: 1, from, occupied: [], outcome: 6, rand });
    return { durationMs: roll.durationMs * DIE_CONTACTS.at(-1)!, pose: t => diePose3D(roll, t) };
  });
}

/** The lit spots: the game's two tables first, then the other spots in grid order, alternating coin and dice tables. */
function litSpots(count: number): { id: TableId; spot: Spot }[] {
  const real: { id: TableId; spot: Spot }[] = [
    { id: 'coin', spot: spotOf('coin') },
    { id: 'dice', spot: spotOf('dice') },
  ];
  const taken = (s: Spot): boolean => real.some(r => r.spot.col === s.col && r.spot.row === s.row);
  const extra = allSpots().filter(s => !taken(s)).slice(0, count - 2).map((spot, i): { id: TableId; spot: Spot } => ({ id: i % 2 === 0 ? 'coin' : 'dice', spot }));
  return [...real, ...extra];
}

function statsOf(times: number[]): { mean: number; median: number; p95: number } {
  const sorted = [...times].sort((a, b) => a - b);
  const at = (q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  const round = (n: number): number => Math.round(n * 1000) / 1000;
  return { mean: round(times.reduce((a, b) => a + b, 0) / times.length), median: round(at(0.5)), p95: round(at(0.95)) };
}

async function run(): Promise<void> {
  const params = readParams();
  const canvas = document.querySelector<HTMLCanvasElement>('#bench')!;
  const audio = new AudioContext();
  const assets = await loadAssets(new AssetLoader(), audio);
  const rand = makeSeededRng(7);

  const renderer = new WebGLRenderer({ antialias: true, canvas });
  // A shader that fails to build (too many shadow maps for the GPU's texture units) draws nothing, so its timings mean nothing.
  let shaderErrors = 0;
  renderer.debug.onShaderError = () => {
    shaderErrors += 1;
  };
  renderer.setClearColor(new Color(palette.background));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setPixelRatio(pixelRatioFor(params.quality, params.dpr));
  renderer.setSize(params.w, params.h, false);
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : 'unknown';

  const world = createScene(assets);
  const lit = litSpots(params.tables);

  // The game's own two tables use the scene's pieces; every other lit spot gets a table, a lamp and pieces here.
  const extras = lit.slice(2);
  const lamps: SpotLight[] = [];
  const extraPieces = extras.length > 0
    ? new Pieces(assets, extras.filter(e => e.id === 'coin').length * COINS_PER_TABLE, extras.filter(e => e.id === 'dice').length * DICE_PER_TABLE)
    : null;
  for (const { id, spot } of extras) {
    const centre = spotCentre(spot);
    const group = createTable(id);
    group.position.set(centre.x, 0, centre.y);
    const lamp = createLamp(centre);
    lamps.push(lamp);
    world.scene.add(group, lamp, lamp.target);
  }
  if (extraPieces)
    world.scene.add(extraPieces.coins, extraPieces.dice);

  const realCoins = coinsAround(tableCentre('coin'), rand);
  const realDice = diceAround(tableCentre('dice'), tableFelt('dice'), rand);
  const extraCoins: Animated[] = [];
  const extraDice: Animated[] = [];
  for (const { id, spot } of extras) {
    const centre = spotCentre(spot);
    if (id === 'coin') {
      extraCoins.push(...coinsAround(centre, rand));
    }
    else {
      const own = tableFelt('dice');
      extraDice.push(...diceAround(centre, { ...own, x: centre.x - own.w / 2, y: centre.y - own.h / 2 }, rand));
    }
  }

  const lampShadows = lampShadowsAt(params.quality);
  world.setLampShadows(lampShadows);
  for (const lamp of lamps)
    setLampCastsShadow(lamp, lampShadows);

  const camera = createCamera();
  world.warmUp(renderer, camera);

  const views: Record<'floor' | 'table', Framing> = {
    floor: framingOfCentres(lit.map(l => spotCentre(l.spot))),
    table: tableFraming('coin'),
  };
  const pixel = new Uint8Array(4);
  const poses = (animated: Animated[], timeMs: number): Pose3D[] =>
    animated.map((a, i) => a.pose((timeMs + i * 37) % a.durationMs));

  const frame = (framing: Framing, index: number): number => {
    const start = performance.now();
    const timeMs = index * FRAME_MS;
    world.pieces.setCoins(poses(realCoins, timeMs));
    world.pieces.setDice(poses(realDice, timeMs));
    extraPieces?.setCoins(poses(extraCoins, timeMs));
    extraPieces?.setDice(poses(extraDice, timeMs));
    frameCamera(camera, framing, params.w, params.h);
    world.apply({ framing, lamps: { coin: 1, dice: 1 }, outlines: true });
    renderer.render(world.scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return performance.now() - start;
  };
  const nextFrame = async (): Promise<void> => new Promise(resolve => requestAnimationFrame(() => resolve()));

  const stats = {} as Record<'floor' | 'table', ReturnType<typeof statsOf>>;
  for (const name of ['table', 'floor'] as const) {
    for (let i = 0; i < WARMUP_FRAMES; i++) {
      await nextFrame();
      frame(views[name], i);
    }
    const times: number[] = [];
    for (let i = 0; i < MEASURED_FRAMES; i++) {
      await nextFrame();
      times.push(frame(views[name], WARMUP_FRAMES + i));
    }
    stats[name] = statsOf(times);
  }

  const result = {
    buffer: { h: canvas.height, w: canvas.width },
    dpr: params.dpr,
    floor: stats.floor,
    gpu,
    programs: renderer.info.programs?.length ?? 0,
    quality: params.quality,
    shaderErrors,
    size: { h: params.h, w: params.w },
    table: stats.table,
    tables: params.tables,
    textureUnits: Number(gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)),
  };
  (window as unknown as { __benchResult: unknown }).__benchResult = result;
  document.querySelector('#summary')!.textContent = [
    `GPU: ${gpu} (${result.textureUnits} texture units)`,
    ...shaderErrors > 0 ? [`INVALID: ${shaderErrors} shaders failed to build, so the times below mean nothing`] : [],
    `quality ${params.quality}, ${params.tables} tables, ${params.w} x ${params.h} at dpr ${params.dpr} (buffer ${canvas.width} x ${canvas.height})`,
    `table view: mean ${stats.table.mean} ms, median ${stats.table.median} ms, p95 ${stats.table.p95} ms`,
    `floor view: mean ${stats.floor.mean} ms, median ${stats.floor.median} ms, p95 ${stats.floor.p95} ms`,
  ].join('\n');
  document.querySelector('#json')!.textContent = JSON.stringify(result);
}

run().catch((error: unknown) => {
  console.error(error);
  const message = error instanceof Error ? error.message : String(error);
  document.querySelector('#summary')!.textContent = `Failed: ${message}`;
  (window as unknown as { __benchResult: unknown }).__benchResult = { error: message };
});
