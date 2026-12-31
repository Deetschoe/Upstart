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

/** From the middle of one car to the middle of the next, and between the two wheels of a car. */
export const CAR_M = 11.4;
const WHEELS_M = 8;

/** Car `n` of a train whose middle car is at `distance`. The first is 0. */
export function carAt(distance: number, n: number): OnTrack {
  const middle = distance + (1 - n) * CAR_M;
  const [back, front] = [trackAt(middle - WHEELS_M / 2), trackAt(middle + WHEELS_M / 2)];
  return { ...trackAt(middle), headingRad: Math.atan2(front.x - back.x, front.z - back.z) };
}

const STOP_S = 9;
const SPEED = 11;
const EASE_M = 26;

interface Stop {
  /** Along the loop. */
  readonly m: number;
  readonly station: Station;
}

/** In the order the train comes to them. */
const STOPS: readonly Stop[] = Object.freeze(
  STATIONS.map((station) => {
    let best = 0;
    let least = Infinity;
    for (let at = 0; at < LOOP_M; at += 0.5) {
      const p = trackAt(at);
      const far = Math.hypot(p.x - station.x, p.z - station.z);
      if (far < least) [best, least] = [at, far];
    }
    return Object.freeze({ m: best, station });
  }).sort((a, b) => a.m - b.m),
);
export const STOPS_M: readonly number[] = Object.freeze(STOPS.map(({ m }) => m));

export interface Train {
  readonly at: number;
  /** Where its doors are open just now. */
  readonly stop: Station | null;
  /** Where it is going, or stands. */
  readonly bound: Station | null;
  /** Standing there already, for whoever has only been in a lift and never saw it come. */
  call(name: string): void;
  update(deltaS: number): void;
}

/** Eases into every stop, waits, and eases out. */
export function createTrain(start = 0): Train {
  let at = start;
  let waits = 0;
  let next = STOPS_M.find((stop) => stop > start) ?? (STOPS_M[0] ?? 0) + LOOP_M;
  let last = start;
  const stationAt = (m: number): Station | null =>
    STOPS.find((stop) => {
      const rounds = (m - stop.m) / LOOP_M;
      return Math.abs(rounds - Math.round(rounds)) * LOOP_M < 0.05;
    })?.station ?? null;
  const after = (m: number): number => {
    const base = Math.floor((m + 0.01) / LOOP_M) * LOOP_M;
    return STOPS_M.map((stop) => stop + base).find((stop) => stop > m + 0.1) ?? (STOPS_M[0] ?? 0) + base + LOOP_M;
  };
  return {
    get at() {
      return at;
    },
    get stop() {
      return waits > 0 ? stationAt(at) : null;
    },
    get bound() {
      return stationAt(waits > 0 ? at : next);
    },
    call(name) {
      const stop = STOPS.find(({ station }) => station.name === name);
      if (stop === undefined) return;
      at = stop.m;
      last = at;
      waits = STOP_S;
      next = after(at);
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
      next = after(at);
    },
  };
} // prettier-ignore
