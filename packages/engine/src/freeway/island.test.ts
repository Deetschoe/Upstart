import { describe, expect, it } from 'vitest';

import { pushOut, type Blocker } from '../world/blockers.js';
import { bayLanding, bayStall } from './bay-landing.js';
import { LOOP, TRUSS, VISTA, lowerAt, toBridge, toWorld, upperAt, vistaAt, vistaY } from './bay-line.js'; // prettier-ignore
import { NET, TUNNEL, hillAt, hillNet, islandAt } from './island.js';
import { STANDING, lookoutAt } from './lookout.js';
import { BAY, askDeck, decksAt, floorAt, placeOn, type Road } from './plan.js';
import { freewaySolids } from './solids.js';

const { out, loop, back, vista } = BAY;
const nobody = (): boolean => false;

/** Every few metres of a road, and so far to its right. */
function* along(road: Road, everyM: number): Generator<{ s: number; at: (u: number) => [number, number]; y: number; half: number }> {
  for (let s = 0; s <= road.longM; s += everyM) {
    const p = placeOn(road, s);
    yield { s, y: p.y, half: p.half, at: (u) => [p.x - p.hz * u, p.z + p.hx * u] };
  }
} // prettier-ignore

/** Whether something solid lies across the way from one place to the other, for feet at `y`. */
function isShut(from: readonly number[], to: readonly number[], y: number): boolean {
  const [ax = 0, az = 0] = from;
  const [bx = 0, bz = 0] = to;
  const near: Blocker[] = [];
  freewaySolids(ax, az, 8, y, near);
  return near.some((wall) => {
    if (wall.maxY < y + 0.8) return false;
    for (let t = 0; t <= 1; t += 0.05) {
      if (pushOut(ax + (bx - ax) * t, az + (bz - az) * t, 0.1, wall) !== null) return true;
    }
    return false;
  });
}

describe('the loop on the island', () => {
  it('goes from the lower deck to the upper one without a step, a turn or a hill to climb', () => {
    for (const [a, b] of [[out, loop], [loop, back]] as const) {
      const [end, begin] = [placeOn(a, a.longM), placeOn(b, 0)];
      expect(Math.hypot(end.x - begin.x, end.z - begin.z)).toBeLessThan(0.05);
      expect(Math.abs(end.y - begin.y)).toBeLessThan(0.02);
      expect(end.hx * begin.hx + end.hz * begin.hz).toBeGreaterThan(0.9995);
    } // prettier-ignore
    let was = placeOn(loop, 0);
    for (const { s } of along(loop, 4)) {
      const now = placeOn(loop, s);
      expect(Math.abs(now.y - was.y)).toBeLessThan(0.3);
      expect(now.hx * was.hx + now.hz * was.hz).toBeGreaterThan(0.99);
      was = now;
    }
  });

  it('leaves room for a lorry wherever one part of it passes over another', () => {
    for (const road of [out, loop, back]) {
      for (const { at, y, half } of along(road, 6)) {
        for (const u of [-half + 1, 0, half - 1]) {
          const ys: number[] = [];
          decksAt(...at(u), (deck) => ys.push(deck.y));
          for (const other of ys) {
            const apart = Math.abs(other - y);
            // One and the same road, or clear above or below it.
            expect(apart < 0.6 || apart > 6).toBe(true);
          }
        }
      }
    }
  });

  it('carries whoever drives it all the way, with each foot on the last one', () => {
    const deck = askDeck();
    let y = placeOn(out, 0).y;
    for (const road of [out, loop, back]) {
      for (const { at } of along(road, 3)) {
        const floor = floorAt(...at(1.8), y, deck);
        expect(floor).not.toBeNull();
        expect(Math.abs((floor?.y ?? 0) - y)).toBeLessThan(0.5);
        y = floor?.y ?? y;
      }
    }
    expect(y).toBeGreaterThan(40);
  });

  it('is shut on both sides, but for the way onto the lookout', () => {
    for (const road of [out, loop, back]) {
      for (const { s, at, y, half } of along(road, 7)) {
        if (s < 14 || s > road.longM - 14) continue;
        for (const side of [-1, 1]) {
          const beside = toBridge(...at(side * (half + 1)));
          const awayM = Math.hypot(beside.x - LOOP.x, beside.z - VISTA.z);
          const isWayIn = road === loop && side > 0 && s > loop.longM - 62 && awayM < VISTA.outerM;
          if (isWayIn) continue;
          expect([road.name, s, side, isShut(at(side * (half - 1)), at(side * (half + 1)), y)]).toEqual([road.name, s, side, true]); // prettier-ignore
        }
      }
    }
  });

  it('has nothing standing in the way', () => {
    for (const road of [out, loop, back]) {
      for (const { s, y } of along(road, 7)) {
        if (s > road.longM - 7) continue;
        const [a, b] = [placeOn(road, s), placeOn(road, s + 6)];
        for (const u of [-6, -1.8, 1.8, 6]) {
          const from = [a.x - a.hz * u, a.z + a.hx * u] as const;
          expect(isShut(from, [b.x - b.hz * u, b.z + b.hx * u], y)).toBe(false);
        }
      }
    }
  });
});

