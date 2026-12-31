/** The rails of the T in their bed of concrete, its wires on their poles, and its platforms. */

import type { Mesh } from 'three';

import {
  bench,
  paint,
  parkBuilder,
  putUp,
  railing,
  type ParkPlace,
  type ParkSite,
} from '../park/parts.js';
import type { Spot2 } from '../park/park-plan.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { layOut, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { CROSSOVER, PLATFORMS, PLATFORM_UP_M, type Platform } from './bay-plan.js';
import { underLamps } from './lamplight.js';
import { textWide, write } from './letters.js';
import { dense, lineOf, nearestTo, onLine, type Line } from './line.js';
import { layOver } from './over-street.js';
import { LOOP, NORTHBOUND, SOUTHBOUND } from './rails.js';

const BED = paint(0x9d9b95);
const RAIL = paint(0x55524e);
const POLE = paint(0x5d676b);
const WIRE = paint(0x30363a);
const SLAB = paint(0xb9b6ae);
const SLAB_EDGE = paint(0x8e8b84);
const YELLOW = paint(0xe8bd35);
const RED = paint(0xb4262f);
const GLASS = paint(0x9fc0c4);
const STEEL = paint(0x8c979b);
const DARK = paint(0x2b3134);
const WHITE = paint(0xf2f1ec);

const STEP_M = 4;
const PIECE_M = 190;
/** A foot and a half either side of the middle: it is 1435 mm, as everywhere. */
const GAUGE_HALF = 0.57;
const WIRE_UP = 5.3;
const POLE_EVERY_M = 34;

/** Half the bed, and how much closer it asks for the ground where that is not even. */
const BED_HALF = 1.25;
const FINE_M = 1;
const UNEVEN_M = 0.03;
const RAIL_HALF = 0.065;

/** The line with more points where a kerb or a kink in the ground lies between two of its own. */
function evened(groundY: (x: number, z: number) => number, line: readonly Spot2[]): Spot2[] {
  const all = lineOf(line);
  const at = { x: 0, z: 0, yaw: 0 };
  const yAt = (s: number, side: number): number => {
    onLine(all, s, side, at);
    return groundY(at.x, at.z);
  };
  const out: Spot2[] = [];
  for (let i = 0; i + 1 < line.length; i += 1) {
    out.push(line[i]!);
    const [from, to] = [all.at[i]!, all.at[i + 1]!];
    const parts = Math.ceil((to - from) / FINE_M);
    const isEven = [-GAUGE_HALF, GAUGE_HALF].every((side) => {
      const [a, b] = [yAt(from, side), yAt(to, side)];
      for (let n = 1; n < parts; n += 1) {
        if (Math.abs(yAt(from + ((to - from) * n) / parts, side) - a - ((b - a) * n) / parts) > UNEVEN_M) return false; // prettier-ignore
      }
      return true;
    });
    if (isEven) continue;
    for (let n = 1; n < parts; n += 1) {
      onLine(all, from + ((to - from) * n) / parts, 0, at);
      out.push([at.x, at.z]);
    }
  }
  out.push(line.at(-1)!);
  return out;
}

const ACROSS = [-BED_HALF, -GAUGE_HALF, GAUGE_HALF, BED_HALF] as const;
/** Where one bed lies over another, a rail asks this often which of them is the higher. */
const CROSSING_STEP_M = 0.5;

interface BedSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rightX: number;
  readonly rightZ: number;
}

interface Bed {
  readonly line: Line;
  /** At each point of the line, what lies at `ACROSS` from it. */
  readonly rows: readonly (readonly BedSpot[])[];
}

/**
 * The bed and its two rails ask for the ground at the same places, or a kerb between those of the
 * one and those of the other would bury a rail.
 */
function bedOf(groundY: (x: number, z: number) => number, line: readonly Spot2[]): Bed {
  const rows = line.map(([x, z], i) => {
    const [before, after] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const [dx, dz] = [after[0] - before[0], after[1] - before[1]];
    const long = Math.hypot(dx, dz) || 1;
    const [ux, uz] = [dx / long, dz / long];
    return ACROSS.map((side): BedSpot => {
      const [px, pz] = [x - uz * side, z + ux * side];
      // The higher of what lies just before and just behind, so that no edge of a kerb looks out.
      const y = Math.max(...[-0.4, 0, 0.4].map((off) => groundY(px + ux * off, pz + uz * off)));
      return { x: px, y, z: pz, rightX: -uz, rightZ: ux };
    });
  });
  return { line: lineOf(line), rows };
}

