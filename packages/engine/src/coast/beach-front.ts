/**
 * What stands along the top of the beach: the old sea wall with a painting on every panel, and the
 * park that the road south of Lincoln Way has become, with logs to sit on, hammocks, a ramp for
 * skateboards, a whale's tail and colours on the ground.
 */

import type { Point, Steel } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { DUNES_Z, shoreAt } from './coast-plan.js';
import { boulder, rod, wallPiece } from './masonry.js';
import { chance, mix, shade } from './part.js';
import { LANE_M, roadX } from './park-road.js';

type GroundAt = (x: number, z: number) => number;

const WALL = Object.freeze({ fromZ: 300, toZ: 1634, panelM: 7, thick: 0.55, gapEvery: 8 });
const CONCRETE = 0xc2bbad;
const BARE = coastCode(COAST_SURFACE.concrete);
const WORN = coastCode(COAST_SURFACE.concrete, 0.32);
/** How far from the water it runs, for places along it. */
const wallX = (z: number): number => {
  const inland =
    z < 600 ? 102 : z < 930 ? mix(102, 84, (z - 600) / 330) : z < 1560 ? 84 : mix(84, 100, (z - 1560) / 74); // prettier-ignore
  return shoreAt(z) + inland;
};

/** Draws on one panel: along it to the right, up it, both in metres. */
type Brush = (points: readonly (readonly [u: number, v: number])[], hex: number) => void;
type Motif = (brush: Brush, wide: number, high: number, seed: number) => void;

const disc = (brush: Brush, u: number, v: number, r: number, hex: number, from = 0, to = Math.PI * 2, sides = 12): void => {
  const n = Math.max(3, Math.round((sides * (to - from)) / (Math.PI * 2)));
  brush(Array.from({ length: n + (to - from > 6.2 ? 0 : 1) }, (_, k) => [u + Math.cos(from + ((to - from) * k) / n) * r, v + Math.sin(from + ((to - from) * k) / n) * r] as const), hex);
}; // prettier-ignore

const ground = (brush: Brush, wide: number, high: number, hex: number): void => {
  brush([[0, 0], [wide, 0], [wide, high], [0, high]], hex); // prettier-ignore
};

