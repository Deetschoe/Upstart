/**
 * Every place the story sends the player, checked against the real city.
 *
 * Reads the mission16th bake directly: which ground is road, which boxes are buildings, and
 * whether a person, a bike or a car can get from each stop to the next. Coordinates in a
 * script are easy to type and impossible to eyeball; a checkpoint inside somebody's kitchen
 * looks exactly like one in the street until a player is standing outside the wall.
 *
 * Skipped when `pipeline/out/` is absent, like the other bake-backed tests.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { isTileManifest } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import type { Blocker } from '../world/blockers.js';
import { PLACE_SITES } from './place-sites.js';
import { BROKE, CHAPTERS, JOBS, type Spot } from './story-script.js';
import { behind, STORY_BOUNDS } from './story.js';

const BAKE_TILES = new URL('../../../../pipeline/out/mission16th/bake/tiles/', import.meta.url);
const hasBake = existsSync(BAKE_TILES);

const CELL_M = 1;
const COLUMNS = 775;
const ORIGIN = { x: -512, z: 1238 } as const;

interface Accessor {
  readonly bufferView: number;
  readonly byteOffset?: number;
  readonly componentType: number;
  readonly count: number;
}
interface Gltf {
  readonly accessors: readonly Accessor[];
  readonly bufferViews: readonly { readonly byteOffset?: number; readonly byteStride?: number }[];
  readonly nodes: readonly { readonly name?: string; readonly mesh?: number }[];
  readonly meshes: readonly {
    readonly primitives: readonly {
      readonly attributes: Readonly<Record<string, number>>;
      readonly indices?: number;
    }[];
  }[];
}

interface City {
  readonly buildings: readonly Blocker[];
  readonly road: Uint8Array;
  readonly ground: Uint8Array;
}

const cellOf = (x: number, z: number): number =>
  Math.floor((x - ORIGIN.x) / CELL_M) + Math.floor((z - ORIGIN.z) / CELL_M) * COLUMNS;

type Corner = readonly [number, number];

function fill(mask: Uint8Array, a: Corner, b: Corner, c: Corner): void {
  const side = (p: Corner, q: Corner, x: number, z: number): number =>
    (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const from = (axis: 0 | 1, origin: number): number =>
    Math.max(0, Math.floor((Math.min(a[axis], b[axis], c[axis]) - origin) / CELL_M));
  const to = (axis: 0 | 1, origin: number): number =>
    Math.min(COLUMNS - 1, Math.ceil((Math.max(a[axis], b[axis], c[axis]) - origin) / CELL_M));
  for (let row = from(1, ORIGIN.z); row <= to(1, ORIGIN.z); row += 1) {
    for (let column = from(0, ORIGIN.x); column <= to(0, ORIGIN.x); column += 1) {
      const x = ORIGIN.x + (column + 0.5) * CELL_M;
      const z = ORIGIN.z + (row + 0.5) * CELL_M;
      const signs = [side(a, b, x, z), side(b, c, x, z), side(c, a, x, z)];
      if (signs.every((s) => s >= 0) || signs.every((s) => s <= 0)) {
        mask[column + row * COLUMNS] = 1;
      }
    }
  }
}

function readCity(): City {
  const buildings: Blocker[] = [];
  const road = new Uint8Array(COLUMNS * COLUMNS);
  const ground = new Uint8Array(COLUMNS * COLUMNS);

  for (const tile of readdirSync(BAKE_TILES)) {
    const manifest: unknown = JSON.parse(
      readFileSync(new URL(`${tile}/manifest.json`, BAKE_TILES), 'utf8'),
    );
    if (!isTileManifest(manifest)) throw new Error(`${tile} has no valid manifest`);
    const origin = manifest.originLocal;
    const file = readFileSync(new URL(`${tile}/lod0.glb`, BAKE_TILES));
    const jsonLength = file.readUInt32LE(12);
    // Our own bake, read by a test: the shape is the exporter's contract.
    const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength)) as Gltf;
    const bin = 28 + jsonLength;

    const at = (index: number): { accessor: Accessor; start: number; stride: number } => {
      const accessor = gltf.accessors[index];
      const view = accessor && gltf.bufferViews[accessor.bufferView];
      if (accessor === undefined || view === undefined) throw new Error('broken accessor');
      return {
        accessor,
        start: bin + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0),
        stride: view.byteStride ?? 0,
      };
    };

    for (const node of gltf.nodes) {
      const primitive = node.mesh === undefined ? undefined : gltf.meshes[node.mesh]?.primitives[0];
      const position = primitive?.attributes['POSITION'];
      if (primitive === undefined || position === undefined) continue;
      const p = at(position);
      const corner = (index: number): Corner => {
        const from = p.start + index * (p.stride || 12);
        return [file.readFloatLE(from) + origin.x, file.readFloatLE(from + 8) + origin.z];
      };

      if (node.name?.endsWith('_ground') !== true) {
        const all = Array.from({ length: p.accessor.count }, (_, index) => corner(index));
        buildings.push({
          minX: Math.min(...all.map((c) => c[0])),
          maxX: Math.max(...all.map((c) => c[0])),
          minZ: Math.min(...all.map((c) => c[1])),
          maxZ: Math.max(...all.map((c) => c[1])),
          maxY: Infinity,
        });
        continue;
      }

      const colour = primitive.attributes['COLOR_0'];
      if (colour === undefined || primitive.indices === undefined) throw new Error('bare ground');
      const c = at(colour);
      const i = at(primitive.indices);
      const wide = i.accessor.componentType === 5125;
      const indexAt = (n: number): number =>
        wide ? file.readUInt32LE(i.start + n * 4) : file.readUInt16LE(i.start + n * 2);
      for (let n = 0; n < i.accessor.count; n += 3) {
        const first = indexAt(n);
        const triangle = [corner(first), corner(indexAt(n + 1)), corner(indexAt(n + 2))] as const;
        fill(ground, ...triangle);
        // Asphalt is the only dark ground in the bake.
        if (file.readUInt8(c.start + first * (c.stride || 4)) < 62) fill(road, ...triangle);
      }
    }
  }
  return { buildings, road, ground };
}

function clearanceM(city: City, spot: Spot): number {
  return Math.min(
    ...city.buildings.map((b) =>
      Math.hypot(
        Math.max(b.minX - spot.x, 0, spot.x - b.maxX),
        Math.max(b.minZ - spot.z, 0, spot.z - b.maxZ),
      ),
    ),
  );
}

/** Where something `halfWidthM` wide fits. */
function openFor(city: City, surface: Uint8Array, halfWidthM: number): Uint8Array {
  const open = Uint8Array.from(surface);
  for (const b of city.buildings) {
    for (let z = b.minZ - halfWidthM; z <= b.maxZ + halfWidthM; z += CELL_M / 2) {
      for (let x = b.minX - halfWidthM; x <= b.maxX + halfWidthM; x += CELL_M / 2) {
        if (x > ORIGIN.x && x < ORIGIN.x + COLUMNS && z > ORIGIN.z && z < ORIGIN.z + COLUMNS) {
          open[cellOf(x, z)] = 0;
        }
      }
    }
  }
  return open;
}

