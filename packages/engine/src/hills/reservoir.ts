/** Sunset Reservoir: the roof with 24,000 sun panels on it, the bare one beside it, and the fence. */

import { DARK_STONE, IRON, paint, PALE_STONE, STONE } from '../park/parts.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { facingOut, outlined, strut } from '../sights/shapes.js';
import type { Corners } from '../outer/areas/area.js';
import type { Blocker } from '../world/blockers.js';
import { RESERVOIR } from './hills-plan.js';

const { roofY, north, south, fence } = RESERVOIR;
/** The streets round it, and so the rows of panels, are this far off the points of the compass. */
const TURN = 0.053;
const [COS, SIN] = [Math.cos(TURN), Math.sin(TURN)];
const ROW_M = 3.6;
const TABLE_M = 12.6;
const GAP_M = 0.7;
const EDGE_M = 5;
const PANELS = [paint(0x24364f), paint(0x2a3f5c), paint(0x203049)] as const;
const FRAME = paint(0xaab3b8);
const KERB_HIGH = 0.55;
const FENCE_HIGH = 2.3;

/** Along the streets and across them, from the middle of a roof, and back again. */
const along = ([x, z]: readonly [number, number]): readonly [number, number] => [
  (x - RESERVOIR.x) * COS - (z - RESERVOIR.z) * SIN,
  (x - RESERVOIR.x) * SIN + (z - RESERVOIR.z) * COS,
];
const back = (u: number, v: number): readonly [number, number] => [
  RESERVOIR.x + u * COS + v * SIN,
  RESERVOIR.z - u * SIN + v * COS,
];

/** From where to where a line across an outline lies in it. The two roofs are never cut twice. */
export function spanAt(corners: Corners, v: number): readonly [number, number] | null {
  const cuts: number[] = [];
  corners.forEach((corner, n) => {
    const [au, av] = along(corner);
    const [bu, bv] = along(corners.at(n - 1)!);
    if (av > v !== bv > v) cuts.push(au + ((bu - au) * (v - av)) / (bv - av));
  });
  return cuts.length < 2 ? null : [Math.min(...cuts), Math.max(...cuts)];
}

/** Every table of panels: where it begins and ends along its row. */
export function* tables(): Generator<{
  readonly v: number;
  readonly u0: number;
  readonly u1: number;
}> {
  const across = north.map((corner) => along(corner)[1]);
  const [first, last] = [Math.min(...across) + EDGE_M, Math.max(...across) - EDGE_M];
  for (let v = first; v < last; v += ROW_M) {
    const [here, next] = [spanAt(north, v - 1), spanAt(north, v + 2)];
    if (here === null || next === null) continue;
    const [from, to] = [Math.max(here[0], next[0]) + EDGE_M, Math.min(here[1], next[1]) - EDGE_M];
    // Tables of neighbouring rows stand one behind the other, with lanes to walk between them.
    for (let n = Math.ceil(from / TABLE_M); (n + 1) * TABLE_M <= to; n += 1)
      yield { v, u0: n * TABLE_M, u1: (n + 1) * TABLE_M - GAP_M };
  }
}

/** The roofs and all that is on them. They are level, so nothing of the ground has to be known. */
export function* roofs(b: PlaceBuilder): Building<void> {
  let made = 0;
  for (const { v, u0, u1 } of tables()) {
    const at = (u: number, w: number, up: number): Point => {
      const [x, z] = back(u, w);
      return [x, roofY + up, z];
    };
    const [low, high] = [0.5, 1.15];
    const [front, rear] = [v + 1.9, v];
    const wears = PANELS[(made * 7 + Math.floor(made / 5)) % PANELS.length] ?? PANELS[0];
    const middle = (u0 + u1) / 2;
    b.quad(at(u0, front, low), at(middle, front, low), at(middle, rear, high), at(u0, rear, high), wears); // prettier-ignore
    b.quad(at(middle + 0.12, front, low), at(u1, front, low), at(u1, rear, high), at(middle + 0.12, rear, high), wears); // prettier-ignore
    b.quad(at(u1, rear, 0), at(u0, rear, 0), at(u0, rear, high), at(u1, rear, high), FRAME);
    b.quad(at(u0, front, low - 0.12), at(u1, front, low - 0.12), at(u1, front, low), at(u0, front, low), FRAME); // prettier-ignore
    made += 1;
    if (made % 60 === 0) yield;
  }
  for (const ring of [north, south])
    ring.forEach((from, n) => {
      const to = ring[(n + 1) % ring.length]!;
      strut(b, [from[0], roofY + KERB_HIGH / 2 - 0.1, from[1]], [to[0], roofY + KERB_HIGH / 2 - 0.1, to[1]], KERB_HIGH, PALE_STONE); // prettier-ignore
    });
  yield;
  // The seams of the concrete, and in rows the hatches and the pipes the tank breathes through.
  for (let v = 30; v < 175; v += 24) {
    const span = spanAt(south, v);
    if (span === null) continue;
    const [u0, u1] = [span[0] + 4, span[1] - 4];
    const [a, c] = [back(u0, v), back(u1, v)];
    strut(b, [a[0], roofY + 0.02, a[1]], [c[0], roofY + 0.02, c[1]], 0.16, DARK_STONE, 3);
    for (let u = Math.ceil(u0 / 24) * 24 + 8; u < u1 - 8; u += 24) {
      const [x, z] = back(u, v + 9);
      const isHatch = Math.round(u / 24 + v / 24) % 3 === 0;
      b.at(x, roofY, z, TURN, () => {
        if (isHatch) {
          b.box(0, 0, 0, 2, 0.55, 2, STONE);
          b.box(0, 0.55, 0, 2.2, 0.12, 2.2, FRAME);
        } else {
          b.tin(0, 0, 0, 0.16, 0.16, 0.8, FRAME, { sides: 6, top: null });
          b.tin(0, 0.8, 0, 0.42, 0.16, 0.26, FRAME, { sides: 6 });
        }
      });
    }
  }
}

