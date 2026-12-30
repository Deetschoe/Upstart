/**
 * The Cliff House as it stands today: a cream box with tall windows between pilasters over the
 * surf, a wing of blue glass beside it, a terrace on the rock below, and on that the camera obscura,
 * built like a camera. No name on any of it.
 */

import type { Point, Steel } from '../bridge/steel.js';
import { COAST_SURFACE, coastCode } from '../render/coast-shader.js';
import type { Blocker } from '../world/blockers.js';
import { CLIFF_HOUSE, isIn, type Box } from './coast-plan.js';
import { block, boulder, brokenWall, wallPiece } from './masonry.js';
import { blend, chance, mix, shade } from './part.js';

const { floorY, terraceY, body, wing, terrace, obscura } = CLIFF_HOUSE;
const CREAM = 0xeee8d8;
const TRIM = 0xfaf7ee;
const GLASS = 0x5f7f8e;
const BLUE = 0x86b2c4;
const ROOF = 0xb7b2a6;
const PAVING = 0xb9ab92;
const STONE = 0x75644f;
const EVENING = 0xffc27a;

/** The box of the camera, how high it is, and how thick its walls are. */
export const CAMERA = Object.freeze({ half: 4.5, high: 4.2, thick: 0.4, doorHalf: 0.9, doorZ: 0 });
export const CAMERA_BOX: Box = Object.freeze({
  x0: obscura.x - CAMERA.half,
  x1: obscura.x + CAMERA.half,
  z0: obscura.z - CAMERA.half,
  z1: obscura.z + CAMERA.half,
});

/** Down from the street to the terrace. */
const STAIRS = Object.freeze({ x0: -8346, x1: -8315.5, z0: 68.4, z1: 71.6, topY: 21.7 });
const stairsY = (x: number): number =>
  mix(terraceY, STAIRS.topY, (x - STAIRS.x0) / (STAIRS.x1 - STAIRS.x0));

/** What one stands on, wherever the hill is not higher. */
export function cliffFloor(x: number, z: number): number | null {
  if (isIn(terrace, x, z)) return terraceY;
  if (x >= STAIRS.x0 && x < STAIRS.x1 && z > STAIRS.z0 && z < STAIRS.z1) return stairsY(x);
  return null;
}

type Flat = readonly [x: number, z: number];

/** A wall with windows between pilasters, from `a` to `b` with its face on the right hand side. */
function windows(
  steel: Steel,
  a: Flat,
  b: Flat,
  bays: number,
  storeys: readonly (readonly [sill: number, head: number])[],
  [foot, head]: readonly [number, number],
  pane: number,
): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const [ox, oz] = [-uz, ux];
  const at = (along: number, y: number, out: number): Point => [
    a[0] + ux * along + ox * out, y, a[1] + uz * along + oz * out,
  ]; // prettier-ignore
  const wide = long / bays;
  const face = (s0: number, s1: number, y0: number, y1: number, out: number, hex: number): void =>
    steel.quad(at(s0, y0, out), at(s1, y0, out), at(s1, y1, out), at(s0, y1, out), hex);
  steel.of(coastCode(COAST_SURFACE.wall, 0.4), () => {
    face(0, long, foot, head, 0, CREAM);
  });
  for (let n = 0; n <= bays; n += 1) {
    const s = Math.min(long - 0.35, Math.max(0.35, n * wide));
    const [l, r] = [s - 0.35, s + 0.35];
    face(l, r, foot, head, 0.28, TRIM);
    steel.quad(at(l, foot, 0), at(l, foot, 0.28), at(l, head, 0.28), at(l, head, 0), shade(TRIM, 0.8)); // prettier-ignore
    steel.quad(at(r, foot, 0.28), at(r, foot, 0), at(r, head, 0), at(r, head, 0.28), shade(TRIM, 0.8)); // prettier-ignore
  }
  for (const [y0, y1] of storeys) {
    for (let n = 0; n < bays; n += 1) {
      const [l, r] = [n * wide + 0.55, (n + 1) * wide - 0.55];
      const ink = shade(pane, 0.86 + chance(n * 3 + y0) * 0.28);
      steel.lit(() => 0.35 + 1.1 * chance(n * 7 + y0), EVENING, () => face(l, r, y0, y1, 0.05, ink)); // prettier-ignore
      // One post and one bar in each.
      const m = (l + r) / 2;
      face(m - 0.06, m + 0.06, y0, y1, 0.1, TRIM);
      face(l, r, mix(y0, y1, 0.7) - 0.05, mix(y0, y1, 0.7) + 0.05, 0.1, TRIM);
    }
  }
}

