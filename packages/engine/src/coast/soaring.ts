/**
 * How the paragliders fly: numbers only. The wind comes in from the sea and goes up over the
 * bluffs, and as long as they keep to that they stay up. So each flies a long flat eight along the
 * ridge and always turns out over the water, never towards the hill. One of them comes down on the
 * beach now and then, stands there with the wing over its head, and runs off again.
 */

import { shoreAt } from './coast-plan.js';
import { chance, mix, smooth } from './part.js';

type Spot3 = readonly [x: number, y: number, z: number];

export interface Ridge {
  /** The middle of the eight, and which way the ridge runs there: the sea is on its right. */
  readonly x: number;
  readonly z: number;
  readonly alongX: number;
  readonly alongZ: number;
  /** Half of it along the ridge, and half of it across. */
  readonly long: number;
  readonly wide: number;
  /** Over the highest ground it goes over. */
  readonly over: number;
  readonly mps: number;
  readonly from: number;
  /** Follows the bends of the beach. */
  readonly isBeach: boolean;
  /** Where this one comes down. */
  readonly landing: { readonly x: number; readonly z: number } | null;
}

const beach = (z: number, long: number, over: number, mps: number, from: number, landing: number | null): Ridge =>
  Object.freeze({
    x: shoreAt(z) + 66, z, alongX: 0, alongZ: 1, long, wide: 32, over, mps, from, isBeach: true,
    landing: landing === null ? null : Object.freeze({ x: shoreAt(landing) + 27, z: landing }),
  }); // prettier-ignore

/** From the cliffs of Lands End down to the dunes on the way to Fort Funston. */
export const RIDGES: readonly Ridge[] = Object.freeze([
  Object.freeze({ x: -8118, z: -352, alongX: 0.477, alongZ: 0.879, long: 118, wide: 32, over: 30, mps: 9.2, from: 0.4, isBeach: false, landing: null }),
  Object.freeze({ x: -8302, z: -96, alongX: 0, alongZ: 1, long: 128, wide: 34, over: 21, mps: 8.8, from: 2.2, isBeach: false, landing: null }),
  beach(390, 160, 34, 9.6, 5.1, null),
  beach(730, 165, 27, 9, 0.6, 690),
  beach(1420, 210, 36, 9.4, 3.4, null),
  beach(2210, 230, 30, 9.8, 1.5, null),
]); // prettier-ignore

const TURN = Math.PI * 2;
/** Out of the south turn it sets off for the beach, and it is back in the eight before the north one. */
const LEAVES = Math.PI / 2 + 0.5;
const JOINS = Math.PI + 0.9;
const WIND_MPS = 3;
const GRAVITY = 9.81;
/** Nobody is landed on. */
const CLEAR_M = 9;
/** Below this the sun is too low to land by, and a good deal lower it is dark. */
const LAST_LANDING = 0.05;

export type Doing = 'soar' | 'down' | 'stand' | 'up';

export interface Wing {
  readonly ridge: Ridge;
  doing: Doing;
  /** Round the eight, `0` to a full turn, and how far down, along or up it is, `0`–`1`. */
  t: number;
  way: number;
  stoodS: number;
  /** Rounds until the next landing. */
  rounds: number;
  /** The height the eight is flown at, once the ground under it is known. */
  high: number;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  /** To the left is more than nought. */
  bankRad: number;
  /** Feet on the ground. */
  isAfoot: boolean;
}

export function wingOf(ridge: Ridge, high: number): Wing {
  const [x, y, z] = eight(ridge, ridge.from, high);
  return { ridge, doing: 'soar', t: ridge.from, way: 0, stoodS: 0, rounds: 0, high, x, y, z, headingRad: 0, bankRad: 0, isAfoot: false }; // prettier-ignore
}

/** A place on the eight. */
export function eight(ridge: Ridge, t: number, high: number): Spot3 {
  const [along, inland] = [Math.sin(t) * ridge.long, Math.sin(t * 2) * ridge.wide];
  const z = ridge.z + along * ridge.alongZ - inland * ridge.alongX;
  const bend = ridge.isBeach ? shoreAt(z) - shoreAt(ridge.z) : 0;
  // Highest over the ridge, and a little lower after each turn over the water.
  const y = high + 3 * Math.sin(t * 2) + 2.2 * Math.sin(t * 3 + ridge.from);
  return [ridge.x + bend + along * ridge.alongX + inland * ridge.alongZ, y, z];
}

const less = (a: Spot3, b: Spot3): Spot3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** From one place to another, leaving and arriving the way one is going there. */
function curve(from: Spot3, out: Spot3, to: Spot3, into: Spot3, u: number): Spot3 {
  const [u2, u3] = [u * u, u * u * u];
  const [a, b, c, d] = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, 3 * u2 - 2 * u3, u3 - u2];
  const one = (n: 0 | 1 | 2): number => from[n] * a + out[n] * b + to[n] * c + into[n] * d;
  return [one(0), one(1), one(2)];
}
const scaled = ([x, y, z]: Spot3, to: number): Spot3 => {
  const k = to / (Math.hypot(x, y, z) || 1);
  return [x * k, y * k, z * k];
};
const goingAt = (ridge: Ridge, t: number, high: number): Spot3 =>
  less(eight(ridge, t + 0.02, high), eight(ridge, t - 0.02, high));

