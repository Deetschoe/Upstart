/**
 * Builds the front of one real shop: a shallow box before the wall of its house, open towards the
 * street, with the window floor, the door, the board with the name, the awning and the sign that
 * hangs over the pavement.
 *
 * Local `+z` is the street and `+x` the right hand of somebody looking at it. Nought is the floor
 * of the house. Everything is cut out of the street's own picture (`page.ts`), plain paint too, so
 * that a front is never more than a piece of one mesh.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';

import { ART_UV, backUv, BLANK, hangUv, MURAL_UV, partOf, signUv } from './page.js';
import { round } from './round.js';
import type { Awning, Shop } from './shops.js';

/** How far the windows stand out of the wall. */
export const OUT_M = 0.5;
/** The front goes this far under the pavement, which slopes. */
const FOOT_M = -0.5;
export const SILL_M = 0.56;
const HEAD_M = 2.94;
const TOP_M = 3.62;
const TRANSOM_M = 2.36;
const POST_M = 0.26;
const DOOR_M = 1.12;
/** Wide enough for the leaf of a room, which hangs in it: see `places/street-fronts.ts`. */
const ROOM_DOOR_M = 1.28;

const doorOf = (shop: Shop): number => (shop.room === undefined ? DOOR_M : ROOM_DOOR_M);

export const paint = (hex: number): Paint => ({ uv: BLANK, hex });
export const picture = (uv: NonNullable<Paint['uv']>, hex = 0xffffff): Paint => ({ uv, hex });
/** The same colour with more or less light on it. */
export function shaded(hex: number, by: number): number {
  const part = (shift: number): number =>
    Math.max(0, Math.min(255, Math.round(((hex >> shift) & 255) * by))) << shift;
  return part(16) | part(8) | part(0);
}

export interface Span {
  readonly x0: number;
  readonly x1: number;
}

export interface Plan {
  readonly windows: readonly Span[];
  readonly doorX: number;
}

/** Where the door and the windows are in a front of a width. */
export function planOf(shop: Shop, wide: number): Plan {
  const half = wide / 2 - POST_M;
  const wideM = doorOf(shop);
  const d = wideM / 2;
  if (shop.door === 'middle') {
    return { doorX: 0, windows: [{ x0: -half, x1: -d }, { x0: d, x1: half }] }; // prettier-ignore
  }
  const side = shop.door === 'left' ? -1 : 1;
  const doorX = side * (half - d);
  return { doorX, windows: [side < 0 ? { x0: -half + wideM, x1: half } : { x0: -half, x1: half - wideM }] }; // prettier-ignore
}

/** What of a front shines after dark: the first and the last triangle of it. */
export interface Lit {
  readonly from: number;
  readonly to: number;
  /** The share of the lamplight it takes. Something pale would burn out in all of it. */
  readonly share?: number;
}

/** How much light a thing takes that is painted like this: all of it when dark, a third when white. */
function shareOf(hex: number): number {
  const light = ((hex >> 16) & 255) * 0.3 + ((hex >> 8) & 255) * 0.59 + (hex & 255) * 0.11;
  return 1 - 0.68 * Math.max(0, Math.min(1, (light - 90) / 140));
}
/** Rooms with white walls. */
const PALE_ROOMS: ReadonlySet<Shop['goods']> = new Set([
  'icecream',
  'bikes',
  'eyewear',
  'scoops',
  'shoes',
]);

/**
 * @param isHung The door is hung by the room behind it, which also shows what is through it.
 * @returns The triangles that are lit from inside.
 */
