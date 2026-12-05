import { Color, PCFShadowMap, WebGLRenderer } from 'three';

import type { GameAssets } from '@/table/assets';
import type { FeltAt, Framing } from '@/table/camera';
import type { QualityLevel } from '@/table/quality';
import type { Look, TableScene } from '@/table/scene';
import type { Table } from '@/table/table';

import { coinPose3D, coinRestPose, diePose3D, dieRestPose } from '@/anim/pose3d';
import { createCamera, feltAt, frameCamera, screenOf } from '@/table/camera';
import { BodyDef, CoinDef, DieDef, PopupDef } from '@/table/components';
import { tableAt, tableFraming } from '@/table/floor';
import { palette } from '@/table/palette';
import { popupFontPx } from '@/table/popup';
import { lampShadowsAt, pixelRatioFor } from '@/table/quality';
import { createScene } from '@/table/scene';
import { POPUP_MS } from '@/table/table';

/**
 * Draws the room into a canvas that fills its parent, letterboxed to the
 * framing's aspect, with the payout popups on a transparent canvas laid over it.
 */
export class TableView {
  private readonly camera = createCamera();
  private readonly canvas: HTMLCanvasElement;
  private framing: Framing = tableFraming('coin');
  private cssH = 1;
  private cssW = 1;
  private dpr = 1;
  private readonly overlay: HTMLCanvasElement;
  private readonly overlayCtx: CanvasRenderingContext2D;
  private popupsShown = false;
  private quality: QualityLevel = 0;
  private readonly renderer: WebGLRenderer;
  private readonly world3d: TableScene;

  /** Throws when WebGL is unavailable. */
  constructor(canvas: HTMLCanvasElement, assets: GameAssets) {
    this.canvas = canvas;
    this.overlay = document.createElement('canvas');
    this.overlay.className = 'overlay';
    this.overlayCtx = this.overlay.getContext('2d')!;
    this.renderer = new WebGLRenderer({ antialias: true, canvas });
    this.renderer.setClearColor(new Color(palette.background));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.world3d = createScene(assets);
    this.world3d.warmUp(this.renderer, this.camera);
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

  /**
   * Applies a quality level: the 3D pixel ratio and the lamps' own shadows. The popups' overlay keeps
   * the screen's pixel ratio, so their text stays sharp.
   */
  setQuality(level: QualityLevel): void {
    this.quality = level;
    this.world3d.setLampShadows(lampShadowsAt(level));
    this.resize();
  }

  /** How many shader programs the renderer holds; a dev check that a purchase compiles none. */
  programCount(): number {
    return this.renderer.info.programs?.length ?? 0;
  }

  /** The felt point under a pointer event, for any height above the felt. */
  feltAt(event: { clientX: number; clientY: number }): FeltAt {
    const rect = this.canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const { camera, cssH, cssW } = this;
    return height => feltAt(camera, px, py, cssW, cssH, height);
  }

  draw(table: Table, look: Look): void {
    const { world } = table;
    const { apply, pieces, scene } = this.world3d;
    this.framing = look.framing;
    frameCamera(this.camera, look.framing, this.cssW, this.cssH);
    apply(look);
    pieces.setCoins([...world.query(CoinDef)].map(([, coin]) =>
      coin.flip ? coinPose3D(coin.flip, coin.elapsedMs, coin.home) : coinRestPose(coin.face, coin.home)));
    pieces.setDice([...world.query(DieDef, BodyDef)].map(([, die, body]) =>
      die.roll ? diePose3D(die.roll, die.elapsedMs) : dieRestPose(die.face, die.angle, body)));
    this.renderer.render(scene, this.camera);
    this.drawPopups(table, look);
  }

  private drawPopups(table: Table, look: Look): void {
    const { camera, cssH, cssW, dpr, overlayCtx: ctx } = this;
    const popups = [...table.world.query(PopupDef, BodyDef)].filter(([, , body]) => {
      const id = tableAt({ x: body.x, y: body.y });
      return id === null || look.lamps[id] > 0;
    });
    // Most frames have no popup: skip clearing and styling a canvas that is already empty.
    if (popups.length === 0 && !this.popupsShown)
      return;
    this.popupsShown = popups.length > 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const fontPx = popupFontPx(cssW / (camera.right - camera.left), look.framing.box.w);
    const scale = fontPx / 28;
    ctx.font = `800 ${fontPx}px system-ui, sans-serif`;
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
    this.renderer.setPixelRatio(pixelRatioFor(this.quality, this.dpr));
    this.renderer.setSize(this.cssW, this.cssH, true);
    frameCamera(this.camera, this.framing, this.cssW, this.cssH);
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
