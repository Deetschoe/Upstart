/**
 * The lion of Portsmouth Square: two people under one skin, a head with a jaw that claps, and
 * what they do with it while the drum goes.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { paint } from '../park/parts.js';
import { ball, strut } from '../sights/shapes.js';
import { BONES, figureOf, tube, type Figure } from '../valencia/folk-shapes.js';
import type { Pose } from '../valencia/folk.js';
import { smooth, stand, walk } from '../valencia/poses.js';

const RED = 0xd8301f;
const GOLD = 0xf2b632;
const FUR = 0xf7f0de;
const GREEN = 0x2f8a63;
const INK = 0x1d1a1c;

/** From the hips of the one in front to the hips of the one behind. */
export const LONG_M = 1.05;
export const DANCE_S = 64;

type Hoop = readonly [z: number, y: number, wide: number, high: number];

/** A skin over hoops from front to back, in stripes, open below. */
function skin(b: PlaceBuilder, hoops: readonly Hoop[], stripes: readonly number[]): void {
  const sides = 8;
  const at = ([z, y, w, h]: Hoop, n: number): Point => {
    const turn = (n / sides) * Math.PI * 1.36 - Math.PI * 0.18;
    return [Math.cos(turn) * w, y + Math.sin(turn) * h, z];
  };
  for (let k = 0; k + 1 < hoops.length; k += 1) {
    const [a, c] = [hoops[k], hoops[k + 1]];
    if (a === undefined || c === undefined) continue;
    const hex = paint(stripes[k % stripes.length] ?? RED);
    for (let n = 0; n < sides; n += 1) {
      const face: [Point, Point, Point, Point] = [at(a, n), at(a, n + 1), at(c, n + 1), at(c, n)];
      b.quad(...face, hex);
      b.quad(face[3], face[2], face[1], face[0], hex);
    }
    // White fur along the hem, over the knees of whoever is inside.
    for (const n of [0, sides]) {
      const [p, q] = [at(a, n), at(c, n)];
      const [p2, q2]: Point[] = [[p[0] * 1.06, p[1] - 0.15, p[2]], [q[0] * 1.06, q[1] - 0.15, q[2]]]; // prettier-ignore
      if (p2 === undefined || q2 === undefined) continue;
      b.quad(p, q, q2, p2, paint(FUR));
      b.quad(p2, q2, q, p, paint(FUR));
    }
  }
}

/** Trousers of fur in the colours of the lion, two rings of it, and a claw. */
const thigh = (b: PlaceBuilder): void => {
  tube(b, 0, [[-BONES.thigh, 0.085, 0.09], [-0.2, 0.1, 0.105], [0.02, 0.09, 0.1]], paint(RED), 7); // prettier-ignore
};
const shin = (b: PlaceBuilder): void => {
  tube(b, 0, [[-0.38, 0.1, 0.105], [-0.25, 0.075, 0.08], [0.03, 0.085, 0.09]], paint(GOLD), 7); // prettier-ignore
  tube(b, 0, [[-0.4, 0.115, 0.12], [-0.31, 0.085, 0.09]], paint(FUR), 7); // prettier-ignore
  tube(b, 0, [[-0.465, 0.07, 0.13, 0.05], [-0.38, 0.05, 0.08, 0.02]], paint(INK), 7); // prettier-ignore
};

const tufts = (b: PlaceBuilder, from: readonly Point[], size: number, hex: Paint): void => {
  for (const [x, y, z] of from) ball(b, x, y, z, [size, size, size], hex, 6, 4);
};

