/**
 * The light of the day in the realistic look: how strong and what colour the sun, the sky and the
 * street give, what stands at the horizon, and how thick the mist lies.
 *
 * The other look paints its shade violet on purpose. Here the numbers follow what a camera meets:
 * a sun four to six times as bright as the shade, shade lit by a blue sky from above and by warm
 * pavement from below, and a horizon that is haze.
 */

import { Color, Vector3 } from 'three';

import { clamp } from '../../core/math.js';

type Ink = readonly [number, number, number];

interface Stop {
  /** Height of the sun, degrees. */
  readonly at: number;
  readonly sun: Ink;
  /** What a face looking up gets from the sky, and one looking down from the ground. */
  readonly above: Ink;
  readonly below: Ink;
  readonly horizon: Ink;
  readonly zenith: Ink;
  readonly exposure: number;
}

const STOPS: readonly Stop[] = Object.freeze([
  {
    at: -13,
    sun: [0, 0, 0],
    above: [0.17, 0.21, 0.33],
    below: [0.3, 0.215, 0.15],
    horizon: [0.026, 0.031, 0.046],
    zenith: [0.004, 0.007, 0.018],
    exposure: 1.3,
  },
  {
    at: -7,
    sun: [0, 0, 0],
    above: [0.27, 0.34, 0.55],
    below: [0.3, 0.23, 0.18],
    horizon: [0.12, 0.13, 0.2],
    zenith: [0.018, 0.034, 0.1],
    exposure: 1.3,
  },
  {
    at: -1.5,
    sun: [0.1, 0.03, 0.01],
    above: [0.66, 0.76, 1.12],
    below: [0.34, 0.28, 0.27],
    horizon: [0.47, 0.39, 0.385],
    zenith: [0.07, 0.13, 0.29],
    exposure: 1.2,
  },
  {
    at: 4,
    sun: [3.3, 1.55, 0.62],
    above: [0.72, 0.84, 1.16],
    below: [0.5, 0.39, 0.3],
    horizon: [0.68, 0.55, 0.45],
    zenith: [0.11, 0.21, 0.42],
    exposure: 1.08,
  },
  {
    at: 13,
    sun: [4.4, 2.9, 1.65],
    above: [0.86, 1.0, 1.3],
    below: [0.62, 0.52, 0.42],
    horizon: [0.6, 0.6, 0.6],
    zenith: [0.12, 0.26, 0.55],
    exposure: 1,
  },
  {
    at: 32,
    sun: [4.3, 3.9, 3.3],
    above: [0.96, 1.12, 1.42],
    below: [0.74, 0.66, 0.56],
    horizon: [0.56, 0.68, 0.8],
    zenith: [0.1, 0.25, 0.58],
    exposure: 0.96,
  },
]);

export interface AirOfDay {
  readonly sun: Color;
  readonly above: Color;
  readonly below: Color;
  readonly horizon: Color;
  readonly zenith: Color;
  /** From anywhere towards the sun, world axes. */
  readonly sunward: Vector3;
  exposure: number;
  /** How much of the light a metre of the mist on the ground takes away. */
  mist: number;
  night: number;
}

export function createAirOfDay(): AirOfDay {
  return {
    sun: new Color(),
    above: new Color(),
    below: new Color(),
    horizon: new Color(),
    zenith: new Color(),
    sunward: new Vector3(0, 1, 0),
    exposure: 1,
    mist: 0,
    night: 0,
  };
}

/**
 * The fog of San Francisco comes in over night and is thickest at sunrise. By noon it has burnt off,
 * and in the evening it is only a haze to see the last sun in.
 */
export function mistOf(altitudeDeg: number, isMorning: boolean): number {
  const low = 1 - clamp((altitudeDeg - 6) / 20, 0, 1);
  const up = clamp((altitudeDeg + 14) / 8, 0, 1);
  const thick = isMorning ? 0.0038 : 0.0015;
  return 0.00022 + low * (0.0024 * (1 - up) + thick * up);
}

const inkA = new Color();
const inkB = new Color();

/** Writes the light for the sun's height into `out`. `azimuthRad` is clockwise from north. */
export function setAirOfDay(out: AirOfDay, altitudeRad: number, azimuthRad: number): void {
  const degrees = (altitudeRad * 180) / Math.PI;
  let next = STOPS.findIndex(({ at }) => at > degrees);
  if (next < 0) next = STOPS.length - 1;
  const to = STOPS[Math.max(1, next)];
  const from = STOPS[Math.max(1, next) - 1];
  if (from === undefined || to === undefined) return;
  const along = clamp((degrees - from.at) / (to.at - from.at), 0, 1);
  const blend = (into: Color, a: Ink, b: Ink): void => {
    into.lerpColors(inkA.setRGB(...a), inkB.setRGB(...b), along);
  };
  blend(out.sun, from.sun, to.sun);
  blend(out.above, from.above, to.above);
  blend(out.below, from.below, to.below);
  blend(out.horizon, from.horizon, to.horizon);
  blend(out.zenith, from.zenith, to.zenith);
  out.exposure = from.exposure + (to.exposure - from.exposure) * along;
  out.mist = mistOf(degrees, azimuthRad < Math.PI);
  out.night = 1 - clamp((degrees + 9) / 10, 0, 1);
}
