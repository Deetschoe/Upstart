/**
 * The lagoon in front of the Palace of Fine Arts.
 *
 * The city paints its ponds on the hill they lie on, so this one slopes. Here its lower half is
 * filled up level, with a stone kerb along the bank that is too low to hold it. Where the ground
 * comes up through that, the water goes on over it as a skin, and still shows what stands round it.
 */

import { BufferAttribute, BufferGeometry } from 'three';

import type { Paint, PlaceBuilder, Point } from '../../places/place-builder.js';
import type { WorldHost } from '../../runtime/world-layer.js';
import { isInRing } from '../../ui/map-view.js';
import { SF_PONDS } from '../../world/sf-ponds.js';
import type { Building } from '../scene.js';
import type { Origin } from '../shapes.js';

export const WATER_Y = 5.5;
const RING = SF_PONDS[0] ?? [];
const CELL_M = 3;
/** The skin lies this far over the ground, so that the painted pond does not come through it. */
const SKIN_M = 0.07;
const BOX = Object.freeze({ minX: -2592, maxX: -2452, minZ: -2814, maxZ: -2566 });
/** No bank reaches further out than this. */
const NEAR_M = 8;
/** The ground under the pond's north end is this much too high, and nowhere more. */
const HIGHEST_M = 4;
/** As far as somebody wades: the water comes up to his knees there. */
const WADES_M = 0.5;
const KERB_UP_M = 0.22;
const KERB_WIDE_M = 0.55;
const EDGE_M = 0.9;
/** The grass outside the kerb falls this steeply to the ground round it. */
const FALL = 0.32;
const KERB: Paint = Object.freeze({ hex: 0xc9bda6 });
const KERB_SIDE: Paint = Object.freeze({ hex: 0x9b8f7a });
const GRASS: Paint = Object.freeze({ hex: 0x6a7a3c });

export const isInLagoon = (x: number, z: number): boolean =>
  x > BOX.minX && x < BOX.maxX && z > BOX.minZ && z < BOX.maxZ && isInRing(RING, x, z);

type Spot = readonly [x: number, z: number];

/** What is left of a polygon on one side of a line, by Sutherland and Hodgman. */
function cut(ring: readonly Spot[], keeps: (at: Spot) => number): Spot[] {
  const out: Spot[] = [];
  ring.forEach((from, i) => {
    const to = ring[(i + 1) % ring.length] ?? from;
    const [a, b] = [keeps(from), keeps(to)];
    if (a >= 0) out.push(from);
    if (a >= 0 === b >= 0) return;
    const t = a / (a - b);
    out.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
  });
  return out;
}