/** The one in front: the head on their hands, and the skin over their back. */
export const lionFront = (): Figure =>
  figureOf('person', (b) => [
    () => {
      skin(
        b,
        [
          [0.3, 0.36, 0.3, 0.3],
          [0.05, 0.38, 0.33, 0.3],
          [-0.25, 0.36, 0.35, 0.3],
          [-0.55, 0.32, 0.35, 0.29],
          [-0.8, 0.29, 0.35, 0.28],
        ],
        [GOLD, RED, GREEN, RED],
      );
      // The head hangs before the chest, not on the neck: it is carried.
      const [y, z] = [0.42, 0.52];
      ball(b, 0, y + 0.06, z - 0.06, [0.36, 0.32, 0.3], paint(RED), 10, 6);
      ball(b, 0, y - 0.02, z + 0.17, [0.27, 0.13, 0.2], paint(GOLD), 9, 5);
      ball(b, 0, y + 0.09, z + 0.3, [0.09, 0.07, 0.08], paint(GREEN), 7, 4);
      // The upper lip, with a row of teeth under it.
      b.box(0, y - 0.15, z + 0.2, 0.44, 0.05, 0.3, paint(FUR));
      for (const side of [-1, 1]) {
        ball(b, side * 0.17, y + 0.2, z + 0.15, [0.1, 0.11, 0.08], paint(FUR), 8, 5);
        ball(b, side * 0.17, y + 0.2, z + 0.215, [0.05, 0.06, 0.03], paint(INK), 7, 4);
        // Eyebrows that go up at the ends, or it would look worried.
        strut(b, [side * 0.05, y + 0.29, z + 0.2], [side * 0.32, y + 0.4, z + 0.08], 0.05, paint(GOLD), 4); // prettier-ignore
        // Ears.
        strut(b, [side * 0.3, y + 0.22, z - 0.05], [side * 0.5, y + 0.3, z - 0.04], 0.09, paint(GOLD), 4); // prettier-ignore
        tufts(b, [[side * 0.52, y + 0.31, z - 0.04], [side * 0.36, y - 0.02, z + 0.02], [side * 0.34, y - 0.16, z - 0.04]], 0.09, paint(FUR)); // prettier-ignore
      }
      // One horn, one mirror on the forehead to frighten off whatever has no face.
      strut(b, [0, y + 0.3, z - 0.02], [0, y + 0.58, z - 0.12], 0.06, paint(GOLD), 4);
      ball(b, 0, y + 0.29, z + 0.17, [0.06, 0.06, 0.03], paint(0xcfe4ea), 7, 4);
      tufts(b, [[-0.12, y + 0.36, z - 0.06], [0.12, y + 0.36, z - 0.06], [0, y + 0.62, z - 0.13]], 0.075, paint(FUR)); // prettier-ignore
    },
    () => undefined,
    // The jaw is what an arm would be, so it opens by lifting the arm less.
    () => {
      const x = -BONES.shoulderOut;
      b.box(x, -0.2, 0.62, 0.42, 0.06, 0.32, paint(RED));
      b.box(x, -0.14, 0.62, 0.36, 0.03, 0.28, paint(0xf08a78));
      b.box(x, -0.11, 0.66, 0.16, 0.025, 0.26, paint(RED));
      ball(b, x, -0.26, 0.72, [0.2, 0.13, 0.06], paint(FUR), 8, 4);
    },
    () => undefined,
    () => undefined,
    () => undefined,
    () => { thigh(b); },
    () => { shin(b); },
    () => { thigh(b); },
    () => { shin(b); },
  ]); // prettier-ignore

/** The one behind, who sees nothing but the belt of the one in front. */
export const lionBack = (): Figure =>
  figureOf('person', (b) => [
    () => {
      skin(
        b,
        [
          [0.42, 0.3, 0.34, 0.28],
          [0.1, 0.28, 0.35, 0.29],
          [-0.2, 0.24, 0.32, 0.28],
          [-0.42, 0.18, 0.17, 0.2],
          [-0.46, 0.18, 0.02, 0.02],
        ],
        [GOLD, RED, GREEN, RED],
      );
      strut(b, [0, 0.32, -0.4], [0, 0.58, -0.62], 0.07, paint(GOLD), 4);
      tufts(b, [[0, 0.62, -0.66], [0.08, 0.7, -0.7], [-0.08, 0.7, -0.7]], 0.1, paint(FUR)); // prettier-ignore
    },
    () => undefined,
    () => undefined,
    () => undefined,
    () => undefined,
    () => undefined,
    () => { thigh(b); },
    () => { shin(b); },
    () => { thigh(b); },
    () => { shin(b); },
  ]); // prettier-ignore

