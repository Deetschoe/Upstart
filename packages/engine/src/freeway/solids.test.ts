import { describe, expect, it } from 'vitest';

import type { Blocker } from '../world/blockers.js';
import { PARAPET, ROADS, askDeck, edgeOf, EDGE, floorAt, placeOn, roadOf } from './plan.js';
import { freewaySolids } from './solids.js';

const near = (x: number, z: number, radiusM: number, y: number): Blocker[] => {
  const out: Blocker[] = [];
  freewaySolids(x, z, radiusM, y, out);
  return out;
};
/** Whether a place is inside the walls of one, which close and run one way round. */
function isIn({ minX, maxX, minZ, maxZ, outline }: Blocker, x: number, z: number): boolean {
  if (outline === undefined) return x > minX && x < maxX && z > minZ && z < maxZ;
  for (let i = 0; i + 3 < outline.length; i += 4) {
    const [ax = 0, az = 0, bx = 0, bz = 0] = outline.subarray(i, i + 4);
    if ((x - ax) * (bz - az) - (z - az) * (bx - ax) > 0) return false;
  }
  return true;
}

describe('what is solid about the freeways', () => {
  it('has nothing in it that stands in a lane', () => {
    const found: string[] = [];
    for (const road of ROADS) {
      for (let s = 3; s < road.longM - 3; s += 5) {
        const { x, y, z, lanes } = placeOn(road, s);
        // A road with an even number of lanes has a line in the middle, and nobody on it.
        if (lanes % 2 === 0) continue;
        for (const box of near(x, z, 1, y)) {
          if (box.maxY > y + 0.3 && isIn(box, x, z)) {
            found.push(`${road.name} at ${s} m`);
          }
        }
      }
    }
    expect(found).toEqual([]);
  });

  it('keeps a car on the deck on both sides', () => {
    const road = roadOf('N280');
    if (road === null) throw new Error('no freeway');
    let walls = 0;
    road.stations.forEach((a, i) => {
      const b = road.stations[i + 1];
      if (b === undefined || a.left + a.right < 6) return;
      for (const side of [-1, 1]) {
        if (edgeOf(a, b, side) !== EDGE.wall) continue;
        const u = side * ((side < 0 ? a.left : a.right) + 0.1);
        const [x, z] = [a.x - a.hz * u, a.z + a.hx * u];
        if (floorAt(x - a.hz * side, z + a.hx * side, a.y, askDeck()) !== null) continue;
        walls += 1;
        const tall = near(x, z, 1.5, a.y).filter(({ maxY }) => maxY >= a.y + PARAPET.highM - 0.1);
        expect(tall.length, `at ${a.s.toFixed(0)} m, side ${side}`).toBeGreaterThan(0);
      }
    });
    expect(walls).toBeGreaterThan(100);
  });

  it('is only the columns for somebody underneath, and the parapets for somebody on top', () => {
    const road = roadOf('E80');
    const bent = road?.bents.find(({ s, columns }) => s > 1400 && columns.length > 1);
    if (road == null || bent === undefined) throw new Error('no skyway');
    const at = placeOn(road, bent.s);
    const below = near(at.x, at.z, 14, at.ground);
    const above = near(at.x, at.z, 14, at.y);
    expect(below.length).toBeGreaterThanOrEqual(bent.columns.length);
    expect(below.every(({ maxY }) => maxY < at.y)).toBe(true);
    expect(above.some(({ maxY }) => maxY > at.y)).toBe(true);
  });
});
