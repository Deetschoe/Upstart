/**
 * What a sea lion is made of: how thick it is from the hips to the nose, which corners make up
 * its flippers and its face, which triangles join them, and what it wears dry and wet.
 *
 * Everybody has all the corners, and they are joined in two ways: every one of them for the few
 * that are close enough to be looked in the eye, and every other one for the rest.
 */

import { Color } from 'three';

import { dice } from '../places/sheet.js';
import type { Kind, Lion } from './lion-mind.js';

export interface Ring {
  readonly at: number;
  readonly wide: number;
  readonly high: number;
  /** How far its middle is above where it would lie on the ground: a nose is not at the chin. */
  readonly up: number;
}

const ring = (at: number, wide: number, high: number, up = 0): Ring =>
  Object.freeze({ at, wide, high, up });

/** From the hips to the nose: where, half as wide and half as high, all as shares of the length. */
export const RINGS: readonly Ring[] = Object.freeze([
  ring(0, 0.024, 0.021),
  ring(0.025, 0.04, 0.035),
  ring(0.06, 0.055, 0.05),
  ring(0.11, 0.074, 0.067),
  ring(0.17, 0.094, 0.085),
  ring(0.24, 0.113, 0.103),
  ring(0.32, 0.128, 0.117),
  ring(0.4, 0.139, 0.127),
  ring(0.48, 0.146, 0.133),
  ring(0.555, 0.147, 0.135),
  ring(0.62, 0.14, 0.132),
  ring(0.68, 0.125, 0.123),
  ring(0.73, 0.107, 0.11),
  ring(0.775, 0.09, 0.096),
  ring(0.81, 0.077, 0.084),
  ring(0.838, 0.069, 0.0755),
  ring(0.862, 0.065, 0.0705),
  ring(0.885, 0.063, 0.067),
  ring(0.905, 0.0585, 0.0615),
  ring(0.922, 0.0515, 0.0535),
  ring(0.938, 0.043, 0.0435),
  ring(0.953, 0.0375, 0.0365, 0.001),
  ring(0.967, 0.0355, 0.0325, 0.002),
  ring(0.98, 0.034, 0.03, 0.003),
  ring(0.991, 0.0275, 0.0245, 0.006),
  ring(0.998, 0.015, 0.014, 0.014),
]);
export const COUNT = RINGS.length;
export const SIDES = 16;
export const SHOULDER = 10;
/** The ring that lies where the lion says it is. */
export const MIDDLE = 7;
export const EAR_RING = 16;
export const EYE_RING = 19;
export const PAD_RING = 23;

/** The rings that are joined up from afar, and that lie on whoever is below. */
export const STATIONS: readonly number[] = Object.freeze([
  0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 23, 25,
]);

/** Where each side of a ring is: how far across, and how far up. */
const turned = (i: number): number => (i / SIDES) * Math.PI * 2 + Math.PI / 2;
export const ACROSS = Float64Array.from({ length: SIDES }, (_, i) => Math.cos(turned(i)));
export const UP = Float64Array.from({ length: SIDES }, (_, i) => Math.sin(turned(i)));

/** How fast each ring grows wider and higher on the way to the nose, for the light on it. */
const slopeOf = (key: 'wide' | 'high'): Float64Array =>
  Float64Array.from(RINGS, (_, r) => {
    const a = RINGS[Math.max(0, r - 1)] ?? ring(0, 0, 0);
    const b = RINGS[Math.min(COUNT - 1, r + 1)] ?? a;
    return (b[key] - a[key]) / (b.at - a.at || 1);
  });
export const WIDENS = slopeOf('wide');
export const HEIGHTENS = slopeOf('high');

/** A flipper is a row of sections of four corners each: leading edge, top, trailing edge, below. */
export const FORE_SECTIONS = 5;
export const HIND_SECTIONS = 4;
const FORE = FORE_SECTIONS * 4;
/** The hind ones end in three toes. */
const HIND = HIND_SECTIONS * 4 + 3;
export const EYE_CORNERS = 8;
/** The eye, and the light in it. */
const EYE_SIZE = 1 + EYE_CORNERS + 4;
const EAR_SIZE = 5;
export const JAW_SECTIONS = 3;
const JAW_SIZE = JAW_SECTIONS * 7;
export const WHISKERS = 5;

export const NOSE = COUNT * SIDES;
const FORES = NOSE + 1;
const HINDS = FORES + 2 * FORE;
const EYES = HINDS + 2 * HIND;
const EARS = EYES + 2 * EYE_SIZE;
export const JAW = EARS + 2 * EAR_SIZE;
const BRISTLES = JAW + JAW_SIZE;
export const EACH = BRISTLES + 2 * WHISKERS * 3;

/** Where the corners of a pair of things begin, on its left side (1) or its right (-1). */
export const foreAt = (side: number): number => FORES + (side > 0 ? 0 : FORE);
export const hindAt = (side: number): number => HINDS + (side > 0 ? 0 : HIND);
export const eyeAt = (side: number): number => EYES + (side > 0 ? 0 : EYE_SIZE);
export const earAt = (side: number): number => EARS + (side > 0 ? 0 : EAR_SIZE);
export const whiskersAt = (side: number): number => BRISTLES + (side > 0 ? 0 : WHISKERS * 3);