const MOTIFS: readonly Motif[] = Object.freeze([
  // The sun over waves.
  (brush, w, h, s) => {
    ground(brush, w, h, [0xf4b183, 0xf7d9a0, 0xf09a8a][s % 3]!);
    disc(brush, w * 0.62, h * 0.42, h * 0.34, 0xf6e27a);
    for (let row = 0; row < 3; row += 1) {
      for (let k = 0; k < 6; k += 1) {
        const u = (k + (row % 2) * 0.5) * (w / 6);
        const r = Math.min(w / 12, w - u - w / 12);
        if (r <= 0.1) continue;
        disc(brush, u + w / 12, 0.03 + (2 - row) * h * 0.13, h * 0.2, [0x1f5f86, 0x2f8aa8, 0x8ed0cf][2 - row]!, 0, Math.PI, 10); // prettier-ignore
      }
    }
  },
  // A whale.
  (brush, w, h) => {
    ground(brush, w, h, 0x2b6c93);
    disc(brush, w * 0.42, h * 0.3, h * 0.42, 0x16324a, 0, Math.PI, 14);
    brush([[w * 0.5, h * 0.3], [w * 0.8, h * 0.38], [w * 0.8, h * 0.5], [w * 0.52, h * 0.62]], 0x16324a); // prettier-ignore
    brush([[w * 0.78, h * 0.4], [w * 0.93, h * 0.72], [w * 0.83, h * 0.66], [w * 0.74, h * 0.76]], 0x16324a); // prettier-ignore
    disc(brush, w * 0.35, h * 0.42, 0.045, 0xf4efe4, 0, Math.PI * 2, 6);
    for (const k of [-1, 0, 1]) brush([[w * 0.42, h * 0.74], [w * 0.42 + k * 0.3 + 0.05, h * 0.93], [w * 0.42 + k * 0.3 - 0.05, h * 0.93]], 0xdff1f0); // prettier-ignore
  },
  // Big flowers.
  (brush, w, h, s) => {
    ground(brush, w, h, [0xf4e6c8, 0x243b52, 0x9cc9b3][s % 3]!);
    for (let k = 0; k < 4; k += 1) {
      const [u, v] = [w * (0.14 + k * 0.24), h * (0.45 + 0.14 * (k % 2))];
      const hex = [0xe4704a, 0xe9a13b, 0xc94f7c, 0xf4efe4][(k + s) % 4]!;
      brush([[u - 0.04, 0], [u + 0.04, 0], [u + 0.03, v], [u - 0.03, v]], 0x3f7a4c); // prettier-ignore
      for (let p = 0; p < 6; p += 1) {
        const a = (p / 6) * Math.PI * 2;
        disc(brush, u + Math.cos(a) * h * 0.13, v + Math.sin(a) * h * 0.13, h * 0.105, hex, 0, Math.PI * 2, 6); // prettier-ignore
      }
      disc(brush, u, v, h * 0.08, 0x5b3a22, 0, Math.PI * 2, 6);
    }
  },
  // Fish.
  (brush, w, h, s) => {
    ground(brush, w, h, [0x67b7b9, 0xf2c14e][s % 2]!);
    for (let k = 0; k < 5; k += 1) {
      const [u, v] = [w * (0.12 + k * 0.19), h * (0.3 + 0.36 * chance(k + s))];
      const hex = [0xe4502f, 0xf4efe4, 0x1f4f73, 0xd9548a][(k + s) % 4]!;
      brush([[u - 0.42, v], [u - 0.1, v - 0.22], [u + 0.2, v - 0.14], [u + 0.36, v], [u + 0.2, v + 0.14], [u - 0.1, v + 0.22]], hex); // prettier-ignore
      brush(
        [
          [u + 0.28, v],
          [u + 0.56, v - 0.2],
          [u + 0.56, v + 0.2],
        ],
        hex,
      );
      disc(brush, u - 0.24, v + 0.04, 0.035, 0x17181a, 0, Math.PI * 2, 5);
    }
  },
  // Hills and a red bridge.
  (brush, w, h) => {
    ground(brush, w, h, 0xbfdde2);
    disc(brush, w * 0.2, 0, h * 0.62, 0x4f7a4a, 0, Math.PI, 12);
    disc(brush, w * 0.8, 0, h * 0.5, 0x7c9a4f, 0, Math.PI, 12);
    const red = 0xc8452f;
    brush([[0, h * 0.26], [w, h * 0.26], [w, h * 0.31], [0, h * 0.31]], red); // prettier-ignore
    for (const u of [w * 0.32, w * 0.68]) brush([[u - 0.07, h * 0.08], [u + 0.07, h * 0.08], [u + 0.05, h * 0.86], [u - 0.05, h * 0.86]], red); // prettier-ignore
    for (let k = 0; k < 6; k += 1) {
      const sag = (t: number): number => h * (0.36 + 0.48 * (2 * t - 1) ** 2);
      const [a, b] = [k / 6, (k + 1) / 6];
      const [ua, ub] = [mix(w * 0.32, w * 0.68, a), mix(w * 0.32, w * 0.68, b)];
      brush([[ua, sag(a) - 0.03], [ub, sag(b) - 0.03], [ub, sag(b) + 0.03], [ua, sag(a) + 0.03]], red); // prettier-ignore
    }
  },
  // Stripes that bend.
  (brush, w, h, s) => {
    const inks = [0xe4704a, 0xf2c14e, 0x5aa6b4, 0x2f4a6d, 0xe9a7b4, 0xf4efe4];
    for (let row = 0; row < 5; row += 1) {
      for (let k = 0; k < 7; k += 1) {
        const y = (n: number, r: number): number => Math.min(h, Math.max(0, (h * r) / 5 + (r > 0 && r < 5 ? Math.sin(n * 1.1 + s) * 0.1 : 0))); // prettier-ignore
        const [a, b] = [(k / 7) * w, ((k + 1) / 7) * w];
        brush([[a, y(k, row)], [b, y(k + 1, row)], [b, y(k + 1, row + 1)], [a, y(k, row + 1)]], inks[(row + s) % 6]!); // prettier-ignore
      }
    }
  },
  // Birds over the sea.
  (brush, w, h, s) => {
    ground(brush, w, h, [0xe9d8c0, 0xf0b7a0][s % 2]!);
    brush([[0, 0], [w, 0], [w, h * 0.34], [0, h * 0.28]], 0x2f7f98); // prettier-ignore
    for (let k = 0; k < 6; k += 1) {
      const [u, v] = [w * (0.12 + k * 0.15), h * (0.52 + 0.3 * chance(k * 3 + s))];
      for (const side of [-1, 1]) {
        const [a, b] = [[u, v], [u + side * 0.34, v + 0.13]] as const; // prettier-ignore
        const c = [u + side * 0.16, v + 0.19] as const;
        brush(side > 0 ? [a, b, c] : [a, c, b], 0x26313d);
      }
    }
  },
]);

