/**
 * The hill at the south end, for as long as nobody else lays one there. The bridge has to come from
 * somewhere: from the survey's heights, thirty metres apart, a slope under the approach, the plaza
 * the road comes out on, and the shore round the fort. As soon as the city itself reaches that far
 * its own streets are asked first and none of this is built (`layers/bridge-layer.ts`).
 */

import type { Building } from '../sights/scene.js';
import { onBridge, roadHalfAt, deckY, SOUTH_LAND_S } from './bridge-plan.js';
import { landHeight } from './land.js';
import { PAINT } from './paint.js';
import { patch } from './site.js';
import type { Point, Steel } from './steel.js';

export const SOUTH_HILL = Object.freeze({ minX: -5330, maxX: -4600, minZ: -3600, maxZ: -2860 });
const CELL_M = 16.5;

/** Metres over the water there, or `null` outside of what is laid. */
export function southHeight(x: number, z: number): number | null {
  if (x < SOUTH_HILL.minX || x > SOUTH_HILL.maxX || z < SOUTH_HILL.minZ || z > SOUTH_HILL.maxZ) {
    return null;
  }
  const y = landHeight(x, z);
  const at = onBridge(x, z);
  if (at === null || at.s > -462) return y;
  const out = Math.abs(at.off);
  const isLaid = at.s < SOUTH_LAND_S + 24;
  // On the hill the ground comes up to the road. Under the truss it stays clear of the steel.
  const half = roadHalfAt(at.s) + 9;
  const share = Math.min(1, Math.max(0, (out - half) / 34));
  const wanted = isLaid ? deckY(at.s) - 0.25 : Math.min(y, deckY(at.s) - 11);
  return wanted + (y - wanted) * share * share * (3 - 2 * share);
}

function cypress(steel: Steel, x: number, z: number, tall: number): void {
  const y = southHeight(x, z) ?? 0;
  steel.bar([x, y - 1, z], [x + tall * 0.04, y + tall * 0.45, z], 0.5, PAINT.trunk, 4);
  // Flat on top and blown to the east, the way the wind off the ocean leaves them.
  const puff = (px: number, py: number, pz: number, r: number): void => {
    const ring = (k: number, up: number): Point[] =>
      Array.from({ length: 6 }, (_, n) => {
        const turn = ((n + px) / 6) * Math.PI * 2;
        return [px + Math.sin(turn) * r * k, py + up, pz + Math.cos(turn) * r * k];
      });
    steel.walls(ring(0.55, -r * 0.34), ring(1, 0), PAINT.cypress);
    steel.walls(ring(1, 0), ring(0.6, r * 0.36), 0x3f6138);
    steel.lid(ring(0.6, r * 0.36), 0x4b6d40);
  };
  puff(x, y + tall * 0.52, z, tall * 0.34);
  puff(x + tall * 0.2, y + tall * 0.72, z + tall * 0.08, tall * 0.36);
  puff(x + tall * 0.02, y + tall * 0.9, z - tall * 0.05, tall * 0.26);
}

export function* southHill(steel: Steel): Building<void> {
  const heightAt = (x: number, z: number): number =>
    southHeight(Math.min(x, SOUTH_HILL.maxX), Math.min(z, SOUTH_HILL.maxZ)) ?? 0;
  for (let z = SOUTH_HILL.minZ; z + CELL_M <= SOUTH_HILL.maxZ; z += CELL_M) {
    for (let x = SOUTH_HILL.minX; x + CELL_M <= SOUTH_HILL.maxX; x += CELL_M) {
      patch(steel, heightAt, [x, z], CELL_M);
    }
    yield;
  }
  for (const [x, z, tall] of [
    [-5010, -3330, 13],
    [-4996, -3318, 10],
    [-5020, -3345, 11],
    [-4900, -3290, 14],
    [-4886, -3276, 11],
    [-5130, -3270, 14],
    [-5146, -3255, 12],
    [-5120, -3240, 15],
    [-4870, -3240, 13],
    [-5100, -3215, 12],
    [-4930, -3340, 9],
    [-4850, -3290, 12],
    [-5040, -3370, 9],
    [-5085, -3180, 14],
    [-4800, -3260, 13],
    [-4780, -3240, 11],
  ] as const) {
    cypress(steel, x, z, tall);
  }
  yield;
}