const between = (a: number, b: number, t: number): number => a + (b - a) * t;

/** How high a bed lies at a place, or null beside it. */
function heightOn({ line, rows }: Bed, x: number, z: number): number | null {
  const { s, awayM } = nearestTo(line, x, z);
  if (awayM > BED_HALF + RAIL_HALF) return null;
  let i = 0;
  while (i < rows.length - 2 && line.at[i + 1]! <= s) i += 1;
  const t = (s - line.at[i]!) / (line.at[i + 1]! - line.at[i]! || 1);
  const { rightX, rightZ } = rows[i]![0]!;
  const [cx, cz] = line.points[i]!;
  const side = Math.min(BED_HALF, Math.max(-BED_HALF, (x - cx) * rightX + (z - cz) * rightZ));
  const n = side < ACROSS[1] ? 0 : side < ACROSS[2] ? 1 : 2;
  const over = (side - ACROSS[n]!) / (ACROSS[n + 1]! - ACROSS[n]!);
  const [here, next] = [rows[i]!, rows[i + 1]!];
  return between(between(here[n]!.y, here[n + 1]!.y, over), between(next[n]!.y, next[n + 1]!.y, over), t); // prettier-ignore
}

function layRails(
  b: PlaceBuilder,
  { rows }: Bed,
  others: readonly Bed[],
  from: { readonly x: number; readonly z: number },
): void {
  const spot = ({ x, y, z, rightX, rightZ }: BedSpot, off: number, lift: number): Point => [
    x + rightX * off - from.x,
    y + lift,
    z + rightZ * off - from.z,
  ];
  for (let i = 0; i + 1 < rows.length; i += 1) {
    const [here, next] = [rows[i]!, rows[i + 1]!];
    for (let n = 0; n + 1 < ACROSS.length; n += 1) {
      const [left, right, farLeft, farRight] = [here[n]!, here[n + 1]!, next[n]!, next[n + 1]!];
      b.quad(spot(left, 0, 0.035), spot(right, 0, 0.035), spot(farRight, 0, 0.035), spot(farLeft, 0, 0.035), BED); // prettier-ignore
    }
    for (const n of [1, 2]) {
      const [a, z] = [here[n]!, next[n]!];
      const parts = Math.max(1, Math.ceil(Math.hypot(z.x - a.x, z.z - a.z) / CROSSING_STEP_M));
      let isCrossing = false;
      const along = Array.from({ length: parts + 1 }, (_, k): BedSpot => {
        const t = k / parts;
        const [x, z_] = [between(a.x, z.x, t), between(a.z, z.z, t)];
        let y = between(a.y, z.y, t);
        for (const other of others) {
          const over = heightOn(other, x, z_);
          if (over === null || over <= y) continue;
          isCrossing = true;
          y = over;
        }
        const { rightX, rightZ } = k === parts ? z : a;
        return { x, y, z: z_, rightX, rightZ };
      });
      const kept = isCrossing ? along : [a, z];
      for (let k = 0; k + 1 < kept.length; k += 1) {
        const [near, far] = [kept[k]!, kept[k + 1]!];
        b.quad(spot(near, -RAIL_HALF, 0.075), spot(near, RAIL_HALF, 0.075), spot(far, RAIL_HALF, 0.075), spot(far, -RAIL_HALF, 0.075), RAIL); // prettier-ignore
      }
    }
  }
}

/** The street as it is drawn, for whatever lies on it. */
export const streetOf =
  (host: WorldHost) =>
  (x: number, z: number): number =>
    host.wheelAt?.(x, z) ?? host.streetAt(x, z);

interface Piece {
  readonly line: readonly Spot2[];
  /** Has the poles, and holds the wire of the other track too. */
  readonly hasPoles: boolean;
}

const isAtPlatform = (x: number, z: number, only: 'west' | 'any'): boolean =>
  PLATFORMS.some(({ from, to, back }) => {
    if (only === 'west' && back !== 'west') return false;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    const t = ((x - from[0]) * dx + (z - from[1]) * dz) / long;
    const off = Math.abs(((x - from[0]) * dz - (z - from[1]) * dx) / long);
    return t > -2 && t < long + 2 && off < 7;
  });

