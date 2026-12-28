/**
 * The stairs of the painted houses as something to walk on and to bump into.
 *
 * What is drawn sticks out of the plots the city knows: stairs over the pavement, low walls beside
 * them, the garden of the mansion. So a layer lays the steps as land and hands out the walls.
 */

import type { Blocker } from '../world/blockers.js';
import { CHEEK_M, CHEEK_UP_M, type Entry, SETBACK_M, stairsAt } from './entry.js';
import { entryOf } from './houses.js';
import type { Flat } from './kit.js';
import { GARDEN, GATE_LAMPS, gateOf } from './mansion.js';
import { groundOf, inWorld, onPlot, type Plot, PLOTS } from './plots.js';

export interface Stoop {
  readonly plot: Plot;
  readonly entry: Entry;
  /** The middle of its stairs. */
  readonly x: number;
  readonly z: number;
  readonly walls: readonly Blocker[];
}

/** Further than any stair reaches from the middle of it. */
export const STOOP_REACH_M = 5;
const SQUARE_M = 16;
/** Its garden goes on as far as this from its stairs. */
const MANSION_REACH_M = 14;

/** An upright box along the lines of a house, as the feet and the camera want it. */
export function solid(plot: Plot, [u0, u1]: Flat, [w0, w1]: Flat, maxY: number): Blocker {
  // Outside is on the same side of every wall as it is for a building of the city.
  const corners = [
    inWorld(plot, u1, w1),
    inWorld(plot, u0, w1),
    inWorld(plot, u0, w0),
    inWorld(plot, u1, w0),
  ];
  const xs = corners.map(({ x }) => x);
  const zs = corners.map(({ z }) => z);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
    maxY,
    outline: Float64Array.from(
      corners.flatMap((a, i) => {
        const b = corners[(i + 1) % corners.length] ?? a;
        return [a.x, a.z, b.x, b.z];
      }),
    ),
  };
}

function wallsOf(plot: Plot, entry: Entry): Blocker[] {
  const { u0, u1, floorY, doorW, headW, footW } = entry;
  const walls = [
    // Either side of the stairs, down to the last step, and the door at the end of them.
    solid(plot, [u0 - CHEEK_M, u0], [doorW, footW], floorY + CHEEK_UP_M),
    solid(plot, [u1, u1 + CHEEK_M], [doorW, footW], floorY + CHEEK_UP_M),
    solid(plot, [u0 - CHEEK_M, u1 + CHEEK_M], [doorW - 0.6, doorW], plot.top),
    // On the landing the house itself is on both sides, which is higher than those walls are.
    solid(plot, [u0 - CHEEK_M, u0], [doorW, Math.min(headW, SETBACK_FRONT_W)], plot.top),
    solid(plot, [u1, u1 + CHEEK_M], [doorW, Math.min(headW, SETBACK_FRONT_W)], plot.top),
  ];
  if (plot.id === MANSION_ID) {
    const gate = gateOf(plot);
    const over = (u: number): number => groundOf(plot, u, gate);
    for (const [a, b] of GARDEN) {
      walls.push(solid(plot, [a, b], [gate - 0.72, gate + 0.04], Math.max(over(a), over(b)) + 1.2));
    }
    for (const u of GATE_LAMPS) {
      walls.push(solid(plot, [u - 0.18, u + 0.18], [gate - 0.26, gate + 0.1], over(u) + 2.6));
    }
  }
  return walls;
}

export const MANSION_ID = 'steiner-1057';
/** Where the flat wall of a house is, behind which it is solid either side of the porch. */
const SETBACK_FRONT_W = -SETBACK_M;

/**
 * As far as this before a front the city's grid of heights may still have the roof of the house:
 * its squares are two metres wide and as high as whatever is highest in them.
 */
const ROOF_REACH_M = 2.9;

/** The pavement before the lowest step, which the feet have to find under that. */
function wayAt(plot: Plot, { u0, u1, footW }: Entry, u: number, w: number): number | null {
  const isBefore = u > u0 - CHEEK_M && u < u1 + CHEEK_M && w > footW && w < wayEnd(plot, footW);
  return isBefore ? groundOf(plot, u, w) : null;
}