/** All round a box. The sides are given their number of bays: south, east, north and west. */
function house(
  steel: Steel,
  { x0, z0, x1, z1 }: Box,
  bays: readonly [number, number, number, number],
  west: readonly (readonly [number, number])[],
  east: readonly (readonly [number, number])[],
  [foot, head]: readonly [number, number],
  pane: number,
): void {
  const ring: readonly Flat[] = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]; // prettier-ignore
  ring.forEach((a, n) => {
    const b = ring[(n + 1) % 4]!;
    windows(steel, a, b, bays[n]!, n === 1 ? east : west, [n === 1 ? floorY - 3 : foot, head], pane); // prettier-ignore
  });
  // The cornice stands out all round, and the roof lies behind a low parapet.
  block(steel, [x0 - 0.6, head, z0 - 0.6], [x1 + 0.6, head + 0.55, z1 + 0.6], TRIM, ROOF);
  const lid = head + 0.55;
  for (const [a, b] of ring.map((a, n) => [a, ring[(n + 1) % 4]!] as const)) {
    wallPiece(steel, a, b, 0.3, lid, [lid + 0.7, lid + 0.7], CREAM);
  }
  steel.quad([x0 - 0.6, head, z0 - 0.6], [x1 + 0.6, head, z0 - 0.6], [x1 + 0.6, head, z1 + 0.6], [x0 - 0.6, head, z1 + 0.6], shade(TRIM, 0.7)); // prettier-ignore
}

/** What the house and the terrace stand on: ledges of rock down into the surf. */
function cliff(steel: Steel): void {
  for (let n = 0; n < 34; n += 1) {
    const z = mix(-20, 78, (n + chance(n) * 0.6) / 34);
    const x = z > 44 ? -8374 : -8358;
    const r = 4 + chance(n + 5) * 3.6;
    const down = chance(n + 9);
    boulder(steel, [x - 1 - down * 7, -1.4, z], r, 5 + (1 - down) * 8.5, blend(STONE, 0x4a4138, chance(n + 2)), n * 9, 0.7); // prettier-ignore
  }
  // On south, where the cliff sinks to the sand.
  for (let n = 0; n < 15; n += 1) {
    const k = (n + chance(n * 3)) / 15;
    const r = 5.5 - k * 2.4;
    boulder(steel, [mix(-8358, -8310, k) - chance(n + 1) * 3, -1.2, mix(80, 128, k)], r, mix(12, 3.5, k) * (0.8 + chance(n) * 0.35), blend(STONE, 0x4a4138, chance(n + 6)), n * 11, 0.8); // prettier-ignore
  }
  // The survey ends in a step where the rock goes down to the beach: loose blocks lie along it.
  for (let n = 0; n < 11; n += 1) {
    const z = mix(58, 132, (n + chance(n + 41) * 0.7) / 11);
    boulder(steel, [mix(-8378, -8352, Math.min(1, (z - 58) / 50)), -1.2, z], 2.6 + chance(n + 43) * 2.4, 3.4 + chance(n + 47) * 3, blend(STONE, 0x5a4c3a, chance(n + 49)), n * 17, 0.85); // prettier-ignore
  }
  // Its corner to the sea is the highest step, so rock leans against it nearly to the top.
  for (let n = 0; n < 9; n += 1) {
    const k = n / 8;
    const [x, z] = k < 0.45 ? [-8374.5, mix(64, 84, k / 0.45)] : [mix(-8372, -8346, (k - 0.45) / 0.55), 86.5]; // prettier-ignore
    boulder(steel, [x, -1.2, z], 3.6 + chance(n + 61), mix(14.5, 9, k) * (0.86 + chance(n + 63) * 0.16), blend(STONE, 0x5a4c3a, chance(n + 67)), n * 23, 0.86); // prettier-ignore
  }
  for (let n = 0; n < 16; n += 1) {
    const z = mix(-12, 50, n / 15);
    boulder(steel, [-8350.5 - chance(n) * 3, 8, z], 4.5, 8 + chance(n + 1) * 3.5, blend(STONE, 0x8a7657, chance(n + 4)), n * 13); // prettier-ignore
  }
}

