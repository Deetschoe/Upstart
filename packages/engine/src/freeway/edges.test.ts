import { describe, expect, it } from 'vitest';

import { VEHICLES } from '../traffic/vehicles.js';
import { createFlow } from './flow.js';
import { laneAt } from './lanes.js';
import { NOSES } from './noses.js';
import { EDGE, PARAPET, ROADS, askSpot, decksAt, edgeOf, placeOn, placeOnto, type Station } from './plan.js'; // prettier-ignore

interface Wall {
  readonly name: string;
  readonly s: number;
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
}

const across = (at: Station, u: number): [number, number, number] => [
  at.x - at.hz * u,
  at.z + at.hx * u,
  at.y,
];

const WALLS: readonly Wall[] = ROADS.flatMap(({ name, stations }) =>
  stations.flatMap((a, i) => {
    const b = stations[i + 1];
    // Nothing is left of the deck there, and no wall is built.
    if (b === undefined || Math.max(a.left + a.right, b.left + b.right) < 0.12) return [];
    return ([-1, 1] as const).flatMap((side) => {
      if (edgeOf(a, b, side) === EDGE.open) return [];
      const inner = (at: Station) => across(at, side * ((side < 0 ? at.left : at.right) - PARAPET.wideM)); // prettier-ignore
      return [{ name, s: a.s, from: inner(a), to: inner(b) }];
    });
  }),
);

/** The nearest wall on the same level. */
function toWall(x: number, z: number, y: number): { m: number; by: string } {
  let best = { m: Infinity, by: '' };
  for (const { name, s, from, to } of WALLS) {
    if (Math.abs(from[0] - x) > 40 || Math.abs(from[1] - z) > 40 || Math.abs(from[2] - y) > 1.5) continue; // prettier-ignore
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const t = ((x - from[0]) * dx + (z - from[1]) * dz) / (dx * dx + dz * dz || 1);
    const on = Math.min(1, Math.max(0, t));
    const m = Math.hypot(from[0] + dx * on - x, from[1] + dz * on - z);
    if (m < best.m) best = { m, by: `${name} at ${Math.round(s)}` };
  }
  return best;
}

describe('the edges of the freeways', () => {
  it('have no wall across a lane, also where a ramp comes in', () => {
    const blocked: string[] = [];
    for (const road of ROADS) {
      for (let s = 0; s < road.longM; s += 1) {
        const at = placeOn(road, s);
        for (let lane = 0; lane < at.lanes; lane += 1) {
          const { m, by } = toWall(...across(at, laneAt(lane, at.lanes)));
          if (m < 0.1) blocked.push(`${road.name} at ${s}, by ${by}`);
        }
      }
    }
    expect(blocked).toEqual([]);
  });

  it('leave nowhere to fall off where there is no wall', () => {
    const holes: string[] = [];
    for (const road of ROADS) {
      road.stations.forEach((a, i) => {
        const b = road.stations[i + 1];
        if (b === undefined) return;
        for (const side of [-1, 1] as const) {
          if (edgeOf(a, b, side) !== EDGE.open) continue;
          for (let s = a.s; s < b.s; s += 1) {
            const at = placeOn(road, s);
            if (at.left + at.right < 0.35) continue;
            const [x, z, y] = across(at, side * ((side < 0 ? at.left : at.right) + 0.7));
            let isDeck = false;
            decksAt(x, z, (deck) => (isDeck ||= deck.road !== road && Math.abs(deck.y - y) < 1.2));
            if (!isDeck && toWall(x, z, y).m > 1.2) holes.push(`${road.name} at ${Math.round(s)} on ${side}`); // prettier-ignore
          }
        }
      });
    }
    expect(holes).toEqual([]);
  });

  it('have barrels where a way leaves, and none in a lane that joins', () => {
    expect(NOSES.length).toBeGreaterThan(8);
    // The ramp from 4th Street comes in there.
    const joined = NOSES.filter(
      ({ road, at }) => road.name === 'W80' && at.s > 1500 && at.s < 1800,
    );
    expect(joined).toEqual([]);
  });

  it('are not driven into by the cars', () => {
    let seed = 7;
    const flow = createFlow(
      () => false,
      () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296,
    );
    const viewer = { x: 1690, y: 3, z: 376, forwardX: 0, forwardZ: -1 };
    const at = askSpot();
    const into = new Set<string>();
    for (let i = 0; i < 60 * 30; i += 1) {
      flow.step(1 / 30, viewer, []);
      if (i % 10 !== 0) continue;
      for (const car of flow.cars) {
        if (car.isAway || !ROADS.includes(car.road)) continue;
        placeOnto(car.road, car.s, at);
        const half = VEHICLES[car.kind].widthM / 2;
        const isInRight = at.rightEdge !== EDGE.open && car.u + half > at.right;
        const isInLeft = at.leftEdge !== EDGE.open && car.u - half < -at.left;
        if (isInRight || isInLeft) into.add(`${car.road.name} at ${Math.round(car.s)}`);
      }
    }
    expect([...into]).toEqual([]);
  }, 20_000);
});
