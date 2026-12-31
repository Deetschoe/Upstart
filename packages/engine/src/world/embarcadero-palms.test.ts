import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { embarcaderoPalms, MAPPED_PALMS, withPalms } from './embarcadero-palms.js';
import { decodeFurniture, SF_FURNITURE, slotOf } from './sf-furniture.js';

const baked = readFileSync(new URL('../../../../content/sf/furniture.bin', import.meta.url));
const furniture = await decodeFurniture(
  baked.buffer.slice(baked.byteOffset, baked.byteOffset + baked.byteLength),
);

describe('the palms along the Embarcadero', () => {
  it('stand where the map has them, and keep other trees away', () => {
    const { items, has } = embarcaderoPalms(() => false);
    expect(items.length).toBeGreaterThan(180);
    expect(items.every(({ kind }) => kind === SF_FURNITURE.palm)).toBe(true);
    const [first] = items;
    expect(first).toMatchObject(MAPPED_PALMS[0]!);
    expect(has(first!.x + 2, first!.z)).toBe(true);
    expect(has(first!.x + 60, first!.z + 60)).toBe(false);
  });

  it('step off a road that is too wide, and stay away where there is nothing beside it', () => {
    const [mapped] = MAPPED_PALMS;
    const [beside] = embarcaderoPalms((x) => x < mapped!.x + 1).items;
    expect(beside!.x).toBeGreaterThan(mapped!.x + 1.8);
    expect(Math.hypot(beside!.x - mapped!.x, beside!.z - mapped!.z)).toBeLessThan(3);
    expect(embarcaderoPalms(() => true).items).toEqual([]);
  });

  it('take the place of a tree that a park has there, and leave its benches', () => {
    const palms = embarcaderoPalms(() => false);
    const at = { ...MAPPED_PALMS[0]!, headingRad: 0 };
    const items = [
      { ...at, kind: SF_FURNITURE.parkTree },
      { ...at, kind: SF_FURNITURE.bench },
      { ...at, x: at.x + 90, kind: SF_FURNITURE.parkTree },
    ];
    const [park, last] = withPalms([{ items, has: () => true }], palms);
    expect(park!.items).toEqual(items.slice(1));
    expect(last).toBe(palms);
  });

  it('are in the city that is shipped, each on ground of its own', () => {
    const { first, x, z, y, cols, rows } = furniture;
    const from = first[slotOf(furniture, SF_FURNITURE.palm, 0, 0)]!;
    const to = first[slotOf(furniture, SF_FURNITURE.palm, 0, 0) + cols * rows]!;
    expect(to - from).toBeGreaterThan(130);
    for (let at = from; at < to; at += 1) {
      const isMapped = MAPPED_PALMS.some(
        (palm) => Math.hypot(palm.x - x[at]!, palm.z - z[at]!) < 5,
      );
      expect(isMapped).toBe(true);
      expect(y[at]!).toBeGreaterThan(0);
    }
  });
});
