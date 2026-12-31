/**
 * The top of Corona Heights. Its chert was laid down flat on a sea floor, in beds as thick as a
 * hand, and has been folded since: so the crag is drawn from its beds, which lean, and each of them
 * that is harder than the next is a ledge with a shade of its own.
 */

import { isInside } from '../outer/areas/inside.js';
import { paint } from '../park/parts.js';
import { boulder } from '../park/rocks.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { facingOut, outlined, solid, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { CORONA } from './greens-plan.js';
import { barrier, marks, toEdge, type GroundAt } from './lines.js';

const BEDS = [
  paint(0x8c4b3a),
  paint(0xa4604a),
  paint(0x74392f),
  paint(0xb57a5e),
  paint(0x91503f),
  paint(0x9d6552),
  paint(0x81433a),
] as const;
const LOOSE = [paint(0x9a5b45), paint(0x7d4a3c)] as const;
const FENCE = paint(0x8a6a4a);
const GRID_M = 0.78;
const BED_M = 0.62;

/** How high the crag stands at a place, `inM` from its edge: the highest of its slabs there. */
function riseAt(x: number, z: number, inM: number): number {
  let best = 0.25;
  for (const { from, to, highM, steep, back } of CORONA.slabs) {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    const along = ((x - from[0]) * dx + (z - from[1]) * dz) / long;
    // To the north-east of the crest it is more than 0.
    const off = ((x - from[0]) * dz - (z - from[1]) * dx) / long;
    const past = Math.max(0, -along, along - long);
    // Bites out of the crest, where whole blocks of it have gone.
    const crest =
      highM * (1 - 0.13 * Math.abs(Math.sin(along * 1.25 + highM))) - (along / long) * 0.5;
    best = Math.max(best, crest - (off > 0 ? off * steep : -off * back) - past * 1.7);
  }
  return Math.min(best, 0.3 + inM * 2.6);
}

/** How far up through the beds a point is: they dip to the south-west, and buckle. */
const bedAt = ([x, y, z]: Point): number =>
  (y - (x - CORONA.x) * 0.62 + (z - CORONA.z) * 0.42 + Math.sin(x * 0.4 + z * 0.5) * 0.3) / BED_M;

export function* crag(
  b: PlaceBuilder,
  groundAt: GroundAt,
  roll: () => number,
  solids: Blocker[],
): Building<void> {
  const outline = CORONA.crag;
  const [xs, zs] = [outline.map(([x]) => x), outline.map(([, z]) => z)];
  const [x0, z0] = [Math.min(...xs) - GRID_M, Math.min(...zs) - GRID_M];
  const cols = Math.ceil((Math.max(...xs) - x0) / GRID_M) + 2;
  const rows = Math.ceil((Math.max(...zs) - z0) / GRID_M) + 2;
  const points = Array.from({ length: cols * rows }, (_, i): Point | null => {
    const x = x0 + (i % cols) * GRID_M + (roll() - 0.5) * GRID_M * 0.3;
    const z = z0 + Math.floor(i / cols) * GRID_M + (roll() - 0.5) * GRID_M * 0.3;
    const near = toEdge(outline, x, z);
    const isIn = isInside(outline, x, z);
    if (!isIn && near > GRID_M * 1.25) return null;
    const ground = groundAt(x, z);
    if (!isIn) return [x, ground - 0.5, z];
    const high = riseAt(x, z, near) * (0.95 + roll() * 0.1);
    // Down to the ledge of its bed, most of the way.
    const bed = bedAt([x, high, z]);
    const ledge = high - (bed - Math.floor(bed)) * BED_M * 0.85;
    return [x, ground + Math.max(0.15, ledge), z];
  });
  const face = (p: Point | null, q: Point | null, r: Point | null): void => {
    if (p === null || q === null || r === null) return;
    const middle: Point = [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3 - 124, (p[2] + q[2] + r[2]) / 3]; // prettier-ignore
    const bed = Math.floor(bedAt(middle));
    b.triangle(p, q, r, BEDS[((bed % BEDS.length) + BEDS.length) % BEDS.length]!);
  };
  for (let row = 0; row + 1 < rows; row += 1) {
    for (let col = 0; col + 1 < cols; col += 1) {
      const at = row * cols + col;
      const [nw, ne, sw, se] = [points[at]!, points[at + 1]!, points[at + cols]!, points[at + cols + 1]!]; // prettier-ignore
      if ((row + col) % 2 === 0) {
        face(nw, sw, se);
        face(nw, se, ne);
      } else {
        face(nw, sw, ne);
        face(ne, sw, se);
      }
    }
    if (row % 6 === 5) yield;
  }
  solids.push(outlined(facingOut(outline), groundAt(CORONA.x, CORONA.z) + 4.5));
}

/** What broke off it, and the fence that keeps people from the cliff. */
export function* cragSlopes(
  b: PlaceBuilder,
  groundAt: GroundAt,
  roll: () => number,
  solids: Blocker[],
): Building<void> {
  for (const [cx, cz, wide] of CORONA.outcrops) {
    for (let n = 0; n < 9; n += 1) {
      const [turn, off] = [roll() * Math.PI * 2, n === 0 ? 0 : roll() ** 0.7 * wide];
      const [x, z] = [cx + Math.sin(turn) * off, cz + Math.cos(turn) * off * 0.6];
      const size = n === 0 ? 1.2 + wide * 0.09 : 0.35 + roll() * 0.8;
      const y = groundAt(x, z);
      boulder(b, x, y + size * 0.1, z, [size * 1.35, size * 0.7, size * 0.9], LOOSE, roll);
      if (size > 0.8) solids.push(solid({ x, y, z }, 0, 0, size * 1.8, size * 1.3, size * 0.7));
    }
    yield;
  }
  for (const line of CORONA.fences) {
    for (const [{ x, z, yawRad }, long] of marks(line, 2.4)) {
      const y = groundAt(x, z);
      const [nx, nz] = [x + Math.cos(yawRad) * long, z - Math.sin(yawRad) * long];
      const next = groundAt(nx, nz);
      strut(b, [x, y - 0.3, z], [x, y + 1.15, z], 0.14, FENCE);
      for (const up of [0.5, 0.98]) strut(b, [x, y + up, z], [nx, next + up, nz], 0.09, FENCE, 3);
    }
    const [x, z] = line.at(-1)!;
    strut(b, [x, groundAt(x, z) - 0.3, z], [x, groundAt(x, z) + 1.15, z], 0.14, FENCE);
    solids.push(...barrier(line, 0.2, 1.1, groundAt));
    yield;
  }
}
