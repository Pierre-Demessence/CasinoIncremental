import { AssetLoader } from '@pierre/ecs/modules/asset-loader';
import { makeSeededRng } from '@pierre/ecs/modules/rng';

import type { Cycle, PanelView } from '@/compare/scene';

import { Canvas3DView } from '@/compare/canvas3d-view';
import { FlatView } from '@/compare/flat-view';
import { buildPieceArt, ELEVATIONS, nextCycle } from '@/compare/scene';
import { ThreeTable, ThreeView } from '@/compare/three-view';
import { loadAssets } from '@/table/assets';
import '@/style.css';

import './compare.css';

const SLOW_SPEED = 0.25;
/** A hidden tab pauses the frames; one huge step on return would skip a whole cycle. */
const MAX_STEP_MS = 100;

function panel(grid: HTMLElement, caption: string, className = ''): HTMLCanvasElement {
  const figure = document.createElement('figure');
  figure.className = `compare-panel ${className}`;
  const canvas = document.createElement('canvas');
  const label = document.createElement('figcaption');
  label.textContent = caption;
  figure.append(canvas, label);
  grid.append(figure);
  return canvas;
}

async function start(root: HTMLElement): Promise<void> {
  const header = document.createElement('header');
  header.className = 'compare-header';
  const title = document.createElement('h1');
  title.textContent = 'Table looks';
  const result = document.createElement('p');
  result.className = 'compare-result';
  const slow = document.createElement('button');
  slow.type = 'button';
  slow.textContent = 'Slow motion';
  slow.setAttribute('aria-pressed', 'false');
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.textContent = 'Pause';
  pause.setAttribute('aria-pressed', 'false');
  header.append(title, result, slow, pause);
  const grid = document.createElement('main');
  grid.className = 'compare-grid';
  root.append(header, grid);

  const assets = await loadAssets(new AssetLoader(), new AudioContext());
  const art = buildPieceArt(assets);
  const three = new ThreeTable(art);

  const views: PanelView[] = [new FlatView(panel(grid, 'Today', 'compare-today'), assets, art)];
  for (const e of ELEVATIONS)
    views.push(new Canvas3DView(panel(grid, `B · ${e}°`), art, e));
  for (const e of ELEVATIONS)
    views.push(new ThreeView(panel(grid, `C · ${e}°`), three, e));

  let speed = 1;
  slow.addEventListener('click', () => {
    speed = speed === 1 ? SLOW_SPEED : 1;
    slow.setAttribute('aria-pressed', String(speed !== 1));
  });

  let paused = false;
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.setAttribute('aria-pressed', String(paused));
  });

  const rand = makeSeededRng(7);
  let cycle: Cycle = nextCycle(null, rand);
  let elapsed = 0;
  const showResult = (): void => {
    result.textContent = `Die ${cycle.roll.outcome} · ${cycle.flip.outcome === 'heads' ? 'Heads' : 'Tails'}`;
  };
  showResult();

  let last = performance.now();
  const frame = (now: number): void => {
    elapsed += paused ? 0 : Math.min(now - last, MAX_STEP_MS) * speed;
    last = now;
    if (elapsed >= cycle.durationMs) {
      elapsed -= cycle.durationMs;
      cycle = nextCycle(cycle, rand);
      showResult();
    }
    for (const view of views)
      view.draw(cycle, elapsed);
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
