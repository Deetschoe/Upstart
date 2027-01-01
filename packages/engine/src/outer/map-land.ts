/**
 * What the ground is, all over the city outside the model, for the maps and for whoever points at
 * one: streets, land, houses and water, a square of three metres at a time.
 *
 * The ground one walks on comes in squares as one gets near (`./height-tiles.ts`), and a map shows
 * the whole of it at once. This is the same ground, read out of those files by
 * `scripts/outer/map.mjs`, without its heights: two bits a square, all of it in one small file.
 */
import type { LandSurface } from '../world/sf-landing.js';
import { coarseHeight, type CoarseGround } from './height-tiles.js';
import { MODEL_BOX, OUTER_BOX, isInBox, isInCity } from './ground.js';

export const MAP_CELL_M = 3;
export const MAP_COLS = Math.ceil((OUTER_BOX.maxX - OUTER_BOX.minX) / MAP_CELL_M);
export const MAP_ROWS = Math.ceil((OUTER_BOX.maxZ - OUTER_BOX.minZ) / MAP_CELL_M);
/** What the file has when it is of this size: {@link MAP_COLS} goes into every place in it. */
export const MAP_BYTES = Math.ceil((MAP_COLS * MAP_ROWS) / 4);
export const MAP_KINDS = Object.freeze({ sea: 0, road: 1, land: 2, house: 3 });

/** How far a roof stands over the ground, for the sun of the map to have something to fall on. */
const ROOF_M = 7;
/** As wide as a pavement is taken to be in the model (`../world/sf-arrival.ts`). */
const PAVEMENT_M = 3.4;
/** Over the knee in the middle of a lake, and a slope down to there that one can walk out of. */
const LAKE_M = 0.6;
/** A lake is a hill's, not the sea's, whose shore the heights know to the metre. */
const LAKE_OVER_M = 2;
const ASHORE_STEP_M = 24;
const ASHORE_REACH_M = 9000;
const WAYS = 48;

export interface OuterMapLand {
  /** Whether this place is one to ask about here: in the city, and outside the model. */
  covers(x: number, z: number): boolean;
  heightAt(x: number, z: number): number;
  surfaceAt(x: number, z: number): LandSurface;
  /** How deep the water of a lake is here, metres. Nought on land, and in the sea. */
  lakeDepthAt(x: number, z: number): number;
  /** The place itself, or the nearest one to it that is not water. */
  ashore(x: number, z: number): { readonly x: number; readonly z: number };
}

export function createOuterMapLand(cells: Uint8Array, coarse: CoarseGround): OuterMapLand {
  const kindOf = (col: number, row: number): number => {
    if (col < 0 || row < 0 || col >= MAP_COLS || row >= MAP_ROWS) return MAP_KINDS.sea;
    const at = row * MAP_COLS + col;
    return ((cells[at >> 2] ?? 0) >> ((at & 3) * 2)) & 3;
  };
  const kindAt = (x: number, z: number): number =>
    kindOf(
      Math.floor((x - OUTER_BOX.minX) / MAP_CELL_M),
      Math.floor((z - OUTER_BOX.minZ) / MAP_CELL_M),
    );
  /** How much of what lies round a place is of a kind, `0`–`1`: an edge between is straight. */
  const share = (x: number, z: number, kind: number): number => {
    const u = (x - OUTER_BOX.minX) / MAP_CELL_M - 0.5;
    const v = (z - OUTER_BOX.minZ) / MAP_CELL_M - 0.5;
    const [col, row] = [Math.floor(u), Math.floor(v)];
    const [across, down] = [u - col, v - row];
    const at = (c: number, r: number): number => (kindOf(col + c, row + r) === kind ? 1 : 0);
    const top = at(0, 0) * (1 - across) + at(1, 0) * across;
    return top * (1 - down) + (at(0, 1) * (1 - across) + at(1, 1) * across) * down;
  };
  const isRoad = (x: number, z: number): boolean => share(x, z, MAP_KINDS.road) >= 0.5;

  return {
    covers: (x, z) => isInCity(x, z) && !isInBox(MODEL_BOX, x, z),
    heightAt: (x, z) =>
      coarseHeight(coarse, x, z) + (kindAt(x, z) === MAP_KINDS.house ? ROOF_M : 0),
    surfaceAt(x, z): LandSurface {
      if (share(x, z, MAP_KINDS.sea) >= 0.5) return 'sea';
      if (isRoad(x, z)) return 'road';
      if (kindAt(x, z) === MAP_KINDS.house) return 'yard';
      const beside =
        isRoad(x + PAVEMENT_M, z) ||
        isRoad(x - PAVEMENT_M, z) ||
        isRoad(x, z + PAVEMENT_M) ||
        isRoad(x, z - PAVEMENT_M);
      return beside ? 'pavement' : 'yard';
    },
    lakeDepthAt(x, z): number {
      if (!isInCity(x, z) || isInBox(MODEL_BOX, x, z)) return 0;
      const wet = share(x, z, MAP_KINDS.sea);
      if (wet <= 0.5 || coarseHeight(coarse, x, z) < LAKE_OVER_M) return 0;
      return LAKE_M * (wet * 2 - 1);
    },
    ashore(x, z): { readonly x: number; readonly z: number } {
      const isDry = (atX: number, atZ: number): boolean =>
        isInBox(MODEL_BOX, atX, atZ) || kindAt(atX, atZ) !== MAP_KINDS.sea;
      for (let away = 0; away < ASHORE_REACH_M; away += ASHORE_STEP_M) {
        for (let way = 0; way < (away === 0 ? 1 : WAYS); way += 1) {
          const angle = (way / WAYS) * Math.PI * 2;
          const atX = x + Math.sin(angle) * away;
          const atZ = z + Math.cos(angle) * away;
          if (isDry(atX, atZ)) return { x: atX, z: atZ };
        }
      }
      return { x, z };
    },
  };
}