/** Length of the shortest way, or `null` when there is none. Buckets, because it is only a test. */
function routeM(open: Uint8Array, from: Spot, to: Spot): number | null {
  const goal = cellOf(to.x, to.z);
  const best = new Float64Array(open.length).fill(Infinity);
  const buckets: number[][] = [[cellOf(from.x, from.z)]];
  best[cellOf(from.x, from.z)] = 0;
  for (let index = 0; index < buckets.length; index += 1) {
    for (const cell of buckets[index] ?? []) {
      const here = best[cell] ?? Infinity;
      if (Math.floor(here) !== index) continue;
      if (cell === goal) return here;
      for (const [step, cost] of [
        [1, 1],
        [-1, 1],
        [COLUMNS, 1],
        [-COLUMNS, 1],
        [COLUMNS + 1, Math.SQRT2],
        [COLUMNS - 1, Math.SQRT2],
        [1 - COLUMNS, Math.SQRT2],
        [-COLUMNS - 1, Math.SQRT2],
      ] as const) {
        const next = cell + step;
        const length = here + cost * CELL_M;
        if (open[next] === 1 && length < (best[next] ?? Infinity)) {
          best[next] = length;
          (buckets[Math.floor(length)] ??= []).push(next);
        }
      }
    }
  }
  return null;
}

