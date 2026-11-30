import { AssetLoader } from '@pierre/ecs/modules/asset-loader';
import { makeSeededRng } from '@pierre/ecs/modules/rng';

import type { Layout, PanelView, PieceArt } from '@/compare/scene';
import type { GameAssets } from '@/table/assets';

import { Canvas3DView } from '@/compare/canvas3d-view';
import { FlatView } from '@/compare/flat-view';
import { buildPieceArt, closeUpLayout, ELEVATIONS, fullTableLayout, poses3D, Simulation } from '@/compare/scene';
import { ThreeTable, ThreeView } from '@/compare/three-view';
import { loadAssets } from '@/table/assets';
import '@/style.css';

import './compare.css';

const SLOW_SPEED = 0.25;
/** A hidden tab pauses the frames; one huge step on return would skip a whole cycle. */
const MAX_STEP_MS = 100;
/** The full-table view uses the tilt chosen from the close-up comparison. */
const FULL_TABLE_TILT = 60;
/** Total pieces, half coins and half dice; the first entry is the game's own maximum. */
const PIECE_COUNTS = [
  { coins: 12, dice: 6, label: '12 + 6' },
  { coins: 100, dice: 100, label: '200' },
  { coins: 500, dice: 500, label: '1,000' },
  { coins: 2500, dice: 2500, label: '5,000' },
  { coins: 10_000, dice: 10_000, label: '20,000' },
];
const LOOKS = ['Today', 'B', 'C'] as const;
type Look = typeof LOOKS[number];

interface Settings {
  look: Look;
  mode: 'close-up' | 'full';
  pieces: number;
}

/** A row of buttons where exactly one is pressed. */
function choice<T>(parent: HTMLElement, options: readonly { label: string; value: T }[], current: T, onPick: (value: T) => void): void {
  const group = document.createElement('div');
  group.className = 'compare-choice';
  group.setAttribute('role', 'group');
  const buttons = options.map((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.label;
    button.setAttribute('aria-pressed', String(option.value === current));
    button.addEventListener('click', () => {
      for (const b of buttons)
        b.setAttribute('aria-pressed', String(b === button));
      onPick(option.value);
    });
    return button;
  });
  group.append(...buttons);
  parent.append(group);
}

function toggle(parent: HTMLElement, label: string, onChange: (on: boolean) => void): void {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(on));
    onChange(on);
  });
  parent.append(button);
}

function panel(grid: HTMLElement, layout: Layout, caption: string | null, className = ''): HTMLCanvasElement {
  const figure = document.createElement('figure');
  figure.className = `compare-panel ${className}`;
  const canvas = document.createElement('canvas');
  canvas.style.aspectRatio = `${layout.view.w} / ${layout.view.h}`;
  figure.append(canvas);
  if (caption !== null) {
    const label = document.createElement('figcaption');
    label.textContent = caption;
    figure.append(label);
  }
  grid.append(figure);
  return canvas;
}

/** Builds the panels for the settings; the caller disposes of them when the settings change. */
function buildPanels(grid: HTMLElement, settings: Settings, assets: GameAssets, art: PieceArt): { sim: Simulation; views: PanelView[] } {
  const rand = makeSeededRng(7);
  if (settings.mode === 'close-up') {
    grid.className = 'compare-grid compare-grid-close';
    const layout = closeUpLayout();
    const three = new ThreeTable(art, layout);
    const views: PanelView[] = [new FlatView(panel(grid, layout, 'Today', 'compare-today'), assets, layout)];
    for (const e of ELEVATIONS)
      views.push(new Canvas3DView(panel(grid, layout, `B · ${e}°`), art, layout, e));
    for (const e of ELEVATIONS)
      views.push(new ThreeView(panel(grid, layout, `C · ${e}°`), three, layout, e));
    return { sim: new Simulation(layout, rand, true), views };
  }
  grid.className = 'compare-grid compare-grid-full';
  const count = PIECE_COUNTS[settings.pieces]!;
  const layout = fullTableLayout(count.coins, count.dice, rand);
  const canvas = panel(grid, layout, null);
  const view = settings.look === 'Today'
    ? new FlatView(canvas, assets, layout)
    : settings.look === 'B'
      ? new Canvas3DView(canvas, art, layout, FULL_TABLE_TILT)
      : new ThreeView(canvas, new ThreeTable(art, layout), layout, FULL_TABLE_TILT);
  return { sim: new Simulation(layout, rand, false), views: [view] };
}

/**
 * Times each frame's work up to the moment its pixels exist: reading one pixel
 * back waits for the GPU, which a plain timer around the draw calls would miss.
 * That wait also stops the CPU from preparing the next frame while the GPU
 * draws, so the fps shown is a little low for every look.
 */