/** The drum of the troupe on its four legs, as wide as a table. */
export const lionDrum = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]] as const) strut(b, [x * 1.25, 0, z * 1.25], [x, 0.4, z], 0.05, paint(0x5a3a22), 4); // prettier-ignore
      tube(b, 0, [[0.26, 0.24, 0.24], [0.5, 0.44, 0.44], [0.72, 0.46, 0.46], [0.86, 0.42, 0.42]], paint(RED), 12); // prettier-ignore
      tube(b, 0, [[0.82, 0.44, 0.44], [0.9, 0.43, 0.43]], paint(GOLD), 12);
      tube(b, 0, [[0.9, 0.4, 0.4], [0.915, 0.39, 0.39]], paint(0xf3e4c0), 12);
    },
  ]); // prettier-ignore

export type Mood = 'rest' | 'prowl' | 'shake' | 'rear' | 'stalk' | 'bow';

/** What it is doing so many seconds after the first beat. */
export function moodAt(t: number): Mood {
  if (t < 0 || t >= DANCE_S) return 'rest';
  if (t < 14) return 'prowl';
  if (t < 21) return 'shake';
  if (t < 30) return 'rear';
  if (t < 43) return 'prowl';
  if (t < 49) return 'stalk';
  if (t < 54) return 'shake';
  return 'bow';
}

/** Seconds from one stroke to the next, and what is struck: `D` skin, `r` rim, `C` skin and brass. */
export const STROKE_S = 0.215;
const PATTERNS: Readonly<Record<Mood, string>> = Object.freeze({
  rest: '................',
  prowl: 'C..DD.C.C..DD.Cr',
  shake: 'DDDDDDDDCDDDDDDD',
  rear: 'C...C...DDDDC...',
  stalk: 'r...r...r.r.rrrr',
  bow: 'C.....DDC.....rr',
});
export const strokeAt = (t: number): string => {
  const nth = Math.floor(t / STROKE_S);
  return PATTERNS[moodAt(t)][((nth % 16) + 16) % 16] ?? '.';
};

export interface Lion {
  x: number;
  z: number;
  yaw: number;
  /** The one behind, who follows like a trailer. */
  backX: number;
  backZ: number;
  backYaw: number;
  walkedM: number;
  /** Of the front feet, off the ground. */
  upM: number;
  /** 0 standing, 1 lying down. */
  lying: number;
}

export const newLion = (x: number, z: number, yaw: number): Lion => ({
  x, z, yaw, upM: 0, lying: 1, walkedM: 0,
  backX: x - Math.sin(yaw) * LONG_M, backZ: z - Math.cos(yaw) * LONG_M, backYaw: yaw,
}); // prettier-ignore

export const between = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

const PROWL_MPS = 1.25;
const RING_M = 2.7;

/**
 * Moves it on.
 * @param home The middle of where it dances.
 * @param to Whom it bows to and is fed by.
 */
export function moveLion(
  lion: Lion,
  t: number,
  deltaS: number,
  home: readonly [number, number],
  to: { readonly x: number; readonly z: number },
): void {
  const mood = moodAt(t);
  const ease = 1 - Math.exp(-deltaS * 4);
  lion.lying += ((mood === 'rest' ? 1 : 0) - lion.lying) * ease * 0.6;
  let want = Math.atan2(to.x - lion.x, to.z - lion.z);
  let speed = 0;
  if (mood === 'prowl') {
    // Round the ring it goes, and back into it whenever it has got out.
    const [dx, dz] = [lion.x - home[0], lion.z - home[1]];
    const away = Math.hypot(dx, dz);
    const way = t < 30 ? 1 : -1;
    want = Math.atan2(dx, dz) + way * (Math.PI / 2 + (away - RING_M) * 0.7);
    want += Math.sin(t * 2.1) * 0.35;
    speed = PROWL_MPS;
  } else if (mood === 'stalk') {
    const away = Math.hypot(to.x - lion.x, to.z - lion.z);
    const isIn = Math.hypot(lion.x - home[0], lion.z - home[1]) < RING_M + 0.6;
    speed = away > 2.4 && isIn ? 0.55 : 0;
  }
  if (mood === 'rest') want = lion.yaw;
  lion.yaw += between(lion.yaw, want) * ease * 0.7;
  lion.x += Math.sin(lion.yaw) * speed * deltaS;
  lion.z += Math.cos(lion.yaw) * speed * deltaS;
  lion.walkedM += speed * deltaS;
  const [bx, bz] = [lion.x - lion.backX, lion.z - lion.backZ];
  const far = Math.hypot(bx, bz) || 1;
  lion.backX = lion.x - (bx / far) * LONG_M;
  lion.backZ = lion.z - (bz / far) * LONG_M;
  lion.backYaw = Math.atan2(bx, bz);
  const at = (t - 21) / 9;
  // Twice onto the thighs of the one behind, who is glad when it is over.
  const jump = mood === 'rear' ? smooth(Math.min(1, Math.sin(at * Math.PI * 2 - 0.3) * 1.8)) : 0;
  lion.upM += (Math.max(0, jump) * 0.62 - lion.upM) * (1 - Math.exp(-deltaS * 9));
}

