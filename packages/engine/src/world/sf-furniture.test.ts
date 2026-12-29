import { describe, expect, it } from 'vitest';

import {
  chanceAt,
  decodeFurniture,
  encodeFurniture,
  isSfFurniture,
  joinFurniture,
  SF_FURNITURE,
  slotOf,
  type FurnitureItem,
} from './sf-furniture.js';

const ITEMS: readonly FurnitureItem[] = [
  { kind: SF_FURNITURE.lamp, x: -812.4, y: 31.27, z: 640.1, headingRad: 1.3 },
  { kind: SF_FURNITURE.streetTree, x: 5.1, y: -0.4, z: -7.7, headingRad: 0 },
  { kind: SF_FURNITURE.planter, x: 1500, y: 120, z: -2400, headingRad: Math.PI * 1.5 },
  { kind: SF_FURNITURE.lamp, x: -811, y: 31, z: 700, headingRad: Math.PI },
];

async function packed(items = ITEMS): Promise<ArrayBuffer> {
  return new Uint8Array(await encodeFurniture(items)).buffer;
}

describe('the furniture file', () => {
  it('gives back what was put in, to a hand', async () => {
    const furniture = await decodeFurniture(await packed());
    const { x, y, z, headingRad, first, cols, rows, squareM, minX, minZ } = furniture;
    expect(x).toHaveLength(ITEMS.length);
    for (const item of ITEMS) {
      const col = Math.floor((item.x - minX) / squareM);
      const row = Math.floor((item.z - minZ) / squareM);
      const slot = slotOf(furniture, item.kind, col, row);
      const found = Array.from(
        { length: first[slot + 1]! - first[slot]! },
        (_, i) => first[slot]! + i,
      ).find((i) => Math.hypot(x[i]! - item.x, z[i]! - item.z) < 0.2);
      expect(found).toBeDefined();
      expect(y[found!]).toBeCloseTo(item.y, 1);
      if (item.kind > SF_FURNITURE.cypress) {
        expect(Math.cos(headingRad[found!]! - item.headingRad)).toBeGreaterThan(0.999);
      }
    }
    expect(first.at(-1)).toBe(ITEMS.length);
    expect(first).toHaveLength(Object.keys(SF_FURNITURE).length * cols * rows + 1);
  });

  it('comes to the same bytes whatever order it is given them in', async () => {
    const backwards = await packed([...ITEMS].reverse());
    expect(new Uint8Array(backwards)).toEqual(new Uint8Array(await packed()));
  });

  it('is told apart from a page that a server sent in its place', async () => {
    expect(isSfFurniture(await packed())).toBe(true);
    expect(isSfFurniture(new TextEncoder().encode('<!doctype html><p>').buffer)).toBe(false);
    expect(isSfFurniture(new ArrayBuffer(2))).toBe(false);
  });

  it('does not take half a file for a whole one', async () => {
    const file = await packed();
    await expect(decodeFurniture(file.slice(0, file.byteLength - 12))).rejects.toThrow();
  });
});

describe('chanceAt', () => {
  it('belongs to the place, and is spread over the whole range', () => {
    expect(chanceAt(12.25, -40.5, 3)).toBe(chanceAt(12.25, -40.5, 3));
    const all = Array.from({ length: 2000 }, (_, i) => chanceAt(i * 0.25, i * -1.75, 1));
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...all)).toBeLessThan(1);
    expect(all.reduce((sum, value) => sum + value, 0) / all.length).toBeCloseTo(0.5, 1);
  });
});

describe('two furniture files as one', () => {
  it('keeps every thing of both in its own square, under its own kind', async () => {
    const more: readonly FurnitureItem[] = [
      { kind: SF_FURNITURE.cypress, x: -4210, y: 60, z: -1210, headingRad: 0 },
      { kind: SF_FURNITURE.lamp, x: 5, y: 3, z: -7, headingRad: 2 },
      { kind: SF_FURNITURE.bin, x: 1700, y: 8, z: 3300, headingRad: 1 },
    ];
    const joined = joinFurniture(
      await decodeFurniture(await packed()),
      await decodeFurniture(await packed([...more])),
    );
    const { x, y, z, headingRad, first, squareM, minX, minZ } = joined;
    expect(x).toHaveLength(ITEMS.length + more.length);
    expect(first.at(-1)).toBe(x.length);
    for (const item of [...ITEMS, ...more]) {
      const col = Math.floor((item.x - minX) / squareM);
      const row = Math.floor((item.z - minZ) / squareM);
      const slot = slotOf(joined, item.kind, col, row);
      let found = -1;
      for (let i = first[slot]!; i < first[slot + 1]!; i += 1) {
        if (Math.hypot(x[i]! - item.x, z[i]! - item.z) < 0.2) found = i;
      }
      expect(found).toBeGreaterThanOrEqual(0);
      expect(y[found]).toBeCloseTo(item.y, 1);
      if (item.kind > SF_FURNITURE.cypress) {
        expect(Math.cos(headingRad[found]! - item.headingRad)).toBeGreaterThan(0.999);
      }
    }
  });
});
