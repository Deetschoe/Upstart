import { describe, expect, it } from 'vitest';

import type { Honk } from '../vehicle/horn.js';
import { patienceOf, isCalmOne } from './anger.js';
import { createCar, type Car } from './driving.js';
import { createHonked, MOST_ANGERED, meantBy } from './honked.js';
import { LANES as CITY } from './lanes-on-disk.js';
import { createLaneGraph } from './lanes.js';
import { decodeStreets } from './streets.js';
import type { VehicleKind } from './vehicles.js';

const lane = createLaneGraph(decodeStreets(CITY)).lanes[0];
if (lane === undefined) throw new Error('no lanes');

const HONK: Honk = {
  x: 0,
  z: 0,
  headingRad: 0,
  speedMps: 0,
  noseM: 2.2,
  isBell: false,
  nth: 0,
};
/** Neither a calm one nor anybody special. */
const ID = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((id) => !isCalmOne(id)) ?? 1;

function carAt(z: number, kind: VehicleKind = 'sedan', x = 0, headingRad = 0, id = ID): Car {
  return Object.assign(createCar(id, kind, 0, lane as NonNullable<typeof lane>), {
    x,
    z,
    headingRad,
  });
}
const nobody = (): boolean => false;

function answers(honked: ReturnType<typeof createHonked>, seconds: number): Car[] {
  const heard: Car[] = [];
  for (let t = 0; t < seconds; t += 0.05) honked.update(0.05, (car) => heard.push(car));
  return heard;
}

describe('drivers who are honked at', () => {
  it('means the next one in the lane, not somebody behind, beside or coming the other way', () => {
    const next = carAt(9);
    const others = [carAt(17), carAt(-8), carAt(8, 'sedan', 4), carAt(6, 'sedan', 0, Math.PI)];
    expect(meantBy(HONK, [...others, next])).toBe(next);
    expect(meantBy(HONK, others.slice(1))).toBeNull();
  });

  it('gets the car in front going, and out of a pause', () => {
    const car = carAt(9);
    car.pauseS = 8;
    createHonked(() => 0.9).hear(HONK, [car], nobody);
    expect(car.pauseS).toBeLessThan(0.5);
    expect(car.pressedS).toBeGreaterThan(3);
  });

  it('makes them angrier, but never angry enough to drive into anybody', () => {
    const car = carAt(9);
    const honked = createHonked(() => 0.9);
    honked.hear(HONK, [car], nobody);
    const once = car.angerS;
    expect(once).toBeGreaterThan(0);
    for (let nth = 1; nth < 60; nth += 1) honked.hear({ ...HONK, nth }, [car], nobody);
    expect(car.angerS).toBeGreaterThan(once);
    expect(car.angerS).toBeLessThanOrEqual(patienceOf(car.id) * MOST_ANGERED);
  });

  it('does not calm down somebody who was angrier than that already', () => {
    const car = carAt(9);
    car.angerS = 11;
    createHonked(() => 0.9).hear(HONK, [car], nobody);
    expect(car.angerS).toBe(11);
  });

  it('is answered by one horn at a time, a moment later', () => {
    const car = carAt(9);
    const honked = createHonked(() => 0);
    honked.hear(HONK, [car, carAt(18)], nobody);
    honked.hear({ ...HONK, nth: 1 }, [car, carAt(18)], nobody);
    expect(answers(honked, 0.3)).toEqual([]);
    expect(answers(honked, 2)).toEqual([car]);
  });

  it('leaves a Waymore polite: hazard lights, no horn, no temper', () => {
    const car = carAt(9, 'waymore');
    const honked = createHonked(() => 0);
    for (let nth = 0; nth < 8; nth += 1) honked.hear({ ...HONK, nth }, [car], nobody);
    expect(car.hazardsS).toBeGreaterThan(0);
    expect(car.angerS).toBe(0);
    expect(car.pressedS).toBe(0);
    expect(answers(honked, 5)).toEqual([]);
  });

  it('does not move on whoever has orders, or listen to a bell', () => {
    const car = carAt(9);
    car.pauseS = 8;
    const honked = createHonked(() => 0);
    honked.hear(HONK, [car], (one) => one === car);
    honked.hear({ ...HONK, isBell: true }, [car], nobody);
    expect(car.pauseS).toBe(8);
    expect(answers(honked, 5)).toEqual([]);
  });
});
