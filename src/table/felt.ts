import { COIN_ZONE, DICE_ZONE, RIM, WORLD_H, WORLD_W } from '@/table/layout';
import { palette } from '@/table/palette';

/** Texels per world unit of the table texture, so the markings stay sharp on high-density screens. */
const TEXTURE_SCALE = 2;
const LOCK_SIZE = 96;

/** The veil that dims the dice zone while it is locked, with the lock icon at its centre. */
export function drawLockedZone(lock: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = DICE_ZONE.w * TEXTURE_SCALE;
  canvas.height = DICE_ZONE.h * TEXTURE_SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(TEXTURE_SCALE, TEXTURE_SCALE);
  ctx.fillStyle = palette.lockedVeil;
  ctx.beginPath();
  ctx.roundRect(0, 0, DICE_ZONE.w, DICE_ZONE.h, 26);
  ctx.fill();
  ctx.drawImage(lock, (DICE_ZONE.w - LOCK_SIZE) / 2, (DICE_ZONE.h - LOCK_SIZE) / 2, LOCK_SIZE, LOCK_SIZE);
  return canvas;
}

/** The wood rim, felt and zone markings, on a texture that covers the whole table. */
export function drawFeltTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W * TEXTURE_SCALE;
  canvas.height = WORLD_H * TEXTURE_SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(TEXTURE_SCALE, TEXTURE_SCALE);

  const wood = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  wood.addColorStop(0, palette.woodLight);
  wood.addColorStop(1, palette.woodDark);
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  const felt = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 40, WORLD_W / 2, WORLD_H / 2, WORLD_W * 0.62);
  felt.addColorStop(0, palette.feltCenter);
  felt.addColorStop(1, palette.feltEdge);
  ctx.fillStyle = felt;
  ctx.beginPath();
  ctx.roundRect(RIM, RIM, WORLD_W - RIM * 2, WORLD_H - RIM * 2, 24);
  ctx.fill();

  ctx.strokeStyle = palette.marking;
  for (const zone of [COIN_ZONE, DICE_ZONE]) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(zone.x, zone.y, zone.w, zone.h, 24);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(zone.x + 9, zone.y + 9, zone.w - 18, zone.h - 18, 18);
    ctx.stroke();
  }
  return canvas;
}
