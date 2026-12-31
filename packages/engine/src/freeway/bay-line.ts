/**
 * The line of the western span of the Bay Bridge: out over the water on the lower deck, round a
 * loop in a hollow of Yerba Buena Island, and home on the upper one, with a place to stop and look
 * on the way. The tunnel to Oakland, straight on, is closed.
 *
 * Only numbers, and nothing of `plan.ts` but its types: that lays these roads beside the others.
 */

import type { Road, Station } from './plan.js';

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
});

const UP_M = 62;
const STOREY_M = 8.2;
const LOW_CLIMB = 0.05;

/** Top of the upper deck: level over the water, and down to the hill at the city's end. */
export const upperAt = (x: number): number => UP_M + 0.8 - Math.max(0, -200 - x) * 0.0347;
/** Top of the lower one, which comes out from under the skyway. */
export const lowerAt = (x: number): number =>
  Math.min(upperAt(x) - STOREY_M, 35.1 + (x - BRIDGE.lowShoreX) * LOW_CLIMB);

/**
 * The bays of the steel on either side of the lower deck, between the block on the shore and the one
 * on the island: a beam under the upper deck at each of them.
 */
export const TRUSS = Object.freeze({ fromX: -597, toX: 2216, bays: 160, asideM: 0.36 });
export const trussAt = (bay: number): number =>
  TRUSS.fromX + ((TRUSS.toX - TRUSS.fromX) * bay) / TRUSS.bays;

/** Where the way out and the way in lie side by side over the city they are one over the other here. */
export const EASE_M = 90;

/** How far beside the line of the bridge each deck still is at that place. */
export const upperAside = (x: number): number =>
  BRIDGE.offM * Math.min(1, Math.max(0, 1 - (x - BRIDGE.shoreX) / EASE_M));
export const lowerAside = (x: number): number =>
  BRIDGE.lowOffM * Math.min(1, Math.max(0, 1 - (x - BRIDGE.lowShoreX) / EASE_M));

/** The loop on the island, in metres of the bridge: a drop with its point at `x`. */
export const LOOP = Object.freeze({
  /** Behind the last block of the bridge. */
  x: 2262,
  /** Of all its bends, in the middle of the road. */
  radiusM: 55,
  /** The middle of the round part. */
  midX: 2262 + 2 * 55 * Math.sin(Math.PI / 3),
  /** From here on the hill carries it, and no longer the bridge. */
  landX: 2190,
});
/** Lower and upper deck stay as they are until one is clear of the other, and climb in between. */
const HOLD_M = 35;
const TURN = Math.PI / 36;
/** Under the road where it lies on the hill. */
export const BED_M = 1.4;

/** The lookout beside the way home, a fan about the middle of the last bend. */
export const VISTA = Object.freeze({
  z: -LOOP.radiusM,
  innerM: 11,
  outerM: 44.9,
  /** From one end to the other, and between which of them one drives onto it, in steps of 5°. */
  from: 12,
  to: -16,
  openFrom: 10,
  openTo: 1,
});

const STEP_M = 16;
const [WALL, OPEN] = [0, 2];
const sin = Math.sin(BRIDGE.yawRad);
const cos = Math.cos(BRIDGE.yawRad);

