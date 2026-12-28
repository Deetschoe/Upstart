import { Color } from 'three';
import { describe, expect, it } from 'vitest';

import { paintOf } from './fleet-view.js';
import { driverLook, OFFICERS_AT_WHEEL, PEOPLE, personIn, RIDERS } from './driver-looks.js';
import { createDriverShapes, SEATS } from './driver-shapes.js';
import { VEHICLES, type VehicleKind } from './vehicles.js';
import { OFFICERS } from '../wanted/uniform.js';

describe('the people in the cars', () => {
  const shapes = createDriverShapes();

  it('seats somebody in everything but a Waymore', () => {
    for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
      expect(SEATS[kind] === null).toBe(kind === 'waymore');
    }
  });

  it('puts different people into cars that look alike', () => {
    const met = new Set(
      Array.from({ length: 60 }, (_, id) => personIn({ id, look: 0 }, shapes.calm.length)),
    );
    expect(met.size).toBeGreaterThan(8);
  });

  it('has an angry face for each of them, and none of them costs much', () => {
    expect(shapes.angry).toHaveLength(shapes.calm.length);
    for (const all of [shapes.calm, shapes.angry, shapes.riders]) {
      for (const { triangles } of all) expect(triangles).toBeLessThan(700);
    }
  });

  it('puts police in police cars, in what they get out in', () => {
    expect(shapes.police).toHaveLength(OFFICERS_AT_WHEEL.length);
    for (const { triangles } of shapes.police) expect(triangles).toBeLessThan(700);
    for (const { shirt, hat } of OFFICERS_AT_WHEEL) {
      expect(shirt).toBe(new Color(OFFICERS[0]?.topColour).getHex());
      expect(hat).toBe(new Color(OFFICERS[0]?.hatColour).getHex());
    }
  });

  /** One vehicle for every person on the list, whichever numbers the traffic gave them. */
  const carsOf = (kind: VehicleKind, count: number) =>
    Array.from({ length: count }, (_, index) => {
      const ids = Array.from({ length: 400 }, (_all, id) => ({ id, look: id % 5, kind }));
      const car = ids.find((one) => personIn(one, count) === index);
      if (car === undefined) throw new Error(`nobody drives with ${String(index)}`);
      return car;
    });

  it.each(PEOPLE.map((person, index) => ({ person, index })))(
    'puts driver $index out on the road as the person who sat there',
    ({ person, index }) => {
      for (const kind of ['sedan', 'van', 'truck', 'bus'] as const) {
        const car = carsOf(kind, PEOPLE.length)[index];
        if (car === undefined) throw new Error('no car');
        const look = driverLook(car);
        expect(look.skin).toBe(person.skin);
        expect(look.hairColour).toBe(person.hairColour);
        expect(new Color(look.topColour).getHex()).toBe(person.shirt);
        expect(look.facialHair !== 'none').toBe(person.hasBeard === true);
        expect(look.hair === 'none').toBe(person.hair === 'bald');
        expect(look.hat).toBe(person.hair === 'cap' ? 'cap' : 'none');
        if (person.hat !== undefined) expect(new Color(look.hatColour).getHex()).toBe(person.hat);
        expect(look.eyewear).toBe(
          person.glasses === undefined ? 'none' : person.glasses === 'dark' ? 'shades' : 'square',
        );
        // The same person while they lean on the horn: only the face changes, not the driver.
        expect(driverLook({ ...car, isAngry: true } as typeof car)).toBe(look);
      }
    },
  );

  it.each(RIDERS.map((person, index) => ({ person, index })))(
    'keeps the helmet and the jacket on cyclist $index',
    ({ person, index }) => {
      const car = carsOf('cyclist', RIDERS.length)[index];
      if (car === undefined) throw new Error('no bicycle');
      const look = driverLook(car);
      expect(look.skin).toBe(person.skin);
      expect(look.hairColour).toBe(person.hairColour);
      expect(look.hair).toBe(person.hair);
      expect(look.hat).toBe('helmet');
      expect(new Color(look.hatColour).getHex()).toBe(person.hat);
      expect(new Color(look.topColour).getHex()).toBe(paintOf('cyclist', car.look).getHex());
      expect(look.facialHair !== 'none').toBe(person.hasBeard === true);
      expect(look.eyewear !== 'none').toBe(person.glasses !== undefined);
    },
  );

  it('makes no two of them the same on their feet', () => {
    const looks = [
      ...carsOf('sedan', PEOPLE.length).map(driverLook),
      ...carsOf('cyclist', RIDERS.length).map(driverLook),
    ];
    expect(new Set(looks.map((look) => JSON.stringify(look))).size).toBe(looks.length);
  });
});
