import { AssetLoader } from '@pierre/ecs/modules/asset-loader';
import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { AnimationFrameTickSource } from '@pierre/ecs/modules/tick';

import type { FeltAt } from '@/table/camera';
import type { FocusState } from '@/table/focus';
import type { QualityLevel } from '@/table/quality';

import { buy, newEconomy } from '@/game/economy';
import { RateMeter } from '@/game/rate-meter';
import { Sounds } from '@/sound';
import { loadAssets } from '@/table/assets';
import { ownedTables, tableUnder } from '@/table/floor';
import { advance, canvasCursor, endsSweep, floorButtonShown, focusLook, isMoving, pressRoute, startFocus, startReveal, zoomInOn, zoomOut } from '@/table/focus';
import { MAX_QUALITY, QualityMonitor } from '@/table/quality';
import { Table } from '@/table/table';
import { TableView } from '@/table/view';
import { Panel } from '@/ui/panel';

import './style.css';

/** A hidden tab pauses the frame loop; one huge step on return would skip every animation. */
const MAX_STEP_MS = 100;

async function start(app: HTMLElement): Promise<void> {
  const stage = document.createElement('main');
  stage.className = 'stage';
  const canvas = document.createElement('canvas');
  stage.append(canvas);
  const side = document.createElement('aside');
  side.className = 'panel';
  app.append(stage, side);

  const audio = new AudioContext();
  const assets = await loadAssets(new AssetLoader(), audio);
  const rand = makeSeededRng((Math.random() * 2 ** 32) >>> 0);
  const sounds = new Sounds(audio, assets.sounds, rand);
  const meter = new RateMeter();

  const eco = newEconomy();
  if (import.meta.env.DEV) {
    // Dev shortcut to test late upgrades: ?money=5000
    const money = Number(new URLSearchParams(location.search).get('money'));
    if (money > 0)
      eco.money = money;
  }

  const table = new Table(eco, {
    earn: (amount) => {
      eco.money += amount;
      meter.add(amount, performance.now());
    },
    sound: kind => sounds.play(kind),
  }, rand);
  table.sync();

  const view = new TableView(canvas, assets);
  if (import.meta.env.DEV)
    Object.assign(window, { __programCount: () => view.programCount() });

  // Dev shortcut to pin a quality level (0 full to 3 lowest) and stop the automatic step-down: ?quality=3
  let pinnedQuality: QualityLevel | undefined;
  if (import.meta.env.DEV) {
    const param = new URLSearchParams(location.search).get('quality');
    const level = param === null || param === '' ? Number.NaN : Number(param);
    if (Number.isInteger(level) && level >= 0 && level <= MAX_QUALITY)
      pinnedQuality = level as QualityLevel;
  }
  const quality = new QualityMonitor(pinnedQuality);
  if (quality.level > 0)
    view.setQuality(quality.level);

  let focus = startFocus();
  // The pointer's last felt point while a press is held in a table view; cleared on every state change.
  let last: FeltAt | null = null;
  // The pointer's last position over the canvas, to show the pointer cursor over a table in the floor view.
  let hover: { clientX: number; clientY: number } | null = null;
  const setFocus = (next: FocusState): void => {
    if (endsSweep(focus, next))
      last = null;
    focus = next;
  };

  const panel = new Panel(side, eco, (id) => {
    const before = ownedTables(eco).length;
    if (buy(eco, id)) {
      table.sync();
      if (ownedTables(eco).length > before)
        setFocus(startReveal(focus));
    }
  });

  const floorButton = document.createElement('button');
  floorButton.type = 'button';
  floorButton.className = 'floor-button';
  floorButton.textContent = 'Floor';
  floorButton.hidden = true;
  stage.append(floorButton);
  const leaveTable = (): void => {
    if (floorButtonShown(focus, ownedTables(eco)))
      setFocus(zoomOut(focus));
  };
  floorButton.addEventListener('click', leaveTable);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape')
      leaveTable();
  });

  // In a table view, pressing and sweeping across the felt plays every piece the pointer passes over.
  // In the floor view a press only picks a table; a camera move ignores every press.
  canvas.addEventListener('pointerdown', (event) => {
    void audio.resume();
    const route = pressRoute(focus);
    if (route === 'pick') {
      const picked = tableUnder(view.feltAt(event), ownedTables(eco));
      if (picked)
        setFocus(zoomInOn(focus, picked));
    }
    else if (route === 'play') {
      canvas.setPointerCapture(event.pointerId);
      last = view.feltAt(event);
      table.pressAt(last);
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    hover = event;
    if (!last)
      return;
    const at = view.feltAt(event);
    table.pressAlong(last, at);
    last = at;
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
  });
  const release = (): void => {
    last = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const ticks = new AnimationFrameTickSource();
  ticks.subscribe(({ deltaMs }) => {
    const dt = Math.min(deltaMs ?? 0, MAX_STEP_MS);
    setFocus(advance(focus, dt));
    if (deltaMs !== undefined && deltaMs > 0) {
      const stepped = quality.frame(deltaMs, isMoving(focus), window.devicePixelRatio || 1);
      if (stepped !== null)
        view.setQuality(stepped);
    }
    table.update(dt);
    const owned = ownedTables(eco);
    view.draw(table, focusLook(focus, owned));
    const showFloorButton = floorButtonShown(focus, owned);
    if (floorButton.hidden === showFloorButton) {
      floorButton.hidden = !showFloorButton;
      if (!showFloorButton && document.activeElement === floorButton)
        floorButton.blur();
    }
    const overTable = focus.phase === 'floor' && hover !== null && tableUnder(view.feltAt(hover), owned) !== null;
    const cursor = canvasCursor(focus, overTable);
    if (canvas.style.cursor !== cursor)
      canvas.style.cursor = cursor;
    panel.update(meter.perSecond(performance.now()));
  });
  ticks.start();
}

const app = document.querySelector<HTMLDivElement>('#app');
if (app) {
  start(app).catch((error: unknown) => {
    console.error(error);
    const message = document.createElement('p');
    message.className = 'load-error';
    message.textContent = 'The game failed to load. Reload the page to try again.';
    app.replaceChildren(message);
  });
}