/** From metres of the bridge to the ones of the world, and back. */
export const toWorld = (x: number, z: number): { readonly x: number; readonly z: number } => ({
  x: BRIDGE.at.x + x * cos + z * sin,
  z: BRIDGE.at.z - x * sin + z * cos,
});
export function toBridge(x: number, z: number): { readonly x: number; readonly z: number } {
  const [dx, dz] = [x - BRIDGE.at.x, z - BRIDGE.at.z];
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

/** A place in metres of the bridge, and which way the road runs there: `0` away from the city. */
interface Place {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly y: number;
  readonly s: number;
  readonly ground?: number;
  readonly isOpenLeft?: boolean;
  readonly isOpenRight?: boolean;
}

function station(like: Station, place: Place): Station {
  const [along, aside] = [Math.cos(place.turn), Math.sin(place.turn)];
  return {
    ...like,
    ...toWorld(place.x, place.z),
    y: place.y,
    s: place.s,
    hx: along * cos + aside * sin,
    hz: aside * cos - along * sin,
    ground: place.ground ?? 0,
    bank: 0,
    leftEdge: place.isOpenLeft === true ? OPEN : WALL,
    rightEdge: place.isOpenRight === true ? OPEN : WALL,
  };
}

const roadOf = (name: string, stations: readonly Station[]): Road => ({
  name,
  stations,
  bents: [],
  lead: [],
  longM: stations.at(-1)?.s ?? 0,
  isMain: true,
});

/** One of the two decks of the bridge, on from the end of the road over the city. */
function deck(name: string, end: Station, way: 1 | -1): Road {
  const fromX = toBridge(end.x, end.z).x;
  const [heightAt, asideAt] = way > 0 ? [lowerAt, lowerAside] : [upperAt, upperAside];
  const longM = LOOP.x - fromX;
  const count = Math.ceil(longM / STEP_M);
  const stations = Array.from({ length: count + 1 }, (_, n): Station => {
    const out = (longM * n) / count;
    const x = fromX + out;
    const y = heightAt(x) + (end.y - heightAt(fromX)) * Math.max(0, 1 - out / EASE_M);
    return station(end, {
      x,
      z: asideAt(x),
      turn: way > 0 ? 0 : Math.PI,
      y,
      s: way > 0 ? out : longM - out,
      ground: way > 0 && x > LOOP.landX ? y - BED_M : 0,
    });
  });
  if (way < 0) stations.reverse();
  return roadOf(name, stations);
}

const LOOP_M = ((60 + 300 + 60) / 180) * Math.PI * LOOP.radiusM;
/** Height of the loop, metres along it. */
export function loopAt(s: number): number {
  const t = Math.min(1, Math.max(0, (s - HOLD_M) / (LOOP_M - 2 * HOLD_M)));
  const low = lowerAt(LOOP.x);
  return low + (upperAt(LOOP.x) - low) * t * t * (3 - 2 * t);
}

/** Round to the right, all the way round to the left, and to the right once more. */
function loop(like: Station): Road {
  const { x, radiusM: r, midX } = LOOP;
  const count = 12 + 60 + 12;
  return roadOf(
    'island',
    Array.from({ length: count + 1 }, (_, n) => {
      const s = (LOOP_M * n) / count;
      const at = { s, y: loopAt(s), ground: s < LOOP_M - HOLD_M - 1 ? loopAt(s) - BED_M : 0 };
      if (n <= 12) {
        const turn = n * TURN;
        return station(like, { ...at, turn, x: x + r * Math.sin(turn), z: r - r * Math.cos(turn) });
      }
      if (n <= 72) {
        const turn = (24 - n) * TURN;
        return station(like, { ...at, turn, x: midX - r * Math.sin(turn), z: r * Math.cos(turn) });
      }
      const left = count - n;
      const turn = -Math.PI - left * TURN;
      return station(like, {
        ...at,
        turn,
        x: x + r * Math.sin(left * TURN),
        z: r * Math.cos(left * TURN) - r,
        isOpenRight: left <= VISTA.openFrom && left >= VISTA.openTo,
      });
    }),
  );
}

/** A place on the lookout, so far from its middle and so many steps round it. */
export const vistaAt = (radiusM: number, step: number): { readonly x: number; readonly z: number } => ({
  x: LOOP.x + radiusM * Math.sin(step * TURN),
  z: VISTA.z + radiusM * Math.cos(step * TURN),
}); // prettier-ignore
/** As high as the road beside it. */
export const vistaY = (step: number): number =>
  loopAt(LOOP_M - Math.max(0, step) * TURN * LOOP.radiusM);

function vista(like: Station): Road {
  const midM = (VISTA.innerM + VISTA.outerM) / 2;
  const half = (VISTA.outerM - VISTA.innerM) / 2;
  const wide = { ...like, half, left: half, right: half, lanes: 1 };
  return roadOf(
    'vista',
    Array.from({ length: VISTA.from - VISTA.to + 1 }, (_, n) => {
      const step = VISTA.from - n;
      return station(wide, {
        ...vistaAt(midM, step),
        turn: Math.PI - step * TURN,
        y: vistaY(step),
        s: n * TURN * midM,
        ground: vistaY(step) - BED_M,
        isOpenLeft: step <= VISTA.openFrom && step >= VISTA.openTo,
      });
    }),
  );
}

export interface OverBay {
  readonly out: Road;
  readonly loop: Road;
  readonly back: Road;
  readonly vista: Road;
}

/** What goes on from where the way out of the city ends to where the way into it begins. */
export function layOverBay(end: Station, begin: Station): OverBay {
  return {
    out: deck('oakland', end, 1),
    loop: loop(end),
    back: deck('from-oakland', begin, -1),
    vista: vista(end),
  };
}
