import type { EntityId } from '@pierre/ecs';
import type { AnyComponentDef } from '@pierre/ecs/component-store';

import { EcsWorld } from '@pierre/ecs';
import { Canvas2DRenderer, RenderableDef, RenderOrderDef } from '@pierre/ecs/modules/render-canvas2d';
import { PositionDef, RotationDef, ScaleDef } from '@pierre/ecs/modules/transform';

import type { Cycle, PanelView, PieceArt } from '@/compare/scene';
import type { GameAssets } from '@/table/assets';

import { sampleCoinFlip } from '@/anim/coin-flip';
import { sampleDiceRoll } from '@/anim/dice-roll';
import { COIN_HOME, fitCanvas, TABLE, VIEW_H, VIEW_W } from '@/compare/scene';
import { COIN_ATLAS, DICE_ATLAS, dieFrame } from '@/table/assets';
import { palette } from '@/table/palette';

/** Mirrors `PERSPECTIVE` in src/table/table.ts. */
const PERSPECTIVE = 450;

/** Today's look: the same sprites, scaling and shadows as src/table/table.ts and view.ts. */
export class FlatView implements PanelView {
  private readonly art: PieceArt;
  private readonly assets: GameAssets;
  private readonly coin: EntityId;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly die: EntityId;
  private readonly renderer = new Canvas2DRenderer();
  private scale = 1;
  private readonly world = new EcsWorld();

  constructor(canvas: HTMLCanvasElement, assets: GameAssets, art: PieceArt) {
    this.assets = assets;
    this.art = art;
    this.ctx = canvas.getContext('2d')!;
    const defs: AnyComponentDef[] = [PositionDef, RenderableDef, RenderOrderDef, RotationDef, ScaleDef];
    for (const def of defs)
      this.world.registerComponent(def);
    this.coin = this.world.createEntity();
    this.die = this.world.createEntity();
    fitCanvas(canvas, (w, _h, dpr) => {
      this.scale = w / VIEW_W * dpr;
    });
  }

  draw(cycle: Cycle, elapsedMs: number): void {
    const { ctx } = this;
    const offsetY = (VIEW_H - TABLE.h) / 2;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, offsetY * this.scale);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.art.table, TABLE.x, TABLE.y, TABLE.w, TABLE.h);

    const flip = sampleCoinFlip(cycle.flip, elapsedMs);
    const coinFace = elapsedMs >= cycle.flip.durationMs ? cycle.flip.outcome : flip.face;
    const coin = { x: COIN_HOME.x + flip.offsetX, y: COIN_HOME.y, z: flip.lift };
    const roll = sampleDiceRoll(cycle.roll, elapsedMs);
    const die = { x: roll.x, y: roll.y, z: roll.lift };

    this.drawShadow(coin, 30);
    this.drawShadow(die, 36);

    const set = (id: EntityId, body: typeof coin, frame: { atlas: string; frame: string }, angle: number, squash: number): void => {
      const grow = 1 + body.z / PERSPECTIVE;
      this.world.getStore(PositionDef).set(id, { x: body.x, y: body.y - body.z });
      this.world.getStore(RotationDef).set(id, { angle });
      this.world.getStore(ScaleDef).set(id, { x: grow, y: grow * squash });
      this.world.getStore(RenderableDef).set(id, { ...frame, kind: 'sprite' });
      this.world.getStore(RenderOrderDef).set(id, { value: body.y + (body.z > 0 ? 10_000 : 0) });
    };
    set(this.coin, coin, { atlas: COIN_ATLAS, frame: coinFace }, 0, elapsedMs >= cycle.flip.durationMs ? 1 : flip.squash);
    set(this.die, die, { atlas: DICE_ATLAS, frame: dieFrame(roll.face) }, roll.angle, 1);
    this.renderer.render({ atlases: this.assets.atlases, ctx2d: ctx, world: this.world });
  }

  /** Same formula as `TableView.drawShadows`. */
  private drawShadow(body: { x: number; y: number; z: number }, radius: number): void {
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