function* seaWall(steel: Steel, groundAt: GroundAt, solids: Blocker[]): Building<void> {
  const count = Math.floor((WALL.toZ - WALL.fromZ) / WALL.panelM);
  const topAt = (n: number): number => {
    const z = WALL.fromZ + n * WALL.panelM;
    const x = wallX(z);
    return Math.max(groundAt(x + 2, z) + 0.85, groundAt(x - 1.5, z) + 1.5);
  };
  for (let n = 0; n < count; n += 1) {
    if (n % 24 === 23) yield;
    const [z0, z1] = [WALL.fromZ + n * WALL.panelM, WALL.fromZ + (n + 1) * WALL.panelM];
    const [x0, x1] = [wallX(z0), wallX(z1)];
    const [t0, t1] = [topAt(n), topAt(n + 1)];
    const foot = Math.min(groundAt(x0 - 1, z0), groundAt(x1 - 1, z1), groundAt(x0 + 1, z0)) - 0.8;
    const isGap = n % WALL.gapEvery === 4;
    if (isGap || n === 0 || n === count - 1) {
      // A stout post on each side of the way down, with a cap.
      for (const [x, z, t] of [
        [x0, z0, t0],
        [x1, z1, t1],
      ] as const) {
        // prettier-ignore
        steel.of(BARE, () => {
        solids.push(wallPiece(steel, [x, z - 0.45], [x, z + 0.45], 0.9, foot, [t + 0.35, t + 0.35], CONCRETE)); // prettier-ignore
        wallPiece(steel, [x, z - 0.55], [x, z + 0.55], 1.1, t + 0.35, [t + 0.5, t + 0.5], shade(CONCRETE, 1.08)); // prettier-ignore
        });
      }
      if (isGap) continue;
    }
    const tint = shade(CONCRETE, 0.94 + chance(n) * 0.06);
    steel.of(WORN, () => {
      solids.push(
        wallPiece(steel, [x0, z0], [x1, z1], WALL.thick, foot, [t0, t1], tint, ['a', 'b', 'top']),
      );
      // The rounded head that throws the waves back.
      wallPiece(steel, [x0 - 0.12, z0], [x1 - 0.12, z1], WALL.thick + 0.24, [t0 - 0.16, t1 - 0.16], [t0 + 0.02, t1 + 0.02], shade(tint, 1.06), ['a', 'b']); // prettier-ignore
    });
    if (chance(n * 3 + 2) < 0.14) continue;
    // From the sand at the foot of it to under the head, on the side of the ocean.
    const long = Math.hypot(x1 - x0, z1 - z0);
    const [s0, s1] = [groundAt(x0 - 0.4, z0), groundAt(x1 - 0.4, z1)];
    const high = Math.min(t0 - s0, t1 - s1) - 0.18;
    if (high < 0.7) continue;
    let layer = 0;
    const brush: Brush = (points, hex) => {
      layer += 1;
      const on = points.map(([u, v]): Point => {
        const t = Math.min(1, Math.max(0, u / long));
        return [mix(x0, x1, t) - WALL.thick / 2 - 0.012 - layer * 0.0016, mix(s0, s1, t) + Math.min(high, Math.max(0, v)), mix(z0, z1, t)]; // prettier-ignore
      });
      for (let k = 1; k + 1 < on.length; k += 1) steel.tri(on[0]!, on[k]!, on[k + 1]!, hex);
    };
    MOTIFS[Math.floor(chance(n * 1.7) * MOTIFS.length)]!(brush, long, high, n);
  }
}

