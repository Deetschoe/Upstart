/**
 * The trees behind the houses, which is where most of those of San Francisco stand.
 *
 * `world/sf-furniture-plan.ts` plants pavements and parks. The gardens `yards.ts` lays inside a
 * block have a mark of their own on their triangles, and here some of them get a tree. It is seen
 * over the roofs and through the gaps, and it is what tells a block of homes from a car park when
 * somebody flies over it.
 */
import { SF_SURFACE } from '../../render/sf-shader.js';
import { YARDS_MARK } from '../../render/sf-ground-shader.js';
import { chanceAt, SF_FURNITURE, type FurnitureItem } from '../../world/sf-furniture.js';
import type { DrawnCity } from '../../world/sf-furniture-plan.js';

/** One garden and a half, so that not every one has a tree and some have two. */
const EVERY_M = 11;
const SHARE = 0.42;
/** Trunk to wall. The crown may well hang over the fence. */
const CLEAR_M = 2.2;
const WALL_CELL_M = 1;
/** Of a ribbon, which is a pavement or a path and carries this in its last number. */
const RIBBON_FROM = 5;

const cellKey = (i: number, j: number): number => (i + 32_768) * 65_536 + j + 32_768;

function isYard(city: DrawnCity, t: number): boolean {
  const [z, w] = [city.marks[t * 12 + 2]!, city.marks[t * 12 + 3]!];
  return city.kinds[t] === SF_SURFACE.ground && w <= RIBBON_FROM && z >= YARDS_MARK;
}

function isHouse(kind: number): boolean {
  return kind !== SF_SURFACE.road && kind !== SF_SURFACE.ground && kind < SF_SURFACE.grass;
}

/** The gardens go on under the houses, and the middle of a wide roof is far from any edge. */
function fillUnder(city: DrawnCity, t: number, walls: Set<number>): void {
  const c = city.corners;
  const p = t * 9;
  const [ax, az, bx, bz] = [c[p]!, c[p + 2]!, c[p + 3]!, c[p + 5]!];
  const [cx, cz] = [c[p + 6]!, c[p + 8]!];
  const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
  if (Math.abs(area) < 1e-2) return;
  const toI = Math.floor(Math.max(ax, bx, cx) / WALL_CELL_M);
  const toJ = Math.floor(Math.max(az, bz, cz) / WALL_CELL_M);
  for (let i = Math.floor(Math.min(ax, bx, cx) / WALL_CELL_M); i <= toI; i += 1) {
    for (let j = Math.floor(Math.min(az, bz, cz) / WALL_CELL_M); j <= toJ; j += 1) {
      const [x, z] = [(i + 0.5) * WALL_CELL_M, (j + 0.5) * WALL_CELL_M];
      const s = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
      const u = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (s >= 0 && u >= 0 && s + u <= 1) walls.add(cellKey(i, j));
    }
  }
}

/** The squares of a metre that are under a house or at the edge of one. */
function wallsOf(city: DrawnCity): ReadonlySet<number> {
  const walls = new Set<number>();
  for (let t = 0; t < city.count; t += 1) {
    if (!isHouse(city.kinds[t]!)) continue;
    fillUnder(city, t, walls);
    for (let n = 0; n < 3; n += 1) {
      const [p, q] = [t * 9 + n * 3, t * 9 + ((n + 1) % 3) * 3];
      const [px, pz] = [city.corners[p]!, city.corners[p + 2]!];
      const [dx, dz] = [city.corners[q]! - px, city.corners[q + 2]! - pz];
      const steps = Math.ceil(Math.hypot(dx, dz) / (WALL_CELL_M / 2)) + 1;
      for (let step = 0; step <= steps; step += 1) {
        const [x, z] = [px + (dx * step) / steps, pz + (dz * step) / steps];
        walls.add(cellKey(Math.floor(x / WALL_CELL_M), Math.floor(z / WALL_CELL_M)));
      }
    }
  }
  return walls;
}

/** The same trees whichever squares are looked at together: each belongs to its place. */
export function plantYards(city: DrawnCity): readonly FurnitureItem[] {
  const walls = wallsOf(city);
  const isClear = (x: number, z: number): boolean => {
    for (let i = Math.floor(x - CLEAR_M); i <= x + CLEAR_M; i += WALL_CELL_M) {
      for (let j = Math.floor(z - CLEAR_M); j <= z + CLEAR_M; j += WALL_CELL_M) {
        if (walls.has(cellKey(i, j))) return false;
      }
    }
    return true;
  };
  const trees = new Map<number, FurnitureItem>();
  const c = city.corners;
  for (let t = 0; t < city.count; t += 1) {
    if (!isYard(city, t)) continue;
    const p = t * 9;
    const [ax, ay, az] = [c[p]!, c[p + 1]!, c[p + 2]!];
    const [bx, by, bz] = [c[p + 3]!, c[p + 4]!, c[p + 5]!];
    const [cx, cy, cz] = [c[p + 6]!, c[p + 7]!, c[p + 8]!];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-4) continue;
    const toI = Math.floor(Math.max(ax, bx, cx) / EVERY_M);
    const toJ = Math.floor(Math.max(az, bz, cz) / EVERY_M);
    for (let i = Math.floor(Math.min(ax, bx, cx) / EVERY_M); i <= toI; i += 1) {
      for (let j = Math.floor(Math.min(az, bz, cz) / EVERY_M); j <= toJ; j += 1) {
        const key = cellKey(i, j);
        if (trees.has(key) || chanceAt(i, j, 40) > SHARE) continue;
        const x = (i + 0.1 + 0.8 * chanceAt(i, j, 41)) * EVERY_M;
        const z = (j + 0.1 + 0.8 * chanceAt(i, j, 42)) * EVERY_M;
        const s = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
        const u = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
        if (s < 0 || u < 0 || s + u > 1 || !isClear(x, z)) continue;
        const sort = chanceAt(i, j, 43);
        const kind =
          sort < 0.62
            ? SF_FURNITURE.streetTree
            : sort < 0.92
              ? SF_FURNITURE.parkTree
              : SF_FURNITURE.cypress;
        const y = ay + (by - ay) * s + (cy - ay) * u;
        trees.set(key, { kind, x, y, z, headingRad: 0 });
      }
    }
  }
  return [...trees.values()];
}