/** The beds, rails and wires of tracks that run side by side or into one another. */
export function* layTracks(
  b: PlaceBuilder,
  groundY: (x: number, z: number) => number,
  lines: readonly (readonly Spot2[])[],
  at: { readonly x: number; readonly z: number },
): Building<void> {
  const point = { x: 0, z: 0, yaw: 0 };
  const beds: Bed[] = [];
  for (const line of lines) {
    beds.push(bedOf(groundY, evened(groundY, line)));
    yield;
  }
  for (const [i, line] of lines.entries()) {
    const all = lineOf(line);
    layRails(
      b,
      beds[i]!,
      beds.filter((_, n) => n !== i),
      at,
    );
    yield;
    // The wire, and it hangs a little between two poles.
    let last: Point | null = null;
    for (let s = 0; s <= all.longM + 0.1; s += POLE_EVERY_M / 2) {
      onLine(all, Math.min(s, all.longM), 0, point);
      const isMid = Math.round(s / (POLE_EVERY_M / 2)) % 2 === 1;
      const next: Point = [
        point.x - at.x,
        groundY(point.x, point.z) + WIRE_UP - (isMid ? 0.12 : 0),
        point.z - at.z,
      ];
      if (last !== null) strut(b, last, next, 0.045, WIRE, 3);
      last = next;
    }
    yield;
  }
}

function* lay(host: WorldHost, name: string, pieces: readonly Piece[]): Building<ParkPlace> {
  const groundY = streetOf(host);
  const [mx, mz] = pieces[0]!.line[Math.floor(pieces[0]!.line.length / 2)]!;
  const at = { x: Math.round(mx), y: 0, z: Math.round(mz) };
  const b = parkBuilder();
  const solids: Blocker[] = [];
  const north = lineOf(NORTHBOUND);
  let done = 0;
  yield* layTracks(
    b,
    groundY,
    pieces.map(({ line }) => line),
    at,
  );
  for (const { line, hasPoles } of pieces) {
    if (!hasPoles) continue;
    const all = lineOf(line);
    for (let s = 0; s < all.longM; s += POLE_EVERY_M) {
      const middle = onLine(all, s, 0, { x: 0, z: 0, yaw: 0 });
      const isBehind = isAtPlatform(middle.x, middle.z, 'west');
      // Off the crossings, a few metres to one side of them if need be.
      const free = [0, 6, -6, 11, -11]
        .map((off) => onLine(all, s + off, isBehind ? 3.3 : 1.85, { x: 0, z: 0, yaw: 0 }))
        .find(({ x, z }) => host.isRoad(x, z) !== true || isAtPlatform(x, z, 'any'));
      if (free === undefined) continue;
      const foot = groundY(free.x, free.z);
      const [px, pz] = [free.x - at.x, free.z - at.z];
      b.tin(px, foot - 0.2, pz, 0.13, 0.08, 6.5, POLE, { sides: 6, top: null });
      // The arm goes over to the far track, where there is one.
      let armM = isBehind ? 3.5 : 2.1;
      let best = 9;
      north.points.forEach((_, i) => {
        if (i === 0) return;
        const [[ax, az], [bx, bz]] = [north.points[i - 1]!, north.points[i]!];
        const [dx, dz] = [bx - ax, bz - az];
        const t = ((free.x - ax) * dx + (free.z - az) * dz) / (dx * dx + dz * dz);
        if (t < 0 || t > 1) return;
        best = Math.min(best, Math.hypot(free.x - ax - dx * t, free.z - az - dz * t));
      });
      if (best < 9) armM = best + 0.25;
      const [ex, ez] = [px + Math.cos(free.yaw) * armM, pz - Math.sin(free.yaw) * armM];
      strut(b, [px, foot + 5.75, pz], [ex, foot + 5.6, ez], 0.07, POLE, 3);
      strut(b, [px, foot + 6.25, pz], [(px + ex) / 2, foot + 5.68, (pz + ez) / 2], 0.035, POLE, 3);
      solids.push({
        minX: free.x - 0.13,
        maxX: free.x + 0.13,
        minZ: free.z - 0.13,
        maxZ: free.z + 0.13,
        maxY: foot + 6,
      });
      done += 1;
      if (done % 3 === 0) yield;
    }
  }
  yield;
  const body = putUp(host, `rails-${name}`, b.finish(), at, false);
  layOver(body.mesh);
  const warm = underLamps(body.mesh.geometry);
  return {
    meshes: [body.mesh],
    solids,
    step({ night }): void {
      warm(night);
    },
  };
}

