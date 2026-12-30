import { existsSync, readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';

import { isInside } from '../outer/areas/index.js';
import type { HeightTiles } from '../outer/height-tiles.js';
import { wholeGround } from '../outer/whole-ground.js';
import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { OPEN_LAWNS } from '../world/open-lawns.js';
import { crag, cragSlopes } from './crag.js';
import { CORONA, GROVE, PARAPET, POST } from './greens-plan.js';
import { bandstand, terraces } from './grove.js';
import { marks, toEdge, type GroundAt, type Line } from './lines.js';
import { parapet } from './parapet.js';
import { chairs, pershing } from './post.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;

const run = (job: Building<void>): void => {
  while (job.next().done !== true);
};
const flat: GroundAt = () => 0;
const PARADE = OPEN_LAWNS['mainParade'] ?? [];

/** Everything there is, and at most how many triangles of it. */
const ALL: readonly (readonly [string, number, (b: PlaceBuilder, solids: Blocker[]) => void])[] = [
  ['the crag', 2_600, (b, solids) => { run(crag(b, flat, dice(1941), solids)); }],
  ['its slopes', 6_000, (b, solids) => { run(cragSlopes(b, flat, dice(1928), solids)); }],
  ['Pershing Square', 1_400, (b, solids) => { pershing(b, flat, solids); }],
  ['the chairs', 3_600, (b, solids) => { run(chairs(b, flat, dice(1776), solids)); }],
  ['the parapet', 5_500, (b, solids) => { run(parapet(b, flat, dice(1885), solids)); }],
  ['the stage', 4_000, (b, solids) => { run(bandstand(b, dice(1938), solids)); }],
  ['the terraces', 6_500, (b, solids) => { run(terraces(b, flat, dice(2005), solids)); }],
]; // prettier-ignore

/** The paths that run past what has been built, OpenStreetMap's. */
// prettier-ignore
const PATHS: readonly Line[] = [
  [[-1788, 1535], [-1768, 1538], [-1764.6, 1543], [-1762, 1550.4], [-1764.7, 1557], [-1759, 1558], [-1747, 1565]],
  [[-3525, -2190], [-3474, -2160]],
  [[-3505.6, -2169.6], [-3528, -2126.5]],
  [[-5331, 4733], [-5332.4, 4740.4], [-5297.4, 4752.7], [-5267.7, 4763]],
  [[-5318, 4728.4], [-5309, 4731.7], [-5302, 4737], [-5293, 4740], [-5277.6, 4742.3], [-5260, 4748.7]],
  [[-5335.4, 4707.8], [-5319.7, 4711], [-5299.4, 4718], [-5280.8, 4723.4], [-5261, 4727]],
  [[-5293.5, 4730.2], [-5296.7, 4739.3]],
  [[-5322.6, 4717.8], [-5325.4, 4725.1]],
  [[-5270.8, 4736.7], [-5273.6, 4744.3]],
];

const isIn = ({ minX, maxX, minZ, maxZ, outline }: Blocker, x: number, z: number): boolean => {
  if (x < minX || x > maxX || z < minZ || z > maxZ) return false;
  if (outline === undefined) return true;
  const corners: [number, number][] = [];
  for (let i = 0; i < outline.length; i += 4) corners.push([outline[i]!, outline[i + 1]!]);
  return isInside(corners, x, z);
};

describe('what is built in the parks of the north and the west', () => {
  it.each(ALL)('keeps %s within %i triangles', (_, most, build) => {
    const b = parkBuilder();
    build(b, []);
    expect(b.triangles).toBeLessThan(most);
    expect(b.triangles).toBeGreaterThan(most * 0.4);
  });

  it.each(ALL)('leaves the paths past %s free', (_, __, build) => {
    const solids: Blocker[] = [];
    build(parkBuilder(), solids);
    for (const path of PATHS) {
      for (const [{ x, z }] of marks(path, 0.4)) {
        expect(solids.some((it) => isIn(it, x, z)), `${String(x)}, ${String(z)}`).toBe(false); // prettier-ignore
      }
    }
  });

  it('has the chairs well out on the lawn', () => {
    expect(PARADE.length).toBeGreaterThan(3);
    for (const [x, z] of POST.chairs) {
      expect(isInside(PARADE, x, z)).toBe(true);
      expect(toEdge(PARADE, x, z)).toBeGreaterThan(9);
    }
  });

  it('has no bank of stone across a path of the grove', () => {
    const paths = PATHS.flatMap((path) => [...marks(path, 0.4)].map(([at]) => at));
    for (const wall of GROVE.walls) {
      for (const [{ x, z }] of marks(wall, 0.4)) {
        expect(Math.min(...paths.map((at) => Math.hypot(at.x - x, at.z - z)))).toBeGreaterThan(0.9);
      }
    }
  });
});

describe.skipIf(!existsSync(new URL('outer/index.json', SF)))('the ground under it', () => {
  let field: HeightTiles['field'];
  beforeAll(async () => {
    const model = await decodeSfGround(read('ground.bin'));
    ({ field } = await wholeGround(model, (name) => read(`outer/${name}`)));
  }, 60_000);

  it('is under the boards of the stage, and not far under them', () => {
    const { x, z, w, d, yawRad, floorY } = GROVE.stage;
    const [s, c] = [Math.sin(yawRad), Math.cos(yawRad)];
    for (const [u, v] of [[-w / 2, d / 2], [w / 2, d / 2], [0, d / 2], [0, 0]] as const) {
      const under = floorY - field.heightAt(x + u * c + v * s, z - u * s + v * c);
      expect(under).toBeGreaterThan(0.3);
      expect(under).toBeLessThan(2.4);
    }
  }); // prettier-ignore

  it('is high under the crag and the battlements, and level where people sit', () => {
    expect(field.heightAt(CORONA.x, CORONA.z)).toBeGreaterThan(122);
    expect(field.heightAt(PARAPET.x, PARAPET.z)).toBeGreaterThan(58);
    for (const [x, z] of POST.chairs) {
      const at = (dx: number, dz: number): number => field.heightAt(x + dx, z + dz);
      expect(Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)) / 2).toBeLessThan(0.12);
    }
  });
});