const LOG = 0xa08a6c;
function parkThing(
  steel: Steel,
  kind: number,
  x: number,
  z: number,
  side: number,
  groundAt: GroundAt,
): Blocker[] {
  const y = groundAt(x, z);
  const dark = shade(LOG, 0.55);
  if (kind === 0) {
    // Half a trunk on two short ones.
    rod(steel, [x, y + 0.42, z - 1.6], [x, y + 0.42, z + 1.6], 0.5, LOG, 7);
    steel.lid(Array.from({ length: 7 }, (_, n): Point => [x + Math.cos((n / 7) * 6.283) * 0.24, y + 0.42 + Math.sin((n / 7) * 6.283) * 0.24, z + 1.6]), 0xd3bd94); // prettier-ignore
    steel.lid(Array.from({ length: 7 }, (_, n): Point => [x - Math.cos((n / 7) * 6.283) * 0.24, y + 0.42 + Math.sin((n / 7) * 6.283) * 0.24, z - 1.6]), 0xd3bd94); // prettier-ignore
    for (const s of [-1, 1]) steel.bar([x - 0.35, y + 0.1, z + s], [x + 0.35, y + 0.1, z + s], 0.3, dark, 5); // prettier-ignore
    return [{ minX: x - 0.3, maxX: x + 0.3, minZ: z - 1.6, maxZ: z + 1.6, maxY: y + 0.6 }];
  }
  if (kind === 1) {
    // Hammocks between posts.
    const inks = [0xe4704a, 0x2f8a98, 0xf2c14e];
    for (let k = 0; k < 4; k += 1) rod(steel, [x, y - 0.3, z + (k - 1.5) * 3], [x, y + 2, z + (k - 1.5) * 3], 0.2, dark, 6); // prettier-ignore
    for (let k = 0; k < 3; k += 1) {
      const from = z + (k - 1.5) * 3;
      const sag = (t: number): number => y + 1.45 - Math.sin(t * Math.PI) * 0.85;
      for (let p = 0; p < 6; p += 1) {
        const [a, b] = [p / 6, (p + 1) / 6];
        const [wa, wb] = [0.04 + Math.sin(a * Math.PI) * 0.42, 0.04 + Math.sin(b * Math.PI) * 0.42];
        const hex = p % 2 === 0 ? inks[k]! : shade(inks[k]!, 0.88);
        const ring: readonly Point[] = [[x - wa, sag(a) + wa * 0.3, from + a * 3], [x - wb, sag(b) + wb * 0.3, from + b * 3], [x + wb, sag(b) + wb * 0.3, from + b * 3], [x + wa, sag(a) + wa * 0.3, from + a * 3]]; // prettier-ignore
        steel.quad(ring[0]!, ring[1]!, ring[2]!, ring[3]!, hex);
        steel.quad(ring[3]!, ring[2]!, ring[1]!, ring[0]!, shade(hex, 0.8));
      }
    }
    return [-1.5, -0.5, 0.5, 1.5].map((k) => ({ minX: x - 0.1, maxX: x + 0.1, minZ: z + k * 3 - 0.1, maxZ: z + k * 3 + 0.1, maxY: y + 2 })); // prettier-ignore
  }
  if (kind === 2) {
    // The tail of a whale that is going down, in ribs of driftwood.
    const ink = 0x35505c;
    const arc = (t: number): Point => [x, y + 0.2 + t * 2.7, z + Math.sin(t * 2.4) * 0.25];
    for (let k = 0; k < 5; k += 1) steel.bar(arc(k / 5), arc((k + 1) / 5), mix(1.1, 0.42, (k + 1) / 5), shade(ink, 0.9 + k * 0.04), 8); // prettier-ignore
    const [, top, tz] = arc(1);
    for (const s of [-1, 1]) {
      const tip: Point = [x, top + 1, tz + s * 2.1];
      const inner: Point = [x, top + 0.42, tz + s * 0.3];
      const low: Point = [x, top + 0.15, tz + s * 1.3];
      const root: Point = [x, top - 0.35, tz];
      for (const off of [-0.09, 0.09]) {
        const move = ([px, py, pz]: Point): Point => [px + off, py, pz];
        const ring = [move(root), move(low), move(tip), move(inner)];
        if (s * off < 0) ring.reverse();
        steel.quad(ring[0]!, ring[1]!, ring[2]!, ring[3]!, off < 0 ? ink : shade(ink, 0.85));
      }
    }
    return [{ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, maxY: y + 3 }];
  }
  // A quarter pipe with its back to the dunes.
  const ply = 0xd8b98a;
  const rows = 6;
  const at = (n: number): readonly [number, number] => {
    const t = (n / rows) * 1.35;
    return [x + side * (-2 + Math.sin(t) * 2), y + 0.02 + (1 - Math.cos(t)) * 1.75];
  };
  for (let n = 0; n < rows; n += 1) {
    const [[xa, ya], [xb, yb]] = [at(n), at(n + 1)];
    const ring: Point[] = [[xa, ya, z + 2.4], [xb, yb, z + 2.4], [xb, yb, z - 2.4], [xa, ya, z - 2.4]]; // prettier-ignore
    if (side < 0) ring.reverse();
    steel.quad(ring[0]!, ring[1]!, ring[2]!, ring[3]!, shade(ply, 0.92 + n * 0.03));
    for (const s of [-1, 1]) {
      const wall: Point[] = [[xa, y - 0.2, z + s * 2.4], [xb, y - 0.2, z + s * 2.4], [xb, yb, z + s * 2.4], [xa, ya, z + s * 2.4]]; // prettier-ignore
      if (s * side < 0) wall.reverse();
      steel.quad(wall[0]!, wall[1]!, wall[2]!, wall[3]!, 0x2f6d86);
    }
  }
  const [bx, by] = at(rows);
  const back: Point[] = [[bx, y - 0.2, z + 2.4], [bx, y - 0.2, z - 2.4], [bx, by, z - 2.4], [bx, by, z + 2.4]]; // prettier-ignore
  if (side < 0) back.reverse();
  steel.quad(back[0]!, back[1]!, back[2]!, back[3]!, 0x9a7d54);
  return [{ minX: bx - 0.5, maxX: bx + 0.5, minZ: z - 2.4, maxZ: z + 2.4, maxY: by }];
}

