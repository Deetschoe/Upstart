import { gzipSync } from 'node:zlib';

import { describe, expect, it, vi } from 'vitest';

import { createOuterCity, type OuterIndex } from './city.js';
import { boxOf } from './ground.js';
import type { CoarseGround, HeightTiles } from './height-tiles.js';
import { MAP_COLS, MAP_ROWS } from './map-land.js';

const SQUARES = ['0_-7', '1_-7', '3_-7'];

const index: OuterIndex = {
  squares: Object.fromEntries(SQUARES.map((name) => [name, [1, 1]])),
  far: { '0_-3': [1, ...SQUARES] },
  coarse: { x0: 0, z0: 0, stepX: 1, stepZ: 1, cols: 2 },
};

function bench(): { city: ReturnType<typeof createOuterCity>; asked: string[] } {
  const asked: string[] = [];
  const coarse: CoarseGround = { ...index.coarse, heights: new Int16Array(4) };
  const tiles = { use: () => false, put: () => undefined } as unknown as HeightTiles;
  const city = createOuterCity(index, tiles, coarse, [], (name) => {
    asked.push(name);
    if (name !== 'map.bin') return new Promise(() => undefined);
    const cells = new Uint8Array(Math.ceil((MAP_COLS * MAP_ROWS) / 4));
    return Promise.resolve(new Response(gzipSync(cells)));
  });
  return { city, asked };
}

const { minX, maxX, maxZ } = boxOf({ col: 0, row: -7 });
const [x, z] = [(minX + maxX) / 2, maxZ + 40];

describe('the city round the model', () => {
  it('fetches only what is beside the player while they wait for the world to open', () => {
    const { city, asked } = bench();
    city.step(x, z, true);
    expect(asked).toContain('0_-7.ground');
    expect(asked).toContain('0_-7.bin');
    expect(asked).not.toContain('3_-7.bin');
    expect(asked.some((name) => name === 'map.bin' || name.startsWith('far'))).toBe(false);
    city.dispose();
  });

  it('has a map as soon as there has been time for one', async () => {
    const { city, asked } = bench();
    expect(city.isMapHere).toBe(false);
    city.step(x, z);
    expect(asked).toContain('map.bin');
    await vi.waitFor(() => {
      expect(city.isMapHere).toBe(true);
    });
    expect(city.map?.surfaceAt(x, z)).toBe('sea');
    city.dispose();
  });
});