/** Ears off a small ring that need not be convex. */
function* triangles(ring: readonly Spot[]): Generator<readonly [Spot, Spot, Spot]> {
  const left = [...ring];
  const side = (p: Spot, q: Spot, r: Spot): number =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const area = left.reduce((sum, p, i) => {
    const q = left[(i + 1) % left.length] ?? p;
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const way = area >= 0 ? 1 : -1;
  let tries = left.length * left.length;
  while (left.length > 2 && tries > 0) {
    tries -= 1;
    const [p, q, r] = left;
    if (p === undefined || q === undefined || r === undefined) return;
    const isEar =
      side(p, q, r) * way > 1e-9 &&
      !left
        .slice(3)
        .some((s) => side(p, q, s) * way > 0 && side(q, r, s) * way > 0 && side(r, p, s) * way > 0);
    if (isEar) {
      yield way > 0 ? [p, r, q] : [p, q, r];
      left.splice(1, 1);
    } else left.push(...left.splice(0, 1));
  }
}

/** The water, in world metres. The red of a corner is how much of a mirror it is there. */
export function* fillLagoon(host: WorldHost): Building<BufferGeometry> {
  const spots: Spot[] = [];
  for (let i = 0; i < RING.length; i += 2) spots.push([RING[i] ?? 0, RING[i + 1] ?? 0]);
  const positions: number[] = [];
  const colours: number[] = [];
  const corner = ([x, z]: Spot): void => {
    // Where the colonnade stands over the pond, what the city has there is a roof and no ground.
    const ground = host.streetAt(x, z);
    const y = ground > WATER_Y + HIGHEST_M ? WATER_Y : Math.max(WATER_Y, ground + SKIN_M);
    positions.push(x, y, z);
    // What it shows is taken from the level of the water, and is out of place the higher it lies.
    const shows = 1 - 0.45 * Math.min(1, (y - WATER_Y) / 3);
    colours.push(shows, shows, shows);
  };
  for (let x = BOX.minX; x < BOX.maxX; x += CELL_M) {
    const column = cut(
      cut(spots, (at) => at[0] - x),
      (at) => x + CELL_M - at[0],
    );
    for (let z = BOX.minZ; z < BOX.maxZ; z += CELL_M) {
      const cell = cut(
        cut(column, (at) => at[1] - z),
        (at) => z + CELL_M - at[1],
      );
      if (cell.length < 3) continue;
      for (const three of triangles(cell)) three.forEach(corner);
    }
    yield;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/** A stretch of the bank that has to be held up: its two ends, and the way out of the water. */
interface Bank {
  readonly from: Spot;
  readonly to: Spot;
  readonly long: number;
  readonly outX: number;
  readonly outZ: number;
  /** How far the grass runs down from it. */
  readonly wide: number;
}

const TOP_Y = WATER_Y + KERB_UP_M;

export interface Banks {
  /** The height of the kerb or the grass outside it, or `null`. */
  heightAt(x: number, z: number): number | null;
}

/** Builds the kerb round `at`, and answers for the ground it makes. */
export function raiseBanks(b: PlaceBuilder, at: Origin, host: WorldHost): Banks {
  const banks: Bank[] = [];
  /** Where the ground is higher than the water already: a stone edge laid on it will do. */
  const edges: (readonly [from: Spot, to: Spot, outX: number, outZ: number])[] = [];
  for (let i = 0; i < RING.length; i += 2) {
    const from: Spot = [RING[i] ?? 0, RING[i + 1] ?? 0];
    const to: Spot = [RING[(i + 2) % RING.length] ?? 0, RING[(i + 3) % RING.length] ?? 0];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const middle: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    if (long < 0.5 || middle[1] < BOX.minZ) continue;
    let [outX, outZ] = [(to[1] - from[1]) / long, -(to[0] - from[0]) / long];
    if (isInRing(RING, middle[0] + outX, middle[1] + outZ)) [outX, outZ] = [-outX, -outZ];
    const lowest = Math.min(
      ...[from, middle, to].map(([x, z]) => host.groundAt(x + outX * 3, z + outZ * 3)),
    );
    if (lowest > TOP_Y - 0.1) {
      edges.push([from, to, outX, outZ]);
      continue;
    }
    banks.push({ from, to, long, outX, outZ, wide: Math.min(7, (TOP_Y - lowest) / FALL + 0.4) });
  }
  const local = (x: number, y: number, z: number): Point => [x - at.x, y - at.y, z - at.z];
  for (const [from, to, outX, outZ] of edges) {
    const parts = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 3));
    const isLeft = (to[0] - from[0]) * outZ - (to[1] - from[1]) * outX > 0;
    const on = (n: number, out: number): Point => {
      const [t, over] = [isLeft ? n / parts : 1 - n / parts, 0.12];
      const x = from[0] + (to[0] - from[0]) * t + outX * out;
      const z = from[1] + (to[1] - from[1]) * t + outZ * out;
      const ground = host.streetAt(x, z);
      return local(x, ground > WATER_Y + HIGHEST_M ? WATER_Y : Math.max(WATER_Y, ground) + over, z);
    };
    for (let n = 0; n < parts; n += 1)
      b.quad(on(n, EDGE_M), on(n + 1, EDGE_M), on(n + 1, -0.3), on(n, -0.3), KERB);
  }
  for (const { from, to, outX, outZ, wide } of banks) {
    // Whichever end is on the left as one looks at it from outside.
    const isLeft = (to[0] - from[0]) * outZ - (to[1] - from[1]) * outX > 0;
    const [l, r] = isLeft ? [from, to] : [to, from];
    const p = ([x, z]: Spot, out: number, y: number): Point =>
      local(x + outX * out, y, z + outZ * out);
    b.quad(
      p(r, -0.12, WATER_Y - 0.7),
      p(l, -0.12, WATER_Y - 0.7),
      p(l, -0.12, TOP_Y),
      p(r, -0.12, TOP_Y),
      KERB_SIDE,
    );
    b.quad(
      p(l, KERB_WIDE_M, TOP_Y),
      p(r, KERB_WIDE_M, TOP_Y),
      p(r, -0.12, TOP_Y),
      p(l, -0.12, TOP_Y),
      KERB,
    );
    const foot = TOP_Y - wide * FALL - 0.1;
    b.quad(
      p(l, wide, foot),
      p(r, wide, foot),
      p(r, KERB_WIDE_M, TOP_Y - 0.04),
      p(l, KERB_WIDE_M, TOP_Y - 0.04),
      GRASS,
    );
    // The corner that opens where the next stretch turns away.
    for (const end of [from, to]) {
      const sides = 6;
      for (let k = 0; k < sides; k += 1) {
        const on = (n: number, out: number, y: number): Point => {
          const turn = (n / sides) * Math.PI * 2;
          return local(end[0] + Math.sin(turn) * out, y, end[1] + Math.cos(turn) * out);
        };
        const mid = ((k + 0.5) / sides) * Math.PI * 2;
        if (isInRing(RING, end[0] + Math.sin(mid) * 1.4, end[1] + Math.cos(mid) * 1.4)) continue;
        b.triangle(
          on(k, KERB_WIDE_M, TOP_Y - 0.01),
          on(k + 1, KERB_WIDE_M, TOP_Y - 0.01),
          on(0, 0, TOP_Y - 0.01),
          KERB,
        );
        b.quad(
          on(k, wide, foot - 0.03),
          on(k + 1, wide, foot - 0.03),
          on(k + 1, KERB_WIDE_M, TOP_Y - 0.06),
          on(k, KERB_WIDE_M, TOP_Y - 0.06),
          GRASS,
        );
      }
    }
  }
  return {
    heightAt(x, z): number | null {
      if (x < BOX.minX - NEAR_M || x > BOX.maxX + NEAR_M) return null;
      if (z < BOX.minZ - NEAR_M || z > BOX.maxZ + NEAR_M) return null;
      let best: number | null = null;
      for (const { from, to, long, outX, outZ, wide } of banks) {
        const [dx, dz] = [x - from[0], z - from[1]];
        const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
        const along = Math.min(long, Math.max(0, dx * ux + dz * uz));
        const off = Math.hypot(dx - ux * along, dz - uz * along);
        if (off > wide || (off > 0.12 && dx * outX + dz * outZ < 0 && along > 0 && along < long))
          continue;
        const y = off < KERB_WIDE_M ? TOP_Y : TOP_Y - off * FALL;
        if (best === null || y > best) best = y;
      }
      return best;
    },
  };
}

/** The bed under somebody who wades in, or `null` where the city's ground is near enough. */
export function bedAt(host: WorldHost, x: number, z: number): number | null {
  if (!isInLagoon(x, z)) return null;
  const ground = host.groundAt(x, z);
  return ground < WATER_Y - 0.12 ? Math.max(ground, WATER_Y - WADES_M) : null;
}

/** Whether there is water enough for a swan. */
export const isDeep = (host: WorldHost, x: number, z: number): boolean =>
  isInLagoon(x, z) && host.groundAt(x, z) < WATER_Y - 0.3;
