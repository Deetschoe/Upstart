/**
 * Where the city that was laid from open data lies: everything round the bought model.
 *
 * The model is a rectangle of San Francisco, and the city goes on past every side of it but one.
 * What is out there is baked by `scripts/outer/` through the same steps as the model, into squares
 * of the same size, and `streaming.ts` fetches a square when the player comes near. This file holds
 * what the bake and the game have to agree on, and nothing that needs three.
 */
import { REGION } from '../district/plan.js';

export interface Box {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The ground of the model, to the millimetre: the first and last lines of its survey. */
export const MODEL_BOX: Box = Object.freeze({
  minX: -3030.99,
  maxX: 3733.858,
  minZ: -2957.057,
  maxZ: 1874.978,
});

/** Dolores and Valencia, which `district/` lays by hand. */
export const DISTRICT_BOX: Box = REGION;

/** South of this the land, its streets and its houses are `airport/`'s, up to the runway. */
export const FOOT_Z = 3512;
/** The west side of town ends in the fog that lies against Twin Peaks, a few blocks sooner. */
export const SUNSET_FOOT_Z = 2500;
/** Squares are the model's: 500 m, counted from the middle of the world. */
export const SQUARE_M = 500;
/** As fine as the ground of the model is baked. */
export const OUTER_CELL_M = 2;

/** All there is, land and the water at its foot. The Bay and the ocean run on from here. */
export const OUTER_BOX: Box = Object.freeze({ minX: -9000, maxX: 4000, minZ: -4500, maxZ: FOOT_Z });

export function isInBox({ minX, maxX, minZ, maxZ }: Box, x: number, z: number): boolean {
  return x >= minX && x < maxX && z >= minZ && z < maxZ;
}

/** Whether the ground here is one of our squares, rather than the model's or a hand-made place. */
export function isOuter(x: number, z: number): boolean {
  return (
    isInBox(OUTER_BOX, x, z) &&
    !isInBox(MODEL_BOX, x, z) &&
    !isInBox(DISTRICT_BOX, x, z) &&
    (x >= MODEL_BOX.minX || z < SUNSET_FOOT_Z)
  );
}

/** The last row of squares is twelve metres longer than the rest, to end where `airport/` begins. */
const LAST_ROW = Math.floor((FOOT_Z - 1) / SQUARE_M) - 1;

export interface Square {
  readonly col: number;
  readonly row: number;
}

export function squareAt(x: number, z: number): Square {
  return { col: Math.floor(x / SQUARE_M), row: Math.min(LAST_ROW, Math.floor(z / SQUARE_M)) };
}

export function squareName({ col, row }: Square): string {
  return `${String(col)}_${String(row)}`;
}

export function boxOf({ col, row }: Square): Box {
  return {
    minX: col * SQUARE_M,
    maxX: (col + 1) * SQUARE_M,
    minZ: row * SQUARE_M,
    maxZ: row === LAST_ROW ? FOOT_Z : (row + 1) * SQUARE_M,
  };
}
