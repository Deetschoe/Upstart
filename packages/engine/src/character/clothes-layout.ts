/**
 * Where everything on the top lives in its one texture.
 *
 * The body panels are cut the way a tailor would: arc length around the chest is texture x and
 * height is texture y, at the same pixels per metre, so a circle in the texture is a circle on
 * the chest however wide the player made themselves.
 */

import type { PrintArea } from './look.js';

/** The largest texture `CLAUDE.md` §4 allows, and the shirt is what deserves it. */
export const CLOTHES_TEXTURE_SIZE = 1024;

/** Front and back: 1000 px/m is what two panels abreast leave once the sides are folded in. */
export const BODY_PX_PER_M = 1000;
/** The upper arm carries a print, so it gets nearly what the chest does. */
export const SLEEVE_PX_PER_M = 900;
/** The forearm is one colour and a cuff. Squeezed, or a long sleeve would not fit at all. */
export const FOREARM_PX_PER_M = 340;

export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const BODY_PANEL_HEIGHT = 650;
export const FRONT_PANEL: PixelRect = Object.freeze({
  x: 0,
  y: 0,
  width: 512,
  height: BODY_PANEL_HEIGHT,
});
export const BACK_PANEL: PixelRect = Object.freeze({
  x: 512,
  y: 0,
  width: 512,
  height: BODY_PANEL_HEIGHT,
});
export const LEFT_SLEEVE_PANEL: PixelRect = Object.freeze({
  x: 0,
  y: BODY_PANEL_HEIGHT,
  width: 320,
  height: CLOTHES_TEXTURE_SIZE - BODY_PANEL_HEIGHT,
});
export const RIGHT_SLEEVE_PANEL: PixelRect = Object.freeze({
  x: 320,
  y: BODY_PANEL_HEIGHT,
  width: 320,
  height: CLOTHES_TEXTURE_SIZE - BODY_PANEL_HEIGHT,
});
/** Flat swatches: hood, collar, cuffs, lining. One colour each, so they need no detail. */
export const SWATCH_PANEL: PixelRect = Object.freeze({
  x: 640,
  y: BODY_PANEL_HEIGHT,
  width: 384,
  height: CLOTHES_TEXTURE_SIZE - BODY_PANEL_HEIGHT,
});

/**
 * What each print area covers. Front and back run from just under the collar to just above the
 * hem and from side seam to side seam, so one picture can fill the shirt. A sleeve's is a square
 * on the outside of the upper arm, which is the only part of a sleeve anybody sees.
 *
 * Front and back sit at the same height, so two pictures meet along the shoulder seam.
 */
export const PRINT_RECTS: Readonly<Record<PrintArea, PixelRect>> = Object.freeze({
  front: Object.freeze({ x: 4, y: 48, width: 504, height: 576 }),
  back: Object.freeze({ x: 516, y: 48, width: 504, height: 576 }),
  'left-sleeve': Object.freeze({ x: 88, y: 714, width: 144, height: 144 }),
  'right-sleeve': Object.freeze({ x: 408, y: 714, width: 144, height: 144 }),
});

/**
 * Width over height of each print area, for anything that draws one flat. `x` and `y` of a
 * layer are fractions of the area's own width and height, and `scale` is a fraction of its
 * *width*, so an editor that assumes a square puts a picture where the shirt will not.
 */
export const PRINT_ASPECT: Readonly<Record<PrintArea, number>> = Object.freeze({
  front: PRINT_RECTS.front.width / PRINT_RECTS.front.height,
  back: PRINT_RECTS.back.width / PRINT_RECTS.back.height,
  'left-sleeve': PRINT_RECTS['left-sleeve'].width / PRINT_RECTS['left-sleeve'].height,
  'right-sleeve': PRINT_RECTS['right-sleeve'].width / PRINT_RECTS['right-sleeve'].height,
});

export interface PrintSpot {
  readonly area: PrintArea;
  /** 0..1 within the area, `y` downwards, as {@link PrintLayer} stores it. */
  readonly x: number;
  readonly y: number;
}

/**
 * The print area under a point on the shirt, from the texture coordinate a raycast reports.
 *
 * A click on the garment but outside every area is clamped to the nearest one on the same
 * panel: the player pointed at the belly, and "somewhere on the front" is what they meant.
 */
export function printAreaAt(uv: { readonly x: number; readonly y: number }): PrintSpot | null {
  const px = uv.x * CLOTHES_TEXTURE_SIZE;
  const py = (1 - uv.y) * CLOTHES_TEXTURE_SIZE;
  let area: PrintArea;
  if (py < BODY_PANEL_HEIGHT) {
    area = px < BACK_PANEL.x ? 'front' : 'back';
  } else if (px < RIGHT_SLEEVE_PANEL.x) {
    area = 'left-sleeve';
  } else if (px < SWATCH_PANEL.x) {
    area = 'right-sleeve';
  } else {
    return null;
  }
  const rect = PRINT_RECTS[area];
  const clamp = (value: number): number => Math.min(1, Math.max(0, value));
  return {
    area,
    x: clamp((px - rect.x) / rect.width),
    y: clamp((py - rect.y) / rect.height),
  };
}
