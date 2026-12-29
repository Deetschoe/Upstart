import { describe, expect, it } from 'vitest';

import { BAY_M, BIKE_LANE_U, CLEAR_M, DIVISION, DRIVE, EDGE_M } from '../render/bikeway.js';
import { VEHICLES } from '../traffic/vehicles.js';

import { besideStreet } from './arrival.js';
import { bays, baysBeside } from './bays.js';
import { onParklet, parklets } from './parklets.js';
import { createPlace } from './place.js';
import { ALLEY, CROSSINGS, toPlan, toWorld, VALENCIA } from './plan.js';
import { districtRoads, LANE_M } from './roads.js';

const { bikeM, bufferM, parkM, kerbM } = DIVISION;

describe('how Valencia Street is divided', () => {
  it('goes from the traffic over the bicycles and the buffer to the parked cars', () => {
    expect(kerbM).toBe(VALENCIA.half);
    expect(bikeM).toBeLessThan(bufferM);
    expect(bufferM).toBeLessThan(parkM);
    expect(parkM).toBeLessThan(kerbM);
  });

  it('keeps every vehicle that drives there off the bicycles', () => {
    for (const { widthM } of Object.values(VEHICLES)) {
      expect(LANE_M / 2 + widthM / 2).toBeLessThan(bikeM);
    }
  });

  it('has the riders between the two white lines, handlebars and all', () => {
    const HANDLEBAR_M = 0.35;
    expect(BIKE_LANE_U - HANDLEBAR_M).toBeGreaterThan(bikeM + EDGE_M);
    expect(BIKE_LANE_U + HANDLEBAR_M).toBeLessThan(bufferM - EDGE_M);
  });

  it('has room in a space for a car and its doors', () => {
    for (const kind of ['sedan', 'hatch', 'pickup'] as const) {
      expect(kerbM - parkM - VEHICLES[kind].widthM).toBeGreaterThan(0.4);
      expect(BAY_M - VEHICLES[kind].lengthM).toBeGreaterThan(1.2);
    }
  });
});

describe('the parking spaces', () => {
  it('are many, on both sides, on the road, and clear of crossings and parklets', () => {
    const place = createPlace(false);
    for (const side of [1, -1]) {
      expect(bays().filter((bay) => bay.side === side).length).toBeGreaterThan(40);
    }
    for (const { u, v, x, z } of bays()) {
      for (const [du, dv] of [
        [-1, -2.5],
        [1, -2.5],
        [-1, 2.5],
        [1, 2.5],
      ] as const) {
        expect(onParklet(u + du, v + dv)).toBe(false);
        expect(place.kind(...toWorld(u + du, v + dv))).toBe('road');
      }
      expect(toPlan(x, z)[0]).toBeCloseTo(u);
      for (const { ns, ew } of CROSSINGS) {
        if (ns !== VALENCIA) continue;
        expect(Math.abs(ew.at - v) - ew.half - BAY_M / 2).toBeGreaterThanOrEqual(CLEAR_M);
      }
    }
    expect(parklets().length).toBeGreaterThan(8);
  });

  it('leave the way out of the alley open', () => {
    expect([DRIVE.v, DRIVE.half]).toEqual([ALLEY.v, ALLEY.half]);
    for (const { v, side } of bays()) {
      if (side > 0) expect(Math.abs(v - ALLEY.v)).toBeGreaterThan(ALLEY.half + BAY_M / 2 - 0.01);
    }
  });

  it('are where the car of somebody on that pavement is put', () => {
    const place = createPlace(false);
    let inside = 0;
    for (let v = 260; v < 900; v += 20) {
      const [x, z] = toWorld(9.4, v);
      const { car } = besideStreet({ x, z, headingRad: 0 }, districtRoads(), [], (px, pz) =>
        place.kind(px, pz) === 'road' && !onParklet(...toPlan(px, pz), 2.6) ? 'road' : 'pavement',
      );
      if (car === null || !bays().some((bay) => bay.x === car.x && bay.z === car.z)) continue;
      // With the traffic on that side, which goes north.
      expect(Math.cos(car.headingRad)).toBeLessThan(0);
      inside += 1;
    }
    expect(inside).toBeGreaterThan(20);
    expect(baysBeside(...toWorld(60, 660), 9)).toHaveLength(0);
  });
});
