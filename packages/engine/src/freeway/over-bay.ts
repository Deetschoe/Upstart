/**
 * Where the two decks go on over the water: the line and the heights of the Bay Bridge, which is a
 * backdrop (`../sights/bay-bridge.ts`), and the road on it for the cars that go to Oakland and
 * come from there. Nobody walks or drives here, the player turns round at the shore
 * (`../layers/freeway-layer.ts`).
 */

import { ROADS, placeOn, type Road, type Station } from './plan.js';

/** Its middle, and the way it runs: x along it, away from the city, and z to the right of that. */
export const BRIDGE = Object.freeze({
  at: Object.freeze({ x: 3208.1, y: 0, z: -1645.1 }),
  yawRad: (49.75 * Math.PI) / 180,
  /** The way into the city begins here, on the upper deck, and the way out ends here, below it. */
  shoreX: -761.5,
  lowShoreX: -716.5,
  /** The skyway comes to it a little beside its line. */
  offM: -1.05,
  lowOffM: 2.07,
  endX: 2420,
});
/** Seen from farther than this it is all haze, and a few strokes do (`../bay/far-places.ts`). */
const SEEN_M = 3300;
export const isBayBridgeNear = (x: number, z: number): boolean =>
  Math.hypot(x - BRIDGE.at.x, z - BRIDGE.at.z) < SEEN_M;

const UP_M = 62;
const STOREY_M = 8.2;
const LOW_CLIMB = 0.05;

/** Top of the upper deck: level over the water, and down to the hill at the city's end. */
export const upperAt = (x: number): number => UP_M + 0.8 - Math.max(0, -200 - x) * 0.0347;
/** Top of the lower one, which comes out from under the skyway. */
export const lowerAt = (x: number): number =>
  Math.min(upperAt(x) - STOREY_M, 35.1 + (x - BRIDGE.lowShoreX) * LOW_CLIMB);

/** So far out one can tell the cars from the haze, metres. */
const OUT_M = 640;
const STEP_M = 16;
/** Where the way out and the way in lie side by side over the city they are one over the other here. */
export const EASE_M = 90;

/** How far beside the line of the bridge each deck still is at that place. */
export const upperAside = (x: number): number =>
  BRIDGE.offM * Math.min(1, Math.max(0, 1 - (x - BRIDGE.shoreX) / EASE_M));
export const lowerAside = (x: number): number =>
  BRIDGE.lowOffM * Math.min(1, Math.max(0, 1 - (x - BRIDGE.lowShoreX) / EASE_M));

const sin = Math.sin(BRIDGE.yawRad);
const cos = Math.cos(BRIDGE.yawRad);

function lay(name: string, end: Station, way: 1 | -1): Road {
  const rel = { x: end.x - BRIDGE.at.x, z: end.z - BRIDGE.at.z };
  const fromX = rel.x * cos - rel.z * sin;
  const [heightAt, asideAt] = way > 0 ? [lowerAt, lowerAside] : [upperAt, upperAside];
  const stations = Array.from({ length: OUT_M / STEP_M + 1 }, (_, n): Station => {
    const out = n * STEP_M;
    const x = fromX + out;
    const z = asideAt(x);
    return {
      ...end,
      x: BRIDGE.at.x + x * cos + z * sin,
      z: BRIDGE.at.z - x * sin + z * cos,
      y: heightAt(x) + (end.y - heightAt(fromX)) * Math.max(0, 1 - out / EASE_M),
      s: way > 0 ? out : OUT_M - out,
      hx: way * cos,
      hz: way * -sin,
      ground: 0,
      bank: 0,
    };
  });
  if (way < 0) stations.reverse();
  return { name, stations, bents: [], lead: [], longM: OUT_M, isMain: true };
}

const east = ROADS.find(({ name }) => name === 'E80');
const west = ROADS.find(({ name }) => name === 'W80');
if (east === undefined || west === undefined) throw new Error('no way over the bay');

/** What the cars go on to, and what they come from. */
export const OVER_BAY = Object.freeze({
  leaves: east,
  out: lay('oakland', placeOn(east, east.longM), 1),
  back: lay('from-oakland', placeOn(west, 0), -1),
  arrives: west,
});
