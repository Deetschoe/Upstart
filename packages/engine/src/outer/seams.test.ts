/**
 * Where the streets of the model go on in the squares round it, held against what is drawn: the
 * ground a player stands on is kept in cells of two metres and cannot tell a step from a slope.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

import { Mesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';

import { SF_SURFACE } from '../render/sf-shader.js';
import { isOuter, MODEL_BOX, squareAt, squareName } from './ground.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
/** This far to either side of the line. */
const BESIDE_M = 0.05;
const EVERY_M = 2;
const { minX, maxX, minZ, maxZ } = MODEL_BOX;

interface Spot {
  readonly x: number;
  readonly z: number;
  /** The highest tar there, or -Infinity. */
  y: number;
}

/** Raises every spot to the highest tar that a file draws there. */
async function raise(file: string, lists: readonly (readonly Spot[])[]): Promise<void> {
  const bytes = gunzipSync(readFileSync(new URL(file, SF)));
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(new Uint8Array(bytes).buffer, '');
  scene.updateMatrixWorld(true);
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const [a, b, c] = corners;
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || !node.name.endsWith('-0')) return;
    const position = node.geometry.getAttribute('position');
    const surface = node.geometry.getAttribute('_surface');
    const index = node.geometry.getIndex()!;
    for (let at = 0; at < index.count; at += 3) {
      if (surface.getX(index.getX(at)) !== SF_SURFACE.road) continue;
      corners.forEach((corner, k) => {
        corner.fromBufferAttribute(position, index.getX(at + k)).applyMatrix4(node.matrixWorld);
      });
      const [left, right] = [Math.min(a.x, b.x, c.x), Math.max(a.x, b.x, c.x)];
      const [top, bottom] = [Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z)];
      const area2 = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      if (Math.abs(area2) < 1e-6) continue;
      for (const list of lists) {
        const [first, last] = [list[0]!, list.at(-1)!];
        if (last.x < left || first.x > right || last.z < top || first.z > bottom) continue;
        const from = first.x === last.x ? (top - first.z) / EVERY_M : (left - first.x) / EVERY_M;
        const to = first.x === last.x ? (bottom - first.z) / EVERY_M : (right - first.x) / EVERY_M;
        for (let n = Math.max(0, Math.ceil(from)); n <= Math.min(list.length - 1, to); n += 1) {
          const spot = list[n]!;
          const wb = ((spot.x - a.x) * (c.z - a.z) - (c.x - a.x) * (spot.z - a.z)) / area2;
          const wc = ((b.x - a.x) * (spot.z - a.z) - (spot.x - a.x) * (b.z - a.z)) / area2;
          if (wb < 0 || wc < 0 || wb + wc > 1) continue;
          spot.y = Math.max(spot.y, a.y + wb * (b.y - a.y) + wc * (c.y - a.y));
        }
      }
    }
  });
}

it('goes from the model’s streets to those round it without a step or a cut', async () => {
  const row = (x: number, z: number, dx: number, dz: number, long: number): Spot[] =>
    Array.from({ length: Math.floor(long / EVERY_M) - 1 }, (_, n) => ({
      x: x + dx * (n + 1) * EVERY_M,
      z: z + dz * (n + 1) * EVERY_M,
      y: -Infinity,
    }));
  const pair = (x: number, z: number, dx: number, dz: number, long: number) => ({
    inside: row(x + dz * BESIDE_M, z + dx * BESIDE_M * (z === minZ ? 1 : -1), dx, dz, long),
    outside: row(x - dz * BESIDE_M, z - dx * BESIDE_M * (z === minZ ? 1 : -1), dx, dz, long),
  });
  const sides = [
    pair(minX, minZ, 0, 1, maxZ - minZ),
    pair(minX, minZ, 1, 0, maxX - minX),
    pair(minX, maxZ, 1, 0, maxX - minX),
  ];
  const lists = sides.flatMap(({ inside, outside }) => [inside, outside]);
  const names = new Set(
    lists.flatMap((list) =>
      list.flatMap(({ x, z }) =>
        [-90, 0, 90].flatMap((by) => [
          squareName(squareAt(x + by, z)),
          squareName(squareAt(x, z + by)),
        ]),
      ),
    ),
  );
  const { squares } = JSON.parse(readFileSync(new URL('outer/index.json', SF), 'utf8')) as {
    squares: Record<string, unknown>;
  };
  await raise('city.bin', lists);
  for (const name of names) if (name in squares) await raise(`outer/${name}.bin`, lists);

  const steps: string[] = [];
  let crossed = 0;
  let cut = 0;
  let sagging = 0;
  for (const { inside, outside } of sides) {
    inside.forEach((here, n) => {
      const there = outside[n]!;
      if (!isOuter(there.x, there.z)) return;
      if (here.y > -Infinity && there.y === -Infinity) cut += 1;
      if (here.y === -Infinity || there.y === -Infinity) return;
      crossed += 1;
      const step = there.y - here.y;
      if (Math.abs(step) > 0.1) sagging += 1;
      if (Math.abs(step) > 0.22) {
        steps.push(`${here.x.toFixed(0)}, ${here.z.toFixed(0)}: ${step.toFixed(2)}`);
      }
    });
  }
  expect(crossed).toBeGreaterThan(1000);
  // Mouths of drives and corners: a street of the model that ended at the line would be twenty.
  expect(cut).toBeLessThan(40);
  expect(steps).toEqual([]);
  // Ten centimetres everywhere but in one street by the freeway, where the model's own tar sags.
  expect(sagging).toBeLessThan(20);
}, 120_000);
