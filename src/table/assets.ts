import type { AssetLoader } from '@pierre/ecs/modules/asset-loader';

import { audioBufferAsset, imageAsset, textAsset } from '@pierre/ecs/modules/asset-loader';
import { parseTexturePackerAtlas, TextureAtlasRegistry } from '@pierre/ecs/modules/texture-atlas';

import type { SoundKind } from '@/table/table';

import chips1Url from '@/assets/kenney/chipsCollide1.ogg?url';
import chips2Url from '@/assets/kenney/chipsCollide2.ogg?url';
import chips3Url from '@/assets/kenney/chipsCollide3.ogg?url';
import crownUrl from '@/assets/kenney/crown_a.png?url';
import diceSheetUrl from '@/assets/kenney/diceWhite_border.png?url';
import diceXmlUrl from '@/assets/kenney/diceWhite_border.xml?url';
import throw1Url from '@/assets/kenney/dieThrow1.ogg?url';
import throw2Url from '@/assets/kenney/dieThrow2.ogg?url';
import lockUrl from '@/assets/kenney/lock_closed.png?url';
import coinUrl from '@/assets/kenney/pieceYellow_border10.png?url';
import { palette } from '@/table/palette';

export const COIN_ATLAS = 'coin';
export const DICE_ATLAS = 'dice';

export const dieFrame = (face: number): string => `dieWhite_border${face}.png`;

const SOUND_URLS: Record<SoundKind, string[]> = {
  coinLand: [chips1Url, chips2Url, chips3Url],
  diceThrow: [throw1Url, throw2Url],
};

export interface GameAssets {
  atlases: TextureAtlasRegistry;
  lock: HTMLCanvasElement;
  sounds: Record<SoundKind, AudioBuffer[]>;
}

export async function loadAssets(loader: AssetLoader, audio: AudioContext): Promise<GameAssets> {
  const [coin, crown, diceSheet, diceXml, lock, coinLand, diceThrow] = await Promise.all([
    loader.load(imageAsset(coinUrl)),
    loader.load(imageAsset(crownUrl)),
    loader.load(imageAsset(diceSheetUrl)),
    loader.load(textAsset(diceXmlUrl)),
    loader.load(imageAsset(lockUrl)),
    Promise.all(SOUND_URLS.coinLand.map(async url => loader.load(audioBufferAsset(url, audio)))),
    Promise.all(SOUND_URLS.diceThrow.map(async url => loader.load(audioBufferAsset(url, audio)))),
  ]);
  const coinAtlas = buildCoinAtlas(coin, crown);
  return {
    atlases: new TextureAtlasRegistry()
      .add(COIN_ATLAS, coinAtlas.image, coinAtlas.frames)
      .add(DICE_ATLAS, diceSheet, parseTexturePackerAtlas(diceXml).frames),
    lock: tint(lock, palette.lockIcon),
    sounds: { coinLand, diceThrow },
  };
}

/**
 * The pack has one plain coin, so both faces are composed here: heads carries
 * a crown, tails is a darker blank face. The crown tells them apart without
 * relying on color.
 */
function buildCoinAtlas(coin: HTMLImageElement, crown: HTMLImageElement): {
  frames: Record<string, { h: number; w: number; x: number; y: number }>;
  image: HTMLCanvasElement;
} {
  const size = coin.naturalWidth;
  const canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.drawImage(coin, 0, 0);
  const crownSize = size * 0.5;
  ctx.drawImage(tint(crown, palette.coinEmboss), (size - crownSize) / 2, (size - crownSize) / 2 - 1, crownSize, crownSize);

  ctx.drawImage(coin, size, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = palette.coinTailsShade;
  ctx.fillRect(size, 0, size, size);

  return {
    frames: {
      heads: { h: size, w: size, x: 0, y: 0 },
      tails: { h: size, w: size, x: size, y: 0 },
    },
    image: canvas,
  };
}

/** A copy of a white icon recolored to `color`. */
function tint(image: HTMLImageElement, color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}