/** @param bite 0 shut, 1 as wide as it goes. */
export function poseLion(
  lion: Lion,
  front: Pose,
  back: Pose,
  t: number,
  clock: number,
  bite: number,
): void {
  const mood = moodAt(t);
  if (mood === 'prowl' || mood === 'stalk') {
    walk(front, lion.walkedM / 1.1, 0.95);
    walk(back, lion.walkedM / 1.1 + 0.25, 0.95);
  } else {
    stand(front, clock, 1);
    stand(back, clock, 4);
    front.look = front.tilt = front.lean = 0;
  }
  const beat = Math.sin((t / STROKE_S) * Math.PI);
  front.twist = 0;
  back.twist = 0;
  // Bent over, as somebody is with a costume on their back.
  back.lean = 0.12;
  let jaw = 0.06 + Math.max(0, bite) * 0.55;
  if (mood === 'prowl') {
    front.twist = Math.sin(t * 3.1) * 0.42;
    front.lean = 0.05 + Math.sin(t * 5.8) * 0.16;
    back.twist = Math.sin(t * 3.1 + 1.6) * 0.18;
    front.drop += 0.1 + Math.sin(t * 5.8) * 0.05;
    jaw += Math.max(0, Math.sin(t * 6.4)) * 0.3;
  } else if (mood === 'shake') {
    front.twist = Math.sin(t * 17) * 0.36;
    front.lean = -0.08 + Math.sin(t * 4.3) * 0.12;
    back.twist = Math.sin(t * 17 + 2) * 0.24;
    front.drop += 0.16;
    back.drop += 0.12;
    jaw += Math.abs(beat) * 0.34;
  } else if (mood === 'rear') {
    front.lean = -lion.upM * 0.55;
    front.legLeft.fore += lion.upM * 1.3;
    front.legRight.fore += lion.upM * 1.1;
    front.legLeft.bend += lion.upM * 1.9;
    front.legRight.bend += lion.upM * 1.7;
    back.lean = 0.1 - lion.upM * 0.75;
    back.drop += 0.14 + lion.upM * 0.12;
    jaw += lion.upM * 0.7;
  } else if (mood === 'stalk') {
    front.drop += 0.24;
    front.lean = 0.2;
    front.twist = Math.sin(t * 1.7) * 0.25;
    jaw += Math.max(0, Math.sin(t * 9)) * 0.1;
  } else if (mood === 'bow') {
    const dip = smooth(Math.sin(((t - 54) / 3.2) * Math.PI * 2 - 0.6) * 1.4);
    front.lean = dip * 0.62;
    front.drop += dip * 0.2;
    jaw += dip * 0.12;
  }
  const down = smooth(lion.lying);
  if (down > 0) {
    // On its elbows, breathing, one ear on the drummer.
    for (const [pose, lean] of [[front, 0.1], [back, 0.04]] as const) {
      pose.drop += (0.52 - pose.drop) * down;
      pose.lean += (lean + Math.sin(clock * 1.5) * 0.02 - pose.lean) * down;
      for (const leg of [pose.legLeft, pose.legRight]) {
        leg.fore += (1.5 - leg.fore) * down;
        leg.bend += (2.25 - leg.bend) * down;
      }
    } // prettier-ignore
    front.twist += Math.sin(clock * 0.31) * 0.22 * down;
  }
  // The arm that is the jaw hangs level with nought, and opens downwards.
  front.left.fore = -jaw;
  front.left.out = -0.08;
  front.left.bend = front.left.turn = 0;
}
