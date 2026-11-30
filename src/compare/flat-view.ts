import type { EntityId } from '@pierre/ecs';
import type { AnyComponentDef } from '@pierre/ecs/component-store';

import { EcsWorld } from '@pierre/ecs';
import { Canvas2DRenderer, RenderableDef, RenderOrderDef } from '@pierre/ecs/modules/render-canvas2d';
import { PositionDef, RotationDef, ScaleDef } from '@pierre/ecs/modules/transform';

import type { Layout, PanelView, TableState } from '@/compare/scene';
import type { GameAssets } from '@/table/assets';

import { sampleCoinFlip } from '@/anim/coin-flip';
import { sampleDiceRoll } from '@/anim/dice-roll';
import { drawTable, fitCanvas } from '@/compare/scene';
import { COIN_ATLAS, DICE_ATLAS, dieFrame } from '@/table/assets';
import { palette } from '@/table/palette';

/** Mirrors `PERSPECTIVE` in src/table/table.ts. */
const PERSPECTIVE = 450;

interface Body {
  x: number;
  y: number;
  z: number;
}

/** Today's look: the same sprites, scaling and shadows as src/table/table.ts and view.ts. */
export class FlatView implements PanelView {
  readonly canvas: HTMLCanvasElement;
  private readonly assets: GameAssets;
  private readonly coins: EntityId[];
  private readonly ctx: CanvasRenderingContext2D;
  private readonly dice: EntityId[];
  private readonly layout: Layout;
  private readonly observer: ResizeObserver;
  private readonly renderer = new Canvas2DRenderer();
  private scale = 1;
  private readonly tableArt: HTMLCanvasElement;
  private readonly world = new EcsWorld();

  constructor(canvas: HTMLCanvasElement, assets: GameAssets, layout: Layout) {
    this.canvas = canvas;
    this.assets = assets;
    this.layout = layout;
    this.tableArt = drawTable(layout);
    this.ctx = canvas.getContext('2d')!;
    const defs: AnyComponentDef[] = [PositionDef, RenderableDef, RenderOrderDef, RotationDef, ScaleDef];
    for (const def of defs)
      this.world.registerComponent(def);
    this.coins = layout.coinHomes.map(() => this.world.createEntity());
    this.dice = layout.diceStarts.map(() => this.world.createEntity());
    this.observer = fitCanvas(canvas, (w, _h, dpr) => {
      this.scale = w / layout.view.w * dpr;
    });
  }

  dispose(): void {
    this.observer.disconnect();
  }

  draw(state: TableState): void {
    const { ctx, layout } = this;
    const { table, view } = layout;
    const s = this.scale;
    ctx.setTransform(s, 0, 0, s, (view.w / 2 - table.x - table.w / 2) * s, (view.h / 2 - table.y - table.h / 2) * s);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.tableArt, table.x, table.y, table.w, table.h);

    const bodies: { body: Body; radius: number }[] = [];
    state.coins.forEach((play, i) => {
      const elapsed = state.nowMs - play.startMs;
      const pose = sampleCoinFlip(play.flip, elapsed);
      const body = { x: play.home.x + pose.offsetX, y: play.home.y, z: pose.lift };
      this.set(this.coins[i]!, body, { atlas: COIN_ATLAS, frame: pose.face }, 0, pose.squash);
      bodies.push({ body, radius: 30 });
    });
    state.dice.forEach((play, i) => {
      const pose = sampleDiceRoll(play.roll, state.nowMs - play.startMs);
      const body = { x: pose.x, y: pose.y, z: pose.lift };
      this.set(this.dice[i]!, body, { atlas: DICE_ATLAS, frame: dieFrame(pose.face) }, pose.angle, 1);
      bodies.push({ body, radius: 36 });
    });
    for (const { body, radius } of bodies)
      this.drawShadow(body, radius);
    this.renderer.render({ atlases: this.assets.atlases, ctx2d: ctx, world: this.world });
  }

  private set(id: EntityId, body: Body, frame: { atlas: string; frame: string }, angle: number, squash: number): void {
    const grow = 1 + body.z / PERSPECTIVE;
    this.world.getStore(PositionDef).set(id, { x: body.x, y: body.y - body.z });
    this.world.getStore(RotationDef).set(id, { angle });
    this.world.getStore(ScaleDef).set(id, { x: grow, y: grow * squash });
    this.world.getStore(RenderableDef).set(id, { ...frame, kind: 'sprite' });
    this.world.getStore(RenderOrderDef).set(id, { value: body.y + (body.z > 0 ? 10_000 : 0) });
  }

  /** Same formula as `TableView.drawShadows`. */
  private drawShadow(body: Body, radius: number): void {
    const { ctx } = this;
    const r = radius * (1 - body.z / 500);
    ctx.fillStyle = palette.shadow;
    ctx.globalAlpha = Math.max(0.25, 1 - body.z / 200);
    ctx.beginPath();
    ctx.ellipse(body.x + 4 + body.z * 0.18, body.y + 6 + body.z * 0.12, r, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