/** Nobody walks through a table of panels. They lie low enough to be climbed on from the air. */
export function tableSolids(): Blocker[] {
  return [...tables()].map(({ v, u0, u1 }) =>
    outlined(
      facingOut([back(u0, v), back(u1, v), back(u1, v + 1.9), back(u0, v + 1.9)]),
      roofY + 1.15,
    ),
  );
}

const POST_EVERY_M = 6;
const WIRE = paint(0x8d9793);

/** Chain link along the edge of the plateau. The gate stands open. */
export function* fenceRound(
  b: PlaceBuilder,
  groundAt: (x: number, z: number) => number,
  solids: Blocker[],
): Building<void> {
  for (let n = 1; n < fence.length; n += 1) {
    const [from, to] = [fence[n]!, fence[(n + 1) % fence.length]!];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const posts = Math.max(1, Math.round(long / POST_EVERY_M));
    const at = (k: number): Point => {
      const [x, z] = [from[0] + ((to[0] - from[0]) * k) / posts, from[1] + ((to[1] - from[1]) * k) / posts]; // prettier-ignore
      return [x, groundAt(x, z), z];
    };
    for (let k = 0; k <= posts; k += 1) {
      const [x, y, z] = at(k);
      strut(b, [x, y - 0.3, z], [x, y + FENCE_HIGH, z], 0.09, IRON, 3);
      if (k === posts) continue;
      const [nx, ny, nz] = at(k + 1);
      for (const up of [0.12, FENCE_HIGH])
        strut(b, [x, y + up, z], [nx, ny + up, nz], 0.06, WIRE, 3);
      // A few of the wires stand for all of them.
      for (let w = 0; w < 4; w += 1) {
        const [s, t] = [w / 4, (w + 1) / 4];
        const p = (share: number, up: number): Point => [x + (nx - x) * share, y + (ny - y) * share + up, z + (nz - z) * share]; // prettier-ignore
        strut(b, p(s, 0.12), p(t, FENCE_HIGH), 0.025, WIRE, 3);
        strut(b, p(s, FENCE_HIGH), p(t, 0.12), 0.025, WIRE, 3);
      }
    }
    const [ux, uz] = [((to[0] - from[0]) / long) * 0.12, ((to[1] - from[1]) / long) * 0.12];
    const top = Math.max(at(0)[1], at(posts)[1]) + FENCE_HIGH;
    solids.push(
      outlined(
        facingOut([
          [from[0] + uz, from[1] - ux],
          [to[0] + uz, to[1] - ux],
          [to[0] - uz, to[1] + ux],
          [from[0] - uz, from[1] + ux],
        ]),
        top,
      ),
    );
    yield;
  }
  // Both leaves of the gate, pushed back against the bushes.
  for (const [n, turn] of [[0, 1.9], [1, 0.9]] as const) {
    const [x, z] = fence[n]!;
    b.at(x, groundAt(x, z), z, turn, () => {
      for (const up of [0.15, 1.2, 2.2]) strut(b, [0, up, 0], [3.6, up, 0], 0.07, WIRE, 3);
      for (const out of [0, 1.8, 3.6]) strut(b, [out, 0.1, 0], [out, 2.2, 0], 0.07, IRON, 3);
    });
  } // prettier-ignore
}
