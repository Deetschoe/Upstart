/**
 * What the city has on the ground where its freeways stand on columns, for whoever bakes it: the
 * tarmac of a motorway that lies there like a street, and the few houses that reach into a deck.
 */

import type { BufferGeometry } from 'three';

import { blocksOf, removeBlocks } from '../world/sf-stations.js';
import type { MapPoint } from '../world/sf-streets.js';
import type { Way } from '../world/sf-ways.js';
import { ROADS, decksAt, depthOf, isLifted, placeOn } from './plan.js';

/** From the metres of the map to those of the game. */
export interface Frame {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
}

const STEP_M = 3;
/** Less than this between two cuts is not a road, metres. */
const LEAST_M = 12;

/** The ways of the map as they are on the ground, without what runs above it. */
export function onGround(ways: readonly Way[], { offsetX, offsetZ }: Frame): readonly Way[] {
  return ways.flatMap((way) => {
    if (way.kind !== 'freeway' && way.kind !== 'link') return [way];
    const runs: MapPoint[][] = [];
    let run: MapPoint[] = [];
    let isCut = false;
    const flush = (): void => {
      if (run.length > 1) runs.push(run);
      run = [];
    };
    way.points.forEach((to, i) => {
      const from = way.points[i - 1];
      if (from === undefined) return;
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const long = Math.hypot(dx, dy) || 1;
      const steps = Math.max(1, Math.ceil(long / STEP_M));
      const at = (n: number): MapPoint => ({ x: from.x + (dx * n) / steps, y: from.y + (dy * n) / steps }); // prettier-ignore
      for (let n = 0; n < steps; n += 1) {
        const mid = at(n + 0.5);
        const spot = { x: mid.x + offsetX, z: offsetZ - mid.y };
        if (isLifted(spot, dx / long, -dy / long)) {
          if (n > 0 && run.length > 0) run.push(at(n));
          isCut = true;
          flush();
          continue;
        }
        if (run.length === 0) run.push(n === 0 ? from : at(n));
        if (n === steps - 1) run.push(to);
      }
    });
    flush();
    if (!isCut) return [way];
    return runs
      .filter((points) => lengthOf(points) > LEAST_M)
      .map((points) => ({ ...way, points }));
  });
}

const lengthOf = (points: readonly MapPoint[]): number =>
  points.reduce((sum, { x, y }, i) => {
    const before = points[i - 1];
    return before === undefined ? 0 : sum + Math.hypot(x - before.x, y - before.y);
  }, 0);

/** A roof may come this near the underside of a deck, metres. */
const LEAST_GAP_M = 0.4;
/** The map has houses in the mouths of two ramps, where cars come down to the street, metres. */
const MOUTH_M = 45;
const MOUTH_HALF_M = 3.4;

const mouths = ROADS.filter(({ isMain }) => !isMain).flatMap(({ stations, lead }) =>
  lead.filter((at) =>
    [stations[0], stations.at(-1)].some(
      (foot) =>
        foot !== undefined &&
        foot.y - foot.ground < 1 &&
        Math.hypot(foot.x - at.x, foot.z - at.z) < MOUTH_M,
    ),
  ),
);

/** Takes out the houses that stand up into a deck or in the mouth of a ramp, and says how many there were. */
export function clearDecks(
  buildings: readonly BufferGeometry[],
  horizontalScale: number,
  { offsetX, offsetY, offsetZ }: Frame,
): number {
  const blocks = buildings.flatMap((building) => blocksOf(building, horizontalScale));
  const hits = blocks.filter(({ roof, top }) =>
    roof.some((face) => {
      const [ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0] = face;
      const wide = Math.max(Math.hypot(bx - ax, by - ay), Math.hypot(cx - ax, cy - ay), Math.hypot(cx - bx, cy - by)); // prettier-ignore
      const steps = Math.max(1, Math.ceil(wide / 2));
      for (let i = 0; i <= steps; i += 1) {
        for (let k = 0; k + i <= steps; k += 1) {
          const [u, v] = [i / steps, k / steps];
          const x = ax + (bx - ax) * u + (cx - ax) * v + offsetX;
          const z = offsetZ - (ay + (by - ay) * u + (cy - ay) * v);
          let isHit = false;
          decksAt(x, z, ({ road, s, y }) => {
            isHit ||= top + offsetY > y - depthOf(placeOn(road, s)) - LEAST_GAP_M;
          });
          isHit ||= mouths.some((at) => Math.hypot(at.x - x, at.z - z) < MOUTH_HALF_M);
          if (isHit) return true;
        }
      }
      return false;
    }),
  );
  removeBlocks(blocks, hits);
  return hits.length;
}