/** The camera: a box, a dark lens as big as a cart wheel that looks out to sea, and the hood on top. */
function camera(steel: Steel): void {
  const { x, z } = obscura;
  const { half, high, thick, doorHalf } = CAMERA;
  const [y0, y1] = [terraceY, terraceY + high];
  const [out, dark] = [0xe9dcb8, 0x1a1c1f];
  const sides: readonly (readonly [Flat, Flat])[] = [
    [[x - half, z + half], [x + half, z + half]],
    [[x + half, z + half], [x + half, z + doorHalf]],
    [[x + half, z - doorHalf], [x + half, z - half]],
    [[x + half, z - half], [x - half, z - half]],
    [[x - half, z - half], [x - half, z + half]],
  ]; // prettier-ignore
  for (const [a, b] of sides) {
    steel.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], out);
    // A dark band round the middle, as on a camera one holds in the hand.
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ox, oz] = [(-(b[1] - a[1]) / long) * 0.04, ((b[0] - a[0]) / long) * 0.04];
    const p = (f: Flat, y: number): Point => [f[0] + ox, y, f[1] + oz];
    steel.quad(p(a, y0 + 0.5), p(b, y0 + 0.5), p(b, y1 - 1.1), p(a, y1 - 1.1), 0x3a4650);
  }
  // Over the door and in its reveals.
  const east = x + half;
  const lintel = y0 + 2.4;
  steel.quad([east, lintel, z + doorHalf], [east, lintel, z - doorHalf], [east, y1, z - doorHalf], [east, y1, z + doorHalf], out); // prettier-ignore
  steel.quad([east - thick, y0, z + doorHalf], [east, y0, z + doorHalf], [east, lintel, z + doorHalf], [east - thick, lintel, z + doorHalf], dark); // prettier-ignore
  steel.quad([east, y0, z - doorHalf], [east - thick, y0, z - doorHalf], [east - thick, lintel, z - doorHalf], [east, lintel, z - doorHalf], dark); // prettier-ignore
  block(steel, [x - half - 0.25, y1, z - half - 0.25], [x + half + 0.25, y1 + 0.35, z + half + 0.25], 0xf4eedd, 0xc9bfa5); // prettier-ignore
  const ring = (r: number, west: number): Point[] =>
    Array.from({ length: 14 }, (_, n) => {
      const turn = (n / 14) * Math.PI * 2;
      return [west, y0 + 2.05 + Math.sin(turn) * r, z - Math.cos(turn) * r];
    });
  const face = x - half;
  steel.walls(ring(1.75, face), ring(1.6, face - 1.1), 0x22262b);
  steel.walls(ring(1.6, face - 1.1), ring(1.2, face - 0.7), 0xd9d2bd);
  steel.lid(ring(1.2, face - 0.7), 0x2b4a63);
  // The shutter button, the finder, and the little house with the mirror in it.
  block(steel, [x + 1.9, y1 + 0.35, z + 1.6], [x + 2.9, y1 + 0.75, z + 2.6], 0xc4472f);
  block(steel, [x - 0.9, y1 + 0.35, z - 0.9], [x + 0.9, y1 + 1.3, z + 0.9], 0xe9dcb8, 0xc9bfa5);
  const hood = (r: number, y: number): Point[] =>
    [0, 1, 2, 3, 4, 5].map((n) => [x + Math.cos((-n * Math.PI) / 3) * r, y, z + Math.sin((-n * Math.PI) / 3) * r]); // prettier-ignore
  steel.walls(hood(0.85, y1 + 1.3), hood(0.7, y1 + 1.9), 0xf4eedd);
  steel.walls(hood(1, y1 + 1.9), hood(0.05, y1 + 2.8), 0xb0452f);
}

function parapets(steel: Steel): Blocker[] {
  const { x0, z0, x1, z1 } = terrace;
  const rail = (a: Flat, b: Flat): Blocker =>
    wallPiece(steel, a, b, 0.35, terraceY - 0.4, [terraceY + 0.95, terraceY + 0.95], 0xd8d0bd);
  const solids = [
    rail([x0 + 0.2, z0 + 4], [x0 + 0.2, z1]),
    rail([x0, z1 - 0.2], [x1, z1 - 0.2]),
    rail([x1 - 0.2, z1], [x1 - 0.2, STAIRS.z1]),
    rail([x1 - 0.2, STAIRS.z0], [x1 - 0.2, z0 + 3]),
  ];
  // The retaining wall under it, down to the rock.
  const low = 6;
  for (const [a, b] of [[[x0, z0], [x0, z1]], [[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]]] as const) {
    steel.quad([a[0], low, a[1]], [b[0], low, b[1]], [b[0], terraceY, b[1]], [a[0], terraceY, a[1]], shade(PAVING, 0.78)); // prettier-ignore
  } // prettier-ignore
  for (let i = 0; i < 6; i += 1) {
    for (let j = 0; j < 6; j += 1) {
      const [ax, bx] = [mix(x0, x1, i / 6), mix(x0, x1, (i + 1) / 6)];
      const [az, bz] = [mix(z0, z1, j / 6), mix(z0, z1, (j + 1) / 6)];
      const ink = shade(PAVING, 0.98 + chance(i * 5 + j) * 0.03);
      steel.quad([ax, terraceY, bz], [bx, terraceY, bz], [bx, terraceY, az], [ax, terraceY, az], ink); // prettier-ignore
    }
  }
  return solids;
}