function tube(index: number[], rings: readonly number[], every: number): void {
  const at = (r: number, side: number): number => r * SIDES + (side % SIDES);
  for (let i = 0; i + 1 < rings.length; i += 1) {
    const [a, b] = [rings[i] ?? 0, rings[i + 1] ?? 0];
    for (let side = 0; side < SIDES; side += every) {
      const next = side + every;
      index.push(at(a, side), at(a, next), at(b, next), at(a, side), at(b, next), at(b, side));
    }
  }
  const last = rings[rings.length - 1] ?? 0;
  for (let side = 0; side < SIDES; side += every) {
    index.push(NOSE, at(last, side), at(last, side + every));
  }
}

function flipper(index: number[], from: number, sections: readonly number[]): void {
  for (let i = 0; i + 1 < sections.length; i += 1) {
    const [a, b] = [from + (sections[i] ?? 0) * 4, from + (sections[i + 1] ?? 0) * 4];
    for (let side = 0; side < 4; side += 1) {
      const next = (side + 1) % 4;
      index.push(a + side, a + next, b + next, a + side, b + next, b + side);
    }
  }
}

/** The triangles of one animal, all seen from outside: of one close by, or of one far off. */
export function stitch(isClose: boolean): readonly number[] {
  const index: number[] = [];
  tube(index, isClose ? RINGS.map((_, r) => r) : STATIONS, isClose ? 1 : 2);
  for (const side of [1, -1]) {
    const fore = foreAt(side);
    flipper(index, fore, isClose ? [0, 1, 2, 3, 4] : [0, 2, 4]);
    const end = fore + (FORE_SECTIONS - 1) * 4;
    index.push(end, end + 1, end + 2, end, end + 2, end + 3);
    const hind = hindAt(side);
    flipper(index, hind, isClose ? [0, 1, 2, 3] : [0, 3]);
    const last = hind + (HIND_SECTIONS - 1) * 4;
    const toe = hind + HIND_SECTIONS * 4;
    index.push(last, last + 1, toe, last + 1, last + 2, toe + 2);
    index.push(last, last + 2, toe + 1);
    const eye = eyeAt(side);
    const step = isClose ? 1 : 2;
    for (let k = 0; k < EYE_CORNERS; k += step) {
      const [p, q] = [eye + 1 + k, eye + 1 + ((k + step) % EYE_CORNERS)];
      index.push(eye, side > 0 ? p : q, side > 0 ? q : p);
    }
    if (!isClose) continue;
    const light = eye + 1 + EYE_CORNERS;
    for (const [p, q] of [
      [1, 2],
      [2, 3],
    ] as const) {
      index.push(light, light + (side > 0 ? p : q), light + (side > 0 ? q : p));
    }
    const ear = earAt(side);
    index.push(ear, ear + 2, ear + 3, ear + 1, ear + 3, ear + 2, ear, ear + 1, ear + 2);
    index.push(ear, ear + 3, ear + 4, ear + 1, ear + 4, ear + 3);
    const bristles = whiskersAt(side);
    for (let k = 0; k < WHISKERS * 3; k += 1) index.push(bristles + k);
  }
  if (!isClose) return index;
  // Five corners round the chin and two of the gums, three times over.
  for (let s = 0; s + 1 < JAW_SECTIONS; s += 1) {
    const [a, b] = [JAW + s * 7, JAW + (s + 1) * 7];
    for (let k = 0; k < 4; k += 1) index.push(a + k, b + k, b + k + 1, a + k, b + k + 1, a + k + 1);
    index.push(a + 5, a + 6, b + 6, a + 5, b + 6, b + 5);
  }
  const front = JAW + (JAW_SECTIONS - 1) * 7;
  for (let k = 1; k < 4; k += 1) index.push(front, front + k + 1, front + k);
  return index;
}

export interface Look {
  readonly dry: readonly number[];
  readonly wet: number;
  /** How thick the neck is, and how high the bump on the forehead. */
  readonly neck: number;
  readonly crown: number;
  readonly stout: number;
}

export const LOOKS: Readonly<Record<Kind, Look>> = Object.freeze({
  bull: {
    dry: [0x573c2a, 0x6a4a34, 0x412f26],
    wet: 0x2c211d,
    neck: 1.46,
    crown: 0.03,
    stout: 1.1,
  },
  cow: {
    dry: [0xa3835e, 0x7b604a, 0xb99e77, 0x8a6b4e],
    wet: 0x4a3830,
    neck: 1.02,
    crown: 0,
    stout: 1,
  },
  young: { dry: [0x7c6857, 0x98856d, 0x665447], wet: 0x453631, neck: 0.97, crown: 0, stout: 0.94 },
  pup: { dry: [0x44352c, 0x5e4a3d, 0x4f4036], wet: 0x2a211e, neck: 1.08, crown: 0, stout: 1.06 },
});

