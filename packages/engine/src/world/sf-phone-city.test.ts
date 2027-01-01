import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { Mesh, type BufferGeometry, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { clearPlots, plotFinder, raiseVictorians } from '../alamo/victorians.js';
import { PLOTS } from '../alamo/plots.js';
import { PHONE_CITY_URL } from './sf-files.js';
import { inSquares, unpackCity } from './sf-squares.js';
import { START, WHOLE, phoneCity } from '../../../../scripts/sf-phone-city.mjs';

const CITY = fileURLToPath(new URL('../../../../content/sf/city.bin', import.meta.url));
/** A checkout without the large files has only what points to them. */
const isHere = existsSync(CITY) && statSync(CITY).size > 1024;

const unpack = (bytes: Buffer): Promise<Object3D> => unpackCity(Uint8Array.from(bytes).buffer);

function meshesOf(root: Object3D): Map<string, Mesh<BufferGeometry>> {
  const meshes = new Map<string, Mesh<BufferGeometry>>();
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (node instanceof Mesh) meshes.set(node.name, node as Mesh<BufferGeometry>);
  });
  return meshes;
}

/** Packing may begin a triangle at another of its corners, which draws the same. */
function triangles({ geometry }: Mesh<BufferGeometry>): Uint32Array {
  const { array } = geometry.getIndex()!;
  const turned = new Uint32Array(array.length);
  for (let i = 0; i < array.length; i += 3) {
    const [a, b, c] = [array[i]!, array[i + 1]!, array[i + 2]!];
    const from = a <= b && a <= c ? 0 : b <= c ? 1 : 2;
    for (let n = 0; n < 3; n += 1) turned[i + n] = array[i + ((from + n) % 3)]!;
  }
  return turned;
}

/** Every number of every corner, whether or not they lie among each other in memory. */
function corners({ geometry }: Mesh<BufferGeometry>): Map<string, number[]> {
  const all = new Map<string, number[]>();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const list: number[] = [];
    for (let i = 0; i < attribute.count; i += 1) {
      for (let n = 0; n < attribute.itemSize; n += 1) list.push(attribute.getComponent(i, n));
    }
    all.set(name, list);
  }
  return all;
}

describe.skipIf(!isHere)('the city cut up for a phone', () => {
  let pieces: Map<string, Buffer>;
  let whole: Map<string, Mesh<BufferGeometry>>;

  beforeAll(async () => {
    const packed = readFileSync(CITY);
    pieces = phoneCity(packed);
    whole = meshesOf(await unpack(packed));
  }, 60_000);

  it('begins with under a quarter of it', () => {
    expect(PHONE_CITY_URL.endsWith(`/${START}`)).toBe(true);
    expect(pieces.get(START)!.length).toBeLessThan(6.5e6);
    for (const [name, { length }] of pieces) if (name !== START) expect(length).toBeLessThan(4e5);
  });

  it('has every square from afar, and every true one exactly once', async () => {
    const found: string[] = [];
    for (const [name, bytes] of pieces) {
      const names = [...meshesOf(await unpack(bytes)).keys()];
      if (name !== START) expect(names).toEqual([`sf-${name.replace('.bin', '')}-0`]);
      found.push(...names);
    }
    const wanted = [...whole.keys()].filter((name) => !name.endsWith('-1'));
    expect(found.sort()).toEqual(wanted.sort());
  }, 60_000);

  it('changes no corner, no triangle and no place', async () => {
    const some = [START, '0_-4.bin', '1_-6.bin', '-4_-5.bin', '7_-6.bin'];
    for (const name of some) {
      for (const [called, mesh] of meshesOf(await unpack(pieces.get(name)!))) {
        // All the simple ones would take long to compare, and they are made in the same way.
        if (name === START && !called.startsWith('sf--3_')) continue;
        const old = whole.get(called)!;
        expect(mesh.matrixWorld.elements).toEqual(old.matrixWorld.elements);
        expect(triangles(mesh)).toEqual(triangles(old));
        expect(corners(mesh)).toEqual(corners(old));
      }
    }
  }, 60_000);

  it('says for which calibration it was made', () => {
    const extrasOf = (bytes: Uint8Array): unknown => {
      const file = gunzipSync(bytes);
      const json: unknown = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
      return (json as { scenes: { extras: unknown }[] }).scenes[0]!.extras;
    };
    expect(extrasOf(pieces.get(START)!)).toEqual(extrasOf(readFileSync(CITY)));
  });

  it('has the same houses round Alamo Square', async () => {
    const raised = async (bytes: Buffer): Promise<number> => {
      const root = inSquares(await unpack(bytes));
      root.updateMatrixWorld(true);
      return raiseVictorians(root)?.triangles ?? 0;
    };
    expect(await raised(pieces.get(START)!)).toBe(await raised(readFileSync(CITY)));
    const find = plotFinder(PLOTS);
    for (const [name, mesh] of whole) {
      if (!name.endsWith('-0') || WHOLE.includes(name.slice(3, -2))) continue;
      expect(clearPlots(mesh, find).size, name).toBe(0);
    }
  }, 60_000);
});