/** Colours on the road, which nobody drives on any more. */
function paintedRoad(steel: Steel, z: number, seed: number, groundAt: GroundAt): void {
  const x = roadX(z) + (seed % 2 === 0 ? LANE_M : -LANE_M);
  const inks = [0xe4704a, 0xf2c14e, 0x4aa3a8, 0xf4efe4, 0xd9548a];
  for (let ring = 0; ring < 4; ring += 1) {
    const [r0, r1] = [ring * 0.62, (ring + 1) * 0.62];
    const on = (r: number, a: number): Point => {
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      return [px, groundAt(px, pz) + 0.1, pz];
    };
    for (let k = 0; k < 16; k += 1) {
      const [a, b] = [(k / 16) * Math.PI * 2, ((k + 1) / 16) * Math.PI * 2];
      if (ring % 2 === 1 && k % 2 === 0) continue;
      const ink = inks[(ring + seed) % 5]!;
      if (ring === 0) steel.tri(on(0, a), on(r1, b), on(r1, a), ink);
      else steel.quad(on(r0, b), on(r1, b), on(r1, a), on(r0, a), ink);
    }
  }
}

/** Two carriageways with a yellow line down each: what tells a road from a path. */
function road(steel: Steel, groundAt: GroundAt): void {
  const EVERY = 4;
  const HALF = 3;
  const lift = 0.06;
  for (const lane of [-LANE_M, LANE_M]) {
    const across = [-HALF, 0, HALF];
    const row = (z: number): Point[] => across.map((u): Point => {
      const x = roadX(z) + lane + u;
      return [x, groundAt(x, z) + lift, z];
    }); // prettier-ignore
    let before = row(DUNES_Z.from);
    let n = 0;
    for (let z = DUNES_Z.from + EVERY; z <= DUNES_Z.to; z += EVERY) {
      const after = row(z);
      const hex = shade(0x6b6a70, 0.92 + chance(n + lane) * 0.14);
      for (let k = 0; k < 2; k += 1) steel.quad(before[k]!, after[k]!, after[k + 1]!, before[k + 1]!, hex); // prettier-ignore
      if (n % 2 === 0) {
        const [a, b] = [before[1]!, after[1]!];
        steel.quad([a[0] - 0.09, a[1] + 0.015, a[2]], [b[0] - 0.09, b[1] + 0.015, b[2]], [b[0] + 0.09, b[1] + 0.015, b[2]], [a[0] + 0.09, a[1] + 0.015, a[2]], 0xd9b23c); // prettier-ignore
      }
      before = after;
      n += 1;
    }
  }
}

export function* beachFront(steel: Steel, groundAt: GroundAt): Building<Blocker[]> {
  const solids: Blocker[] = [];
  yield* seaWall(steel, groundAt, solids);
  yield;
  road(steel, groundAt);
  yield;
  let n = 0;
  for (let z = DUNES_Z.from + 25; z < DUNES_Z.to - 30; z += 34) {
    const side = n % 2 === 0 ? -1 : 1;
    solids.push(...parkThing(steel, [0, 1, 0, 3, 0, 2][n % 6]!, roadX(z) + side * 11.2, z, side, groundAt)); // prettier-ignore
    if (n % 3 === 1) paintedRoad(steel, z + 15, n, groundAt);
    n += 1;
    if (n % 6 === 0) yield;
  }
  // Where the cars have to turn off: big stones across the road.
  for (let k = -3; k <= 3; k += 1) {
    const [x, z] = [roadX(DUNES_Z.from) + k * 2.9, DUNES_Z.from - 4];
    steel.of(BARE, () => {
      boulder(steel, [x, groundAt(x, z) - 0.1, z], 0.75, 0.9, 0xa59a88, k + 5);
    });
    solids.push({ minX: x - 0.55, maxX: x + 0.55, minZ: z - 0.55, maxZ: z + 0.55, maxY: groundAt(x, z) + 0.9 }); // prettier-ignore
  }
  return solids;
}
