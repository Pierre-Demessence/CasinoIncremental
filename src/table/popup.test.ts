import { describe, expect, it } from 'vitest';

import { createCamera, frameCamera } from '@/table/camera';
import { floorFraming, TABLE_BOX, tableFraming } from '@/table/floor';
import { POPUP_FLOOR_MIN_PX, popupFontPx } from '@/table/popup';

/** The size the old flat table gave popups: 28 units of a view 1280 × 720 units, scaled to the canvas. */
const oldSize = (w: number, h: number): number => 28 * Math.min(w / 1280, h / 720);

/** The text size for a canvas of `w` × `h` framed by `framing`, read from a real camera as the view does. */
function sizeAt(framing: ReturnType<typeof tableFraming>, w: number, h: number): number {
  const camera = createCamera();
  frameCamera(camera, framing, w, h);
  return popupFontPx(w / (camera.right - camera.left), framing.box.w);
}

describe('popup size', () => {
  it('matches the old flat table exactly in a table view the width limits (a phone, a 16:10 window)', () => {
    for (const [w, h] of [[374, 423], [1280, 800]] as const)
      expect(sizeAt(tableFraming('coin'), w, h)).toBeCloseTo(oldSize(w, h), 5);
  });

  it('stays within 7% of the old size in a table view the height limits (16:9, ultra-wide)', () => {
    for (const [w, h] of [[1280, 720], [1600, 600]] as const) {
      const ratio = sizeAt(tableFraming('dice'), w, h) / oldSize(w, h);
      expect(ratio).toBeGreaterThan(0.93);
      expect(ratio).toBeLessThanOrEqual(1);
    }
  });

  it('never drops below 14 px in the floor view', () => {
    for (const [w, h] of [[1280, 720], [374, 423]] as const)
      expect(sizeAt(floorFraming(['coin', 'dice']), w, h)).toBe(POPUP_FLOOR_MIN_PX);
  });

  it('grows the floor minimum in as the view pulls back, without a jump', () => {
    const near = popupFontPx(374 / TABLE_BOX.w, TABLE_BOX.w);
    const nudged = popupFontPx(374 / (TABLE_BOX.w + 10), TABLE_BOX.w + 10);
    expect(Math.abs(nudged - near)).toBeLessThan(0.2);
  });

  it('does not shrink a big popup to the minimum', () => {
    expect(popupFontPx(2, 5400)).toBeGreaterThan(POPUP_FLOOR_MIN_PX);
  });
});
