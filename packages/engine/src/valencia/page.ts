/**
 * The one picture all of Valencia Street is dressed from: the names over the shops, the little
 * signs over the pavement, what is behind each window and what lies in it.
 *
 * One canvas and one material for the whole street, so that its shops are a few draws and not one
 * each. Coordinates are the canvas's own units, 1024 to a side, y down.
 */

import type { Brush } from '../places/sheet.js';
import { uvOf, type Picture } from '../sights/picture.js';
import type { Uv } from '../sights/scene.js';

import { BACKDROPS, backdropOf, SCOOPS } from './backdrops.js';
import { drawIcon } from './icons.js';
import { css, letter } from './lettering.js';
import { drawPolaroids } from './polaroids.js';
import { CREAMERY, SHOPS, type Goods, type Shop } from './shops.js';
import { drawArtwork, drawBoard, drawCover, drawMural, drawPatch, drawPoster, drawRecord, drawSpines } from './prints.js'; // prettier-ignore

/** Fine enough to read a name from the kerb. */
export const PAGE_PX = 2048;

const SIGN = Object.freeze({ w: 256, h: 32, across: 4, y: 0 });
const HANG = Object.freeze({ side: 56, across: 18, y: 352 });
const BACK = Object.freeze({ w: 128, h: 80, across: 8, y: 520 });
const COVER = Object.freeze({ w: 32, h: 44, across: 8, x: 0, y: 680, count: 16 });
const SPINES = Object.freeze({ x: 0, y: 768, w: 256, h: 44 });
const RECORD = Object.freeze({ side: 44, x: 256, y: 680, count: 8 });
const POSTER = Object.freeze({ w: 44, h: 66, x: 256, y: 724, count: 6 });
const BOARD = Object.freeze({ w: 44, h: 66, x: 520, y: 724, count: 2 });
const MURAL = Object.freeze({ x: 608, y: 680, w: 256, h: 120 });
const ART = Object.freeze({ x: 864, y: 680, w: 128, h: 96 });
/** Sewn on an orange suit: nobody's space agency. */
const PATCH = Object.freeze({ side: 64, x: 0, y: 820 });
/** The shop round the corner has its own corner of the page: the rows above are full. */
const CORNER = Object.freeze({
  sign: Object.freeze({ x: 256, y: 804, w: 256, h: 32 }),
  hang: Object.freeze({ x: 520, y: 804, w: 56, h: 56 }),
  back: Object.freeze({ x: 256, y: 840, w: 128, h: 80 }),
  dogs: Object.freeze({ x: 400, y: 864, w: 256, h: 96 }),
});
const WHITE = Object.freeze({ x: 1000, y: 1000, w: 16, h: 16 });

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
const uvIn = ({ x, y, w, h }: Box): Uv => uvOf(x, y, w, h);

const signBox = (n: number): Box => ({
  x: (n % SIGN.across) * SIGN.w,
  y: SIGN.y + Math.floor(n / SIGN.across) * SIGN.h,
  w: SIGN.w,
  h: SIGN.h,
});
const hangBox = (n: number): Box => ({
  x: (n % HANG.across) * HANG.side,
  y: HANG.y + Math.floor(n / HANG.across) * HANG.side,
  w: HANG.side,
  h: HANG.side,
});
const backBox = (n: number): Box => ({
  x: (n % BACK.across) * BACK.w,
  y: BACK.y + Math.floor(n / BACK.across) * BACK.h,
  w: BACK.w,
  h: BACK.h,
});
const coverBox = (n: number): Box => ({
  x: COVER.x + (n % COVER.across) * COVER.w,
  y: COVER.y + Math.floor((n % COVER.count) / COVER.across) * COVER.h,
  w: COVER.w,
  h: COVER.h,
});
const inRow = (row: Box, count: number, n: number): Box => ({
  ...row,
  x: row.x + (n % count) * row.w,
});
const recordBox = (n: number): Box =>
  inRow({ ...RECORD, w: RECORD.side, h: RECORD.side }, RECORD.count, n);

/** A corner of the canvas that is left blank: for whatever is only paint. */
export const BLANK: Uv = uvIn(WHITE);
export const signUv = (shop: Shop): Uv =>
  uvIn(shop === CREAMERY ? CORNER.sign : signBox(SHOPS.indexOf(shop)));