export function buildFront(
  b: PlaceBuilder,
  shop: Shop,
  wide: number,
  upTo: number,
  isHung = false,
): Lit[] {
  const lit: Lit[] = [];
  const room = PALE_ROOMS.has(shop.goods) ? 0.5 : 1;
  const shine = (make: () => void, share = room): void => {
    const from = b.triangles;
    make();
    lit.push({ from, to: b.triangles, share });
  };
  const { windows, doorX } = planOf(shop, wide);
  const body = paint(shop.body);
  const trim = paint(shop.trim);
  const dark = paint(shaded(shop.body, 0.62));
  b.flush = true;

  // Two posts, the board over everything, and a moulding on top of it.
  for (const side of [-1, 1]) {
    const x = side * (wide / 2 - POST_M / 2);
    b.box(x, FOOT_M, OUT_M / 2 + 0.03, POST_M, HEAD_M - FOOT_M, OUT_M + 0.06, body);
    b.box(x, 0.05, OUT_M + 0.075, POST_M * 0.6, HEAD_M - 0.35, 0.03, trim);
  }
  // The face of the board is what a box lays first. It is lit along with the name on it, or the
  // name would stand on a patch of another colour.
  const board = shareOf(shop.sign.ground);
  lit.push({ from: b.triangles, to: b.triangles + 2, share: board });
  b.box(0, HEAD_M, OUT_M / 2 + 0.02, wide, TOP_M - HEAD_M, OUT_M + 0.04, paint(shop.sign.ground));
  b.box(0, TOP_M, OUT_M / 2 + 0.06, wide + 0.1, 0.1, OUT_M + 0.16, trim);
  b.box(0, HEAD_M - 0.07, OUT_M / 2 + 0.05, wide, 0.07, OUT_M + 0.1, trim);
  const high = Math.min(0.6, (wide - 0.7) / 8);
  shine(() => {
    b.panel(0, (HEAD_M + TOP_M - high) / 2, OUT_M + 0.05, high * 8, high, picture(signUv(shop)));
  }, board); // prettier-ignore

  const back = backUv(shop.goods);
  const whole = wide - 2 * POST_M;
  const share = (x: number): number => (x + whole / 2) / whole;
  const behind = (x0: number, x1: number, y0: number, y1: number): Paint =>
    picture(partOf(back, share(x0), (y0 - 0.3) / 2.7, share(x1), (y1 - 0.3) / 2.7));

  for (const { x0, x1 } of windows) {
    const [mid, w] = [(x0 + x1) / 2, x1 - x0];
    b.box(mid, FOOT_M, OUT_M / 2, w, SILL_M - 0.06 - FOOT_M, OUT_M, paint(shop.base));
    b.box(mid, 0.12, OUT_M + 0.01, w - 0.36, 0.28, 0.02, dark);
    b.box(mid, SILL_M - 0.06, OUT_M / 2 + 0.03, w, 0.06, OUT_M + 0.06, trim);
    shine(() => {
      if (shop.goods === 'film') b.panel(mid, SILL_M, 0.2, w, HEAD_M - SILL_M, picture(ART_UV));
      else b.panel(mid, SILL_M, 0.03, w, HEAD_M - SILL_M, behind(x0, x1, SILL_M, HEAD_M));
    });
    const panes = Math.max(1, Math.round(w / 1.5));
    for (let n = 0; n <= panes; n += 1) {
      const x = x0 + (w * n) / panes;
      const inset = n === 0 ? 0.03 : n === panes ? -0.03 : 0;
      b.box(x + inset, SILL_M, OUT_M - 0.03, 0.055, HEAD_M - SILL_M, 0.06, trim);
    }
    b.box(mid, TRANSOM_M, OUT_M - 0.03, w, 0.05, 0.05, trim);
  }
  door(b, shop, doorX, shine, behind, isHung);
  if (shop.awning !== null) awning(b, shop.awning, wide);
  if (shop.hangs) hanging(b, shop, wide, shine);
  if (shop.goods === 'pirate') above(b, wide, upTo);
  if (shop.goods === 'film') tiles(b, windows);
  if (shop.goods === 'scoops') round(b, shop, wide, { paint, picture }, shine, picture(back));
  if (shop.gables === true) gables(b, wide, upTo);
  b.flush = false;
  return lit;
}

/** Set back between the windows, with a pane in it. */
function door(
  b: PlaceBuilder,
  shop: Shop,
  x: number,
  shine: (make: () => void) => void,
  behind: (x0: number, x1: number, y0: number, y1: number) => Paint,
  isHung: boolean,
): void {
  const wide = doorOf(shop);
  const half = wide / 2;
  const jamb = paint(shaded(shop.body, 0.8));
  const leaf = paint(shop.trim);
  for (const side of [-1, 1]) {
    const at = x + side * (half - 0.001);
    // The two ends of the windows beside it, seen from the doorway.
    const [near, far] = side < 0 ? [0.04, OUT_M] : [OUT_M, 0.04];
    b.quad([at, FOOT_M, far], [at, FOOT_M, near], [at, HEAD_M, near], [at, HEAD_M, far], jamb);
  }
  b.box(x, FOOT_M, OUT_M / 2, wide, 0.03 - FOOT_M, OUT_M, paint(0x8d877b));
  if (isHung) {
    // Dark, for when nobody is in: by day the picture of the room hangs in front of it.
    b.panel(x, 0.03, 0.1, wide, 2.33, paint(shaded(shop.body, 0.3)));
    b.box(x, 2.32, 0.31, wide, 0.07, 0.08, leaf);
    shine(() => {
      b.panel(x, 2.39, 0.29, wide, HEAD_M - 2.39, behind(x - half, x + half, 2.3, HEAD_M));
    });
    return;
  }
  b.box(x, 0.03, 0.08, wide - 0.1, 2.2, 0.06, leaf);
  shine(() => {
    b.panel(x, 0.85, 0.12, wide - 0.4, 1.22, behind(x - 0.36, x + 0.36, 0.85, 2.07));
    b.panel(x, 2.3, 0.06, wide - 0.1, HEAD_M - 2.36, behind(x - 0.5, x + 0.5, 2.3, HEAD_M));
  });
  b.box(x + half - 0.24, 0.95, 0.14, 0.035, 0.42, 0.05, paint(0xd8c27a));
}

