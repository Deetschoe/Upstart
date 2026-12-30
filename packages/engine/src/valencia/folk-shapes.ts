/**
 * The people of Valencia Street in ten stiff pieces each: a head, a body, two arms and two legs
 * of two pieces. What they wear is all in the colours and a few shapes laid over the pieces.
 *
 * Local `+z` is the way they face, `+x` their left. Every piece is built round the joint it
 * turns about, hanging down from it or, for the body and the head, standing on it.
 */

import { dice } from '../places/sheet.js';
import { PlaceBuilder, type Paint, type Point } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';

import { PATCH_UV } from './page.js';
import { paint, picture, shaded } from './shopfront.js';

/** Metres between the joints of somebody of ordinary height. */
export const BONES = Object.freeze({
  hip: 0.91,
  hipOut: 0.09,
  thigh: 0.43,
  shin: 0.42,
  shoulder: 0.47,
  shoulderOut: 0.185,
  upperArm: 0.28,
  neck: 0.53,
});

export type Hair = 'short' | 'long' | 'bun' | 'curls' | 'bald' | 'beanie' | 'cap';
export type Holds = 'cup' | 'guitar' | 'phone' | 'bag' | 'loaf' | 'cone';

export interface Clothes {
  readonly skin: number;
  readonly hair: number;
  readonly cut: Hair;
  readonly beard?: boolean;
  readonly top: number;
  /** An open jacket shows this down its front. */
  readonly under?: number;
  readonly legs: number;
  readonly shoes: number;
  readonly skirt?: number;
  readonly scarf?: number;
  readonly hat?: number;
  readonly pack?: number;
  readonly holds?: Holds;
  /** What is in the cone. */
  readonly scoop?: number;
  readonly glasses?: boolean;
  /** Bare from the elbow down. */
  readonly shortSleeves?: boolean;
  /** Overalls for somebody who would rather be in orbit. */
  readonly isSuit?: boolean;
}

/** Which joints it has: ten pieces of a person, seven of a dog, or one stiff one. */
export type Rig = 'person' | 'dog' | 'thing';

/** Somebody's corners, piece after piece, with where each piece ends. */
export interface Figure {
  readonly rig: Rig;
  readonly position: Float32Array;
  readonly colour: Float32Array;
  readonly uv: Float32Array;
  /** The first corner of every piece, and after the last one the number of corners. */
  readonly starts: readonly number[];
}

type Section = readonly [y: number, wide: number, deep: number, z?: number];

/** Rings of an oval one over the other, from the bottom up, closed at both ends. */
export function tube(b: PlaceBuilder, x: number, sections: readonly Section[], hex: Paint, sides = 7): void {
  const at = (k: number, n: number): Point => {
    const [y, w, d, z = 0] = sections[k] ?? [0, 0, 0];
    const turn = ((n + 0.5) / sides) * Math.PI * 2;
    return [x + Math.sin(turn) * w, y, z + Math.cos(turn) * d];
  };
  const last = sections.length - 1;
  const [low, high] = [sections[0], sections[last]];
  for (let n = 0; n < sides; n += 1) {
    for (let k = 0; k < last; k += 1) b.quad(at(k, n), at(k, n + 1), at(k + 1, n + 1), at(k + 1, n), hex);
    if (low !== undefined && low[1] > 0.02) b.triangle([x, low[0], low[3] ?? 0], at(0, n + 1), at(0, n), hex);
    if (high !== undefined && high[1] > 0.02) b.triangle([x, high[0], high[3] ?? 0], at(last, n), at(last, n + 1), hex);
  }
} // prettier-ignore

