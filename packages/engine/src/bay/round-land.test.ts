import { describe, expect, it } from 'vitest';

import { lookoutAt } from '../freeway/lookout.js';
import { FOOT_Z } from '../outer/ground.js';
import { mapScreenX, mapScreenY, mapViewFor } from '../ui/map-view.js';

import { ROUND_BOUNDS } from './map-data.js';
import { REACH, reachableNear, readRound } from './round-land.js';
import { CURL_M, CURLS } from './round-map.js';
import { paintNames, ROUND_NAMES, type RoundName } from './round-names.js';
import { stopAt, stopNames, stopPin, STOPS } from './transit.js';

/** Whether a place is inside a ring of `x, z`. */
function isIn(ring: readonly number[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [ax, az, bx, bz] = [ring[i] ?? 0, ring[i + 1] ?? 0, ring[j] ?? 0, ring[j + 1] ?? 0];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

/** Shapes are cut this far outside the picture, so that no cut is ever seen in it. */
const CUT_M = 700;

const shapes = readRound();
/** Water is what the shapes of it cover, but for the islands in them. */
const isWet = (x: number, z: number): boolean => {
  const over = (kind: string): boolean =>
    shapes.some((shape) => shape.kind === kind && isIn(shape.points, x, z));
  return over('ocean') || (over('water') && !over('ring'));
};

describe('the land on the map', () => {
  it('has every kind of shape, and all of them about the bay', () => {
    const kinds = new Set(shapes.map(({ kind }) => kind));
    for (const kind of ['water', 'ring', 'park', 'freeway', 'road', 'street', 'pond', 'ocean']) {
      expect(kinds.has(kind as never), kind).toBe(true);
    }
    // A freeway or a shore may run on out of the picture, but every shape has something in it.
    const { minX, maxX, minZ, maxZ } = ROUND_BOUNDS;
    for (const { kind, points } of shapes) {
      expect(points.length % 2).toBe(0);
      expect(points.every(Number.isFinite)).toBe(true);
      const xs = points.filter((_, i) => i % 2 === 0);
      const zs = points.filter((_, i) => i % 2 === 1);
      const isSeen =
        Math.max(...xs) > minX - CUT_M &&
        Math.min(...xs) < maxX + CUT_M &&
        Math.max(...zs) > minZ - CUT_M &&
        Math.min(...zs) < maxZ + CUT_M;
      expect(isSeen, kind).toBe(true);
    }
  });

  it('is wet where there is water and dry in the towns', () => {
    for (const [x, z] of [[8600, 5200], [-12_200, 4200], [1500, -6500]] as const) {
      expect(isWet(x, z), `${String(x)} ${String(z)}`).toBe(true);
    } // prettier-ignore
    for (const [x, z] of [[14_900, -1900], [14_600, -9300], [-6000, 2900], [4300, -5000]] as const) {
      expect(isWet(x, z), `${String(x)} ${String(z)}`).toBe(false);
    } // prettier-ignore
  });

  it('sends a waypoint to the nearest place there is', () => {
    expect(reachableNear(100, 200)).toEqual({ x: 100, z: 200 });
    for (const [x, z] of [[-8000, 1000], [-6000, 9000], [9000, 15_000], [0, 40_000]] as const) {
      const at = reachableNear(x, z);
      expect(isIn(REACH, at.x, at.z), `${String(x)} ${String(z)}`).toBe(true);
    } // prettier-ignore
    // From over the bay that is not the water at the corner of the city, but the island before it.
    const island = reachableNear(14_600, -9300);
    expect(lookoutAt(island.x, island.z)).not.toBeNull();
  });
});

const WIDE = 1400;
const HIGH = 900;
const view = mapViewFor({ minX: -9000, maxX: 19_000, minZ: -13_000, maxZ: 5000 }, WIDE, HIGH);
const SPAN_M = WIDE / view.scale;

describe('the island in the bay', () => {
  it('sends whoever points at it, or at the water round it, to its lookout', () => {
    const [fromHill, fromWater] = [reachableNear(4900, -3500), reachableNear(4300, -4000)];
    expect(fromHill).toEqual(fromWater);
    // The far side of the bay cannot be gone to, and this is the nearest to it that can.
    expect(reachableNear(12_000, -6000)).toEqual(fromHill);
    expect(lookoutAt(fromHill.x, fromHill.z)).toBeCloseTo(62.8, 1);
  });

  it('leaves alone what lies nearer to the city', () => {
    expect(reachableNear(2300, -650)).toEqual({ x: 2300, z: -650 });
  });
});

describe('the edge of what one can go to', () => {
  it('takes in the city down to its foot, and west of the airport land nothing south of that', () => {
    for (const [x, z] of [[-7000, FOOT_Z - 60], [-4000, FOOT_Z - 60], [3900, FOOT_Z - 60], [-3000, FOOT_Z + 60], [5200, 5600]] as const) {
      expect(isIn(REACH, x, z), `${String(x)} ${String(z)}`).toBe(true);
    } // prettier-ignore
    for (const [x, z] of [[-8000, FOOT_Z + 60], [-5000, FOOT_Z + 60], [-3600, FOOT_Z + 300]] as const) {
      expect(isIn(REACH, x, z), `${String(x)} ${String(z)}`).toBe(false);
    } // prettier-ignore
  });

  it('has no fog drawn on the streets of the city', () => {
    for (const [x, z, size] of CURLS) {
      for (const along of [-1.5, -0.75, 0, 0.75, 1.4]) {
        for (const down of [-0.75, 0, 0.46]) {
          const [atX, atZ] = [x + along * CURL_M * size, z + down * CURL_M * size];
          const isOnStreets = atZ < FOOT_Z && isIn(REACH, atX, atZ);
          expect(isOnStreets, `${String(x)} ${String(z)}`).toBe(false);
        }
      }
    }
  });
});

describe('the stops', () => {
  it('are open in the city and coming outside it', () => {
    for (const stop of STOPS) {
      // The airport is not in the city and has a train to it all the same.
      if (stop.name !== 'SFO Airport')
        expect(isIn(REACH, stop.x, stop.z), stop.name).toBe(!stop.isSoon); // prettier-ignore
      else expect(stop.isSoon).toBe(false);
      expect(stopPin(stop).note).toBe(stop.isSoon ? 'Coming soon' : 'BART');
    }
    expect(STOPS.at(-1)?.name).toBe('Downtown Berkeley');
    expect(stopNames()).toHaveLength(STOPS.length);
  });

  it('are found by whoever points near them, and by nobody else', () => {
    for (const stop of STOPS.filter(({ isSoon }) => isSoon)) {
      const [px, py] = [mapScreenX(view, stop.x), mapScreenY(view, stop.z)];
      expect(stopAt(view, SPAN_M, px + 5, py - 4, 1)?.name).toBe(stop.name);
    }
    expect(stopAt(view, SPAN_M, 20, 20, 1)).toBeNull();
    // From this far the ones in the city are not drawn, so they cannot be pressed either.
    const market = STOPS.find(({ isSoon }) => !isSoon);
    expect(market).toBeDefined();
    if (market === undefined) return;
    const [px, py] = [mapScreenX(view, market.x), mapScreenY(view, market.z)];
    expect(stopAt(view, SPAN_M, px, py, 1)).toBeNull();
  });
});

describe('the names', () => {
  it('never lie on one another, and the first ones win', () => {
    const drawn: { text: string; x: number; y: number }[] = [];
    // Only what `paintNames` asks a canvas for.
    const ctx = {
      canvas: { width: WIDE, height: HIGH },
      measureText: (text: string) => ({ width: text.length * 7 }),
      strokeText: () => undefined,
      fillText: (text: string, x: number, y: number) => drawn.push({ text, x, y }),
    } as unknown as CanvasRenderingContext2D;
    const crowd: RoundName[] = [
      ...ROUND_NAMES,
      { text: 'Not Oakland', x: 14_950, z: -1950, fromM: 0, toM: 70_000 },
    ];
    paintNames(ctx, view, 1, SPAN_M, crowd);
    const texts = drawn.map(({ text }) => text);
    expect(texts).toContain('Oakland');
    expect(texts).toContain('Berkeley');
    expect(texts).not.toContain('Not Oakland');
    for (const [n, a] of drawn.entries()) {
      for (const b of drawn.slice(n + 1)) {
        const isApart =
          Math.abs(a.y - b.y) >= 13 ||
          a.x + a.text.length * 7 <= b.x ||
          b.x + b.text.length * 7 <= a.x;
        expect(isApart, `${a.text} on ${b.text}`).toBe(true);
      }
    }
  });
});