const AWNING_TOP_M = 2.98;
const STRIP_M = 0.46;

function awning(b: PlaceBuilder, { cut, cloth, stripe }: Awning, wide: number): void {
  const w = wide - 0.3;
  const strips =
    stripe === undefined && cut !== 'scallop' ? 1 : Math.round(w / STRIP_M / 2) * 2 + 1;
  const [out, drop] = cut === 'flat' ? [0.5, 0.05] : cut === 'dome' ? [1.05, 0.62] : [1.25, 0.52];
  const wing = cut === 'flat' ? 0.16 : 0.24;
  const front = OUT_M + out;
  const [top, low] = [AWNING_TOP_M, AWNING_TOP_M - drop];
  const steps = cut === 'dome' ? 4 : 1;
  const section: readonly (readonly [number, number])[] = Array.from(
    { length: steps + 1 },
    (_, n) => {
      const turn = ((n / steps) * Math.PI) / 2;
      return cut === 'dome'
        ? [OUT_M + 0.05 + Math.sin(turn) * out, top - (1 - Math.cos(turn)) * drop]
        : [OUT_M + 0.05 + (n / steps) * out, top - (n / steps) * drop];
    },
  );
  for (let n = 0; n < strips; n += 1) {
    const hex = stripe !== undefined && n % 2 === 1 ? stripe : cloth;
    const [upper, under] = [paint(hex), paint(shaded(hex, 0.55))];
    const [x0, x1] = [-w / 2 + (w * n) / strips, -w / 2 + (w * (n + 1)) / strips];
    for (let k = 0; k < steps; k += 1) {
      const [z0, y0] = section[k] ?? [0, 0];
      const [z1, y1] = section[k + 1] ?? [0, 0];
      b.quad([x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0], upper);
      if (n === 0 || steps === 1) b.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], under); // prettier-ignore
    }
    const z = front + 0.05;
    if (cut === 'scallop') {
      const m = (x0 + x1) / 2;
      b.quad([x0, low - wing * 0.45, z], [x1, low - wing * 0.45, z], [x1, low, z], [x0, low, z], upper); // prettier-ignore
      b.triangle([m, low - wing, z], [x1, low - wing * 0.45, z], [x0, low - wing * 0.45, z], upper);
    } else {
      b.quad([x0, low - wing, z], [x1, low - wing, z], [x1, low, z], [x0, low, z], upper);
    }
  }
  // Its two cheeks, from both sides.
  const side = paint(shaded(cloth, 0.8));
  for (const end of [-1, 1]) {
    const x = (end * w) / 2;
    const [a, c, d]: readonly [Point, Point, Point] = [[x, top, OUT_M + 0.05], [x, low, OUT_M + 0.05], [x, low, front + 0.05]]; // prettier-ignore
    if (cut === 'flat') continue;
    b.triangle(a, c, d, side);
    b.triangle(a, d, c, side);
  }
}

const HANG_M = 0.72;

/** The little sign on its bracket. It has two faces, one for either way along the street. */
function hanging(
  b: PlaceBuilder,
  shop: Shop,
  wide: number,
  shine: (make: () => void) => void,
): void {
  // Clear of the awning, at the end away from the door.
  const x = (shop.door === 'left' ? 1 : -1) * (wide / 2 - 0.13);
  const y = shop.awning === null ? 2.42 : 3.2;
  const z = OUT_M + 0.32 + HANG_M / 2;
  const iron = paint(0x26272b);
  b.flush = false;
  b.box(x, y + HANG_M + 0.06, OUT_M + 0.6, 0.04, 0.04, 1.1, iron);
  b.box(x, y, z, 0.05, HANG_M, HANG_M, paint(shaded(shop.sign.ground, 0.8)));
  shine(() => {
    for (const turn of [Math.PI / 2, -Math.PI / 2]) {
      b.at(x, y, z, turn, () => {
        b.panel(0, 0.02, 0.03, HANG_M - 0.04, HANG_M - 0.04, picture(hangUv(shop)));
      });
    }
  });
  b.flush = true;
}

