import { describe, expect, it } from 'vitest';

import { createDriverShapes, personIn, SEATS } from './driver-shapes.js';
import { VEHICLES, type VehicleKind } from './vehicles.js';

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
});
