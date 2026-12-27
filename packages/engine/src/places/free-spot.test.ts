import { describe, expect, it } from 'vitest';

import type { WorldFrame } from '../runtime/world-layer.js';
import { freeSpot } from './free-spot.js';

/** Faces +z, so the pavement is at positive z. */
const DOOR = { x: 0, z: 0, headingRad: 0 };
const HOST = { streetAt: () => 0 };
const nothing = (): void => undefined;
const car = (x: number, z: number): WorldFrame['car'] =>
  ({ x, z, y: 0, headingRad: Math.PI / 2 }) as unknown as WorldFrame['car'];

describe('coming out of a door', () => {
  it('leads to where the player walked, when nothing is there', () => {
    const spot = freeSpot(DOOR, 0.4, null, HOST, nothing);
    expect(Math.abs(spot.x)).toBeCloseTo(0.4);
    expect(spot.z).toBeCloseTo(1.35);
  });

  it('is beside a car that was left across it', () => {
    const { x } = freeSpot(DOOR, 0, car(0, 1.6), HOST, nothing);
    expect(Math.abs(x)).toBeGreaterThan(2.7);
  });

  it('does not lead off a wall, and still leads out when everything is taken', () => {
    const cliff = { streetAt: (x: number) => (Math.abs(x) > 0.5 ? -4 : 0) };
    const spot = freeSpot(DOOR, 0, car(0, 1.6), cliff, nothing);
    expect([spot.x, spot.z]).toEqual([0, 1.35]);
  });
});
