/**
 * The south Mission standing somewhere: in the city, or beside the baked blocks.
 *
 * One answer to how high the ground is, what is on it and what is solid. What is drawn and what is
 * stood on both come from here, and neither knows which of the two worlds it is in: everything is in
 * the city's metres, and `layers/district-layer.ts` moves it over.
 */

import {
  createLand, GRID_Z0, gridHeight, SEAM_Z, smoothstep, type HeightGrid,
} from '../airport/land.js'; // prettier-ignore
import type { Plan } from '../airport/shape.js';
import type { Blocker } from '../world/blockers.js';

import { bakeEdgeHeight, BAKE } from './bake-edge.js';
import { parkSolids } from './park-plan.js';
import { parkletSolids } from './parklets.js';
import {
  bareHeightAt, inRegion, isOurs, kindAt, lotsOf, REGION, STREETS, toPlan, toWorld, type GroundKind, type Lot,
} from './plan.js'; // prettier-ignore
import { solid } from './solids.js';

/** How far a street stands over the ground it is laid on. */
export const LIFT_M = 0.1;
/** Where our streets run out over ground that others have laid theirs on. */
export const OUTER_LIFT_M = 0.12;
/** The model draws its ground three metres further than it is solid: `airport/ground.ts`. */
const OVER_MODEL_M = 0.22;
/** How far from the bake its own ground has become the hill's. */
const BLEND_M = 60;
/** One row of cells goes in under the bake, to close the seam: this far down by its other end. */
const UNDER_BAKE_M = 2.5;
/** As near as a house comes to the bake: more would leave a gap in the row it carries on. */
const CLEAR_M = 1;
const WALL_FOOT_M = 0.4;
/** Front to roof by storeys, for a house and for one with a shop in it. */
const HOME_M: readonly number[] = Object.freeze([4.4, 7, 9.7]);
const SHOP_M: readonly number[] = Object.freeze([5, 7.6, 10.4]);

export interface House {
  readonly lot: Lot;
  /** The four corners on the ground, front first. */
  readonly corners: Plan;
  /** Where the front door is, where the walls begin, and where they stop. */
  readonly floorY: number;
  readonly baseY: number;
  readonly topY: number;
  readonly blocker: Blocker;
}

export interface Place {
  readonly grid: HeightGrid;
  /** The ground others laid round ours, which our streets run out on. `null` for none. */
  readonly outer: HeightGrid | null;
  readonly houses: readonly House[];
  /** Whether the ground here is ours to draw and to stand on. */
  isHere(x: number, z: number): boolean;
  kind(x: number, z: number): GroundKind;
  /** The bare ground. */
  groundAt(x: number, z: number): number;
  /** The ground's own height with a street's ramp down to the model on it; `null` beside a bake. */
  readonly ramp: HeightGrid | null;
  /** The surface, or `null` where somebody else knows it. */
  heightAt(x: number, z: number): number | null;
  /** How far whatever is laid on the ground stands over it. */
  lift(z: number): number;
  /** The parts of a convex piece of ground that are ours. */
  cut(plan: Plan): readonly Plan[];
  collect(x: number, z: number, radiusM: number, out: Blocker[]): void;
}

