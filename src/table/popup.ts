import { TABLE_BOX } from '@/table/floor';

/** Popup text is this many world units tall in a table view, as on the old flat table (1280 units wide). */
const POPUP_UNITS = 28;
const OLD_VIEW_W = 1280;
/** The smallest the text gets in the floor view, where tables are far away. */
export const POPUP_FLOOR_MIN_PX = 14;

/**
 * The popup text's size in CSS pixels, for a camera showing `pxPerUnit` pixels
 * per screen unit and a view box `boxW` wide. In a table view it matches the old
 * flat table's size at the same canvas size exactly when the box's width limits
 * the view (canvas narrower than 5:3), and is about 6% smaller when its height
 * does. The further the view pulls back towards the floor view, the more the
 * {@link POPUP_FLOOR_MIN_PX} floor applies.
 */
export function popupFontPx(pxPerUnit: number, boxW: number): number {
  const size = POPUP_UNITS * pxPerUnit * TABLE_BOX.w / OLD_VIEW_W;
  const floorShare = Math.min(1, Math.max(0, (boxW - TABLE_BOX.w) / TABLE_BOX.w));
  return Math.max(size, POPUP_FLOOR_MIN_PX * floorShare);
}