const SKIN = new Color(0x463832);
const SHEEN = new Color(0x9a8f96);
const DARK = new Color(0x0c0a09);
const NOSTRIL = new Color(0x161110);
const GLINT = new Color(1.5, 1.5, 1.55);
const GUMS = new Color(0x9b5150);
const BRISTLE = new Color(0xe8dcc4);

export interface Coat {
  readonly dry: Float32Array;
  readonly wet: Float32Array;
  /** 0 for what dries first, 1 for what stays damp longest. */
  readonly late: Float32Array;
}

/** What it wears dry, and what wet. */
export function paint(lion: Lion, from: number, coat: Coat): void {
  const look = LOOKS[lion.kind];
  const roll = dice(4100 + lion.id);
  const dry = new Color(look.dry[Math.floor(lion.coat * look.dry.length)] ?? 0x9a6a3f);
  dry.multiplyScalar(0.88 + roll() * 0.26);
  const pale = dry.clone().lerp(new Color(0xcdb899), 0.5);
  const wet = new Color(look.wet).multiplyScalar(0.85 + roll() * 0.4);
  const [phase, twist] = [roll() * 6, 2 + roll() * 2];
  const one = new Color();
  const put = (into: Float32Array, k: number, { r, g, b }: Color): void => {
    into[(from + k) * 3] = r;
    into[(from + k) * 3 + 1] = g;
    into[(from + k) * 3 + 2] = b;
  };
  const same = (first: number, count: number, colour: Color): void => {
    for (let k = first; k < first + count; k += 1) {
      put(coat.dry, k, colour);
      put(coat.wet, k, colour);
    }
  };
  RINGS.forEach(({ at }, r) => {
    for (let side = 0; side < SIDES; side += 1) {
      const [across, up] = [ACROSS[side] ?? 0, UP[side] ?? 0];
      const k = r * SIDES + side;
      // The hair lies in clouds of lighter and darker, wider than any one corner.
      const cloud =
        Math.sin(at * 17 + phase + across * twist) * Math.sin(at * 7 - phase + up * 2.4) * 0.09;
      const isFace = r >= EYE_RING;
      one.copy(dry).multiplyScalar(0.92 + up * 0.13 + cloud + (roll() - 0.5) * 0.03);
      // Cheeks and muzzle are paler, and so is the crown of an old bull.
      if (r > EAR_RING) one.lerp(pale, isFace ? 0.55 : 0.28);
      if (look.crown > 0 && r >= 15 && r <= 19 && up > 0.3) one.lerp(pale, 0.55 * up);
      if (at < 0.07) one.lerp(SKIN, 0.75 - at * 9);
      if (r >= 24 && up > (r === 24 ? 0.5 : -0.2)) one.copy(NOSTRIL);
      put(coat.dry, k, one);
      one.copy(wet).multiplyScalar(0.92 + cloud);
      // A wet back shines.
      one.lerp(SHEEN, 0.34 * Math.max(0, up) ** 5);
      if (r >= 24 && up > (r === 24 ? 0.5 : -0.2)) one.copy(NOSTRIL);
      put(coat.wet, k, one);
      coat.late[from + k] = Math.min(1, Math.max(0, 0.5 - up * 0.42 + cloud * 2.4));
    }
  });
  same(NOSE, 1, NOSTRIL);
  for (let k = FORES; k < EYES; k += 1) {
    const isFore = k < HINDS;
    const along = isFore
      ? Math.floor(((k - FORES) % FORE) / 4) / (FORE_SECTIONS - 1)
      : Math.min(1, Math.floor(((k - HINDS) % HIND) / 4) / (HIND_SECTIONS - 1));
    const isTop = ((k - (isFore ? FORES : HINDS)) % (isFore ? FORE : HIND)) % 4 === 1;
    // The coat ends at the wrist; from there it is bare skin, that shines a little on top.
    one.copy(dry).lerp(SKIN, Math.min(1, along * 1.9));
    if (isTop) one.lerp(SHEEN, 0.12);
    put(coat.dry, k, one);
    one.copy(wet).lerp(SKIN, 0.4);
    if (isTop) one.lerp(SHEEN, 0.25);
    put(coat.wet, k, one);
    coat.late[from + k] = 0.8;
  }
  for (const side of [1, -1]) {
    same(eyeAt(side), 1 + EYE_CORNERS, DARK);
    same(eyeAt(side) + 1 + EYE_CORNERS, 4, GLINT);
    for (let k = 0; k < EAR_SIZE; k += 1) {
      put(coat.dry, earAt(side) + k, one.copy(dry).multiplyScalar(k === 3 ? 0.62 : 0.86));
      put(coat.wet, earAt(side) + k, one.copy(wet).multiplyScalar(1.1));
    }
    same(whiskersAt(side), WHISKERS * 3, BRISTLE);
  }
  for (let k = 0; k < JAW_SIZE; k += 1) {
    if (k % 7 >= 5) same(JAW + k, 1, GUMS);
    else {
      const isLip = k % 7 === 0 || k % 7 === 4;
      put(coat.dry, JAW + k, one.copy(pale).multiplyScalar(isLip ? 0.42 : 0.86));
      put(coat.wet, JAW + k, one.copy(wet).multiplyScalar(isLip ? 0.6 : 1));
    }
  }
}