/** The part of a convex plan where `nx * x + nz * z >= d`. */
export function halfOf(plan: Plan, nx: number, nz: number, d: number): Plan {
  const kept: (readonly [number, number])[] = [];
  for (let n = 0; n < plan.length; n += 1) {
    const p = plan[n];
    const q = plan[(n + 1) % plan.length];
    if (p === undefined || q === undefined) continue;
    const inP = p[0] * nx + p[1] * nz - d;
    const inQ = q[0] * nx + q[1] * nz - d;
    if (inP >= 0) kept.push(p);
    if (inP * inQ < 0) {
      const t = inP / (inP - inQ);
      kept.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return kept.length >= 3 ? kept : [];
}

const inside = (plan: Plan, minX: number, maxX: number, minZ: number, maxZ: number): Plan =>
  halfOf(halfOf(halfOf(halfOf(plan, 1, 0, minX), -1, 0, -maxX), 0, 1, minZ), 0, -1, -maxZ);

/** How far before the seam our streets come down on the model's: they lie a hand over it there. */
export const RAMP_M = 8;
const RAMP_FOOT_M = 0.25;

const DX = 10;
const DZ = 20;

/** Heights worked out when they are first wanted, and kept. */
function kept(grid: Omit<HeightGrid, 'node'>, at: (x: number, z: number) => number): HeightGrid {
  const stride = grid.cols + 1;
  const heights = new Float32Array(stride * (grid.rows + 1)).fill(NaN);
  return {
    ...grid,
    node(i, j): number {
      const n = j * stride + i;
      const known = heights[n] ?? 0;
      if (known === known) return known;
      heights[n] = at(grid.x0 + i * grid.dx, grid.z0 + j * grid.dz);
      return heights[n] ?? 0;
    },
  };
}

/** Blockers by the square they are in, so that nobody walks past two thousand houses a frame. */
function sorted(all: readonly Blocker[]): Place['collect'] {
  const SQUARE = 80;
  const squares = new Map<number, Blocker[]>();
  const key = (i: number, j: number): number => i * 4096 + j;
  for (const box of all) {
    for (let i = Math.floor(box.minX / SQUARE); i <= Math.floor(box.maxX / SQUARE); i += 1) {
      for (let j = Math.floor(box.minZ / SQUARE); j <= Math.floor(box.maxZ / SQUARE); j += 1) {
        const list = squares.get(key(i, j));
        if (list === undefined) squares.set(key(i, j), [box]);
        else list.push(box);
      }
    }
  }
  return (x, z, r, out) => {
    const fromI = Math.floor((x - r) / SQUARE);
    const fromJ = Math.floor((z - r) / SQUARE);
    const toI = Math.floor((x + r) / SQUARE);
    const toJ = Math.floor((z + r) / SQUARE);
    for (let i = fromI; i <= toI; i += 1) {
      for (let j = fromJ; j <= toJ; j += 1) {
        for (const box of squares.get(key(i, j)) ?? []) {
          if (box.minX - r > x || box.maxX + r < x || box.minZ - r > z || box.maxZ + r < z)
            continue;
          // One that lies across two squares belongs to the first of ours it is in.
          if (Math.max(fromI, Math.floor(box.minX / SQUARE)) !== i) continue;
          if (Math.max(fromJ, Math.floor(box.minZ / SQUARE)) !== j) continue;
          out.push(box);
        }
      }
    }
  };
}

/** @param beside Next to the baked blocks, which are then left out of it. */
export function createPlace(beside: boolean): Place {
  // The freeway is two kilometres away and cuts nothing here.
  const land = createLand(() => null);
  const inBake = (x: number, z: number): boolean => beside && x > BAKE.minX && z < BAKE.maxZ;

  // Beside the bake the nodes lie on its two edges instead of on the lattice's.
  const grid = beside
    ? kept({ x0: BAKE.minX - 450, z0: BAKE.maxZ - 80, dx: DX, dz: DZ, cols: 92, rows: 54 }, (x, z) => {
        const wild = land.groundAt(x, Math.max(SEAM_Z, z));
        const off = Math.hypot(Math.max(0, BAKE.minX - x), Math.max(0, z - BAKE.maxZ));
        if (off >= BLEND_M) return wild;
        // Under the bake it dives, so that its own ground is the one on top.
        const edge = bakeEdgeHeight(x, z) - (inBake(x, z) ? UNDER_BAKE_M : 0);
        return edge + (wild - edge) * smoothstep(0, BLEND_M, off);
      })
    : kept({ x0: REGION.minX, z0: REGION.minZ, dx: DX, dz: DZ, cols: 92, rows: 54 }, (x, z) =>
        land.groundAt(x, z),
      ); // prettier-ignore

  const minX = grid.x0;
  const maxX = minX + grid.cols * grid.dx;
  const minZ = grid.z0;
  const maxZ = minZ + grid.rows * grid.dz;
  const within = (x: number, z: number): boolean =>
    x >= minX && x <= maxX && z >= minZ && z <= maxZ;
  const isHere = (x: number, z: number): boolean =>
    beside ? within(x, z) && !inBake(x, z) : inRegion(x, z) || isOurs(x, z);
  const groundAt = (x: number, z: number): number =>
    within(x, z) ? gridHeight(grid, x, z) : land.groundAt(x, Math.max(SEAM_Z, z));
  const lift = (z: number): number =>
    LIFT_M +
    (beside || z >= GRID_Z0
      ? 0
      : (OVER_MODEL_M * (GRID_Z0 - Math.max(SEAM_Z, z))) / (GRID_Z0 - SEAM_Z));

  const ramp = beside
    ? null
    : kept(
        { x0: REGION.minX, z0: REGION.minZ - RAMP_M, dx: DX, dz: RAMP_M, cols: 92, rows: 1 },
        (x, z) => groundAt(x, REGION.minZ) + (z < REGION.minZ - 1 ? -RAMP_FOOT_M : lift(z)),
      );

  function build(): readonly House[] {
    const houses: House[] = [];
    for (const lot of lotsOf()) {
      const corners = lot.corners.map(([u, v]) => toWorld(u, v));
      // In the city some stand on the model's ground, on frontages it left bare.
      const onModel = lot.corners.map(([u, v]) => (beside ? null : bareHeightAt(u, v)));
      const clear = corners.every(
        ([x, z], n) =>
          (isHere(x, z) || onModel[n] != null) &&
          !(beside && x > BAKE.minX - CLEAR_M && z < BAKE.maxZ + CLEAR_M),
      );
      const [a, b] = corners;
      if (!clear || a === undefined || b === undefined) continue;
      const heights = corners.map(([x, z], n) =>
        z < REGION.minZ ? (onModel[n] ?? groundAt(x, z)) : groundAt(x, z),
      );
      const floorY = ((heights[0] ?? 0) + (heights[1] ?? 0)) / 2 + LIFT_M;
      const storeys = (lot.use === 'shop' ? SHOP_M : HOME_M)[lot.storeys - 1] ?? 7;
      const topY = floorY + storeys + lot.seed * 0.7;
      // Behind a front the hill may stand higher than its floor, never higher than its roof.
      if (Math.max(...heights) > topY - 2) continue;
      houses.push({
        lot,
        corners,
        floorY,
        baseY: Math.min(...heights) - WALL_FOOT_M,
        topY,
        blocker: solid(corners, topY),
      });
    }
    return houses;
  }
  const houses = build();
  const bare = (x: number, z: number): number | null => (isHere(x, z) ? groundAt(x, z) : null);
  const collect = sorted([
    ...houses.map((house) => house.blocker),
    ...parkSolids(bare),
    ...parkletSolids(bare),
  ]);

  return {
    grid,
    outer: beside ? null : land.main,
    ramp,
    houses,
    isHere,
    kind: (x, z) => kindAt(...toPlan(x, z)),
    groundAt,
    lift,
    heightAt(x, z) {
      const kind = kindAt(...toPlan(x, z));
      if (!isHere(x, z)) {
        if (ramp === null || z >= REGION.minZ || z < ramp.z0 || kind === 'yard') return null;
        // Lower down it is under the model's own ground, which then answers.
        const y = gridHeight(ramp, x, z);
        return x > REGION.minX && x < REGION.maxX && y > groundAt(x, z) ? y : null;
      }
      if (!beside && !inRegion(x, z))
        return land.main.z0 <= z
          ? gridHeight(land.main, x, z) + OUTER_LIFT_M
          : groundAt(x, z) + OUTER_LIFT_M;
      if (kind === 'yard' || kind === 'park') return groundAt(x, z) + (kind === 'park' ? 0.04 : 0);
      return groundAt(x, z) + lift(z);
    },
    cut(plan) {
      const own = inside(plan, minX, maxX, minZ, maxZ);
      if (!beside) return own.length === 0 ? [] : [own];
      return [
        halfOf(own, 0, 1, BAKE.maxZ),
        halfOf(halfOf(own, 0, -1, -BAKE.maxZ), -1, 0, -BAKE.minX),
      ].filter((piece) => piece.length > 0);
    },
    collect,
  };
}

/** The part of a plan that is on the ramps, which lie before the seam. */
export const rampOf = (plan: Plan): Plan =>
  inside(plan, REGION.minX, REGION.maxX, REGION.minZ - RAMP_M, REGION.minZ);

/** The strips past our own ground, west, east and south, that our streets still cross. */
export function outerStrips(plan: Plan): readonly Plan[] {
  return [
    inside(plan, STREETS.minX, REGION.minX, GRID_Z0, REGION.maxZ),
    inside(plan, REGION.maxX, STREETS.maxX, GRID_Z0, REGION.maxZ),
    inside(plan, REGION.minX, REGION.maxX, REGION.maxZ, STREETS.maxZ),
  ].filter((piece) => piece.length > 0);
}