function head(b: PlaceBuilder, c: Clothes): void {
  const skin = paint(c.skin);
  const hair = paint(c.hair);
  const y = 0.17;
  tube(b, 0, [[-0.06, 0.052, 0.055, -0.005], [0.05, 0.05, 0.055]], skin, 6); // prettier-ignore
  tube(
    b,
    0,
    [
      [y - 0.13, 0.045, 0.05, 0.02],
      [y - 0.085, 0.082, 0.09, 0.008],
      [y - 0.01, 0.102, 0.112, 0],
      [y + 0.06, 0.1, 0.112, -0.004],
      [y + 0.12, 0.066, 0.075, -0.01],
      [y + 0.14, 0.01, 0.01, -0.012],
    ],
    skin,
    9,
  );
  // A nose, ears, and eyes that can be read from across the street.
  b.triangle([-0.016, y - 0.035, 0.106], [0.016, y - 0.035, 0.106], [0, y - 0.03, 0.135], paint(shaded(c.skin, 0.8))); // prettier-ignore
  b.triangle([-0.016, y - 0.035, 0.106], [0, y - 0.03, 0.135], [0, y + 0.018, 0.108], skin);
  b.triangle([0.016, y - 0.035, 0.106], [0, y + 0.018, 0.108], [0, y - 0.03, 0.135], skin);
  for (const side of [-1, 1]) {
    b.box(side * 0.104, y - 0.035, -0.005, 0.018, 0.045, 0.03, paint(shaded(c.skin, 0.9)));
    b.box(side * 0.038, y, 0.101, 0.017, 0.027, 0.012, paint(0x231c1a));
    b.box(side * 0.038, y + 0.042, 0.1, 0.034, 0.009, 0.012, paint(shaded(c.hair, 0.8)));
    if (c.glasses === true) {
      b.box(side * 0.038, y - 0.007, 0.112, 0.05, 0.005, 0.005, paint(0x2a2a2a));
      b.box(side * 0.038, y + 0.032, 0.112, 0.05, 0.005, 0.005, paint(0x2a2a2a));
      b.box(side * 0.063, y - 0.007, 0.112, 0.005, 0.044, 0.005, paint(0x2a2a2a));
    }
  }
  b.box(0, y - 0.074, 0.094, 0.044, 0.008, 0.012, paint(shaded(c.skin, 0.55)));
  if (c.beard === true) {
    tube(b, 0, [[y - 0.165, 0.03, 0.035, 0.05], [y - 0.12, 0.075, 0.078, 0.034], [y - 0.05, 0.103, 0.09, 0.01]], hair, 8); // prettier-ignore
    b.box(0, y - 0.058, 0.104, 0.066, 0.014, 0.016, hair);
    b.box(0, y - 0.076, 0.108, 0.036, 0.009, 0.012, paint(shaded(c.skin, 0.6)));
  }
  const cap = (grow: number, hex: Paint, back = 0.02): void => {
    tube(b, 0, [
      [y + 0.03, 0.108 + grow, 0.112 + grow, -back],
      [y + 0.09, 0.106 + grow, 0.116 + grow, -back * 0.5],
      [y + 0.14 + grow, 0.07 + grow, 0.078 + grow, -0.012],
      [y + 0.165 + grow, 0.012, 0.012, -0.015],
    ], hex, 9); // prettier-ignore
  };
  if (c.cut === 'beanie') {
    const hat = c.hat ?? 0xb8412f;
    cap(0.012, paint(hat), 0.012);
    tube(b, 0, [[y + 0.03, 0.124, 0.128, -0.008], [y + 0.065, 0.124, 0.13, -0.008]], paint(shaded(hat, 0.8)), 9); // prettier-ignore
  } else if (c.cut === 'cap') {
    const hat = c.hat ?? 0x37508c;
    cap(0.008, paint(hat), 0.012);
    b.box(0, y + 0.048, 0.15, 0.13, 0.014, 0.1, paint(shaded(hat, 0.8)));
  } else if (c.cut !== 'bald') cap(0.006, hair);
  if (c.cut === 'short' || c.cut === 'bald' || c.cut === 'cap') {
    // Down the back of the head, and shaved to a shadow for whoever has none.
    const low = c.cut === 'bald' ? paint(shaded(c.skin, 0.85)) : hair;
    tube(
      b,
      0,
      [
        [y - 0.07, 0.075, 0.05, -0.068],
        [y + 0.05, 0.1, 0.07, -0.052],
      ],
      low,
      7,
    );
  }
  if (c.cut === 'long' || (c.cut === 'beanie' && c.beard !== true)) {
    tube(b, 0, [[y - 0.27, 0.1, 0.035, -0.075], [y - 0.1, 0.118, 0.055, -0.066], [y + 0.07, 0.112, 0.08, -0.045]], hair, 8); // prettier-ignore
  }
  if (c.cut === 'bun') {
    tube(
      b,
      0,
      [
        [y - 0.07, 0.075, 0.05, -0.068],
        [y + 0.05, 0.1, 0.07, -0.052],
      ],
      hair,
      7,
    );
    ball(b, 0, y + 0.13, -0.1, [0.052, 0.05, 0.052], hair, 6, 4);
  }
  if (c.cut === 'curls') {
    for (let k = 0; k < 7; k += 1) {
      const turn = 0.9 + (k / 6) * 4.5;
      ball(b, Math.sin(turn) * 0.1, y + 0.03 + (k % 2) * 0.05, Math.cos(turn) * 0.1 - 0.02, [0.058, 0.062, 0.058], hair, 5, 4); // prettier-ignore
    }
    ball(b, 0, y + 0.12, -0.01, [0.1, 0.07, 0.1], hair, 7, 4);
  }
}

