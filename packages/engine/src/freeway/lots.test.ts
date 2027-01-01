import { describe, expect, it } from 'vitest';

import { LANES } from '../traffic/lanes-on-disk.js';
import { createLaneGraph, pointAlong } from '../traffic/lanes.js';
import { decodeStreets } from '../traffic/streets.js';
import { GATE_HALF_M, STALL, groundOf, isInLot, lots, parkedIn, solidsOf } from './lots.js';
import { POOL, parkedPool } from './parked.js';
import { ROADS, ceilingAt, columnHalfM, placeOn, withoutDecks } from './plan.js';

const all = lots();
const columns = ROADS.flatMap((road) =>
  road.bents.flatMap((bent) =>
    bent.columns.map(({ x, z }) => ({ x, z, half: columnHalfM(placeOn(road, bent.s)) })),
  ),
);

describe('the lots under the freeways', () => {
  it('are many, of every kind, and most of them are car parks', () => {
    const count = (kind: string): number => all.filter((lot) => lot.kind === kind).length;
    expect(count('cars')).toBeGreaterThan(40);
    for (const kind of ['yard', 'works']) expect(count(kind)).toBeGreaterThan(5);
    for (const kind of ['robots', 'skate', 'dogs']) expect(count(kind)).toBe(1);
  });

  it('leave every street its lanes', () => {
    const graph = createLaneGraph(withoutDecks(decodeStreets(LANES)));
    const at = { x: 0, y: 0, z: 0, dx: 0, dz: 1 };
    const inTheWay = new Set<number>();
    for (const [n, lane] of graph.lanes.entries()) {
      for (let along = 0; along <= lane.lengthM; along += 4) {
        pointAlong(lane, along, at);
        if (isInLot(at.x, at.z, 1)) inTheWay.add(n);
      }
    }
    expect([...inTheWay]).toEqual([]);
  });

  it('have no car on a column, and none across the way in', () => {
    for (const lot of all) {
      for (const stall of lot.stalls) {
        const { x, z, way } = groundOf(lot, stall);
        for (const column of columns) {
          const [dx, dz] = [column.x - x, column.z - z];
          if (Math.hypot(dx, dz) > 9) continue;
          const along = Math.abs(dx * way.hx + dz * way.hz) - column.half;
          const across = Math.abs(dz * way.hx - dx * way.hz) - column.half;
          expect(along > 1.05 || across > STALL.longM / 2 - 0.1).toBe(true);
        }
        const { gate } = lot;
        if (gate === null || gate.side > 1) continue;
        const isBySide = gate.side === 0 ? stall.u < lot.lo + 6 : stall.u > lot.hi - 6;
        if (isBySide) expect(Math.abs(stall.s - gate.at)).toBeGreaterThan(GATE_HALF_M);
      }
    }
  });

  it('are fenced in, but for the gate', () => {
    for (const lot of all) {
      const { gate, fence, lo, hi, from, to } = lot;
      for (const side of [lo, hi]) {
        const bays = fence.filter((bay) => bay.from.u === side && bay.to.u === side);
        const long = bays.reduce((sum, bay) => sum + bay.to.s - bay.from.s, 0);
        const isOpen =
          gate !== null && (gate.side === 0 ? lo : gate.side === 1 ? hi : null) === side;
        expect(long).toBeGreaterThan(to - from - (isOpen ? 2 * GATE_HALF_M + 1.7 : 0.1));
        if (isOpen) expect(long).toBeLessThan(to - from - 2 * GATE_HALF_M + 0.1);
      }
    }
  });

  it('have a roof over them that a van fits under', () => {
    for (const { x, y, z, kind } of parkedIn(all)) {
      expect(ceilingAt(x, z, y + 0.5), `${kind} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBeGreaterThan(y + 2.5); // prettier-ignore
    }
  });

  it('stop whoever runs into their fences, and nobody on the deck', () => {
    const solids = solidsOf(all);
    expect(solids.length).toBeGreaterThan(all.length * 4);
    for (const { bottomY, clearY } of solids) {
      expect(clearY).toBeGreaterThan(bottomY);
      expect(clearY - bottomY).toBeLessThan(6);
    }
  });
});

describe('the cars that are parked there', () => {
  it('are the nearest ones, and stay where they are while one walks past', () => {
    const pool = parkedPool();
    const [x, z] = [1459, 170];
    pool.look(x, 5, z);
    const seen = pool.cars
      .filter(({ isAway }) => !isAway)
      .map((car) => ({ car, x: car.x, z: car.z }));
    expect(seen.length).toBeGreaterThan(60);
    expect(seen.length).toBeLessThanOrEqual(POOL);
    pool.look(x + 12, 5, z);
    const near = seen.filter((one) => Math.hypot(one.x - x, one.z - z) < 100);
    for (const { car, ...at } of near) expect({ x: car.x, z: car.z, isAway: car.isAway }).toEqual({ ...at, isAway: false }); // prettier-ignore
    pool.look(-2500, 5, -2500);
    expect(pool.cars.every(({ isAway }) => isAway)).toBe(true);
  });
});