export const hangUv = (shop: Shop): Uv =>
  uvIn(shop === CREAMERY ? CORNER.hang : hangBox(SHOPS.indexOf(shop)));
export const backUv = (goods: Goods): Uv =>
  uvIn(goods === 'scoops' ? CORNER.back : backBox(backdropOf(goods)));
/** Everybody's dog who ever stood in that line. */
export const DOGS_UV: Uv = uvIn(CORNER.dogs);
export const coverUv = (n: number): Uv => uvIn(coverBox(n));
export const recordUv = (n: number): Uv => uvIn(recordBox(n));
export const posterUv = (n: number): Uv => uvIn(inRow(POSTER, POSTER.count, n));
export const boardUv = (n: number): Uv => uvIn(inRow(BOARD, BOARD.count, n));
export const SPINES_UV: Uv = uvIn(SPINES);
export const MURAL_UV: Uv = uvIn(MURAL);
export const ART_UV: Uv = uvIn(ART);

const patchBox = (n: number): Box => ({
  x: PATCH.x + n * PATCH.side,
  y: PATCH.y,
  w: PATCH.side,
  h: PATCH.side,
});
export const PATCH_UV = Object.freeze({
  planet: uvIn(patchBox(0)),
  comet: uvIn(patchBox(1)),
  scope: uvIn(patchBox(2)),
  name: uvIn({ ...patchBox(3), h: PATCH.side / 2 }),
});

/** A part of a picture, as fractions of it from its lower left. */
export function partOf(
  [u0, v0, u1, v1]: Uv,
  left: number,
  low: number,
  right: number,
  high: number,
): Uv {
  const [w, h] = [u1 - u0, v1 - v0];
  return [u0 + w * left, v0 + h * low, u0 + w * right, v0 + h * high];
}

/** Paints all of it, stopping often enough that no frame has much of it. */
export function* paintPage(picture: Picture): Generator<undefined, void> {
  const draw = ({ x, y, w, h }: Box, paint: (c: Brush, w: number, h: number) => void): void => {
    picture.draw(x, y, w, h, (c) => {
      paint(c, w, h);
    });
  };
  const signs = SHOPS.map((shop, n) => ({ shop, sign: signBox(n), hang: hangBox(n) }));
  for (const { shop, sign, hang } of [...signs, { shop: CREAMERY, ...CORNER }]) {
    draw(sign, (c, w, tall) => {
      c.fillStyle = css(shop.sign.ground);
      c.fillRect(0, 0, w, tall);
      letter(c, shop.name, shop.sign.hand, css(shop.sign.ink), w, tall);
    });
    yield;
    draw(hang, (c, side) => {
      drawIcon(c, shop.goods, css(shop.sign.ink), css(shop.sign.ground), side);
    });
    yield;
  }
  draw(CORNER.back, SCOOPS);
  draw(CORNER.dogs, drawPolaroids);
  yield;
  for (const [n, paint] of BACKDROPS.entries()) {
    draw(backBox(n), paint);
    yield;
  }
  for (let n = 0; n < COVER.count; n += 1) draw(coverBox(n), (c, w, tall) => { drawCover(c, w, tall, n); }); // prettier-ignore
  yield;
  for (let n = 0; n < RECORD.count; n += 1) draw(recordBox(n), (c, w) => { drawRecord(c, w, n); }); // prettier-ignore
  draw(SPINES, drawSpines);
  yield;
  for (let n = 0; n < POSTER.count; n += 1) draw(inRow(POSTER, POSTER.count, n), (c, w, tall) => { drawPoster(c, w, tall, n); }); // prettier-ignore
  for (let n = 0; n < BOARD.count; n += 1) draw(inRow(BOARD, BOARD.count, n), (c, w, tall) => { drawBoard(c, w, tall, n); }); // prettier-ignore
  yield;
  draw(MURAL, drawMural);
  yield;
  draw(ART, drawArtwork);
  for (let n = 0; n < 4; n += 1) draw(patchBox(n), (c, w) => { drawPatch(c, w, n); }); // prettier-ignore
}
