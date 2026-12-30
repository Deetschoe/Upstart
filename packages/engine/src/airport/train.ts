/** The AirTrain: a small loop on stilts inside the road, past every terminal, all day and night. */

import { AIRPORT_Y } from './land.js';
import { GARAGE } from './site.js';

/** The top of the bridge it runs on. Over everything that drives, and over the grass beside it. */
export const GUIDE_Y = AIRPORT_Y + 8.4;

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Halfway between the garage and the road. */
const IN_X = 16;
const MIN_X = GARAGE.minX - IN_X + 6;
const MAX_X = GARAGE.maxX + IN_X;
const MIN_Z = GARAGE.minZ - 34;
const MAX_Z = GARAGE.maxZ + 34;
const BEND = 14;

function corner(x: number, z: number, from: number): Spot[] {
  return [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const angle = from + (t * Math.PI) / 2;
    return Object.freeze({ x: x + Math.sin(angle) * BEND, z: z + Math.cos(angle) * BEND });
  });
}

/** Closed: the last point joins the first. Runs the same way round as the cars. */
export const GUIDEWAY: readonly Spot[] = Object.freeze([
  ...corner(MAX_X - BEND, MAX_Z - BEND, 0),
  ...corner(MAX_X - BEND, MIN_Z + BEND, Math.PI / 2),
  ...corner(MIN_X + BEND, MIN_Z + BEND, Math.PI),
  ...corner(MIN_X + BEND, MAX_Z - BEND, Math.PI * 1.5),
]);

export interface Station extends Spot {
  /** Along the track. */
  readonly heading: number;
  readonly name: string;
}

const MID_X = (GARAGE.minX + GARAGE.maxX) / 2;
const MID_Z = (GARAGE.minZ + GARAGE.maxZ) / 2;
export const STATIONS: readonly Station[] = Object.freeze([
  Object.freeze({ x: MID_X, z: MAX_Z, heading: Math.PI / 2, name: 'TERMINAL 1' }),
  Object.freeze({ x: MAX_X, z: MID_Z, heading: Math.PI, name: 'TERMINAL 2' }),
  Object.freeze({ x: MID_X, z: MIN_Z, heading: -Math.PI / 2, name: 'TERMINAL 3' }),
  Object.freeze({ x: MIN_X, z: MID_Z, heading: 0, name: 'INTERNATIONAL' }),
]);

const lengths = GUIDEWAY.map((p, n) => {
  const q = GUIDEWAY[(n + 1) % GUIDEWAY.length] ?? p;
  return Math.hypot(q.x - p.x, q.z - p.z);
});
export const LOOP_M = lengths.reduce((sum, one) => sum + one, 0);

export interface OnTrack extends Spot {
  readonly headingRad: number;
}

export function trackAt(distance: number): OnTrack {
  let left = ((distance % LOOP_M) + LOOP_M) % LOOP_M;
  for (let n = 0; n < GUIDEWAY.length; n += 1) {
    const long = lengths[n] ?? 0;
    const p = GUIDEWAY[n];
    const q = GUIDEWAY[(n + 1) % GUIDEWAY.length];
    if (p === undefined || q === undefined) break;
    if (left <= long && long > 0) {
      const t = left / long;
      return {
        x: p.x + (q.x - p.x) * t,
        z: p.z + (q.z - p.z) * t,
        headingRad: Math.atan2(q.x - p.x, q.z - p.z),
      };
    }
    left -= long;
  }
  return { x: MID_X, z: MAX_Z, headingRad: Math.PI / 2 };
}

const STOP_S = 9;
const SPEED = 11;
const EASE_M = 26;

/** Where along the loop each stop is. */
export const STOPS_M: readonly number[] = Object.freeze(
  STATIONS.map((station) => {
    let best = 0;
    let least = Infinity;
    for (let at = 0; at < LOOP_M; at += 0.5) {
      const p = trackAt(at);
      const far = Math.hypot(p.x - station.x, p.z - station.z);
      if (far < least) [best, least] = [at, far];
    }
    return best;
  }).sort((a, b) => a - b),
);

export interface Train {
  readonly at: number;
  update(deltaS: number): void;
}

/** Eases into every stop, waits, and eases out. */
export function createTrain(start = 0): Train {
  let at = start;
  let waits = 0;
  let next = STOPS_M.find((stop) => stop > start) ?? (STOPS_M[0] ?? 0) + LOOP_M;
  let last = start;
  return {
    get at() {
      return at;
    },
    update(deltaS) {
      if (waits > 0) {
        waits -= deltaS;
        return;
      }
      const room = Math.min(next - at, at - last + 1);
      at += Math.max(0.5, SPEED * Math.min(1, room / EASE_M)) * deltaS;
      if (at < next) return;
      at = next;
      last = next;
      waits = STOP_S;
      const base = Math.floor((next + 0.01) / LOOP_M) * LOOP_M;
      next = STOPS_M.map((stop) => stop + base).find((stop) => stop > at + 0.1) ?? (STOPS_M[0] ?? 0) + base + LOOP_M;
    },
  };
} // prettier-ignore
