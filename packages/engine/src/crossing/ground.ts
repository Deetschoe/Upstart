/**
 * The ground in the cutting: the road, the bank behind its wall, the slope up to San Bruno Avenue.
 *
 * The city's own ground knows none of it. It has one height for every two metres, and lays the
 * freeway across the hill like any street. So between two lines beside the road this takes its
 * place: cross sections with the same corners each, straight from one to the next, so that what is
 * drawn and what is stood on are one and the same. At the lines it has the city's own height.
 */

import {
  LAID,
  RAMP_HALF_M,
  RAMP_Z,
  ROAD,
  STATIONS,
  between,
  eastAt,
  isLaid,
  locate,
  placeAt,
  rampAt,
  westAt,
  type OnRoad,
} from './plan.js';

/** Corners of a cross section, from west to east. */
export const NODE = Object.freeze({
  west: 0,
  bank: 1,
  wallTop: 2,
  road: 3,
  roadEast: 4,
  rampEast: 5,
  foot: 6,
  slope: 7,
  east: 8,
});
const NODES = 9;

/** `z`, the height of the road in its middle, how much it rises for every metre to the east. */
const PROFILE: readonly (readonly [number, number, number])[] = Object.freeze([
  [1734, 31, 0.075], [1773, 31.7, 0.075], [1811, 32.4, 0.055], [1847, 33.1, 0.018],
  [1883, 33.7, -0.02], [1919, 34.4, -0.055], [1955, 35, -0.085], [1993, 35.6, -0.09],
  [2032, 35.9, -0.07], [2071, 36.2, -0.06], [2110, 36.6, -0.02], [2130, 36.7, 0],
] as const); // prettier-ignore
/** The bank behind the wall. Low where the ramp of the bridge sets out. */
const BANK: readonly (readonly [number, number])[] = Object.freeze([
  [1750, 32.2], [1773, 33.2], [1811, 34.5], [1832, 33.9], [1846, 33.2], [1872, 33.2], [1890, 34.4],
  [1919, 35.6], [1955, 36.4], [1993, 37], [2020, 37.2], [2060, 37.4], [2130, 37.2],
] as const); // prettier-ignore
/** How far the exit has climbed over the road beside it. */
const CLIMB: readonly (readonly [number, number])[] = Object.freeze([
  [1738, 1.5], [1773, 1.05], [1811, 0.5], [1850, 0],
] as const); // prettier-ignore

const smooth = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** How much of the height at a `z` is this file's own. At both ends the road is the city's. */
const ownAt = (z: number): number => smooth(1742, 1786, z) * (1 - smooth(2100, 2130, z));

/** Whether there is a wall on the west side, and an exit in the east. */
export const WALL_Z = Object.freeze({ from: 1764, to: 1992 });

/** The top of the road, by the middle of it at a `z`. */
export const roadY = (z: number, u: number): number =>
  between(PROFILE, z, 1) + between(PROFILE, z, 2) * u;

export interface Section {
  /** East of the middle, and the height there. */
  readonly us: readonly number[];
  readonly ys: readonly number[];
}

/** Heights of the city as it was, at a place. */
export type OldGround = (x: number, z: number) => number;

export interface Cutting {
  /** By cross section, from the first of `LAID` on. */
  readonly sections: readonly Section[];
  /** The ground at a place, `null` outside of what this lays. */
  heightAt(x: number, z: number): number | null;
  heightOn(at: Readonly<OnRoad>): number;
}

function sectionAt(i: number, oldGround: OldGround): Section {
  const { z } = STATIONS[i] ?? { z: 0 };
  const [west, east] = [westAt(z), eastAt(z)];
  const hasExit = z > RAMP_Z.from && z < RAMP_Z.to;
  const rampEast = Math.min(
    east - 0.9,
    hasExit ? Math.max(ROAD.east + 0.3, rampAt(z) + RAMP_HALF_M) : ROAD.east + 0.3,
  );
  const wallTop = Math.max(west + 0.2, ROAD.west - 0.3);
  const us = [
    west,
    (west + wallTop) / 2,
    wallTop,
    Math.max(ROAD.west, wallTop + 0.1),
    Math.min(ROAD.east, rampEast - 0.2),
    rampEast,
    Math.min(east - 0.4, rampEast + 1.2),
    0,
    east,
  ];
  us[NODE.slope] = ((us[NODE.foot] ?? 0) + east) / 2;
  const old = us.map((u) => oldGround(...placeAt(i, u)));
  const bank = between(BANK, z);
  const isWalled = z > WALL_Z.from && z < WALL_Z.to;
  const edge = roadY(z, ROAD.east);
  const ramp = edge + (hasExit ? between(CLIMB, z) : 0);
  const [first = 0, last = 0] = [old[0], old[NODES - 1]];
  const own = [
    first,
    mix(first, bank, 0.55),
    isWalled ? bank : roadY(z, ROAD.west),
    roadY(z, ROAD.west),
    edge,
    ramp,
    ramp + 0.12,
    // A little fuller than straight, as a bank that has been planted for sixty years is.
    mix(ramp, last, 0.56),
    last,
  ];
  const share = ownAt(z);
  return { us, ys: us.map((_, n) => mix(old[n] ?? 0, own[n] ?? 0, share)) };
}

/** Measures the city along the two lines, once, and lays the ground between them. */
export function layCutting(oldGround: OldGround): Cutting {
  const sections: Section[] = [];
  for (let i = LAID.from; i <= LAID.to; i += 1) sections.push(sectionAt(i, oldGround));
  const spot: OnRoad = { s: 0, u: 0 };
  const heightOn = ({ s, u }: Readonly<OnRoad>): number => {
    const i = Math.min(sections.length - 2, Math.max(0, Math.floor(s) - LAID.from));
    const [a, b] = [sections[i], sections[i + 1]];
    if (a === undefined || b === undefined) return 0;
    const t = Math.min(1, Math.max(0, s - LAID.from - i));
    // Corner by corner, as the faces run.
    let from = 0;
    for (let n = 0; n < NODES; n += 1) {
      const to = mix(a.us[n] ?? 0, b.us[n] ?? 0, t);
      if (u <= to && n > 0) {
        const k = to - from < 1e-6 ? 1 : Math.max(0, (u - from) / (to - from));
        const [ya, yb] = [n - 1, n].map((m) => mix(a.ys[m] ?? 0, b.ys[m] ?? 0, t));
        return mix(ya ?? 0, yb ?? 0, k);
      }
      from = to;
    }
    return mix(a.ys[NODE.east] ?? 0, b.ys[NODE.east] ?? 0, t);
  };
  return {
    sections,
    heightOn,
    heightAt(x, z): number | null {
      const at = locate(x, z, spot);
      return at === null || !isLaid(at) ? null : heightOn(at);
    },
  };
}
