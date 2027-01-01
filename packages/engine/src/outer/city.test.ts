import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

import { LOD, Mesh, PerspectiveCamera, type BufferGeometry } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { createOuterCity, openOuterCity, type OuterIndex } from './city.js';
import { boxOf } from './ground.js';
import type { CoarseGround, HeightTiles } from './height-tiles.js';
import { MAP_BYTES } from './map-land.js';

const SQUARES = ['0_-7', '1_-7', '3_-7'];

const index: OuterIndex = {
  squares: Object.fromEntries(SQUARES.map((name) => [name, [1, 1]])),
  far: { '0_-3': [1, ...SQUARES] },
  coarse: { x0: 0, z0: 0, stepX: 1, stepZ: 1, cols: 2 },
};

/** @param maps How many bytes each answer to the question for the map has, or null for none. */
function bench(maps: (number | null)[] = []): {
  city: ReturnType<typeof createOuterCity>;
  asked: string[];
} {
  const asked: string[] = [];
  const coarse: CoarseGround = { ...index.coarse, heights: new Int16Array(4) };
  const tiles = { use: () => false, put: () => undefined } as unknown as HeightTiles;
  const city = createOuterCity(index, tiles, coarse, [], (name) => {
    asked.push(name);
    if (name !== 'map.bin') return new Promise(() => undefined);
    const long = maps.length > 0 ? maps.shift()! : MAP_BYTES;
    if (long === null) return Promise.reject(new Error('no network'));
    return Promise.resolve(new Response(gzipSync(new Uint8Array(long))));
  });
  return { city, asked };
}

const { minX, maxX, maxZ } = boxOf({ col: 0, row: -7 });
const [x, z] = [(minX + maxX) / 2, maxZ + 40];

/** Out of reach of every square, so that nothing else is on its way. */
const FAR = 90_000;

describe('the city round the model', () => {
  it('keeps the simple copies whole for its blocks, whoever looks at them first', async () => {
    const names = ['-9_-6', '-8_-6', '-7_-6'];
    const city = createOuterCity(
      {
        squares: Object.fromEntries(names.map((name) => [name, [1, 1]])),
        far: { '-3_-2': [1, ...names] },
        coarse: index.coarse,
      },
      { use: () => true, put: () => undefined } as unknown as HeightTiles,
      { ...index.coarse, heights: new Int16Array(4) },
      [],
      (name) =>
        name.startsWith('far')
          ? Promise.resolve(
              new Response(
                readFileSync(new URL(`../../../../content/sf/outer/${name}`, import.meta.url)),
              ),
            )
          : new Promise(() => undefined),
    );
    const camera = new PerspectiveCamera(60, 1, 1, 9000);
    camera.position.set(-3500, 200, -1500);
    camera.updateMatrixWorld();
    const whole = new Map<Mesh, BufferGeometry>();
    const skyline = city.root.children[1]!;
    await vi.waitFor(() => {
      city.step(-3500, -1500);
      city.root.traverse((node) => {
        if (!(node instanceof LOD) || node.parent === skyline) return;
        for (const { object } of node.levels) {
          if (object instanceof Mesh && !whole.has(object)) {
            whole.set(object, object.geometry as BufferGeometry);
          }
        }
        node.update(camera);
      });
      expect(skyline.children).toHaveLength(1);
    }, 20_000);
    expect(whole.size).toBe(6);
    for (const [mesh, geometry] of whole) expect(mesh.geometry).toBe(geometry);
    city.dispose();
  }, 30_000);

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

  it.each([
    ['is of the release before, narrower and shorter', 3_471_534],
    ['did not come', null],
  ])('has no map while the file %s, and asks again soon', async (_, long) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const { city, asked } = bench([long]);
    const times = (): number => asked.filter((name) => name === 'map.bin').length;
    city.step(FAR, FAR);
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalled();
    });
    expect(city.isMapHere).toBe(false);
    expect(city.map).toBe(null);
    clock.mockReturnValue(2000);
    city.step(FAR, FAR);
    expect(times()).toBe(1);
    clock.mockReturnValue(4100);
    city.step(FAR, FAR);
    expect(times()).toBe(2);
    await vi.waitFor(() => {
      expect(city.isMapHere).toBe(true);
    });
    city.dispose();
    vi.restoreAllMocks();
  });

  it('never takes a copy that the browser kept without asking whether it is still the one', async () => {
    const ask = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: 404 })));
    vi.stubGlobal('fetch', ask);
    await openOuterCity({} as Parameters<typeof openOuterCity>[0], []);
    expect(ask).toHaveBeenCalledTimes(2);
    for (const [, init] of ask.mock.calls) expect(init?.cache).toBe('no-cache');
    vi.unstubAllGlobals();
  });
});
