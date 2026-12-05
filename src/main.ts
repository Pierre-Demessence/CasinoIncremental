import { AssetLoader } from '@pierre/ecs/modules/asset-loader';
import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { AnimationFrameTickSource } from '@pierre/ecs/modules/tick';

import type { Economy } from '@/game/economy';
import type { FeltAt } from '@/table/camera';
import type { Look } from '@/table/scene';

import { buy, newEconomy } from '@/game/economy';
import { RateMeter } from '@/game/rate-meter';
import { Sounds } from '@/sound';
import { loadAssets } from '@/table/assets';
import { floorFraming, ownedTables, tableFraming } from '@/table/floor';
import { Table } from '@/table/table';
import { TableView } from '@/table/view';
import { Panel } from '@/ui/panel';

import './style.css';

/** The coin table alone, or both tables from the floor view once the dice table is bought. */
function lookOf(eco: Economy): Look {
  const owned = ownedTables(eco);
  const dice = owned.includes('dice');
  return {
    framing: dice ? floorFraming(owned) : tableFraming('coin'),
    lamps: { coin: 1, dice: dice ? 1 : 0 },
    outlines: dice,
  };
}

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
  const panel = new Panel(side, eco, (id) => {
    if (buy(eco, id))
      table.sync();
  });

  // Pressing and sweeping across the felt flips every coin the pointer passes over.
  let last: FeltAt | null = null;
  canvas.addEventListener('pointerdown', (event) => {
    void audio.resume();
    canvas.setPointerCapture(event.pointerId);
    last = view.feltAt(event);
    table.pressAt(last);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!last)
      return;
    const at = view.feltAt(event);
    table.pressAlong(last, at);
    last = at;
  });
  const release = (): void => {
    last = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const ticks = new AnimationFrameTickSource();
  ticks.subscribe(({ deltaMs }) => {
    table.update(Math.min(deltaMs ?? 0, MAX_STEP_MS));
    view.draw(table, lookOf(eco));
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
