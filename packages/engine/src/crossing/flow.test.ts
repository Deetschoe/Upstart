import { describe, expect, it } from 'vitest';

import { VEHICLES } from '../traffic/vehicles.js';
import { LANES, createFlow, isNorthbound, laneU, type FlowCar, type InWay } from './flow.js';
import { ROAD, STEP_M } from './plan.js';

const flat = (): number => 33;

/** The least air between two cars that follow each other. */
function tightestM(cars: readonly FlowCar[]): number {
  let least = Infinity;
  for (let lane = 0; lane < LANES; lane += 1) {
    const inLane = cars.filter((car) => car.lane === lane).sort((a, b) => a.at - b.at);
    inLane.forEach((car, n) => {
      const next = inLane[n + 1];
      if (next === undefined) return;
      const halves = (VEHICLES[car.kind].lengthM + VEHICLES[next.kind].lengthM) / 2;
      least = Math.min(least, next.at - car.at - halves);
    });
  }
  return least;
}

describe('the cars on the freeway', () => {
  it('drive on the right, in lanes that are on the road', () => {
    for (let lane = 0; lane < LANES; lane += 1) {
      for (const s of [2, 56, 110, 240]) {
        const u = laneU(lane, s);
        expect(u > 0).toBe(isNorthbound(lane));
        expect(Math.abs(u) - 1.05).toBeGreaterThan(ROAD.barrierHalfM);
        expect(u + 1.3).toBeLessThan(ROAD.east);
        expect(u - 1.3).toBeGreaterThan(ROAD.west);
      }
    }
  });

  it('go both ways, many of them, and never into each other', () => {
    const flow = createFlow(flat);
    expect(flow.cars.length).toBeGreaterThan(150);
    const before = flow.cars.map(({ z }) => z);
    for (let n = 0; n < 30; n += 1) flow.step(1 / 30, []);
    flow.cars.forEach((car, i) => {
      const south = car.z - (before[i] ?? 0);
      if (Math.abs(south) < 100) expect(south > 0).toBe(!isNorthbound(car.lane));
    });
    for (let n = 0; n < 60 * 30; n += 1) {
      flow.step(1 / 30, []);
      if (n % 30 === 0) expect(tightestM(flow.cars)).toBeGreaterThan(1.5);
    }
  });

  it('stop for whoever stands in their lane, and set off again', () => {
    const flow = createFlow(flat);
    const s = 100;
    const lane = 1;
    const inWay: InWay[] = [{ s, u: laneU(lane, s), halfLongM: 0.4, halfWideM: 0.4 }];
    const behind = flow.cars
      .filter((car) => car.lane === lane && (car.s - s) * STEP_M > 90)
      .reduce((a, b) => (a.s < b.s ? a : b));
    for (let n = 0; n < 25 * 30; n += 1) {
      flow.step(1 / 30, inWay);
      const nose = (behind.s - s) * STEP_M - VEHICLES[behind.kind].lengthM / 2;
      expect(nose).toBeGreaterThan(0.4);
    }
    expect(behind.mps).toBeLessThan(0.3);
    expect(tightestM(flow.cars)).toBeGreaterThan(0.5);
    const other = flow.cars.filter((car) => car.lane === 5);
    expect(Math.min(...other.map(({ mps }) => mps))).toBeGreaterThan(12);
    for (let n = 0; n < 10 * 30; n += 1) flow.step(1 / 30, []);
    expect(behind.mps).toBeGreaterThan(10);
  });
});