function body(b: PlaceBuilder, c: Clothes): void {
  const top = paint(c.top);
  tube(b, 0, [[-0.1, 0.145, 0.105], [0.02, 0.142, 0.102]], paint(c.skirt ?? c.legs), 8); // prettier-ignore
  tube(
    b,
    0,
    [
      [-0.03, 0.152, 0.112],
      [0.14, 0.142, 0.102, 0.004],
      [0.34, 0.178, 0.122, 0.006],
      [0.45, 0.165, 0.1],
      [0.51, 0.07, 0.065, -0.004],
    ],
    top,
    9,
  );
  if (c.under !== undefined) {
    b.quad([-0.045, 0, 0.114], [0.045, 0, 0.114], [0.055, 0.34, 0.13], [-0.055, 0.34, 0.13], paint(c.under)); // prettier-ignore
    b.quad([-0.055, 0.34, 0.13], [0.055, 0.34, 0.13], [0.05, 0.49, 0.075], [-0.05, 0.49, 0.075], paint(c.under)); // prettier-ignore
  }
  if (c.skirt !== undefined) {
    tube(b, 0, [[-0.5, 0.235, 0.2], [-0.2, 0.18, 0.145], [0.03, 0.146, 0.106]], paint(c.skirt), 9); // prettier-ignore
  }
  if (c.scarf !== undefined) {
    tube(b, 0, [[0.47, 0.1, 0.1], [0.51, 0.115, 0.115, 0.005], [0.56, 0.085, 0.09]], paint(c.scarf), 8); // prettier-ignore
    b.box(0.05, 0.24, 0.135, 0.07, 0.26, 0.03, paint(shaded(c.scarf, 0.9)));
  }
  if (c.pack !== undefined) {
    b.box(0, 0.06, -0.19, 0.27, 0.36, 0.15, paint(c.pack));
    b.box(0, 0.08, -0.275, 0.2, 0.16, 0.03, paint(shaded(c.pack, 0.8)));
    for (const side of [-1, 1]) {
      strut(
        b,
        [side * 0.1, 0.47, 0.07],
        [side * 0.11, 0.12, 0.13],
        0.03,
        paint(shaded(c.pack, 0.8)),
      );
    }
  }
  if (c.isSuit === true) suit(b);
  if (c.holds === 'guitar') guitar(b);
}