describe.skipIf(!hasBake)('the story route, in the baked city', () => {
  const city = hasBake ? readCity() : null;
  if (city === null) return;
  const walkable = openFor(city, city.ground, 0.5);
  const drivable = openFor(city, city.road, 1.2);

  it('read a whole neighborhood', () => {
    expect(city.buildings.length).toBeGreaterThan(900);
  });

  // The odd jobs are played from the lane, in whichever chapter the money ran out.
  const lane = CHAPTERS[0]?.start ?? { x: 0, z: 0, headingRad: 0 };
  const errands = [BROKE, ...JOBS.map(({ step }) => step)].map((step) => ({
    title: step.id,
    start: lane,
    steps: [step],
  }));

  for (const chapter of [...CHAPTERS, ...errands]) {
    it(`"${chapter.title}" stands in the open and joins up`, () => {
      let at: Spot = chapter.start;
      const spots: Spot[] = [chapter.start];
      for (const step of chapter.steps) {
        const { goal } = step;
        const by = goal.kind === 'visit' ? goal.by : 'any';
        const wheels = by === 'car' || by === 'bike';
        const open = wheels ? drivable : walkable;
        if (step.vehicleAt !== undefined) {
          spots.push(step.vehicleAt, behind(step.vehicleAt, 3.4));
          expect(drivable[cellOf(step.vehicleAt.x, step.vehicleAt.z)], step.id).toBe(1);
          if (wheels) at = step.vehicleAt;
        }
        spots.push(...(step.marker === undefined ? [] : [step.marker]));
        spots.push(...(step.bags?.spots ?? []));
        if (goal.kind === 'arrive') spots.push(goal.from);
        for (const { id, at: stands } of step.people ?? []) {
          spots.push(stands);
          expect(routeM(walkable, at, stands), `${step.id}: no way to ${id}`).not.toBe(null);
        }
        // Somebody who walks a route goes in straight lines, so the lines have to be clear.
        for (const [index, to] of ('route' in goal ? goal.route : []).entries()) {
          const from = 'route' in goal ? (goal.route[index - 1] ?? to) : to;
          const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z)));
          for (let n = 0; n <= steps; n += 1) {
            spots.push({
              x: from.x + ((to.x - from.x) * n) / steps,
              z: from.z + ((to.z - from.z) * n) / steps,
            });
          }
          at = to;
        }
        for (const spot of goal.kind === 'visit' ? goal.spots : []) {
          spots.push(spot);
          const length = routeM(open, at, spot);
          expect(length, `${step.id}: no way to ${String(spot.x)}, ${String(spot.z)}`).not.toBe(
            null,
          );
          // Between checkpoints of one route, a long detour means the marker points through a
          // block, which reads as a bug.
          if (goal.kind === 'visit' && goal.inOrder && goal.spots.length > 1) {
            const straight = Math.hypot(spot.x - at.x, spot.z - at.z);
            expect(length ?? 0, `${step.id} to ${String(spot.x)}`).toBeLessThan(
              straight * 1.35 + 12,
            );
          }
          at = spot;
        }
      }
      for (const spot of spots) {
        const where = `${String(spot.x)}, ${String(spot.z)}`;
        expect(walkable[cellOf(spot.x, spot.z)], where).toBe(1);
        expect(clearanceM(city, spot), where).toBeGreaterThan(1.4);
        expect(spot.x > STORY_BOUNDS.minX && spot.x < STORY_BOUNDS.maxX, where).toBe(true);
        expect(spot.z > STORY_BOUNDS.minZ && spot.z < STORY_BOUNDS.maxZ, where).toBe(true);
      }
    });
  }

  it('hangs every door on a wall, with room to stand in front of it', () => {
    for (const [id, door] of Object.entries(PLACE_SITES)) {
      expect(walkable[cellOf(door.x, door.z)], id).toBe(1);
      expect(clearanceM(city, door), id).toBeGreaterThan(1.4);
      const step = (outM: number): Spot => ({
        x: door.x + Math.sin(door.headingRad) * outM,
        z: door.z + Math.cos(door.headingRad) * outM,
      });
      expect(clearanceM(city, step(1)), id).toBeGreaterThan(clearanceM(city, door));
      expect(clearanceM(city, step(-door.wallM - 0.5)), id).toBeLessThan(0.3);
      expect(routeM(walkable, CHAPTERS[0]?.start ?? door, door), id).not.toBe(null);
    }
  });
});
