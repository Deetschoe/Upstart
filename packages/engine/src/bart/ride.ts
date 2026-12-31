/** Where a train is that somebody sits in, told from the clock, so that friends stay together. */

import { DWELL_S, firstAt, HALF_HOP_S, HEADWAY_S, hopS, offsetAt, tripOf, type Way } from './line.js'; // prettier-ignore

export interface Riding {
  /** The station whose platform or tunnel is round the train, `null` far from any. */
  readonly station: number | null;
  /** Along the way from where it stops there. Counts on from nought between two. */
  readonly offset: number;
  readonly from: number;
  readonly to: number | null;
  /** Seconds since it stopped at `from`, and until it stops at `to`. */
  readonly sinceS: number;
  readonly restS: number;
}

/** `null` once the train has no more to do with anybody. */
export function ridingAt(way: Way, run: number, nowS: number): Riding | null {
  const trip = tripOf(way, run, nowS);
  if (trip === null) return null;
  const { from, to, sinceS } = trip;
  const goneS = sinceS - DWELL_S;
  if (to === null) {
    const offset = offsetAt(sinceS);
    return offset === null ? null : { station: from, offset, from, to, sinceS, restS: Infinity };
  }
  const restS = hopS(from, to) - goneS;
  const near = (station: number | null, offset: number): Riding => ({
    station, offset, from, to, sinceS, restS,
  }); // prettier-ignore
  if (goneS <= HALF_HOP_S) return near(from, offsetAt(sinceS) ?? 0);
  if (restS <= HALF_HOP_S) return near(to, offsetAt(-restS) ?? 0);
  return near(null, goneS - HALF_HOP_S);
}

/** When a train stops at a station, by the same clock. */
export const stopsAt = (station: number, way: Way, run: number): number =>
  firstAt(station, way) + run * HEADWAY_S;
