import { Color, PCFShadowMap, WebGLRenderer } from 'three';

import type { GameAssets } from '@/table/assets';
import type { FeltAt } from '@/table/camera';
import type { TableScene } from '@/table/scene';
import type { Table } from '@/table/table';

import { coinPose3D, coinRestPose, diePose3D, dieRestPose } from '@/anim/pose3d';
import { createCamera, feltAt, fitCamera } from '@/table/camera';
import { BodyDef, CoinDef, DieDef } from '@/table/components';
import { palette } from '@/table/palette';
import { createScene } from '@/table/scene';

/** Draws the table into a canvas that fills its parent, letterboxed to the world's aspect. */
export class TableView {
  private readonly camera = createCamera();
  private readonly canvas: HTMLCanvasElement;
  private cssH = 1;
  private cssW = 1;
  private readonly renderer: WebGLRenderer;
  private readonly world3d: TableScene;

  /** Throws when WebGL is unavailable. */
  constructor(canvas: HTMLCanvasElement, assets: GameAssets) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ antialias: true, canvas });
    this.renderer.setClearColor(new Color(palette.woodDark));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.world3d = createScene(assets);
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

  draw(table: Table): void {
    const { world } = table;
    const { pieces, scene } = this.world3d;
    pieces.setCoins([...world.query(CoinDef)].map(([, coin]) =>
      coin.flip ? coinPose3D(coin.flip, coin.elapsedMs, coin.home) : coinRestPose(coin.face, coin.home)));
    pieces.setDice([...world.query(DieDef, BodyDef)].map(([, die, body]) =>
      die.roll ? diePose3D(die.roll, die.elapsedMs) : dieRestPose(die.face, die.angle, body)));
    this.renderer.render(scene, this.camera);
  }

  private resize(): void {
    const parent = this.canvas.parentElement!;
    const style = getComputedStyle(parent);
    const w = parent.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    const h = parent.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
    this.cssW = Math.max(1, w);
    this.cssH = Math.max(1, h);
    this.renderer.setPixelRatio(window.devicePixelRatio || 1);
    this.renderer.setSize(this.cssW, this.cssH, true);
    fitCamera(this.camera, this.cssW, this.cssH);
  }
}