class FrameMeter {
  private drawMs = 0;
  /** The first half second holds one-off costs (shader compiling, texture uploads), so it is not shown. */
  private warm = false;
  private frames = 0;
  private poseMs = 0;
  private readonly probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  private since = performance.now();

  measure<T>(kind: 'draw' | 'pose', work: () => T): T {
    const start = performance.now();
    const result = work();
    if (kind === 'draw')
      this.drawMs += performance.now() - start;
    else
      this.poseMs += performance.now() - start;
    return result;
  }

  /** Waits for `canvas` to finish drawing, counted as drawing time. */
  finish(canvas: HTMLCanvasElement): void {
    this.measure('draw', () => {
      this.probe.drawImage(canvas, 0, 0, 1, 1, 0, 0, 1, 1);
      this.probe.getImageData(0, 0, 1, 1);
    });
  }

  /** Every half second, the averages since the last report. Today's look samples its animation while drawing. */
  frame(now: number, flat: boolean): string | null {
    this.frames++;
    if (now - this.since < 500)
      return null;
    const per = (ms: number): string => (ms / this.frames).toFixed(1);
    const fps = `${Math.round(this.frames * 1000 / (now - this.since))} fps`;
    const text = flat
      ? `Animation and drawing ${per(this.drawMs)} ms · ${fps}`
      : `Animation ${per(this.poseMs)} ms · Drawing ${per(this.drawMs)} ms · ${fps}`;
    const shown = this.warm;
    this.warm = true;
    this.frames = 0;
    this.drawMs = 0;
    this.poseMs = 0;
    this.since = now;
    return shown ? text : null;
  }
}

async function start(root: HTMLElement): Promise<void> {
  const header = document.createElement('header');
  header.className = 'compare-header';
  const title = document.createElement('h1');
  title.textContent = 'Table looks';
  const result = document.createElement('p');
  result.className = 'compare-result';
  header.append(title, result);
  const controls = document.createElement('div');
  controls.className = 'compare-controls';
  const grid = document.createElement('main');
  root.append(header, controls, grid);

  const assets = await loadAssets(new AssetLoader(), new AudioContext());
  const art = buildPieceArt(assets);

  const settings: Settings = { look: 'B', mode: 'close-up', pieces: 0 };
  let speed = 1;
  let paused = false;
  let built = buildPanels(grid, settings, assets, art);
  let meter = new FrameMeter();

  const fullOnly = document.createElement('div');
  fullOnly.className = 'compare-controls';
  fullOnly.hidden = true;
  const rebuild = (): void => {
    for (const view of built.views)
      view.dispose();
    grid.replaceChildren();
    built = buildPanels(grid, settings, assets, art);
    meter = new FrameMeter();
    fullOnly.hidden = settings.mode !== 'full';
    result.textContent = '';
  };

  choice(controls, [{ label: 'Close-up', value: 'close-up' as const }, { label: 'Full table', value: 'full' as const }], settings.mode, (mode) => {
    settings.mode = mode;
    rebuild();
  });
  controls.append(fullOnly);
  choice(fullOnly, LOOKS.map(look => ({ label: look, value: look })), settings.look, (look) => {
    settings.look = look;
    rebuild();
  });
  const piecesLabel = document.createElement('span');
  piecesLabel.textContent = 'Pieces';
  fullOnly.append(piecesLabel);
  choice(fullOnly, PIECE_COUNTS.map((c, i) => ({ label: c.label, value: i })), settings.pieces, (pieces) => {
    settings.pieces = pieces;
    rebuild();
  });
  toggle(header, 'Slow motion', (on) => {
    speed = on ? SLOW_SPEED : 1;
  });
  toggle(header, 'Pause', (on) => {
    paused = on;
  });

  let last = performance.now();
  const frame = (now: number): void => {
    built.sim.advance(paused ? 0 : Math.min(now - last, MAX_STEP_MS) * speed);
    last = now;
    const { state } = built.sim;
    // Today's look samples its flat animation inside its own draw.
    const flatOnly = settings.mode === 'full' && settings.look === 'Today';
    const poses = flatOnly ? { coins: [], dice: [] } : meter.measure('pose', () => poses3D(state));
    for (const view of built.views)
      meter.measure('draw', () => view.draw(state, poses));
    if (settings.mode === 'close-up') {
      result.textContent = `Die ${state.dice[0]!.roll.outcome} · ${state.coins[0]!.flip.outcome === 'heads' ? 'Heads' : 'Tails'}`;
    }
    else {
      meter.finish(built.views[0]!.canvas);
      const text = meter.frame(now, flatOnly);
      if (text !== null)
        result.textContent = text;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const root = document.querySelector<HTMLDivElement>('#compare');
if (root) {
  start(root).catch((error: unknown) => {
    console.error(error);
    root.textContent = 'The comparison failed to load.';
  });
}