/** The ring at the neck, the box of knobs on the chest and patches of nobody's space agency. */
function suit(b: PlaceBuilder): void {
  const [steel, white] = [paint(0xd9dcdf), paint(0xf4f1e8)];
  tube(b, 0, [[0.475, 0.125, 0.12], [0.5, 0.135, 0.13], [0.535, 0.125, 0.12]], steel, 10); // prettier-ignore
  tube(
    b,
    0,
    [
      [-0.055, 0.158, 0.118],
      [-0.01, 0.158, 0.118],
    ],
    white,
    9,
  );
  b.box(0, -0.05, 0.118, 0.05, 0.035, 0.012, steel);
  b.box(0, 0.12, 0.135, 0.19, 0.12, 0.05, white);
  for (const [n, hex] of [0xc8372d, 0x2f6f9c, 0xe9b63c].entries()) {
    b.box(-0.06 + n * 0.06, 0.18, 0.163, 0.026, 0.026, 0.014, paint(hex));
  }
  b.box(0, 0.14, 0.163, 0.13, 0.02, 0.006, paint(0x33363c));
  b.panel(0.095, 0.29, 0.136, 0.085, 0.085, picture(PATCH_UV.planet));
  b.panel(-0.09, 0.3, 0.136, 0.1, 0.05, picture(PATCH_UV.name));
  // A hose from the chest to the pack, and the pack.
  strut(b, [-0.08, 0.16, 0.15], [-0.17, 0.2, 0.06], 0.026, steel);
  strut(b, [-0.17, 0.2, 0.06], [-0.15, 0.28, -0.12], 0.026, steel);
  b.box(0, 0.06, -0.165, 0.28, 0.4, 0.1, white);
  b.box(0, 0.14, -0.222, 0.18, 0.2, 0.02, paint(0xc9ccd0));
}

function guitar(b: PlaceBuilder): void {
  const wood = paint(0xc98a45);
  const side = paint(0x7a4526);
  // Lies across the belly, its neck up and out to his left.
  const along = (t: number, out: number, z: number): Point => [
    -0.12 + t * 0.94,
    0.02 + t * 0.34 + out,
    z,
  ];
  const outline: readonly (readonly [number, number])[] = [[-0.2, 0.07], [-0.12, 0.17], [0, 0.18], [0.1, 0.12], [0.18, 0.13], [0.26, 0.05]]; // prettier-ignore
  for (let k = 0; k + 1 < outline.length; k += 1) {
    const [[t0, w0], [t1, w1]] = [outline[k] ?? [0, 0], outline[k + 1] ?? [0, 0]];
    b.quad(along(t0, -w0, 0.245), along(t1, -w1, 0.245), along(t1, w1, 0.245), along(t0, w0, 0.245), wood); // prettier-ignore
    b.quad(along(t0, w0, 0.245), along(t1, w1, 0.245), along(t1, w1, 0.15), along(t0, w0, 0.15), side); // prettier-ignore
    b.quad(along(t0, -w0, 0.15), along(t1, -w1, 0.15), along(t1, -w1, 0.245), along(t0, -w0, 0.245), side); // prettier-ignore
  }
  b.box(0, 0.045, 0.247, 0.075, 0.075, 0.004, paint(0x2a1a12));
  strut(b, along(0.2, 0, 0.25), along(0.78, 0, 0.25), 0.045, paint(0x3a2419));
  strut(b, along(0.78, 0, 0.25), along(0.92, 0.01, 0.25), 0.07, side);
}

function arm(b: PlaceBuilder, c: Clothes, side: 1 | -1): void {
  const sleeve = paint(c.top);
  tube(b, 0, [[-BONES.upperArm, 0.042, 0.044], [-0.1, 0.052, 0.054], [0.035, 0.05, 0.055, -0.004]], sleeve, 6); // prettier-ignore
  if (c.isSuit !== true) return;
  b.at(side * 0.054, -0.13, 0, (side * Math.PI) / 2, () => {
    b.panel(0, -0.04, 0.004, 0.08, 0.08, picture(side > 0 ? PATCH_UV.comet : PATCH_UV.scope));
  });
}

