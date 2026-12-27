import { describe, expect, it } from 'vitest';
import type { GroundSurface } from '../gameplay/trash-site.js';
import type { Blocker } from './blockers.js';
import { streetSpot } from './spawn.js';

/** Ten metres deep, with a paved yard behind it and pavement, then road, in front. */
const HOUSE: Blocker = Object.freeze({ minX: 0, maxX: 10, minZ: -20, maxZ: 20, maxY: 12 });
const surfaceAt = (x: number): GroundSurface => (x > 13 ? 'road' : 'pavement');

describe('streetSpot', () => {
  it('leaves somebody on the street where they are', () => {
    expect(streetSpot({ x: 15, z: 3 }, [HOUSE], surfaceAt)).toEqual({ x: 15, z: 3 });
  });

  it('fetches somebody out of a walled yard', () => {
    expect(streetSpot({ x: -3, z: 0 }, [HOUSE], surfaceAt).x).toBeGreaterThan(10.5);
  });

  it('brings somebody out on the street even when the yard is nearer', () => {
    const out = streetSpot({ x: 2, z: 0 }, [HOUSE], surfaceAt);
    expect(out.x).toBeGreaterThan(10.5);
    expect(out.x).toBeLessThan(13);
  });

  it('does not put them into the house across the way', () => {
    const across: Blocker = { minX: 10, maxX: 30, minZ: -20, maxZ: 5, maxY: 12 };
    const out = streetSpot({ x: 8, z: 0 }, [HOUSE, across], surfaceAt);
    expect(out.x).toBeGreaterThan(10);
    expect(out.z).toBeGreaterThan(5.5);
  });

  it('gives the spot back when there is no street to find', () => {
    const spot = { x: 2, z: 0 };
    expect(streetSpot(spot, [HOUSE], () => 'unknown')).toBe(spot);
  });
});
