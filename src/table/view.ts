import { Canvas2DRenderer } from '@pierre/ecs/modules/render-canvas2d';

import type { Point } from '@/anim/dice-roll';
import type { GameAssets } from '@/table/assets';
import type { Table } from '@/table/table';

import { BodyDef, PopupDef, ShadowDef } from '@/table/components';
import { COIN_ZONE, DICE_ZONE, RIM, WORLD_H, WORLD_W } from '@/table/layout';
import { palette } from '@/table/palette';
import { POPUP_MS } from '@/table/table';

/** Draws the table into a canvas that fills its parent, letterboxed to the world's aspect. */
export class TableView {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private offsetX = 0;
  private offsetY = 0;
  private readonly renderer = new Canvas2DRenderer();
  private scale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!);
    this.resize();
    this.watchPixelRatio();
  }

  /** Moving the window to a screen with another pixel density changes no size, so the observer misses it. */
  private watchPixelRatio(): void {
    matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => {
      this.resize();
      this.watchPixelRatio();
    }, { once: true });
  }

  /** World coordinates of a pointer event. */
  toWorld(event: { clientX: number; clientY: number }): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - this.offsetX) / this.scale,
      y: (event.clientY - rect.top - this.offsetY) / this.scale,
    };
  }

  draw(table: Table, assets: GameAssets, diceUnlocked: boolean): void {
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = this.dpr * this.scale;
    ctx.setTransform(s, 0, 0, s, this.dpr * this.offsetX, this.dpr * this.offsetY);
    ctx.imageSmoothingQuality = 'high';

    drawFelt(ctx);
    drawZone(ctx, COIN_ZONE);
    drawZone(ctx, DICE_ZONE);
    if (!diceUnlocked)
      drawLocked(ctx, assets.lock);
    this.drawShadows(table);
    this.renderer.render({ atlases: assets.atlases, ctx2d: ctx, world: table.world });
    this.drawPopups(table);
  }

  private drawShadows(table: Table): void {
    const { ctx } = this;
    ctx.fillStyle = palette.shadow;
    for (const [, body, shadow] of table.world.query(BodyDef, ShadowDef)) {
      // Light comes from the top left, so a lifted piece casts its shadow further down-right.
      const fade = Math.max(0.25, 1 - body.z / 200);
      const r = shadow.radius * (1 - body.z / 500);
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.ellipse(body.x + 4 + body.z * 0.18, body.y + 6 + body.z * 0.12, r, r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawPopups(table: Table): void {
    const { ctx } = this;
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = palette.popupStroke;
    ctx.fillStyle = palette.popupFill;
    for (const [, popup, body] of table.world.query(PopupDef, BodyDef)) {
      const t = popup.elapsedMs / POPUP_MS;
      ctx.globalAlpha = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
      ctx.strokeText(popup.text, body.x, body.y - body.z);
      ctx.fillText(popup.text, body.x, body.y - body.z);
    }
    ctx.globalAlpha = 1;
  }

  private resize(): void {
    const parent = this.canvas.parentElement!;
    const style = getComputedStyle(parent);
    const w = parent.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    const h = parent.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.scale = Math.min(w / WORLD_W, h / WORLD_H);
    this.offsetX = (w - WORLD_W * this.scale) / 2;
    this.offsetY = (h - WORLD_H * this.scale) / 2;
  }
}

function drawFelt(ctx: CanvasRenderingContext2D): void {
  const wood = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  wood.addColorStop(0, palette.woodLight);
  wood.addColorStop(1, palette.woodDark);
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.roundRect(0, 0, WORLD_W, WORLD_H, 48);
  ctx.fill();

  const felt = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 80, WORLD_W / 2, WORLD_H / 2, WORLD_W * 0.62);
  felt.addColorStop(0, palette.feltCenter);
  felt.addColorStop(1, palette.feltEdge);
  ctx.fillStyle = felt;
  ctx.beginPath();
  ctx.roundRect(RIM, RIM, WORLD_W - RIM * 2, WORLD_H - RIM * 2, 28);
  ctx.fill();
}

function drawZone(ctx: CanvasRenderingContext2D, zone: { h: number; w: number; x: number; y: number }): void {
  ctx.strokeStyle = palette.marking;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(zone.x, zone.y, zone.w, zone.h, 26);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(zone.x + 9, zone.y + 9, zone.w - 18, zone.h - 18, 19);
  ctx.stroke();
}

function drawLocked(ctx: CanvasRenderingContext2D, lock: HTMLCanvasElement): void {
  ctx.fillStyle = palette.lockedVeil;
  ctx.beginPath();
  ctx.roundRect(DICE_ZONE.x, DICE_ZONE.y, DICE_ZONE.w, DICE_ZONE.h, 26);
  ctx.fill();
  const size = 96;
  ctx.drawImage(lock, DICE_ZONE.x + (DICE_ZONE.w - size) / 2, DICE_ZONE.y + (DICE_ZONE.h - size) / 2, size, size);
}