function forearm(b: PlaceBuilder, c: Clothes, holds: Holds | undefined): void {
  const isBare = c.shortSleeves === true;
  const sleeve = paint(isBare ? c.skin : c.top);
  const hand = paint(c.isSuit === true ? 0xf4f1e8 : c.skin);
  tube(
    b,
    0,
    [
      [-0.21, 0.031, 0.033],
      [0.02, 0.043, 0.045],
    ],
    sleeve,
    6,
  );
  if (c.isSuit === true) tube(b, 0, [[-0.23, 0.045, 0.046], [-0.19, 0.045, 0.046]], paint(0x9aa0a6), 7); // prettier-ignore
  tube(b, 0, [[-0.315, 0.018, 0.026, 0.008], [-0.26, 0.026, 0.04, 0.004], [-0.2, 0.024, 0.03]], hand, 6); // prettier-ignore
  if (holds === 'cup') {
    // Upright when the forearm is level.
    strut(b, [0, -0.29, -0.02], [0, -0.29, 0.1], 0.075, paint(0xf4efe4));
    strut(b, [0, -0.29, 0.1], [0, -0.29, 0.112], 0.082, paint(0x3a332c));
    strut(b, [0, -0.29, 0.02], [0, -0.29, 0.06], 0.082, paint(0xb98a56));
  }
  if (holds === 'cone') {
    strut(b, [0, -0.29, -0.07], [0, -0.29, -0.01], 0.026, paint(0xc48a45), 4);
    strut(b, [0, -0.29, -0.01], [0, -0.29, 0.06], 0.062, paint(0xe0aa62), 4);
    ball(b, 0, -0.29, 0.098, [0.05, 0.05, 0.055], paint(c.scoop ?? 0xfbf3e4), 7, 5);
  }
  if (holds === 'phone')
    b.box(0, -0.34, 0.03, 0.065, 0.13, 0.012, paint(0x202226), paint(0x9fd0e6));
  if (holds === 'bag') {
    b.box(0, -0.66, 0, 0.12, 0.3, 0.24, paint(0xc49a68));
    for (const z of [-0.06, 0.06]) strut(b, [0, -0.28, z * 0.4], [0, -0.37, z], 0.012, paint(0xa57f50)); // prettier-ignore
  }
  if (holds === 'loaf') {
    b.box(0, -0.33, 0.14, 0.09, 0.09, 0.34, paint(0xe7dcc4));
    ball(b, 0, -0.285, 0.32, [0.045, 0.045, 0.1], paint(0xb9742f), 6, 4);
  }
}

function thigh(b: PlaceBuilder, c: Clothes): void {
  tube(b, 0, [[-BONES.thigh, 0.054, 0.058], [-0.2, 0.068, 0.074], [0.03, 0.078, 0.092, -0.004]], paint(c.legs), 7); // prettier-ignore
}

function shin(b: PlaceBuilder, c: Clothes): void {
  tube(b, 0, [[-0.4, 0.043, 0.046], [-0.18, 0.054, 0.06, -0.006], [0.02, 0.053, 0.058]], paint(c.legs), 7); // prettier-ignore
  const shoe = paint(c.shoes);
  const sole = paint(c.isSuit === true ? 0x4b5054 : shaded(c.shoes, 0.6));
  tube(b, 0, [[-0.465, 0.046, 0.12, 0.05], [-0.41, 0.044, 0.1, 0.04], [-0.36, 0.05, 0.056, 0]], shoe, 8); // prettier-ignore
  tube(
    b,
    0,
    [
      [-0.482, 0.05, 0.126, 0.05],
      [-0.462, 0.05, 0.126, 0.05],
    ],
    sole,
    8,
  );
  if (c.isSuit === true)
    tube(
      b,
      0,
      [
        [-0.37, 0.062, 0.066],
        [-0.28, 0.064, 0.068],
      ],
      shoe,
      8,
    );
}