/** The wall over a shop, drawn on from end to end. */
function above(b: PlaceBuilder, wide: number, upTo: number): void {
  const low = TOP_M + 0.16;
  const w = wide - 0.3;
  const h = Math.min(upTo - low - 0.5, w * 0.62);
  if (h < 1.5) return;
  const [u0, , u1] = [0, 0, 1];
  const share = Math.min(1, h / (w * (120 / 256)));
  b.box(0, low, 0.8 / 2, w, h, 0.8, paint(0xf1ebdc), picture(partOf(MURAL_UV, u0, 0, u1, share)));
  // Little lamps along the top.
  for (let n = 0; n < 9; n += 1) {
    b.box(-w / 2 + (w * (n + 0.5)) / 9, low + h, 0.8, 0.09, 0.09, 0.09, paint(0xffd98a));
  }
}

/** Black tiles under the window, laid on edge and catching the light one by one. */
function tiles(b: PlaceBuilder, windows: readonly Span[]): void {
  const TILE_M = 0.235;
  for (const { x0, x1 } of windows) {
    const count = Math.floor((x1 - x0) / TILE_M);
    const step = (x1 - x0) / count;
    for (let k = 0; k < count * 2; k += 1) {
      const [n, row] = [k % count, Math.floor(k / count)];
      const hex = [0x2b2d33, 0x1c1d22, 0x383b43][(n * 5 + row * 7) % 3] ?? 0x1c1d22;
      b.panel(x0 + (n + 0.5) * step, 0.04 + row * 0.23, OUT_M + 0.025, step - 0.02, 0.21, paint(hex)); // prettier-ignore
    }
  }
}

/** Half-timbered, with two gables on the wall over the shop. */
function gables(b: PlaceBuilder, wide: number, upTo: number): void {
  const low = TOP_M + 0.14;
  const top = upTo + 0.35;
  const eaves = Math.max(low + 1.6, top - wide * 0.3);
  const out = 0.16;
  const [plaster, wood] = [paint(0xf3ead6), paint(0x4a3226)];
  b.box(0, low, out / 2, wide - 0.1, eaves - low, out, plaster);
  const w = (wide - 0.1) / 2;
  /** A beam between two points of the wall. */
  const beam = (x0: number, y0: number, x1: number, y1: number, thick = 0.17): void => {
    const long = Math.hypot(x1 - x0, y1 - y0);
    const [nx, ny] = [((y0 - y1) / long) * (thick / 2), ((x1 - x0) / long) * (thick / 2)];
    const z = out + 0.07;
    const [p, q, r, s]: readonly [Point, Point, Point, Point] = [[x0 - nx, y0 - ny, z], [x1 - nx, y1 - ny, z], [x1 + nx, y1 + ny, z], [x0 + nx, y0 + ny, z]]; // prettier-ignore
    b.quad(p, q, r, s, wood);
    b.quad([p[0], p[1], 0.1], [q[0], q[1], 0.1], q, p, wood);
    b.quad(s, r, [r[0], r[1], 0.1], [s[0], s[1], 0.1], wood);
  };
  for (const side of [-1, 1]) {
    const x = (side * w) / 2;
    b.triangle([x - w / 2, eaves, out], [x + w / 2, eaves, out], [x, top, out], plaster);
    beam(x - w / 2 - 0.12, eaves - 0.1, x, top, 0.24);
    beam(x, top, x + w / 2 + 0.12, eaves - 0.1, 0.24);
    beam(x, eaves, x, top - 0.2);
    beam(x - w / 4, eaves, x - w / 4, eaves + (top - eaves) * 0.45);
    beam(x + w / 4, eaves, x + w / 4, eaves + (top - eaves) * 0.45);
    // Its window, with a lit room or a drawn curtain in it.
    const [ww, wh] = [Math.min(1.5, w * 0.42), Math.min(1.5, eaves - low - 0.7)];
    b.box(x, low + 0.42, out + 0.03, ww + 0.22, wh + 0.22, 0.12, wood);
    b.panel(x, low + 0.53, out + 0.1, ww, wh, paint(0x7fa3ad));
    b.box(x, low + 0.53, out + 0.11, 0.06, wh, 0.04, paint(0xf3ead6));
    b.box(x, low + 0.53 + wh * 0.55, out + 0.11, ww, 0.06, 0.04, paint(0xf3ead6));
    for (const end of [-1, 1]) {
      const foot = x + end * (w / 2 - 0.12);
      beam(foot, low, foot, eaves);
      beam(foot, low + 0.1, x + end * (ww / 2 + 0.16), eaves - 0.1, 0.13);
    }
  }
  beam(-wide / 2 + 0.05, eaves, wide / 2 - 0.05, eaves);
  beam(-wide / 2 + 0.05, low + 0.1, wide / 2 - 0.05, low + 0.1);
}