describe('the lookout', () => {
  const spot = (radiusM: number, step: number): [number, number] => {
    const at = vistaAt(radiusM, step);
    const { x, z } = toWorld(at.x, at.z);
    return [x, z];
  };

  it('lies level with the road beside it where one drives onto it', () => {
    const deck = askDeck();
    for (let step = VISTA.openTo; step <= VISTA.openFrom; step += 1) {
      const y = vistaY(step);
      const inside = floorAt(...spot(VISTA.innerM + 1, step), y, deck)?.y ?? 0;
      expect(Math.abs(inside - y)).toBeLessThan(0.35);
    }
    expect(vista.stations.every(({ y }) => y > upperAt(LOOP.x) - 1.5)).toBe(true);
  });

  it('has a rail all round but for the way in, and its furniture is solid', () => {
    for (let step = VISTA.to + 0.5; step < VISTA.from; step += 1) {
      const isWayIn = step > VISTA.openTo && step < VISTA.openFrom;
      const [inside, outside] = [spot(VISTA.outerM - 1, step), spot(VISTA.outerM + 1, step)];
      expect(isShut(inside, outside, vistaY(step))).toBe(!isWayIn);
    }
    for (const radiusM of [15, 22, 30, 38, 43]) {
      for (const [end, on] of [
        [VISTA.to, -1],
        [VISTA.from, 1],
      ] as const) {
        const by = 57.3 / (5 * radiusM);
        expect(isShut(spot(radiusM, end - on * by), spot(radiusM, end + on * by), vistaY(end))).toBe(true); // prettier-ignore
      }
    }
    for (const { x, y, z } of STANDING) {
      const at = toWorld(x, z);
      expect(isShut([at.x + 0.02, at.z], [at.x, at.z], y)).toBe(true);
    }
  });

  it('is where a click on the island, or on the water this side of it, brings somebody', () => {
    const deck = askDeck();
    for (const [x, z] of [[LOOP.midX, 0], [2700, 100], [1200, 0], [2300, -900]] as const) {
      const at = toWorld(x, z);
      const pose = bayLanding(at.x, at.z, nobody);
      expect(pose).not.toBeNull();
      if (pose === null) continue;
      const y = floorAt(pose.x, pose.z, lookoutAt(pose.x, pose.z) ?? 0, deck)?.y ?? 0;
      expect(Math.abs(y - upperAt(LOOP.x))).toBeLessThan(0.3);
      const near: Blocker[] = [];
      freewaySolids(pose.x, pose.z, 0.7, y, near);
      expect(near).toEqual([]);
      // Their car waits in a bay behind them, and not on top of them.
      const car = bayStall(pose.x, pose.z);
      expect(Math.hypot((car?.x ?? 0) - pose.x, (car?.z ?? 0) - pose.z)).toBeGreaterThan(4);
    } // prettier-ignore
    // In the city it is the city's own business.
    expect(bayLanding(2314, -656, nobody)).toBeNull();
    expect(bayStall(1500, 100)).toBeNull();
    // A place that is taken is left for the next one.
    const { x, z } = toWorld(LOOP.midX, 0);
    const first = bayLanding(x, z, nobody);
    const next = bayLanding(x, z, (atX) => atX === first?.x);
    expect(next).not.toEqual(first);
  });
});

describe('the hill', () => {
  it('lies under every road and never on it', () => {
    for (const road of [out, loop, back, vista]) {
      for (const { at, y, half } of along(road, 3)) {
        for (const u of [-half + 0.4, -half / 2, 0, half / 2, half - 0.4]) {
          const hill = islandAt(...at(u));
          if (hill === null) continue;
          expect(hill).toBeLessThan(y - 0.35);
        }
      }
    }
  });

  it('leaves the mouth of the tunnel open and closes over it behind', () => {
    for (let z = -8; z <= 8; z += 2) {
      const before = hillAt(TUNNEL.mouthX - 6, z);
      expect(before).not.toBeNull();
      expect(before ?? 99).toBeLessThan(TUNNEL.y + 0.1);
      expect(hillAt(TUNNEL.endX, z) ?? 0).toBeGreaterThan(TUNNEL.y + 8);
    }
  });

  it('is stood on exactly where its corners are drawn, and ends in the sea on every side', () => {
    const heights = hillNet();
    const wide = NET.xs.length;
    NET.zs.forEach((z, k) => {
      NET.xs.forEach((x, i) => {
        const y = heights[k * wide + i] ?? 0;
        const isRim = k === 0 || i === 0 || k === NET.zs.length - 1 || i === wide - 1;
        if (isRim) expect(y).toBeLessThanOrEqual(0);
        else if (y > 0) expect(hillAt(x, z)).toBeCloseTo(y, 3);
      });
    });
    expect(islandAt(1500, 100)).toBeNull();
  });
});

it('ends the steel before the island and carries the decks high over the water', () => {
  expect(TRUSS.toX).toBeLessThan(LOOP.x);
  expect(lowerAt(0)).toBeGreaterThan(50);
});