/** Down to the beach, and up from it. */
function ways(ridge: Ridge, high: number, feet: Spot3): readonly [(u: number) => Spot3, (u: number) => Spot3] {
  const [leaves, joins] = [eight(ridge, LEAVES, high), eight(ridge, JOINS, high)];
  const [down, up] = [Math.hypot(...less(leaves, feet)), Math.hypot(...less(joins, feet))];
  return [
    (u) => curve(leaves, scaled(goingAt(ridge, LEAVES, high), down), feet, scaled([-0.62, -0.07, -0.78], down), u),
    (u) => curve(feet, scaled([-0.9, 0, -0.44], up * 0.7), joins, scaled(goingAt(ridge, JOINS, high), up), u),
  ];
} // prettier-ignore

const turned = (from: number, to: number): number => {
  const by = (to - from) % TURN;
  return by > Math.PI ? by - TURN : by < -Math.PI ? by + TURN : by;
};

export interface Weather {
  readonly sunUp: number;
  /** Whoever might be stood on. */
  readonly x: number;
  readonly z: number;
}

/** One step on. `groundAt` is asked at the landing place only. */
export function fly(
  wing: Wing,
  deltaS: number,
  now: Weather,
  groundAt: (x: number, z: number) => number,
): void {
  if (deltaS <= 0) return;
  const { ridge } = wing;
  const { landing, mps } = ridge;
  const feet: Spot3 = landing === null ? [0, 0, 0] : [landing.x, groundAt(landing.x, landing.z), landing.z]; // prettier-ignore
  const track = (at: Doing): ((u: number) => Spot3) =>
    at === 'soar'
      ? (u) => eight(ridge, u, wing.high)
      : ways(ridge, wing.high, feet)[at === 'down' ? 0 : 1];

  if (wing.doing === 'stand') {
    wing.stoodS -= deltaS;
    // Into the wind, with the wing swaying overhead.
    wing.headingRad += turned(wing.headingRad, -Math.PI / 2) * Math.min(1, deltaS * 1.6);
    wing.bankRad = 0.09 * Math.sin(wing.stoodS * 0.9) + 0.05 * Math.sin(wing.stoodS * 2.3);
    [wing.x, wing.y, wing.z] = feet;
    wing.isAfoot = true;
    if (wing.stoodS <= 0) [wing.doing, wing.way] = ['up', 0];
    return;
  }

  const path = track(wing.doing);
  const isSoaring = wing.doing === 'soar';
  const at = isSoaring ? wing.t : wing.way;
  const h = isSoaring ? 0.03 : 0.015;
  const [before, here, after] = [path(at - h), path(at), path(at + h)];
  const [a, b] = [less(here, before), less(after, here)];
  const perStep = Math.hypot(a[0] + b[0], a[2] + b[2]) / (2 * h);
  // Slowed down until the feet are on the sand, and the first steps are only a run.
  const pace =
    wing.doing === 'down'
      ? mix(1, 0.4, smooth(0.86, 1, at))
      : wing.doing === 'up'
        ? mix(0.3, 1, smooth(0, 0.13, at))
        : 1;
  const next = at + (mps * pace * deltaS) / Math.max(1, perStep);

  const bends = turned(Math.atan2(a[0], a[2]), Math.atan2(b[0], b[2]));
  const each = (Math.hypot(a[0], a[2]) + Math.hypot(b[0], b[2])) / 2 || 1;
  const lean = Math.atan(((mps * pace) ** 2 * (bends / each)) / GRAVITY);
  wing.bankRad = mix(wing.bankRad, Math.min(0.62, Math.max(-0.62, lean)), 1 - Math.exp(-deltaS * 2.2)); // prettier-ignore
  // It points a little into the wind and goes along the ridge all the same.
  const going = Math.hypot(a[0] + b[0], a[2] + b[2]) || 1;
  const [goX, goZ] = [((a[0] + b[0]) / going) * mps * pace, ((a[2] + b[2]) / going) * mps * pace];
  const isLow = !isSoaring && here[1] < feet[1] + 0.5;
  const points = Math.atan2(goX - WIND_MPS, goZ);
  wing.headingRad += turned(wing.headingRad, points) * (1 - Math.exp(-deltaS * 3));
  wing.isAfoot = isLow;
  [wing.x, wing.y, wing.z] = here;
  if (!isSoaring) wing.y = Math.max(wing.y, isLow ? groundAt(wing.x, wing.z) : 0.6);

  if (!isSoaring) {
    wing.way = next;
    if (next < 1) return;
    if (wing.doing === 'down') {
      [wing.doing, wing.stoodS] = ['stand', 24 + 16 * chance(wing.rounds + wing.t)];
    } else {
      [wing.doing, wing.t, wing.rounds] = ['soar', JOINS, 1];
    }
    return;
  }
  const hasPassed = wing.t < LEAVES && next >= LEAVES;
  wing.t = next % TURN;
  if (!hasPassed || landing === null) return;
  const isFree = Math.hypot(now.x - landing.x, now.z - landing.z) > CLEAR_M;
  if (wing.rounds > 0) wing.rounds -= 1;
  else if (isFree && now.sunUp > LAST_LANDING) [wing.doing, wing.way] = ['down', 0];
}
