import { describe, expect, it } from 'vitest';

import { createFlow, type FlowCar, type InWay, type Viewer } from './flow.js';
import { OVER_BAY } from './over-bay.js';
import { decksAt, placeOn, roadOf } from './plan.js';

/** Always the same luck, so that a run can be told from another. */
function dice(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at * 1664525 + 1013904223) % 4294967296;
    return at / 4294967296;
  };
}
const viewer: Viewer = { x: 1690, y: 3, z: 376, forwardX: 0, forwardZ: -1 };
const run = (flow: ReturnType<typeof createFlow>, seconds: number, inWay: InWay[] = []): void => {
  for (let i = 0; i < seconds * 30; i += 1) flow.step(1 / 30, viewer, inWay);
};
const here = (cars: readonly FlowCar[]): FlowCar[] => cars.filter(({ isAway }) => !isAway);

describe('the cars on the freeways', () => {
  it('go on at freeway speed for minutes, on a deck, and none stands in a jam', () => {
    const flow = createFlow(() => false, dice(7));
    run(flow, 90);
    const cars = here(flow.cars);
    expect(cars.length).toBeGreaterThan(450);
    const main = cars.filter(({ road }) => road.isMain);
    const mean = main.reduce((sum, { mps }) => sum + mps, 0) / main.length;
    expect(mean).toBeGreaterThan(17);
    expect(cars.filter(({ mps }) => mps < 1).length).toBeLessThan(cars.length * 0.03);
    const lost = main.filter((car) => {
      if (car.road === OVER_BAY.out || car.road === OVER_BAY.back) return false;
      let isOn = false;
      decksAt(car.x, car.z, ({ y }) => (isOn ||= Math.abs(y - car.y) < 0.8), 0.5);
      return !isOn;
    });
    expect(lost.length).toBeLessThan(4);
  }, 30_000);

  it('drive both ways, each on its own side', () => {
    const flow = createFlow(() => false, dice(3));
    run(flow, 10);
    for (const name of ['E80', 'W80', 'N280', 'S280']) {
      const on = here(flow.cars).filter(({ road }) => road.name === name);
      expect(on.length, name).toBeGreaterThan(12);
      for (const car of on) {
        const { hx, hz } = placeOn(car.road, car.s);
        const cos = Math.sin(car.headingRad) * hx + Math.cos(car.headingRad) * hz;
        expect(cos, name).toBeGreaterThan(0.9);
      }
    }
  });

  it('go on over the bay and come from there, also when somebody looks on from the end', () => {
    const flow = createFlow(() => false, dice(9));
    const { out, back, arrives, leaves } = OVER_BAY;
    const end = placeOn(leaves, leaves.longM - 20);
    const there = { x: end.x, y: end.y, z: end.z, forwardX: end.hx, forwardZ: end.hz };
    const met = new Map<FlowCar, Set<string>>();
    let slow = 0;
    let seen = 0;
    for (let i = 0; i < 60 * 30; i += 1) {
      flow.step(1 / 30, there, []);
      for (const car of here(flow.cars)) {
        const names = met.get(car) ?? new Set<string>();
        met.set(car, names.add(car.road.name));
        if (car.road !== leaves || car.s < leaves.longM - 150 || i < 300) continue;
        seen += 1;
        if (car.mps < 8) slow += 1;
      }
    }
    const went = (a: string, b: string): number =>
      [...met.values()].filter((names) => names.has(a) && names.has(b)).length;
    expect(went(leaves.name, out.name)).toBeGreaterThan(15);
    expect(went(back.name, arrives.name)).toBeGreaterThan(15);
    expect(seen).toBeGreaterThan(1000);
    expect(slow / seen).toBeLessThan(0.02);
  }, 20_000);

  it('stop for somebody who stands in their lane', () => {
    const road = roadOf('N280');
    if (road === null) throw new Error('no freeway');
    const flow = createFlow(() => false, dice(5));
    run(flow, 5);
    const at = placeOn(road, 700);
    const wall: InWay = { x: at.x, y: at.y, z: at.z, halfLongM: 1, halfWideM: 6, mps: 0 };
    let hit = 0;
    for (let i = 0; i < 30 * 25; i += 1) {
      flow.step(1 / 30, viewer, [wall]);
      if (i < 120) continue;
      for (const car of here(flow.cars)) {
        if (car.road === road && Math.hypot(car.x - at.x, car.z - at.z) < 1.5 && car.mps > 2)
          hit += 1;
      }
    }
    expect(hit).toBe(0);
    const waiting = here(flow.cars).filter((car) => car.road === road && car.s < 700 && car.s > 640 && car.mps < 1); // prettier-ignore
    expect(waiting.length).toBeGreaterThan(1);
  });

  it('leave by a ramp for the town when it has room for them', () => {
    let out = 0;
    const flow = createFlow(() => ((out += 1), true), dice(11));
    // In front of the foot of the ramp to 6th Street, looking up at it.
    const there = { x: 1610, y: 3, z: 450, forwardX: 0, forwardZ: 1 };
    for (let i = 0; i < 90 * 30; i += 1) flow.step(1 / 30, there, []);
    expect(out).toBeGreaterThan(3);
  }, 20_000);
});