export function buildFigure(c: Clothes): Figure {
  const held = c.holds === 'guitar' ? undefined : c.holds;
  return figureOf('person', (b) => [
    () => { body(b, c); },
    () => { head(b, c); },
    () => { arm(b, c, 1); },
    () => { forearm(b, c, undefined); },
    () => { arm(b, c, -1); },
    () => { forearm(b, c, held); },
    () => { thigh(b, c); },
    () => { shin(b, c); },
    () => { thigh(b, c); },
    () => { shin(b, c); },
  ]); // prettier-ignore
}

/** Builds the pieces of something one after the other. */
export function figureOf(rig: Rig, piecesOf: (b: PlaceBuilder) => readonly (() => void)[]): Figure {
  const b = new PlaceBuilder();
  const starts: number[] = [];
  for (const make of piecesOf(b)) {
    starts.push(b.triangles * 3);
    make();
  }
  starts.push(b.triangles * 3);
  const { body: empty, art } = b.finish();
  empty.dispose();
  if (art === null) throw new Error('A figure without any paint on it.');
  const read = (name: string): Float32Array => Float32Array.from(art.getAttribute(name).array);
  const made = { rig, position: read('position'), colour: read('color'), uv: read('uv'), starts };
  art.dispose();
  return made;
}

const SKINS = [0xf0c8a0, 0xe0ac7e, 0xc68a5c, 0x9a6440, 0x6f452c, 0xf3d3b4];
const HAIRS = [0x2a1d18, 0x4a2f20, 0x1c1a1c, 0x8a5a30, 0xc9a05a, 0x8d8a86, 0xb4532e, 0x2f6f8c];
const TOPS = [0xb8412f, 0x2f6f6a, 0xe0b13c, 0x37508c, 0xe8dfc8, 0x5a2f4a, 0x3f7d44, 0xd9713a, 0x2b2d33, 0xd98a9e]; // prettier-ignore
const LEGS = [0x2f3f5c, 0x2b2b30, 0x4a5a78, 0x6b5a48, 0x3a4438, 0x8a8f98];
const SHOES = [0xf2efe6, 0x2a2a2c, 0xb8412f, 0x7a5236, 0xe9b63c];
const CUTS: readonly Hair[] = ['short', 'long', 'bun', 'curls', 'beanie', 'cap', 'short', 'long'];

/**
 * Somebody, always the same for the same number.
 *
 * @param isSitting In trousers and with nothing on their back, for a chair or a saddle.
 */
export function somebody(seed: number, extra: Partial<Clothes> = {}, isSitting = false): Clothes {
  // Neighbouring numbers would begin alike, and stand next to each other in the same shirt.
  const roll = dice(Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995);
  roll();
  const of = (from: readonly number[]): number =>
    from[Math.floor(roll() * from.length)] ?? 0x888888;
  const cut = CUTS[Math.floor(roll() * CUTS.length)] ?? 'short';
  const hasSkirt = !isSitting && (cut === 'long' || cut === 'bun') && roll() < 0.4;
  return {
    skin: of(SKINS),
    hair: of(HAIRS),
    cut,
    beard: (cut === 'short' || cut === 'cap') && roll() < 0.4,
    top: of(TOPS),
    ...(roll() < 0.45 ? { under: of(TOPS) } : {}),
    legs: of(LEGS),
    shoes: of(SHOES),
    ...(hasSkirt ? { skirt: of(TOPS) } : {}),
    hat: of(TOPS),
    ...(roll() < 0.22 && !isSitting ? { pack: of(TOPS) } : {}),
    glasses: roll() < 0.25,
    ...extra,
  };
}