/** The tracks in stretches, each with whatever of the other track runs beside it. */
const RAILS: readonly ParkSite[] = (() => {
  const cells = new Map<string, Piece[]>();
  for (const [track, hasPoles] of [
    [SOUTHBOUND, true],
    [NORTHBOUND, false],
    [LOOP, true],
    [CROSSOVER, false],
  ] as const) {
    // prettier-ignore
    const points = dense(track, STEP_M);
    const { at } = lineOf(points);
    let from = 0;
    const cellOf = (i: number): string => {
      const [x, z] = points[i]!;
      // Fourth Street and King in one, Channel in one, and Third in stretches.
      if (z < 470) return 'king';
      if (x < 2560) return 'channel';
      return String(Math.floor((z - 470) / PIECE_M));
    };
    for (let i = 1; i < points.length; i += 1) {
      if (i < points.length - 1 && cellOf(i) === cellOf(from)) continue;
      if (at[i]! - at[from]! < 1) continue;
      const list = cells.get(cellOf(from)) ?? [];
      list.push({ line: points.slice(from, i + 1), hasPoles });
      cells.set(cellOf(from), list);
      from = i;
    }
  }
  return [...cells].map(([name, pieces]): ParkSite => {
    const all = pieces.flatMap(({ line }) => line);
    const x = all.reduce((sum, one) => sum + one[0], 0) / all.length;
    const z = all.reduce((sum, one) => sum + one[1], 0) / all.length;
    return { name: `rails ${name}`, x, z, seenM: 330, build: (host) => lay(host, name, pieces) };
  });
})();

const RAMP_M = 3.6;

