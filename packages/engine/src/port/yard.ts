/** What the yards of the port are full of: lorries, a fence, lamps, silos, heaps, and one tenant. */

import { DARK_WOOD, IRON, paint, WHITE } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { solid, strut, type Laid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { container, write } from './boxes.js';
import { BOX, FENCE, HEAPS, HOME, MASTS, SILOS } from './port-plan.js';

export type GroundAt = (x: number, z: number) => number;

const RUBBER = paint(0x26282b);
const HUB = paint(0xa9adab);
const GLASS = paint(0x2f4650);
const CABS = [paint(0xb63b2c), paint(0xe8e2d2), paint(0x2d5f86), paint(0xd9a63a), paint(0x3f7a5c)] as const; // prettier-ignore
const LAMP = paint(0xffe9b8);
const GALVANISED = paint(0x8d9694);
const CEMENT = paint(0xc9c6bb);
const CEMENT_DARK = paint(0xa6a398);
const YELLOW = paint(0xd9a63a);
const INK = paint(0x2b2d30);
const HEAP = [
  [paint(0xc2ab7a), paint(0xae9868)],
  [paint(0x8c8d8a), paint(0x787a78)],
  [paint(0x9a6a50), paint(0x855a44)],
  [paint(0x6a6c6b), paint(0x5a5c5c)],
] as const;

/** A wheel that turns about x. Its hub faces outwards. */
export function wheel(b: PlaceBuilder, x: number, y: number, z: number, r: number, wide: number, side: 1 | -1): void {
  const at = (n: number, out: number, share = 1): Point => {
    const turn = (n / 8) * Math.PI * 2;
    return [x + (out * wide) / 2, y + Math.cos(turn) * r * share, z + Math.sin(turn) * r * share];
  };
  for (let n = 0; n < 8; n += 1) {
    b.quad(at(n, -1), at(n + 1, -1), at(n + 1, 1), at(n, 1), RUBBER);
    const [p, q] = side === 1 ? [n, n + 1] : [n + 1, n];
    b.triangle([x + (side * wide) / 2, y, z], at(p, side), at(q, side), RUBBER);
    b.triangle([x - (side * wide) / 2, y, z], at(q, -side), at(p, -side), RUBBER);
    b.triangle([x + side * (wide / 2 + 0.02), y, z], at(p, side * 1.05, 0.5), at(q, side * 1.05, 0.5), HUB);
  }
} // prettier-ignore

/** A tractor with a container behind it, driving towards +z, the middle of it at the origin. */
export function lorry(b: PlaceBuilder, hue: number, load: number): void {
  const wears = CABS[hue % CABS.length]!;
  b.box(0, 0.75, 5.4, 1.1, 0.3, 5.6, IRON);
  b.box(0, 0.95, 6.1, 2.4, 2.3, 2.1, wears);
  b.box(0, 3.25, 5.7, 2.2, 0.55, 1.2, wears);
  b.box(0, 0.75, 7.9, 1.9, 1.25, 1.6, wears);
  b.box(0, 0.85, 8.72, 1.3, 0.95, 0.08, HUB);
  b.box(0, 0.45, 8.6, 2.4, 0.35, 0.3, HUB);
  b.box(0, 2.1, 7.17, 2.1, 0.85, 0.06, GLASS);
  for (const s of [1, -1] as const) {
    b.box(s * 1.21, 2.1, 6.3, 0.04, 0.8, 1.1, GLASS);
    b.box(s * 0.75, 1.1, 8.72, 0.3, 0.25, 0.1, LAMP);
    b.tin(s * 1.05, 1, 4.75, 0.1, 0.1, 2.9, HUB, { sides: 6 });
    for (const z of [7.6, 4.1, 3, -4.6, -5.7]) wheel(b, s * 1, 0.52, z, 0.52, 0.42, s);
  }
  b.box(0, 0.95, -1.2, 1.2, 0.3, BOX.longM, IRON);
  b.at(0, 1.27, -1.1, Math.PI / 2, () => { container(b, 0, 0, 0, load); });
} // prettier-ignore

/** Lorries on the axes of a yard, on the ground as it is there. */
export function lorries(
  b: PlaceBuilder,
  yard: Laid,
  groundAt: GroundAt,
  all: readonly (readonly [number, number, number, number])[],
  solids: Blocker[],
): void {
  for (const [x, z, turn, hue] of all) {
    const y = groundAt(...yard.out(x, z));
    b.at(x, y, z, turn, () => { lorry(b, hue, hue * 3 + 1); });
    const isAcross = Math.abs(Math.sin(turn)) > 0.7;
    const [dx, dz] = isAcross ? [8, 1.4] : [1.5, 8];
    const nose = isAcross ? Math.sign(turn) * 0.7 : 0.7;
    const [mx, mz] = isAcross ? [x + nose, z] : [x, z + nose];
    solids.push(yard.solid(mx - dx, mz - dz, mx + dx, mz + dz, y + 3.9));
  }
} // prettier-ignore

/** Posts, three rails and wire between them, all along a line in the world. */
function fence(b: PlaceBuilder, groundAt: GroundAt, line: readonly (readonly [number, number])[], solids: Blocker[]): void {
  for (let n = 1; n < line.length; n += 1) {
    const [[ax, az], [bx, bz]] = [line[n - 1]!, line[n]!];
    const long = Math.hypot(bx - ax, bz - az);
    const count = Math.max(1, Math.round(long / 4));
    const foot = (k: number): Point => {
      const [x, z] = [ax + ((bx - ax) * k) / count, az + ((bz - az) * k) / count];
      return [x, groundAt(x, z), z];
    };
    for (let k = 0; k < count; k += 1) {
      const [p, q] = [foot(k), foot(k + 1)];
      strut(b, p, [p[0], p[1] + 2.6, p[2]], 0.1, GALVANISED, 3);
      for (const up of [0.15, 0.8, 1.45, 2.1])
        strut(b, [p[0], p[1] + up, p[2]], [q[0], q[1] + up, q[2]], 0.05, GALVANISED, 3);
      // Slats of the wire, which from here on is only a hint of a mesh.
      strut(b, [p[0], p[1] + 0.15, p[2]], [q[0], q[1] + 2.1, q[2]], 0.035, GALVANISED, 3);
      strut(b, [p[0], p[1] + 2.1, p[2]], [q[0], q[1] + 0.15, q[2]], 0.035, GALVANISED, 3);
      const [x0, x1] = [Math.min(p[0], q[0]) - 0.15, Math.max(p[0], q[0]) + 0.15];
      const [z0, z1] = [Math.min(p[2], q[2]) - 0.15, Math.max(p[2], q[2]) + 0.15];
      solids.push(solid({ x: (x0 + x1) / 2, y: Math.max(p[1], q[1]), z: (z0 + z1) / 2 }, 0, 0, x1 - x0, z1 - z0, 2.6));
    }
  }
} // prettier-ignore

/** The fence of Pier 80 and the gate in it, whose bar has been up since the lock-out of 1971. */
export function gate(b: PlaceBuilder, groundAt: GroundAt, solids: Blocker[]): void {
  fence(b, groundAt, FENCE.south, solids);
  fence(b, groundAt, FENCE.north, solids);
  const [x, z] = FENCE.booth;
  const y = groundAt(x, z);
  b.at(x, y, z, 0, () => {
    b.box(0, -0.2, 0, 2.6, 1.3, 3, YELLOW);
    b.box(0, 1.1, 0, 2.5, 1.1, 2.9, GLASS);
    b.box(0, 2.2, 0, 3, 0.25, 3.4, WHITE);
    b.box(-3.6, 0, -4.2, 0.5, 1.1, 0.5, YELLOW);
    for (let n = 0; n < 6; n += 1)
      strut(b, [-3.6, 1 + n, -4.2 - n * 0.35], [-3.6, 2 + n, -4.55 - n * 0.35], 0.16, n % 2 === 0 ? paint(0xc8402f) : WHITE); // prettier-ignore
    // To be read on the way in, from the west.
    b.at(-1.7, 0, 0, -Math.PI / 2, () => {
      b.box(0, 2.55, 0, 5.4, 1.5, 0.12, WHITE);
      write(b, 'ALL VISITORS REPORT', 3.45, 0.08, 0.27, INK);
      write(b, 'TO THE OFFICE', 3.05, 0.08, 0.27, INK);
      write(b, 'THE OFFICE IS REMOTE', 2.68, 0.08, 0.22, paint(0xb63b2c));
    });
  });
  solids.push(solid({ x, y, z }, 0, 0, 2.8, 3.2, 2.6), solid({ x, y, z }, -3.6, -4.2, 0.6, 0.6, 1.2)); // prettier-ignore
}

/** Lamps on poles as high as a house, four to each. */
export function masts(b: PlaceBuilder, yard: Laid, groundAt: GroundAt, solids: Blocker[]): void {
  for (const [x, z] of MASTS) {
    const y = groundAt(...yard.out(x, z));
    b.at(x, y, z, 0.5, () => {
      b.box(0, -0.4, 0, 1.2, 1, 1.2, CEMENT);
      b.tin(0, 0.6, 0, 0.26, 0.13, 21, GALVANISED, { sides: 6 });
      b.box(0, 21.2, 0, 3.6, 0.18, 0.5, IRON);
      b.shining(() => {
        for (const at of [-1.5, -0.5, 0.5, 1.5]) b.box(at, 20.8, 0, 0.7, 0.4, 0.7, LAMP);
      });
    });
    solids.push(yard.solid(x - 0.6, z - 0.6, x + 0.6, z + 0.6, y + 1.2));
  }
}

/** A container somebody rents out. Its door stands open to whoever comes from the gate. */
export function home(b: PlaceBuilder, yard: Laid, groundAt: GroundAt, solids: Blocker[]): void {
  const { x, z } = HOME;
  const y = groundAt(...yard.out(x, z));
  b.at(x, y - 0.05, z, Math.PI, () => {
    const [l, w, h] = [BOX.longM / 2, BOX.wideM / 2, BOX.highM];
    container(b, 0, 0, 0, 1);
    b.quad([l + 0.02, 0.1, w - 0.1], [l + 0.02, 0.1, -w + 0.1], [l + 0.02, h - 0.1, -w + 0.1], [l + 0.02, h - 0.1, w - 0.1], INK); // prettier-ignore
    for (const s of [1, -1]) b.box(l + 0.55, 0.05, s * (w + 0.05), 1.15, h - 0.1, 0.08, paint(0x2f6f8c)); // prettier-ignore
    // A window box, a mat, a mailbox and a lamp: everything the advertisement promised.
    b.box(-4.3, 0.9, w + 0.15, 1.6, 0.25, 0.3, DARK_WOOD);
    for (let n = 0; n < 5; n += 1) b.box(-4.9 + n * 0.3, 1.15, w + 0.15, 0.16, 0.2 + (n % 2) * 0.12, 0.16, n % 2 === 0 ? paint(0xd8574a) : paint(0x4f8a4a)); // prettier-ignore
    b.box(l + 1.7, 0, 0, 1, 0.04, 1.5, paint(0x9a6a50));
    b.box(l + 1.2, 0, w + 0.9, 0.1, 1.1, 0.1, DARK_WOOD);
    b.box(l + 1.2, 1.1, w + 0.9, 0.5, 0.35, 0.3, WHITE);
    b.shining(() => { b.box(l + 0.1, h - 0.45, 0, 0.12, 0.25, 0.5, LAMP); }); // prettier-ignore
    for (const s of [1, -1]) {
      b.at(0.6, 0, 0, s === 1 ? 0 : Math.PI, () => {
        b.box(s * 0.5, 0.75, w + 0.05, 6.6, 1.6, 0.08, WHITE);
        b.at(s * 0.5, 0, w + 0.1, 0, () => {
          write(b, 'STUDIO, WATERFRONT', 1.83, 0, 0.32, INK);
          write(b, '$3,900 A MONTH', 1.32, 0, 0.32, paint(0xb63b2c));
          write(b, 'WINDOW COMING SOON', 0.9, 0, 0.24, INK);
        });
      });
    }
  });
  solids.push(yard.solid(x - 7.3, z - 1.4, x + BOX.longM / 2, z + 1.4, y + BOX.highM));
}

/** Silos for cement on legs, a belt up to them, and the hopper the lorries stand under. */
export function silos(b: PlaceBuilder, yard: Laid, groundAt: GroundAt, solids: Blocker[]): void {
  const highM = 17;
  for (const [n, [x, z]] of SILOS.entries()) {
    const y = groundAt(...yard.out(x, z));
    b.at(x, y, z, 0, () => {
      for (const dx of [-2.4, 2.4])
        for (const dz of [-2.4, 2.4]) strut(b, [dx, -0.4, dz], [dx, 6, dz], 0.5, IRON);
      b.tin(0, 3.2, 0, 0.6, 3.6, 2.8, CEMENT_DARK, { sides: 12, top: null });
      b.tin(0, 6, 0, 3.6, 3.6, highM - 6, n === 1 ? CEMENT_DARK : CEMENT, { sides: 12, top: null });
      b.tin(0, highM, 0, 3.6, 0.9, 1.5, CEMENT_DARK, { sides: 12 });
      for (const up of [9, 13]) b.tin(0, up, 0, 3.7, 3.7, 0.25, IRON, { sides: 12 });
    });
    solids.push(yard.solid(x - 2.8, z - 2.8, x + 2.8, z + 2.8, y + highM));
  }
  const [[x0, z0], [x1]] = [SILOS[0]!, SILOS.at(-1)!];
  const y = groundAt(...yard.out(x0, z0));
  strut(b, [x0 - 2, y + highM + 2, z0], [x1 + 1, y + highM + 2, z0], 0.9, YELLOW);
  strut(b, [x1 + 1, y + highM + 2, z0], [x1 + 27, y + 1.5, z0], 1.1, YELLOW);
  strut(b, [x1 + 15, y, z0], [x1 + 15, y + 8.6, z0], 0.5, IRON);
  solids.push(yard.solid(x1 + 14.6, z0 - 0.4, x1 + 15.4, z0 + 0.4, y + 8));
  b.box(x1 + 27, y - 0.2, z0, 4, 1.9, 4, CEMENT_DARK);
  solids.push(yard.solid(x1 + 25, z0 - 2, x1 + 29, z0 + 2, y + 1.7));
  // Read from Amador Street, on the side away from the water.
  b.at((x0 + x1) / 2, y, z0 + 2.9, 0, () => {
    b.box(0, 2, 0, 15, 2.1, 0.14, WHITE);
    write(b, 'FRESH CONCRETE', 3.05, 0.09, 0.7, INK);
    write(b, 'HARDENS WHILE YOU WAIT', 2.3, 0.09, 0.42, paint(0xb63b2c));
  });
}

/** Sand and gravel, tipped from above and lying as steep as they can. */
export function heaps(b: PlaceBuilder, yard: Laid, groundAt: GroundAt, roll: () => number, solids: Blocker[]): void {
  const SIDES = 12;
  for (const [x, z, wide, hue] of HEAPS) {
    const high = wide * 0.62;
    const top = groundAt(...yard.out(x, z)) + high;
    const rim = Array.from({ length: SIDES }, (_, n): readonly [number, number, number] => {
      const turn = (n / SIDES) * Math.PI * 2;
      const r = wide * (0.88 + roll() * 0.24);
      const [px, pz] = [x + Math.sin(turn) * r, z + Math.cos(turn) * r];
      return [px, groundAt(...yard.out(px, pz)) - 0.2, pz];
    });
    const [light, dark] = HEAP[hue]!;
    const shoulder = rim.map(([px, py, pz], n): Point => {
      const share = 0.3 + (n % 3) * 0.05;
      return [x + (px - x) * share, py + (top - py) * (0.94 - share), z + (pz - z) * share];
    });
    rim.forEach((p, n) => {
      const k = (n + 1) % SIDES;
      b.quad(p, rim[k]!, shoulder[k]!, shoulder[n]!, n % 2 === 0 ? light : dark);
      b.triangle(shoulder[n]!, shoulder[k]!, [x, top, z], n % 3 === 0 ? dark : light);
    });
    const half = wide * 0.62;
    solids.push(yard.solid(x - half, z - half, x + half, z + half, top - high * 0.4));
  }
} // prettier-ignore

const SLAB_M = 6;
/** Tar over a lawn, as a share of its own light and dark pieces, on the ground as it lies. */
export function slab(
  b: PlaceBuilder,
  yard: Laid,
  groundAt: GroundAt,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  wears: readonly [Paint, Paint],
  roll: () => number,
): void {
  const [cols, rows] = [Math.round((x1 - x0) / SLAB_M), Math.round((z1 - z0) / SLAB_M)];
  const at = (i: number, j: number): Point => {
    const [x, z] = [x0 + ((x1 - x0) * i) / cols, z0 + ((z1 - z0) * j) / rows];
    return [x, groundAt(...yard.out(x, z)) + 0.06, z];
  };
  for (let i = 0; i < cols; i += 1)
    for (let j = 0; j < rows; j += 1)
      b.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j), wears[roll() < 0.3 ? 1 : 0]);
}
