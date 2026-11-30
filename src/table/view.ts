import { Color, PCFShadowMap, WebGLRenderer } from 'three';

import type { GameAssets } from '@/table/assets';
import type { FeltAt } from '@/table/camera';
import type { TableScene } from '@/table/scene';
import type { Table } from '@/table/table';

import { coinPose3D, coinRestPose, diePose3D, dieRestPose } from '@/anim/pose3d';
import { createCamera, feltAt, fitCamera, screenOf } from '@/table/camera';
import { BodyDef, CoinDef, DieDef, PopupDef } from '@/table/components';
import { palette } from '@/table/palette';
import { createScene } from '@/table/scene';
import { POPUP_MS } from '@/table/table';

/**
 * Draws the table into a canvas that fills its parent, letterboxed to the
 * world's aspect, with the payout popups on a transparent canvas laid over it.
 */
export class TableView {
  private readonly camera = createCamera();
  private readonly canvas: HTMLCanvasElement;
  private cssH = 1;
  private cssW = 1;
  private dpr = 1;
  private readonly overlay: HTMLCanvasElement;
  private readonly overlayCtx: CanvasRenderingContext2D;
  private popupsShown = false;
  private readonly renderer: WebGLRenderer;
  private readonly world3d: TableScene;

  /** Throws when WebGL is unavailable. */
  constructor(canvas: HTMLCanvasElement, assets: GameAssets) {
    this.canvas = canvas;
    this.overlay = document.createElement('canvas');
    this.overlay.className = 'overlay';
    this.overlayCtx = this.overlay.getContext('2d')!;
    this.renderer = new WebGLRenderer({ antialias: true, canvas });
    this.renderer.setClearColor(new Color(palette.woodDark));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.world3d = createScene(assets);
    canvas.after(this.overlay);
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

  /** The felt point under a pointer event, for any height above the felt. */
  feltAt(event: { clientX: number; clientY: number }): FeltAt {
    const rect = this.canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const { camera, cssH, cssW } = this;
    return height => feltAt(camera, px, py, cssW, cssH, height);
  }

  draw(table: Table, diceUnlocked: boolean): void {
    const { world } = table;
    const { lockedZone, pieces, scene } = this.world3d;
    lockedZone.visible = !diceUnlocked;
    pieces.setCoins([...world.query(CoinDef)].map(([, coin]) =>
      coin.flip ? coinPose3D(coin.flip, coin.elapsedMs, coin.home) : coinRestPose(coin.face, coin.home)));
    pieces.setDice([...world.query(DieDef, BodyDef)].map(([, die, body]) =>
      die.roll ? diePose3D(die.roll, die.elapsedMs) : dieRestPose(die.face, die.angle, body)));
    this.renderer.render(scene, this.camera);
    this.drawPopups(table);
  }

  private drawPopups(table: Table): void {
    const { camera, cssH, cssW, dpr, overlayCtx: ctx } = this;
    const popups = [...table.world.query(PopupDef, BodyDef)];
    // Most frames have no popup: skip clearing and styling a canvas that is already empty.
    if (popups.length === 0 && !this.popupsShown)
      return;
    this.popupsShown = popups.length > 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    // Size the text like the old flat table: 28 world units on screen, whatever the window size.
    const scale = cssW / (camera.right - camera.left);
    ctx.font = `800 ${28 * scale}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6 * scale;
    ctx.strokeStyle = palette.popupStroke;
    ctx.fillStyle = palette.popupFill;
    for (const [, popup, body] of popups) {
      const t = popup.elapsedMs / POPUP_MS;
      const at = screenOf(camera, { x: body.x, y: body.z, z: body.y }, cssW, cssH);
      ctx.globalAlpha = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
      ctx.strokeText(popup.text, at.x, at.y);
      ctx.fillText(popup.text, at.x, at.y);
    }
    ctx.globalAlpha = 1;
  }

  private resize(): void {
    const parent = this.canvas.parentElement!;
    const style = getComputedStyle(parent);
    const w = parent.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    const h = parent.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
    this.dpr = window.devicePixelRatio || 1;
    this.cssW = Math.max(1, w);
    this.cssH = Math.max(1, h);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.cssW, this.cssH, true);
    fitCamera(this.camera, this.cssW, this.cssH);
    Object.assign(this.overlay.style, {
      height: `${this.cssH}px`,
      left: `${this.canvas.offsetLeft}px`,
      top: `${this.canvas.offsetTop}px`,
      width: `${this.cssW}px`,
    });
    this.overlay.width = Math.round(this.cssW * this.dpr);
    this.overlay.height = Math.round(this.cssH * this.dpr);
  }
}
