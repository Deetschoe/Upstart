import { describe, expect, it } from 'vitest';

import { plantCivicCenter } from '../civic/plaza-plan.js';
import { onFreeway, placeAt } from '../crossing/plan.js';
import { ALL_PARKS, isInAPark } from '../outer/parks.js';
import { planKerbside } from './kerbside.js';
import {
  decodeFurniture,
  encodeFurniture,
  SF_FURNITURE,
  type FurnitureItem,
} from './sf-furniture.js';

async function street(): Promise<Awaited<ReturnType<typeof decodeFurniture>>> {
  const items: FurnitureItem[] = [];
  for (let i = 0; i < 40; i += 1) {
    const x = i * 30;
    items.push({ kind: SF_FURNITURE.lamp, x, y: 0, z: 0, headingRad: 0 });
    items.push({ kind: SF_FURNITURE.bin, x: x + 15, y: 0, z: 0, headingRad: 0 });
    items.push({ kind: SF_FURNITURE.streetTree, x: x + 9, y: 0, z: 0, headingRad: 0 });
  }
  return decodeFurniture(new Uint8Array(await encodeFurniture(items)).buffer);
}

describe('what stands along the kerb', () => {
  it('has hydrants, meters and newspaper boxes, in line with the lamps and facing as they do', async () => {
    const { items } = planKerbside(await street());
    for (const kind of ['hydrant', 'meter', 'newsbox']) {
      expect(items.filter((item) => item.kind === kind).length).toBeGreaterThan(5);
    }
    for (const item of items) {
      expect(item.z).toBeCloseTo(0, 1);
      expect(item.headingRad).toBeCloseTo(0, 2);
    }
  });

  it('puts nothing inside a tree, a lamp, a bin or another of its own', async () => {
    const furniture = await street();
    const { items } = planKerbside(furniture);
    items.forEach((item, i) => {
      for (let j = 0; j < furniture.x.length; j += 1) {
        const apart = Math.hypot(furniture.x[j]! - item.x, furniture.z[j]! - item.z);
        expect(apart).toBeGreaterThan(0.74);
      }
      for (const other of items.slice(i + 1)) {
        expect(Math.hypot(other.x - item.x, other.z - item.z)).toBeGreaterThan(0.55);
      }
    });
  });

  it('has no parking meters on the plaza in front of City Hall', async () => {
    const planted = plantCivicCenter().map((item) => ({ ...item, y: 0 }));
    const furniture = await decodeFurniture(new Uint8Array(await encodeFurniture(planted)).buffer);
    expect(planted.some(({ kind }) => kind === SF_FURNITURE.bin)).toBe(true);
    expect(planKerbside(furniture).items).toEqual([]);
  });

  it('has no meters or newspaper boxes along the paths of a park', async () => {
    const bins = ALL_PARKS.flatMap(({ x, z }): FurnitureItem[] =>
      [0, 6, 12].map((east) => ({ kind: SF_FURNITURE.bin, x: x + east, y: 0, z, headingRad: 0 })),
    );
    const furniture = await decodeFurniture(new Uint8Array(await encodeFurniture(bins)).buffer);
    for (const { x, z } of planKerbside(furniture).items) expect(isInAPark(x, z)).toBe(false);
  });

  it('has nothing on the freeway', async () => {
    const lamps = Array.from({ length: 40 }, (_, i): FurnitureItem => {
      const [x, z] = placeAt(30 + i * 1.5, (i % 4) * 8 - 12);
      return { kind: SF_FURNITURE.lamp, x, y: 0, z, headingRad: i };
    });
    const furniture = await decodeFurniture(new Uint8Array(await encodeFurniture(lamps)).buffer);
    expect(lamps.every(({ x, z }) => onFreeway(x, z))).toBe(true);
    expect(planKerbside(furniture).items).toEqual([]);
  });

  it('is the same every time, and finds what is near a point', async () => {
    const furniture = await street();
    const plan = planKerbside(furniture);
    expect(planKerbside(furniture).items).toEqual(plan.items);
    const found = new Set<number>();
    plan.near(300, 0, 60, (index) => found.add(index));
    plan.items.forEach((item, index) => {
      if (Math.hypot(item.x - 300, item.z) < 60) expect(found.has(index)).toBe(true);
    });
    expect(found.size).toBeLessThan(plan.items.length);
  });
});