export const wayEnd = (plot: Plot, footW: number): number =>
  Math.min(plot.roadM, Math.max(footW + 0.2, ROOF_REACH_M));

/**
 * Where nothing may be put down, or it would stand before the door: along the middle of every
 * flight of stairs from its door to the pavement.
 */
export function stairSpots(
  plots: readonly Plot[] = PLOTS,
): readonly { readonly x: number; readonly z: number }[] {
  return plots.flatMap((plot) => {
    const entry = entryOf(plot);
    const u = (entry.u0 + entry.u1) / 2;
    return [entry.doorW, (entry.doorW + entry.footW) / 2, entry.footW].map((w) =>
      inWorld(plot, u, w),
    );
  });
}

/** All of them, by the square they are in. */
export class Stoops {
  readonly all: readonly Stoop[];
  private readonly squares = new Map<number, Stoop[]>();
  /** What all of them are in, for the rest of the city to be done with at once. */
  private readonly bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };

  constructor(plots: readonly Plot[] = PLOTS) {
    this.all = plots.map((plot) => {
      const entry = entryOf(plot);
      const { x, z } = inWorld(
        plot,
        (entry.u0 + entry.u1) / 2,
        (Math.min(entry.doorW, 0) + entry.footW) / 2,
      );
      return { plot, entry, x, z, walls: wallsOf(plot, entry) };
    });
    for (const stoop of this.all) {
      const key = keyOf(stoop.x, stoop.z);
      const list = this.squares.get(key);
      if (list === undefined) this.squares.set(key, [stoop]);
      else list.push(stoop);
      const { bounds } = this;
      bounds.minX = Math.min(bounds.minX, stoop.x - SQUARE_M);
      bounds.maxX = Math.max(bounds.maxX, stoop.x + SQUARE_M);
      bounds.minZ = Math.min(bounds.minZ, stoop.z - SQUARE_M);
      bounds.maxZ = Math.max(bounds.maxZ, stoop.z + SQUARE_M);
    }
  }

  /** Calls `use` with everything whose stairs may be within a square of a place. */
  private near(x: number, z: number, reachM: number, use: (stoop: Stoop) => void): void {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    if (!(x > minX && x < maxX && z > minZ && z < maxZ)) return;
    for (let i = -1; i <= 1; i += 1) {
      for (let j = -1; j <= 1; j += 1) {
        for (const stoop of this.squares.get(keyOf(x + i * SQUARE_M, z + j * SQUARE_M)) ?? []) {
          if (Math.abs(stoop.x - x) < reachM && Math.abs(stoop.z - z) < reachM) use(stoop);
        }
      }
    }
  }

  /** How high the stairs are there, or the way to them, or null where there are none. */
  heightAt(x: number, z: number): number | null {
    let height: number | null = null;
    this.near(x, z, STOOP_REACH_M, ({ plot, entry }) => {
      const { u, w } = onPlot(plot, x, z);
      height ??= stairsAt(plot, entry, u, w) ?? wayAt(plot, entry, u, w);
    });
    return height;
  }

  /** Whether something standing there would stand on stairs, or on the way to them. */
  has(x: number, z: number, marginM: number): boolean {
    let found = false;
    this.near(x, z, STOOP_REACH_M + marginM, ({ plot, entry }) => {
      const { u, w } = onPlot(plot, x, z);
      const side = CHEEK_M + marginM;
      found ||= u > entry.u0 - side && u < entry.u1 + side && w < entry.footW + 0.9 + marginM;
    });
    return found;
  }

  collect(x: number, z: number, radiusM: number, out: Blocker[]): void {
    const reach = Math.min(SQUARE_M, radiusM + MANSION_REACH_M);
    this.near(x, z, reach, ({ walls }) => {
      for (const wall of walls) {
        if (
          wall.minX < x + radiusM &&
          wall.maxX > x - radiusM &&
          wall.minZ < z + radiusM &&
          wall.maxZ > z - radiusM
        ) {
          out.push(wall);
        }
      }
    });
  }
}

const keyOf = (x: number, z: number): number =>
  Math.floor(x / SQUARE_M) * 65_536 + Math.floor(z / SQUARE_M);
