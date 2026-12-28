import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { isInRing } from '../ui/map-view.js';
import { decodeSfGround } from './sf-ground.js';
import { SF_STEP_M } from './sf-heightfield.js';
import { SF_LANDMARKS } from './sf-landmarks.js';
import { readLandUse } from './sf-land-use.js';
import { withSfSea } from './sf-sea.js';
import { LANDMARKS, PARKS, type Park } from './sf-sights.js';

const content = (path: string): URL => new URL(`../../../../content/${path}`, import.meta.url);
const GROUND = content('sf/ground.bin');
/** Where the model of the city is put, which its map is drawn to the scale of. */
const { transform } = JSON.parse(
  readFileSync(content('georef/san_francisco_california_usa.json'), 'utf8'),
) as {
  readonly transform: {
    readonly horizontalScale: number;
    readonly offsetX: number;
    readonly offsetZ: number;
  };
};
/** What the city was built from. North is up in it. */
const shapes = readLandUse(
  readFileSync(content('osm/san-francisco-land.txt'), 'utf8'),
  transform.horizontalScale,
).map(({ rings }) =>
  rings.map((ring) => ring.flatMap(({ x, y }) => [x + transform.offsetX, transform.offsetZ - y])),
);

/** Points spread over a park, inside its outline. */
function spread({ outlines }: Park): readonly (readonly [number, number])[] {
  return outlines.flatMap((ring) => {
    const xs = ring.filter((_, n) => n % 2 === 0);
    const zs = ring.filter((_, n) => n % 2 === 1);
    const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
    const [minZ, maxZ] = [Math.min(...zs), Math.max(...zs)];
    const found: [number, number][] = [];
    for (let col = 0.5; col < 12; col += 1) {
      for (let row = 0.5; row < 12; row += 1) {
        const at: [number, number] = [
          minX + ((maxX - minX) * col) / 12,
          minZ + ((maxZ - minZ) * row) / 12,
        ];
        if (isInRing(ring, ...at)) found.push(at);
      }
    }
    return found;
  });
}

describe('the parks of the map', () => {
  it.each(PARKS.map((park) => [park.name, park] as const))(
    '%s is where OpenStreetMap has a park',
    (_, park) => {
      const at = spread(park);
      const green = at.filter(([x, z]) =>
        shapes.some((rings) => rings.filter((ring) => isInRing(ring, x, z)).length % 2 === 1),
      );
      expect(at.length).toBeGreaterThan(20);
      expect(green.length / at.length).toBeGreaterThan(0.85);
    },
  );

  it('are stood in, and pinned in, and each of them is there once', () => {
    for (const { name, outlines, stand, x, z } of PARKS) {
      expect(
        outlines.some((ring) => isInRing(ring, stand.x, stand.z)),
        name,
      ).toBe(true);
      expect(
        outlines.some((ring) => isInRing(ring, x, z)),
        name,
      ).toBe(true);
    }
    const ids = [...PARKS, ...LANDMARKS].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('the landmarks of the map', () => {
  it('stand where they are built, and are looked at', () => {
    for (const { name, x, z, stand } of LANDMARKS) {
      const built = SF_LANDMARKS.find((one) => one.name === name);
      expect(built, name).toBeDefined();
      expect(Math.hypot((built?.x ?? 0) - x, (built?.z ?? 0) - z), name).toBeLessThan(2);
      const off = Math.atan2(x - stand.x, z - stand.z) - stand.headingRad;
      expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))), name).toBeLessThan(0.3);
    }
  });
});

describe.skipIf(!existsSync(GROUND))('where sights are seen from', () => {
  it('is dry, level enough to walk on, and not in the road', async () => {
    const file = readFileSync(GROUND);
    const { heightfield, isRoad } = await decodeSfGround(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    );
    const land = withSfSea(heightfield, isRoad);
    for (const { name, stand } of [...PARKS, ...LANDMARKS]) {
      expect(isRoad(stand.x, stand.z), name).toBe(false);
      expect(land.isSea?.(stand.x, stand.z), name).toBe(false);
      const y = land.heightAt(stand.x, stand.z);
      for (let turn = 0; turn < 8; turn += 1) {
        const [dx, dz] = [Math.sin((turn * Math.PI) / 4), Math.cos((turn * Math.PI) / 4)];
        const rise = Math.abs(land.heightAt(stand.x + dx * 1.5, stand.z + dz * 1.5) - y);
        expect(rise, name).toBeLessThan(SF_STEP_M);
      }
    }
  });
});
