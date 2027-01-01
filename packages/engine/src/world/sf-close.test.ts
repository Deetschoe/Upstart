import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { Group, Mesh, PerspectiveCamera } from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { START, phoneCity } from '../../../../scripts/sf-phone-city.mjs';
import { createRoadSurface } from '../vehicle/road-surface.js';
import { openCloseSquares, type CloseSquares } from './sf-close.js';
import { CitySquare } from './sf-facing.js';
import { cityMaterials, inSquares, restyle, unpackCity } from './sf-squares.js';

vi.mock(import('../render/device-profile.js'), async (original) => {
  const real = await original();
  const phone = { ...real.deviceProfile(), farCopyM: 540, downloads: 4 };
  return { ...real, deviceProfile: () => phone };
});

const CITY = fileURLToPath(new URL('../../../../content/sf/city.bin', import.meta.url));
const isHere = existsSync(CITY) && statSync(CITY).size > 1024;

describe.skipIf(!isHere)('the squares a phone fetches', () => {
  let pieces: Map<string, Buffer>;
  let close: CloseSquares | null = null;

  beforeAll(() => {
    pieces = phoneCity(readFileSync(CITY));
  }, 60_000);

  afterEach(() => {
    close?.dispose();
  });

  async function bench(answer?: (file: string) => Promise<Response>): Promise<{
    root: Group;
    asked: string[];
    close: CloseSquares;
    square: (name: string) => CitySquare;
  }> {
    const asked: string[] = [];
    const materials = cityMaterials();
    const file = await unpackCity(Uint8Array.from(pieces.get(START)!).buffer);
    restyle(file, materials);
    const city = inSquares(file);
    const root = new Group().add(city);
    root.updateMatrixWorld(true);
    const squares = city.children.filter((one) => one instanceof CitySquare);
    close = openCloseSquares(squares, materials, (name) => {
      asked.push(name);
      const bytes = pieces.get(name);
      return (
        answer?.(name) ??
        Promise.resolve(
          bytes === undefined
            ? new Response(null, { status: 404 })
            : new Response(Uint8Array.from(bytes)),
        )
      );
    });
    if (close === null) throw new Error('Nothing to fetch.');
    return { root, asked, close, square: (name) => squares.find((one) => one.name === name)! };
  }

  it('hangs the true copy before the simple one, and has streets from then on', async () => {
    const { root, close, square } = await bench();
    const { x, z } = square('sf-0_-4').position;
    const roads = createRoadSurface(
      () => root,
      () => [close.near],
    );
    const spots = Array.from(
      { length: 400 },
      (_, n) => [x - 240 + (n % 20) * 24, z - 240 + Math.floor(n / 20) * 24] as const,
    );
    const known = (): number =>
      spots.filter(([atX, atZ]) => roads.heightAt(atX, atZ, 0) !== null).length;
    expect(known()).toBe(0);

    await close.arrive(x, z);
    expect(close.isReady(x, z)).toBe(true);
    const names = square('sf-0_-4').levels.map(({ object }) => object.name);
    expect(names).toEqual(['sf-0_-4-0', 'sf-0_-4-2']);
    expect(close.near.version).toBe(close.near.meshes.size);

    const camera = new PerspectiveCamera(60, 1, 1, 9000);
    camera.position.set(x, 60, z);
    camera.updateMatrixWorld();
    square('sf-0_-4').update(camera);
    expect(square('sf-0_-4').levels.map(({ object }) => object.visible)).toEqual([true, false]);
    camera.position.x += 2000;
    camera.updateMatrixWorld();
    square('sf-0_-4').update(camera);
    expect(square('sf-0_-4').levels.map(({ object }) => object.visible)).toEqual([false, true]);
  }, 30_000);

  it('asks for the one the player stands in first, and for no more at once than it may', async () => {
    const { asked, close, square } = await bench(() => new Promise(() => undefined));
    const { x, z } = square('sf-0_-4').position;
    close.step(x, z);
    expect(asked[0]).toBe('0_-4.bin');
    expect(asked).toHaveLength(4);
  });

  it('asks only for what is beside the player while they wait', async () => {
    const { asked, close, square } = await bench(() => new Promise(() => undefined));
    const { x, z } = square('sf-0_-4').position;
    close.step(x, z, true);
    expect(asked).toEqual(['0_-4.bin']);
  });

  it('holds nobody up when there is no network, and tries again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { asked, close, square } = await bench(() => Promise.reject(new Error('no network')));
    const { x, z } = square('sf-0_-4').position;
    expect(close.isReady(x, z)).toBe(false);
    await vi.waitFor(() => {
      expect(close.isReady(x, z)).toBe(true);
    });
    expect(asked).toEqual(['0_-4.bin']);
    const later = performance.now() + 6000;
    const clock = vi.spyOn(performance, 'now').mockReturnValue(later);
    expect(close.isReady(x, z)).toBe(false);
    expect(asked).toEqual(['0_-4.bin', '0_-4.bin']);
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledTimes(2);
    });
    clock.mockRestore();
    warn.mockRestore();
  });

  it('has nothing to do where the whole city came', async () => {
    const city = inSquares(await unpackCity(Uint8Array.from(readFileSync(CITY)).buffer));
    const squares = city.children.filter((one) => one instanceof CitySquare);
    expect(squares.every(({ levels }) => levels[0]?.object instanceof Mesh)).toBe(true);
    expect(openCloseSquares(squares, cityMaterials())).toBeNull();
  }, 30_000);
});
