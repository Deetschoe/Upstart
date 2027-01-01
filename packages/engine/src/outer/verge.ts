/**
 * The first of the land beyond the county line, west of where `airport/land.ts` begins. Nobody gets
 * there, for the air closes before it, but one sees that far from the last streets, and the cars
 * turn round on it.
 */
import { BufferAttribute, BufferGeometry, Mesh, type Material } from 'three';
import { SF_SURFACE } from '../render/sf-shader.js';
import { sortByPart } from '../world/sf-parts.js';
import { FOOT_Z, type Box } from './ground.js';
import type { HeightTiles } from './height-tiles.js';

/** Where the airport's land begins. */
export const VERGE_TO_X = -4000;
/** Out of sight in the fog from the last place where anybody can stand. */
const DEEP_M = 160;
/** Fine enough for the edge of a street. */
const STEP_M = 4;
/** Lower is the beach. */
const DRY_M = 1;
/** It begins a little under the ground before it: where it was above, one saw the sky between. */
const UNDER_M = 0.3;
const BEGINS_Z = FOOT_Z - 2;

/** Goes on from the last of a square's ground, level and in kind. Null where there is nothing to. */
export function createVerge(
  { minX, maxX, maxZ }: Box,
  { field, isRoad }: Pick<HeightTiles, 'field' | 'isRoad'>,
  materials: Material[],
): Mesh | null {
  if (maxZ !== FOOT_Z || maxX > VERGE_TO_X) return null;
  const at: number[] = [];
  const paint: number[] = [];
  const kinds: number[] = [];
  const index: number[] = [];
  // A cell of the ground is as high as its highest corner, so on a slope the lower one is right.
  const heightAt = (x: number): number =>
    Math.min(...[-2, 0, 2].map((aside) => field.heightAt(x + aside, FOOT_Z - 0.1))) - UNDER_M;
  for (let x = minX; x < maxX; x += STEP_M) {
    const [west, east] = [heightAt(x), heightAt(x + STEP_M)];
    if (Math.min(west, east) < DRY_M) continue;
    const street = isRoad(x + STEP_M / 2, FOOT_Z - 1);
    const first = at.length / 3;
    const south = FOOT_Z + DEEP_M;
    const to = x + STEP_M;
    at.push(x, west, BEGINS_Z, x, west, south, to, east, BEGINS_Z, to, east, south);
    for (let corner = 0; corner < 4; corner += 1) {
      paint.push(...(street ? [0.145, 0.145, 0.15] : [0.2, 0.255, 0.075]));
      kinds.push(street ? SF_SURFACE.parking : SF_SURFACE.grass, 0, 0, 0);
    }
    index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }
  if (index.length === 0) return null;
  const geometry = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
    .setAttribute('color', new BufferAttribute(new Float32Array(paint), 3))
    .setAttribute('surface', new BufferAttribute(new Uint8Array(kinds), 4))
    .setAttribute('facade', new BufferAttribute(new Uint16Array(kinds.length), 4))
    .setIndex(index);
  geometry.computeVertexNormals();
  sortByPart(geometry);
  return new Mesh(geometry, materials);
}
