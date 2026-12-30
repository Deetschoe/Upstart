import { describe, expect, it } from 'vitest';

import { resolveCarCollision } from '../vehicle/collision.js';
import type { Blocker } from '../world/blockers.js';
import { COLUMNS, SOLID_UNDER_M } from './deck.js';
import { layCutting } from './ground.js';
import {
  FOOT_S,
  RAIL,
  ROAD,
  SPAN,
  WAY,
  WAY_HALF_M,
  WAY_LONG_M,
  floorAt,
  locate,
  onWay,
  placeAt,
} from './plan.js';
import { blockerOf, crossingSolids, solidsNear } from './solids.js';

/** Something like the hill: high in the east, lower in the west. */
const hill = (x: number): number => 31.4 + Math.max(0, Math.min(10.5, (x - 1150) / 6));
const cutting = layCutting(hill);
const below = (x: number, z: number): number => cutting.heightAt(x, z) ?? hill(x);
const solids = crossingSolids(cutting, below);

function isIn({ minX, maxX, minZ, maxZ, outline }: Blocker, x: number, z: number): boolean {
  if (x < minX || x > maxX || z < minZ || z > maxZ) return false;
  if (outline === undefined) return true;
  for (let i = 0; i < outline.length; i += 4) {
    const [ax = 0, az = 0, bx = 0, bz = 0] = outline.subarray(i, i + 4);
    // Outside of a side is `(dz, -dx)`.
    if ((x - ax) * (bz - az) - (z - az) * (bx - ax) > 1e-9) return false;
  }
  return true;
}
const hits = (x: number, z: number, y: number): boolean => {
  const out: Blocker[] = [];
  solidsNear(solids, x, z, 0.5, y, out);
  return out.some((one) => one.maxY > y + 0.3 && isIn(one, x, z));
};

describe('what one runs into at the bridge', () => {
  it('has an inside, whichever way round its corners came', () => {
    const square = [[0, 0], [2, 0], [2, 2], [0, 2]] as const; // prettier-ignore
    for (const corners of [square, [...square].reverse()]) {
      const one = blockerOf(corners, 1);
      expect(isIn(one, 1, 1)).toBe(true);
      expect(isIn(one, 2.2, 1)).toBe(false);
    }
  });

  it('has a railing on both sides without a gap, and nothing between them', () => {
    for (let s = RAIL.from + 0.05; s < RAIL.to; s += 0.25) {
      for (const way of [-1, 1]) {
        const at = onWay(s, way * (WAY_HALF_M + 0.25));
        expect(hits(at.x, at.z, at.y), `${s.toFixed(2)} ${String(way)}`).toBe(true);
      }
    }
    for (let s = FOOT_S + 0.5; s < WAY_LONG_M; s += 0.25) {
      for (const off of [-1.05, 0, 1.05]) {
        const at = onWay(s, off);
        expect(hits(at.x, at.z, at.y), `${s.toFixed(2)} ${String(off)}`).toBe(false);
      }
    }
  });

  it('leaves the way free for a car, which knows no heights', () => {
    const size = { halfWidthM: 0.9, halfLengthM: 2.1 };
    for (let s = SPAN.from + 3; s < SPAN.to - 3; s += 0.25) {
      const [at, to] = [onWay(s), onWay(s + 0.5)];
      const near: Blocker[] = [];
      solidsNear(solids, at.x, at.z, 40, at.y, near);
      const headingRad = Math.atan2(to.x - at.x, to.z - at.z);
      const pose = { x: at.x, z: at.z, headingRad, speedMps: 5 };
      expect(resolveCarCollision(pose, size, near).speedMps, s.toFixed(2)).toBeGreaterThan(4.9);
    }
    for (const s of COLUMNS) {
      const { x, y, z } = onWay(s);
      const near: Blocker[] = [];
      solidsNear(solids, x, z, 0.1, y, near);
      expect(near, s.toFixed(1)).toHaveLength(0);
      solidsNear(solids, x, z, 0.1, below(x, z), near);
      expect(near.length, s.toFixed(1)).toBeGreaterThan(0);
    }
  });

  it('lets whoever is on the road pass below', () => {
    for (let u = ROAD.west + 0.8; u < ROAD.east; u += 0.5) {
      if (Math.abs(u) < 0.9) continue;
      for (let s = 53; s < 60; s += 0.4) {
        const [x, z] = placeAt(s, u);
        expect(hits(x, z, below(x, z)), `${s.toFixed(1)} ${u.toFixed(1)}`).toBe(false);
      }
    }
    const [x, z] = placeAt(57, 0);
    expect(hits(x, z, below(x, z))).toBe(true);
  });
});

describe('the floor of the bridge', () => {
  const floor = { y: 0, s: 0, off: 0 };

  it('carries whoever walks over it from one end to the other, without a step', () => {
    let y = WAY[FOOT_S]?.y ?? 0;
    for (let s = FOOT_S; s < WAY_LONG_M; s += 0.1) {
      const at = onWay(s, Math.sin(s * 0.7) * 1.3);
      const on = floorAt(at.x, at.z, y, floor);
      expect(on, s.toFixed(1)).not.toBeNull();
      expect(Math.abs((on?.y ?? 0) - y), s.toFixed(1)).toBeLessThan(0.12);
      y = on?.y ?? 0;
    }
    expect(y).toBeGreaterThan(41.5);
  });

  it('is nowhere below the ground, and is out of reach from the road', () => {
    for (let s = SPAN.from; s < SPAN.to; s += 1) {
      const at = onWay(s);
      const road = locate(at.x, at.z, { s: 0, u: 0 });
      if (road === null || road.u < ROAD.west || road.u > ROAD.east) continue;
      const roadY = below(at.x, at.z);
      expect(at.y - roadY).toBeGreaterThan(5);
      expect(floorAt(at.x, at.z, roadY, floor)).toBeNull();
    }
    expect(SOLID_UNDER_M).toBeGreaterThan(1.75);
  });
});