/** Benches, glass over them, the name on both ends, and a yellow edge that nobody stands behind. */
function* platform(
  host: WorldHost,
  { name, from, to, wideM, back }: Platform,
  id: number,
): Building<ParkPlace> {
  // prettier-ignore
  const groundY = streetOf(host);
  const longM = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
  const [cx, cz] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const at = { x: cx, y: groundY(cx, cz), z: cz };
  const laid = layOut(at, yaw);
  const h = longM / 2;
  const w = wideM / 2;
  // The street falls a little from one end to the other, and the platform with it.
  const ends = [-h, -h / 2, 0, h / 2, h].map((z) => groundY(...laid.out(0, z)) - at.y);
  const topAt = (z: number): number => {
    const t = Math.min(3.999, Math.max(0, ((z + h) / longM) * 4));
    const i = Math.floor(t);
    return ends[i]! + (ends[i + 1]! - ends[i]!) * (t - i) + PLATFORM_UP_M;
  };
  /** Down to the street over the last few metres. */
  const upAt = (z: number): number =>
    topAt(z) - PLATFORM_UP_M * (1 - Math.min(1, Math.max(0, (h - Math.abs(z)) / RAMP_M))) + 0.04;
  const b = parkBuilder();
  const cuts = [-h, -h + RAMP_M, -h / 2, 0, h / 2, h - RAMP_M, h];
  // Which sides have rails beside them, and which one looks at the cars.
  // Local +x is the left hand of who looks along it: east for a platform that runs south.
  const isEastX = Math.cos(yaw) > 0;
  const backX = back === null ? 0 : (back === 'east') === isEastX ? 1 : -1;
  for (let i = 0; i + 1 < cuts.length; i += 1) {
    const [z0, z1] = [cuts[i]!, cuts[i + 1]!];
    const [y0, y1] = [upAt(z0), upAt(z1)];
    const strip = (x0: number, x1: number, wears: typeof SLAB, lift = 0): void =>
      b.quad([x0, y1 + lift, z1], [x1, y1 + lift, z1], [x1, y0 + lift, z0], [x0, y0 + lift, z0], wears); // prettier-ignore
    strip(-w, w, SLAB);
    for (const s of [-1, 1]) if (backX !== s) strip(Math.min(s * w, s * (w - 0.42)), Math.max(s * w, s * (w - 0.42)), YELLOW, 0.012); // prettier-ignore
    b.quad([w, y1 - 0.8, z1], [w, y0 - 0.8, z0], [w, y0, z0], [w, y1, z1], SLAB_EDGE);
    b.quad([-w, y0 - 0.8, z0], [-w, y1 - 0.8, z1], [-w, y1, z1], [-w, y0, z0], SLAB_EDGE);
  }
  yield;
  const solids: Blocker[] = [];
  // Somebody has to be kept off the lanes behind it.
  if (backX !== 0) {
    const line = [-h + 0.4, -h / 2, 0, h / 2, h - 0.4].map((z): Point => [backX * (w - 0.08), upAt(z), z]); // prettier-ignore
    railing(b, line, 1.05, STEEL, 2.4);
    solids.push(laid.fence(backX * (w - 0.08), -h, backX * (w - 0.08), h, 1.3 + ends[2]!, 0.12));
  }
  yield;
  // Two shelters: a leaning roof of glass on bent steel, with a wall behind the bench.
  const wallX = backX === 0 ? 0 : backX * (w - 0.24);
  const side = backX === 0 ? 1 : -backX;
  for (const z of [-h * 0.42, h * 0.42]) {
    const y = topAt(z);
    const half = 3.4;
    for (const dz of [-half, 0, half]) {
      strut(b, [wallX, y, z + dz], [wallX, y + 2.55, z + dz], 0.11, RED);
      const reach = backX === 0 ? 1.25 : 1.5;
      strut(b, [wallX - (backX === 0 ? side * reach : 0), y + (backX === 0 ? 2.75 : 2.55), z + dz], [wallX + side * reach, y + 2.8, z + dz], 0.09, RED); // prettier-ignore
    }
    const [x0, x1] = backX === 0 ? [-1.35, 1.35] : side > 0 ? [wallX, wallX + 1.6] : [wallX - 1.6, wallX]; // prettier-ignore
    b.box((x0 + x1) / 2, y + 2.84, z, x1 - x0, 0.05, half * 2 + 0.7, GLASS);
    b.box(wallX, y + 0.35, z, 0.04, 1.6, half * 2 - 0.5, GLASS);
    bench(b, wallX + side * 0.36, y, z - 1.4, side * (Math.PI / 2));
    if (backX === 0) bench(b, wallX - 0.36, y, z + 1.4, -Math.PI / 2);
    solids.push(laid.fence(wallX, z - half, wallX, z + half, y + 2.4, backX === 0 ? 1 : 0.7));
    // A map that nobody reads, and a machine for tickets.
    b.box(wallX + side * 0.3, y, z + 2.6, 0.45, 1.55, 0.6, DARK);
    b.shining(() => {
      b.box(wallX + side * 0.53, y + 0.95, z + 2.6, 0.02, 0.36, 0.42, paint(0x6fb7c9));
    });
    yield;
  }
  // The name, to be read from the train and from the street, and over the eye that follows a player.
  for (const z of [-h * 0.86, h * 0.02, h * 0.86]) {
    const y = topAt(z);
    const signX = backX === 0 ? 0 : backX * (w - 0.2);
    b.tin(signX, y, z, 0.05, 0.05, 3.35, STEEL, { sides: 5, top: null });
    for (const s of [-1, 1])
      b.at(signX, y + 3, z, (s * Math.PI) / 2, () => {
        b.panel(0, -0.08, 0.055, textWide(name, 0.24) + 0.9, 0.5, DARK);
        b.shining(() => {
          b.at(0.16, 0.05, 0.07, 0, () => {
            write(b, name, 0.24, WHITE);
          });
          b.panel(-textWide(name, 0.24) / 2 - 0.16, 0.02, 0.066, 0.22, 0.3, RED);
        });
      });
    yield;
  }
  // Lamps over it on the poles of the wire's own height.
  for (const z of [-h * 0.7, 0.2, h * 0.7]) {
    const y = topAt(z);
    const x = backX === 0 ? 0.02 : backX * (w - 0.14);
    b.tin(x, y, z + 0.9, 0.07, 0.05, 4, POLE, { sides: 5, top: null });
    b.shining(() => {
      b.box(x + side * 0.35, y + 3.95, z + 0.9, 0.9, 0.08, 0.22, paint(0xf4ecd6));
    });
  }
  const built = putUp(host, `platform-${id}`, b.finish(), at);
  const mesh: Mesh = built.mesh;
  mesh.rotation.y = yaw;
  const warm = underLamps(mesh.geometry);
  yield;
  return {
    meshes: [mesh],
    solids,
    surface: 'pavement',
    landAt(x, z): number | null {
      const [lx, lz] = laid.into(x, z);
      return Math.abs(lx) <= w && Math.abs(lz) <= h ? at.y + upAt(lz) : null;
    },
    step({ night, boost }): void {
      // Its own lamps are painted again whenever the rest has been.
      if (warm(night)) built.light(0);
      built.light(night ? boost : 1.1);
    },
  };
}

export const TRACK_SITES: readonly ParkSite[] = Object.freeze([
  ...RAILS,
  ...PLATFORMS.map((one, i): ParkSite => ({
    name: `the platform at ${one.name}`,
    x: (one.from[0] + one.to[0]) / 2,
    z: (one.from[1] + one.to[1]) / 2,
    seenM: 210,
    build: (host) => platform(host, one, i),
  })),
]);