function stairs(steel: Steel): Blocker[] {
  const { x0, x1, z0, z1 } = STAIRS;
  const count = 28;
  for (let n = 0; n < count; n += 1) {
    const [a, b] = [mix(x0, x1, n / count), mix(x0, x1, (n + 1) / count)];
    const y = stairsY((a + b) / 2);
    block(steel, [a, y - 2.4, z0], [b, y, z1], shade(PAVING, 0.88), shade(PAVING, 1.04));
  }
  const solids: Blocker[] = [];
  for (const z of [z0 - 0.15, z1 + 0.15]) {
    for (let n = 0; n < 7; n += 1) {
      const [a, b] = [mix(x0, x1, n / 7), mix(x0, x1, (n + 1) / 7)];
      solids.push(wallPiece(steel, [a, z], [b, z], 0.3, stairsY(a) - 7.5, [stairsY(a) + 0.95, stairsY(b) + 0.95], CREAM)); // prettier-ignore
    }
  }
  return solids;
}

/** The white wall that stands up through the roof, the lift, and the little windmill for power. */
function extras(steel: Steel): Blocker[] {
  const top = floorY + 6.4;
  block(steel, [wing.x0 - 0.8, 14, 13.4], [wing.x1 + 1.4, top + 5.4, 14.6], TRIM);
  block(steel, [-8327.4, floorY - 2, -3], [-8323.6, floorY + 4.6, 1], CREAM, ROOF);
  steel.lit(
    () => 1,
    EVENING,
    () => {
      steel.quad([-8323.55, floorY + 0.2, 0.2], [-8323.55, floorY + 0.2, -2.2], [-8323.55, floorY + 2.6, -2.2], [-8323.55, floorY + 2.6, 0.2], GLASS); // prettier-ignore
    },
  );
  const [mx, mz] = [-8336, -8];
  steel.bar([mx, top, mz], [mx, top + 5, mz], 0.2, TRIM, 5);
  for (let n = 0; n < 12; n += 1) {
    const at = (k: number, side: number): Point => {
      const turn = (k / 12) * Math.PI * 1.6 + side * Math.PI;
      return [mx + Math.cos(turn) * 0.75, top + 2.2 + (k / 12) * 3.2, mz + Math.sin(turn) * 0.75];
    };
    for (const side of [0, 1]) steel.bar(at(n, side), at(n + 1, side), 0.16, 0xe6e9ea);
  }
  // A low wall that bends along the pavement, with a gap at the door.
  const solids: Blocker[] = [];
  const line: readonly Flat[] = [[-8318.4, -12], [-8317, -4], [-8316.2, 4], [-8316, 12], [-8316, 18], [-8316.4, 34], [-8316.6, 42], [-8316.4, 50], [-8315.6, 58], [-8315.2, 66]]; // prettier-ignore
  line.forEach((b, n) => {
    const a = line[n - 1];
    if (a === undefined || n === 5) return;
    solids.push(wallPiece(steel, a, b, 0.4, 22.6, [floorY + 1.7 - n * 0.09, floorY + 1.6 - n * 0.09], TRIM)); // prettier-ignore
  });
  return solids;
}

export function buildCliffHouse(steel: Steel): Blocker[] {
  steel.of(coastCode(COAST_SURFACE.rock), () => {
    cliff(steel);
  });
  house(steel, body, [5, 8, 5, 9], [[18.2, 20.9], [22.2, 25], [26.6, 31]], [[27.4, 31]], [12, floorY + 6.4], GLASS); // prettier-ignore
  house(steel, wing, [4, 6, 4, 6], [[17, 21.4], [22.4, 25.6], [26.8, 31]], [[28, 30.8]], [11, floorY + 5.8], BLUE); // prettier-ignore
  const solids = extras(steel);
  steel.of(coastCode(COAST_SURFACE.concrete), () => {
    solids.push(...parapets(steel), ...stairs(steel));
  });
  camera(steel);
  // The arches the road to the beach goes over are a low wall from above.
  steel.of(coastCode(COAST_SURFACE.concrete), () => {
    solids.push(...brokenWall(steel, { from: [-8313, 74], to: [-8285, 121], thick: 0.5, foot: 10, high: 12.2, worn: 0.04, hex: 0xcfc3ab, seed: 4, pieceM: 5 })); // prettier-ignore
  });
  const { x, z } = obscura;
  const { half, high, thick, doorHalf } = CAMERA;
  const maxY = terraceY + high;
  const wall = (minX: number, minZ: number, maxX: number, maxZ: number): Blocker => ({ minX, maxX, minZ, maxZ, maxY }); // prettier-ignore
  solids.push(
    wall(x - half, z - half, x + half, z - half + thick),
    wall(x - half, z + half - thick, x + half, z + half),
    wall(x - half - 1, z - half, x - half + thick, z + half),
    wall(x + half - thick, z - half, x + half, z - doorHalf),
    wall(x + half - thick, z + doorHalf, x + half, z + half),
  );
  for (const { x0, z0, x1, z1 } of [body, wing]) {
    solids.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, maxY: floorY + 9 });
  }
  return solids;
}
