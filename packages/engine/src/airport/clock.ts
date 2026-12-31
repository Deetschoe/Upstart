/**
 * The time the airport goes by. Online that is the real one. In a story the sky stands at one hour
 * until something happens, and planes that waited for it would never leave, so here the minutes run
 * on from that hour for as long as somebody is about.
 */

/** So far ahead of the sky, the two begin again together. */
const DRIFT_MS = 6 * 3_600_000;

export interface AirportClock {
  readonly nowMs: number;
  /** `isHere` false once they are gone: the next visit begins by the sky again. */
  update(deltaS: number, isHere: boolean): void;
}

export function createAirportClock(sky: () => number): AirportClock {
  let seen = sky();
  let ahead = 0;
  return {
    get nowMs() {
      return seen + ahead;
    },
    update(deltaS, isHere) {
      const now = sky();
      const moved = now - seen;
      seen = now;
      // Put to another hour, by a night's sleep or the menu.
      if (!isHere || moved < 0 || moved > 60_000 || ahead > DRIFT_MS) ahead = 0;
      // A clock that goes by itself is left to it.
      else if (moved === 0) ahead += deltaS * 1000;
    },
  };
}
