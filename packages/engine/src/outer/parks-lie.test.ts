/** What stands in and round the parks of the south, held against the ground that is drawn. */
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

import { Mesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';

import { SF_SURFACE } from '../render/sf-shader.js';
import { SF_GROUND_SURFACE } from '../render/sf-ground-shader.js';
import { decodeFurniture, SF_FURNITURE, type SfFurniture } from '../world/sf-furniture.js';
import { decodeStreets } from '../traffic/streets.js';
import { isInside } from './areas/index.js';
import { readHouses } from './bake/houses.js';
import { squareAt, squareName } from './ground.js';
import { ALL_PARKS } from './parks.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;

/** The parks of the south that lie outside the model, whose ground is the survey's. */
const SOUTH = [
  'bernal-heights', 'holly-park', 'glen-canyon', 'mount-davidson', 'twin-peaks', 'potrero-hill',
  'potrero-del-sol', 'billy-goat-hill', 'starr-king', 'mclaren', 'balboa', 'candlestick',
]; // prettier-ignore
/** The streets and the houses round a park belong to how it looks. */
const ROUND_M = 150;
const SLACK_M = 0.2;
/** From the middle of a street, where a car would run into it. */
const IN_THE_WAY_M = 2;
const FITTINGS: ReadonlySet<number> = new Set([
  SF_FURNITURE.lamp, SF_FURNITURE.bench, SF_FURNITURE.bin,
]); // prettier-ignore

interface Thing {
  readonly kind: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The highest ground and the highest roof that are drawn there, or -Infinity. */
  land: number;
  roof: number;
}

const CELL_M = 8;
const cellOf = (x: number, z: number): string =>
  `${Math.floor(x / CELL_M)},${Math.floor(z / CELL_M)}`;

function byCell(things: readonly Thing[]): ReadonlyMap<string, readonly Thing[]> {
  const cells = new Map<string, Thing[]>();
  for (const thing of things) {
    const key = cellOf(thing.x, thing.z);
    cells.set(key, [...(cells.get(key) ?? []), thing]);
  }
  return cells;
}

const LAND: ReadonlySet<number> = new Set([
  SF_SURFACE.road, SF_SURFACE.ground, ...Object.values(SF_GROUND_SURFACE),
]); // prettier-ignore

/** Tells every thing how high the file draws the ground and the roof where it stands. */
async function raise(file: string, cells: ReadonlyMap<string, readonly Thing[]>): Promise<void> {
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
      const kind = surface.getX(index.getX(at));
      if (kind !== SF_SURFACE.roof && !LAND.has(kind)) continue;
      corners.forEach((corner, k) => {
        corner.fromBufferAttribute(position, index.getX(at + k)).applyMatrix4(node.matrixWorld);
      });
      const area2 = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      if (Math.abs(area2) < 1e-3) continue;
      const [left, right] = [Math.min(a.x, b.x, c.x), Math.max(a.x, b.x, c.x)];
      const [top, bottom] = [Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z)];
      for (let col = Math.floor(left / CELL_M); col <= right / CELL_M; col += 1) {
        for (let row = Math.floor(top / CELL_M); row <= bottom / CELL_M; row += 1) {
          for (const thing of cells.get(`${col},${row}`) ?? []) {
            const u = ((thing.x - a.x) * (c.z - a.z) - (c.x - a.x) * (thing.z - a.z)) / area2;
            const v = ((b.x - a.x) * (thing.z - a.z) - (thing.x - a.x) * (b.z - a.z)) / area2;
            if (u < 0 || v < 0 || u + v > 1) continue;
            const y = a.y + (b.y - a.y) * u + (c.y - a.y) * v;
            if (kind === SF_SURFACE.roof) thing.roof = Math.max(thing.roof, y);
            else thing.land = Math.max(thing.land, y);
          }
        }
      }
    }
  });
}

describe.skipIf(!existsSync(new URL('outer/furniture.bin', SF)))('what stands in the parks', () => {
  let things: readonly Thing[] = [];

  beforeAll(async () => {
    const { x, y, z, first, cols, rows }: SfFurniture = await decodeFurniture(
      read('outer/furniture.bin'),
    );
    const boxes = SOUTH.map((id) => {
      const flat = ALL_PARKS.find((park) => park.id === id)!.outlines.flat();
      const [xs, zs] = [0, 1].map((side) => flat.filter((_, at) => at % 2 === side));
      return [Math.min(...xs!), Math.max(...xs!), Math.min(...zs!), Math.max(...zs!)] as const;
    });
    const all: Thing[] = [];
    for (let slot = 0; slot + 1 < first.length; slot += 1) {
      const kind = Math.floor(slot / (cols * rows));
      for (let at = first[slot]!; at < first[slot + 1]!; at += 1) {
        const one = { kind, x: x[at]!, y: y[at]!, z: z[at]!, land: -Infinity, roof: -Infinity };
        const isRound = boxes.some(
          ([minX, maxX, minZ, maxZ]) =>
            one.x > minX - ROUND_M && one.x < maxX + ROUND_M && one.z > minZ - ROUND_M && one.z < maxZ + ROUND_M,
        ); // prettier-ignore
        if (isRound) all.push(one);
      }
    }
    things = all;
    const cells = byCell(things);
    const names = new Set(things.map((thing) => squareName(squareAt(thing.x, thing.z))));
    for (const name of names) await raise(`outer/${name}.bin`, cells);
  }, 60_000);

  it('stands on the ground that is drawn, and in no house', () => {
    const fittings = things.filter(({ kind }) => FITTINGS.has(kind));
    expect(fittings.length).toBeGreaterThan(500);
    expect(fittings.filter(({ y, land }) => land > -Infinity && Math.abs(y - land) > SLACK_M)).toEqual([]);
    expect(fittings.filter(({ y, roof }) => roof > y + 1)).toEqual([]);
  }); // prettier-ignore

  it('stands beside the road and not in the middle of it', () => {
    const { streets } = decodeStreets(new TextDecoder().decode(read('outer/lanes.txt')));
    const near = byCell(things);
    const run = new Set<Thing>();
    for (const { points } of streets) {
      points.slice(1).forEach((to, n) => {
        const from = points[n]!;
        const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z)));
        for (let at = 0; at <= count; at += 1) {
          const x = from.x + ((to.x - from.x) * at) / count;
          const z = from.z + ((to.z - from.z) * at) / count;
          for (const dx of [-8, 0, 8])
            for (const dz of [-8, 0, 8])
              for (const thing of near.get(cellOf(x + dx, z + dz)) ?? [])
                if (Math.hypot(thing.x - x, thing.z - z) < IN_THE_WAY_M) run.add(thing);
        }
      });
    }
    expect([...run]).toEqual([]);
  });
});

it('leaves the parks past the old edge of the city to their own few houses', () => {
  const text = readFileSync(new URL('../osm/outer-houses.txt', SF), 'utf8');
  const houses = readHouses(text).map(({ centre }) => centre);
  for (const id of ['mclaren', 'balboa', 'candlestick']) {
    const [flat = []] = ALL_PARKS.find((park) => park.id === id)!.outlines;
    const corners = flat.flatMap((x, at): [number, number][] =>
      at % 2 === 0 ? [[x, flat[at + 1]!]] : [],
    );
    const isNear = (x: number, z: number): boolean =>
      corners.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < ROUND_M);
    // Field houses, a stand and the water tanks, and round it the city.
    const own = houses.filter(({ x, z }) => isInside(corners, x, z));
    expect(own.length, id).toBeLessThan(20);
    expect(houses.filter(({ x, z }) => isNear(x, z)).length, id).toBeGreaterThan(100);
  }
});
