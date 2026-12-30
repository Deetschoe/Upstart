/**
 * The boat yard on Terry Francois Boulevard: what has been hauled out stands on its keel between
 * props with a ladder against it, a blue lift on wheels has the next one in its slings, and the
 * rest is tied up at the floats and rocks.
 */

import { DARK_WOOD, IRON, paint, parkBuilder, putUp, STONE, WHITE, WOOD, type ParkPlace, type ParkSite } from '../park/parts.js'; // prettier-ignore
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { choose, dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { layOut, meshesOf, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { buildMarina, dockAt, type Harbour } from '../wharf/marina.js';
import { write } from './letters.js';

const AT = Object.freeze({ x: 2846, z: 1594 });

/** The floats, with a way down to each from the bank. */
const FLOATS: Harbour = Object.freeze({
  docks: Object.freeze([
    { from: [2877, 1604.2], to: [2909, 1602], everyM: 8, left: 9, right: 9 },
    { from: [2863, 1626], to: [2902, 1626], everyM: 9, left: 10, right: 11 },
    { from: [2861.5, 1645], to: [2897, 1644.6], everyM: 9, left: 0, right: 10 },
  ] as const),
  cutOff: new Set<number>(),
  topOf: (index: number) => (index === 0 ? 0.85 : 1.1),
  shareOf: () => 0.72,
  isForCrab: (index: number) => index === 2,
  walls: [],
  seed: 835,
});

/** Two fingers of concrete, as wide apart as the lift has its wheels. */
const PIERS = [
  { z: 1593.1, x1: 2894 },
  { z: 1585.9, x1: 2903 },
] as const;
const PIER_X = 2873;
const PIER_HALF = 0.75;
const PIER_UP = 0.86;
const LIFT = Object.freeze({ x: 2866.2, z: 1589.5, half: 3.6, long: 7.6, high: 7.4 });

const BLUE = paint(0x2468b0);
const TYRE = paint(0x24272a);
const YELLOW = paint(0xf0bd2f);
const GLASS = paint(0x2b3f4b);
const DECK = paint(0xe5dcc6);
const TEAK = paint(0xa87b4e);
const MAST = paint(0xd6dadb);
const PRIMER = paint(0xa9aeb0);
const STEEL = paint(0x8f979b);
const SLING = paint(0xe9e4d2);

/** From the stern to the bow: half its width, its sheer, how deep it goes and how far it rakes. */
// prettier-ignore
const STATIONS = [
  [-0.5, 0.68, 1.02, 0.35, 0.03], [-0.26, 0.95, 0.96, 0.85, 0.01], [0, 1, 0.98, 1, 0],
  [0.22, 0.84, 1.06, 0.92, 0], [0.38, 0.5, 1.18, 0.6, -0.02], [0.5, 0.03, 1.34, 0.1, -0.07],
] as const;

interface Boat {
  readonly long: number;
  readonly hex: number;
  /** Under the water nobody minds what colour it is. */
  readonly under: number;
  readonly isSail: boolean;
  readonly name?: string;
  readonly isCovered?: boolean;
  readonly isPrimed?: boolean;
}

const deepOf = ({ long, isSail }: Boat): number => long * (isSail ? 0.07 : 0.055);
/** How high the water would come up it as it stands there. */
const standsAt = (boat: Boat): number => deepOf(boat) + (boat.isSail ? 1.15 : 0.5);

/** A boat out of the water: its water line on y 0 and its bow to +z. */
function boatOf(b: PlaceBuilder, boat: Boat): void {
  const { long, isSail } = boat;
  const wide = long * (isSail ? 0.3 : 0.34);
  const high = isSail ? 0.95 : 1.15;
  const deep = deepOf(boat);
  const [side, foul] = [paint(boat.hex), paint(boat.under)];
  /** Of a section, from the keel up to the rail. */
  const at = (i: number, s: number, level: number): Point => {
    const [z, w, up, down, rake] = STATIONS[i] ?? STATIONS[0];
    const half = (wide / 2) * w;
    const [x, y] = [[0, -deep * down], [half * 0.66, -deep * down * 0.62], [half * 0.93, 0], [half * 0.95, 0.13], [half, high * up]][level] as [number, number]; // prettier-ignore
    return [s * x, y, (z + rake * (1 - level / 4)) * long];
  };
  const stripe = paint(boat.hex === 0xf4f3ee ? 0x24476b : 0xf4f3ee);
  for (let i = 0; i + 1 < STATIONS.length; i += 1) {
    for (let level = 0; level < 4; level += 1) {
      const isNew = boat.isPrimed === true && i > 0 && i < 3 && level === 3;
      const wears = level < 2 ? foul : level === 2 ? stripe : isNew ? PRIMER : side;
      const [p, q, r, t] = [at(i, 1, level), at(i + 1, 1, level), at(i + 1, 1, level + 1), at(i, 1, level + 1)]; // prettier-ignore
      b.quad(q, p, t, r, wears);
      const [k, l, m, n] = [at(i, -1, level), at(i + 1, -1, level), at(i + 1, -1, level + 1), at(i, -1, level + 1)]; // prettier-ignore
      b.quad(k, l, m, n, wears);
    }
    b.quad(at(i, -1, 4), at(i + 1, -1, 4), at(i + 1, 1, 4), at(i, 1, 4), isSail ? DECK : WHITE);
  }
  for (let level = 0; level < 4; level += 1)
    b.quad(at(0, -1, level + 1), at(0, 1, level + 1), at(0, 1, level), at(0, -1, level), level < 2 ? foul : side); // prettier-ignore
  if (boat.name !== undefined) {
    const { name } = boat;
    b.at(0, high * 0.42, -long * 0.5 - 0.02, Math.PI, () => {
      write(b, name, Math.min(0.24, (wide * 0.74) / name.length), boat.hex === 0xf4f3ee ? GLASS : WHITE); // prettier-ignore
    });
  }
  if (isSail) {
    // The fin that it stands on, with its lead, and the rudder.
    const fin = -deep * 0.8;
    const foot = -deep - 1.0;
    for (const s of [1, -1]) {
      const ring: [Point, Point, Point, Point] = [[s * 0.1, foot, -0.1 * long], [s * 0.1, foot, 0.07 * long], [s * 0.1, fin, 0.13 * long], [s * 0.1, fin, -0.09 * long]]; // prettier-ignore
      if (s > 0) b.quad(ring[1], ring[0], ring[3], ring[2], foul);
      else b.quad(ring[0], ring[1], ring[2], ring[3], foul);
    }
    b.quad([-0.1, foot, 0.07 * long], [0.1, foot, 0.07 * long], [0.1, fin, 0.13 * long], [-0.1, fin, 0.13 * long], foul); // prettier-ignore
    b.quad([0.1, foot, -0.1 * long], [-0.1, foot, -0.1 * long], [-0.1, fin, -0.09 * long], [0.1, fin, -0.09 * long], foul); // prettier-ignore
    b.box(0, foot - 0.14, -0.015 * long, 0.36, 0.26, 0.2 * long, foul);
    b.box(0, -deep - 0.55, -0.44 * long, 0.07, deep + 0.5, 0.45, foul);
  } else {
    // Two screws, which is one more than he needs.
    for (const s of [-1, 1]) {
      strut(b, [s * 0.4, -deep * 0.55, -0.3 * long], [s * 0.4, -deep * 0.9, -0.46 * long], 0.06, STEEL, 4); // prettier-ignore
      for (let k = 0; k < 3; k += 1)
        b.at(s * 0.4, -deep * 0.9, -0.465 * long, 0, () => {
          const a = (k / 3) * Math.PI * 2;
          strut(b, [0, 0, 0], [Math.sin(a) * 0.24, Math.cos(a) * 0.24, 0.04], 0.13, YELLOW, 4);
        });
    }
  }
  if (boat.isCovered === true) {
    // Under its cloth until spring, which was a while ago.
    const cloth = paint(isSail ? 0x2a5a92 : 0x3a7a6a);
    const ridge = (i: number): Point => [0, high + [1, 1.25, 1.3, 1.25, 0.95, 0.5][i]!, at(i, 1, 4)[2]]; // prettier-ignore
    const hem = (i: number, s: number): Point => {
      const [x, y, z] = at(i, s, 4);
      return [x * 1.05 + s * 0.04, y - 0.4, z];
    };
    for (let i = 0; i + 1 < STATIONS.length; i += 1) {
      b.quad(hem(i + 1, 1), hem(i, 1), at(i, 1.05, 4), at(i + 1, 1.05, 4), cloth);
      b.quad(hem(i, -1), hem(i + 1, -1), at(i + 1, -1.05, 4), at(i, -1.05, 4), cloth);
      b.quad(at(i + 1, 1.05, 4), at(i, 1.05, 4), ridge(i), ridge(i + 1), cloth);
      b.quad(at(i, -1.05, 4), at(i + 1, -1.05, 4), ridge(i + 1), ridge(i), cloth);
    }
    b.triangle(at(0, 1.05, 4), at(0, -1.05, 4), ridge(0), cloth);
    b.quad(at(0, 1.05, 4), hem(0, 1), hem(0, -1), at(0, -1.05, 4), cloth);
    return;
  }
  if (isSail) {
    b.box(0, high * 0.96, 0.06 * long, wide * 0.56, 0.5, long * 0.34, WHITE);
    for (const s of [-1, 1]) b.box(s * wide * 0.281, high + 0.14, 0.06 * long, 0.02, 0.2, long * 0.26, GLASS); // prettier-ignore
    const mast = long * 1.12;
    strut(b, [0, high, 0.09 * long], [0, high + mast, 0.09 * long], 0.14, MAST, 4);
    strut(b, [0, high + 1.2, 0.08 * long], [0, high + 1.2, -0.38 * long], 0.26, BLUE, 4);
    strut(b, [-0.8, high + mast * 0.58, 0.09 * long], [0.8, high + mast * 0.58, 0.09 * long], 0.06, MAST, 3); // prettier-ignore
    for (const [x, z] of [
      [0, 0.49],
      [0, -0.49],
      [wide * 0.48, 0.06],
      [-wide * 0.48, 0.06],
    ] as const)
      // prettier-ignore
      strut(b, [0, high + mast * 0.97, 0.09 * long], [x, high, z * long], 0.025, STEEL, 3);
  } else {
    const deckY = high * 0.98;
    b.box(0, deckY, 0.02 * long, wide * 0.7, 0.55, long * 0.44, WHITE);
    b.box(0, deckY + 0.55, 0, wide * 0.66, 0.55, long * 0.36, GLASS);
    b.box(0, deckY + 1.1, -0.02 * long, wide * 0.74, 0.12, long * 0.44, WHITE);
    b.box(0, deckY + 1.22, -0.03 * long, wide * 0.5, 0.45, long * 0.16, WHITE);
    strut(b, [0, deckY + 1.2, -0.14 * long], [0, deckY + 3, -0.18 * long], 0.07, WHITE, 4);
  }
  // Its rail.
  for (const s of [-1, 1])
    for (let i = 1; i < 5; i += 1) {
      const [p, q] = [at(i, s * 0.95, 4), at(Math.min(5, i + 1), s * 0.95, 4)];
      strut(b, p, [p[0], p[1] + 0.55, p[2]], 0.03, STEEL, 3);
      strut(b, [p[0], p[1] + 0.55, p[2]], [q[0], q[1] + 0.55, q[2]], 0.03, STEEL, 3);
    }
}

/** On blocks, with props under it, and a ladder for whoever paints it. */
function hauled(b: PlaceBuilder, boat: Boat): void {
  const up = standsAt(boat);
  const half = boat.long * (boat.isSail ? 0.3 : 0.34) * 0.5;
  b.at(0, up, 0, 0, () => {
    boatOf(b, boat);
  });
  for (const z of boat.isSail ? [-0.08, 0.05] : [-0.3, 0, 0.26])
    b.box(0, 0, z * boat.long, 0.95, boat.isSail ? 0.13 : 0.5, 0.32, WOOD);
  for (const s of [-1, 1])
    for (const z of [-0.28, 0.2]) {
      const [x, y, at] = [s * half * 0.74, up - deepOf(boat) * 0.42, z * boat.long];
      for (const [dx, dz] of [
        [0.55, 0],
        [-0.15, 0.4],
        [-0.15, -0.4],
      ] as const)
        // prettier-ignore
        strut(b, [x + s * (0.35 + dx), 0, at + dz], [x + s * 0.2, y * 0.62, at], 0.06, YELLOW, 3);
      strut(b, [x + s * 0.2, y * 0.55, at], [x, y, at], 0.07, STEEL, 4);
      b.box(x, y - 0.05, at, 0.32, 0.08, 0.32, DARK_WOOD);
    }
  const [foot, top] = [half + 0.75, half * 0.97];
  const y = up + 1.35;
  for (const dz of [-0.2, 0.2]) strut(b, [foot, 0, dz - 1], [top, y, dz - 1], 0.05, STEEL, 4);
  for (let i = 1; i < Math.floor(y / 0.3); i += 1) {
    const t = (i * 0.3) / y;
    const x = foot + (top - foot) * t;
    strut(b, [x, i * 0.3, -1.2], [x, i * 0.3, -0.8], 0.035, STEEL, 3);
  }
}

const [CREAM, SNOW, NAVY, WINE, SEA, SUN] = [0xf7f0da, 0xf4f3ee, 0x24476b, 0x8b2f2a, 0x2f6d6a, 0xe3a02c] as const; // prettier-ignore
const [RUST_RED, DEEP_BLUE, BLACK] = [0xa03c2e, 0x2b4f86, 0x2e3236] as const;
const DRY: readonly (Boat & { readonly x: number; readonly z: number; readonly yaw: number })[] = [
  { x: 2822, z: 1561, yaw: 1.9, long: 11, hex: NAVY, under: RUST_RED, isSail: true, name: 'RUNWAY' }, // prettier-ignore
  { x: 2829, z: 1567.5, yaw: 1.9, long: 9, hex: SNOW, under: DEEP_BLUE, isSail: false, name: 'SHE GOT THE HOUSE' }, // prettier-ignore
  { x: 2844, z: 1561, yaw: 1.75, long: 12, hex: SNOW, under: RUST_RED, isSail: true, isPrimed: true, name: 'PIVOT' }, // prettier-ignore
  { x: 2849.5, z: 1571.5, yaw: 1.75, long: 8.4, hex: SUN, under: BLACK, isSail: false, isCovered: true }, // prettier-ignore
  { x: 2815, z: 1579, yaw: -1.3, long: 10, hex: CREAM, under: DEEP_BLUE, isSail: true, isCovered: true }, // prettier-ignore
  { x: 2832, z: 1581, yaw: -1.4, long: 10.5, hex: WINE, under: BLACK, isSail: true, name: 'UNSINKABLE II' }, // prettier-ignore
  { x: 2822, z: 1598.5, yaw: 1.65, long: 9.6, hex: SEA, under: RUST_RED, isSail: false, isPrimed: true, name: 'LAST ROUND' }, // prettier-ignore
  { x: 2839, z: 1599.5, yaw: 1.6, long: 11.5, hex: SNOW, under: DEEP_BLUE, isSail: true, name: 'OUT OF OFFICE' }, // prettier-ignore
  { x: 2824, z: 1611.5, yaw: -1.45, long: 8.8, hex: NAVY, under: BLACK, isSail: true, isPrimed: true }, // prettier-ignore
];
const SLUNG: Boat = { long: 10, hex: SNOW, under: RUST_RED, isSail: false, name: 'EXIT STRATEGY' };

/** Four legs on wheels, open at the end where the mast goes through. */
function travelLift(b: PlaceBuilder): void {
  const { half, long, high } = LIFT;
  const [z0, z1] = [-long / 2, long / 2];
  for (const s of [-1, 1]) {
    const x = s * half;
    for (const z of [z0, z1]) {
      b.box(x, 1.1, z, 0.42, high - 1.1, 0.5, BLUE);
      b.at(x, 0.72, z, Math.PI / 2, () => {
        for (const side of [-1, 1])
          for (let k = 0; k < 10; k += 1) {
            const [p, q] = [(k / 10) * Math.PI * 2, ((k + 1) / 10) * Math.PI * 2];
            const [px, py, qx, qy] = [Math.sin(p) * 0.72, Math.cos(p) * 0.72, Math.sin(q) * 0.72, Math.cos(q) * 0.72]; // prettier-ignore
            if (side > 0) {
              b.quad([px, py, -0.26], [qx, qy, -0.26], [qx, qy, 0.26], [px, py, 0.26], TYRE);
              b.triangle([0, 0, 0.27], [qx, qy, 0.26], [px, py, 0.26], k % 2 === 0 ? YELLOW : TYRE);
            } else b.triangle([0, 0, -0.27], [px, py, -0.26], [qx, qy, -0.26], TYRE);
          }
      });
    }
    b.box(x, high - 0.6, 0, 0.44, 0.6, long, BLUE);
    b.box(x, 1.15, 0, 0.36, 0.42, long, BLUE);
    strut(b, [x, 1.5, z0 + 0.2], [x, high - 0.6, 0], 0.2, BLUE, 4);
    strut(b, [x, 1.5, z1 - 0.2], [x, high - 0.6, 0], 0.2, BLUE, 4);
    b.at(x + s * 0.23, high - 0.52, 0, (s * Math.PI) / 2, () => {
      write(b, '50 TONS', 0.42, WHITE);
    });
  }
  // The end with the engine, and a cabin that hangs on a leg.
  b.box(0, high - 0.65, z0, half * 2, 0.65, 0.55, BLUE);
  b.box(half - 0.2, 1.6, z0 + 1.3, 0.9, 0.8, 1.6, YELLOW);
  b.box(-half + 0.1, 1.6, z0 + 1.1, 1, 0.8, 1.1, YELLOW);
  b.box(-half + 0.1, 2.4, z0 + 1.1, 0.95, 0.85, 1.05, GLASS);
  b.box(-half + 0.1, 3.25, z0 + 1.1, 1.1, 0.1, 1.2, YELLOW);
  const line = 2.5;
  b.at(0, line, 0.4, 0, () => {
    boatOf(b, SLUNG);
  });
  // Two slings go under it, and the hull hangs where they meet.
  const [reach, low] = [SLUNG.long * 0.17 + 0.14, line - deepOf(SLUNG) - 0.06];
  for (const z of [-2.1, 2.2]) {
    const dots: Point[] = [[-half + 0.3, high - 0.5, z], [-reach, line + 0.9, z], [-reach * 0.72, low + 0.22, z], [0, low, z], [reach * 0.72, low + 0.22, z], [reach, line + 0.9, z], [half - 0.3, high - 0.5, z]]; // prettier-ignore
    dots.slice(1).forEach((to, i) => {
      const from = dots[i]!;
      b.quad([from[0], from[1], from[2] + 0.13], [from[0], from[1], from[2] - 0.13], [to[0], to[1], to[2] - 0.13], [to[0], to[1], to[2] + 0.13], SLING); // prettier-ignore
      b.quad([to[0], to[1], to[2] + 0.13], [to[0], to[1], to[2] - 0.13], [from[0], from[1], from[2] - 0.13], [from[0], from[1], from[2] + 0.13], SLING); // prettier-ignore
    });
  }
}

const DRUMS = [0x2f6fb0, 0xc4452f, 0x2f7a5c, 0x51575a].map(paint);

function* yard(host: WorldHost): Building<ParkPlace> {
  const floor = host.streetAt(AT.x, AT.z);
  const up = (x: number, z: number): number => host.streetAt(x, z) - floor;
  const b = parkBuilder();
  const roll = dice(835);
  const solids: Blocker[] = [];
  const put = (
    x: number,
    z: number,
    yaw: number,
    half: readonly [number, number],
    high: number,
    build: () => void,
  ): void => {
    // prettier-ignore
    b.at(x - AT.x, up(x, z), z - AT.z, yaw, build);
    solids.push(layOut({ x, y: floor + up(x, z), z }, yaw).solid(-half[0], -half[1], half[0], half[1], high)); // prettier-ignore
  };
  for (const { x, z, yaw, ...boat } of DRY) {
    put(x, z, yaw, [boat.long * 0.15, boat.long * 0.46], 4, () => {
      hauled(b, boat);
    });
    yield;
  }
  // Its bow to the water.
  const { x, z, half, long } = LIFT;
  b.at(x - AT.x, up(x, z), z - AT.z, Math.PI / 2, () => {
    travelLift(b);
  });
  const lift = layOut({ x, y: floor, z }, Math.PI / 2);
  for (const s of [-1, 1]) solids.push(lift.solid(s * half - 0.4, -long / 2 - 0.7, s * half + 0.4, long / 2 + 0.7, 7)); // prettier-ignore
  yield;
  for (const pier of PIERS) {
    const [x0, x1] = [PIER_X, pier.x1];
    b.box((x0 + x1) / 2 - AT.x, PIER_UP - floor - 0.5, pier.z - AT.z, x1 - x0, 0.5, PIER_HALF * 2, STONE); // prettier-ignore
    for (let at = x0 + 3; at < x1; at += 4.4)
      b.tin(at - AT.x, -1 - floor, pier.z - AT.z, 0.3, 0.3, PIER_UP + 0.6, DARK_WOOD, { sides: 7 }); // prettier-ignore
    b.box(x1 - 0.2 - AT.x, PIER_UP - floor, pier.z - AT.z, 0.3, 0.3, PIER_HALF * 2, YELLOW);
  }
  // Masts on trestles, a container that was never sent on, drums, and an anchor against it.
  put(2811, 1590.5, 1.6, [0.7, 5], 1, () => {
    for (const t of [-3.4, 3.4]) {
      b.box(0, 0.72, t, 1.3, 0.1, 0.12, WOOD);
      for (const s of [-1, 1]) strut(b, [s * 0.6, 0, t], [s * 0.4, 0.72, t], 0.08, WOOD, 4);
    }
    for (const s of [-0.4, 0, 0.36]) strut(b, [s, 0.9, -5], [s + 0.05, 0.9, 5 - Math.abs(s) * 3], 0.15, s === 0 ? TEAK : MAST, 4); // prettier-ignore
  });
  put(2846, 1612.5, 1.6, [1.25, 3.1], 2.6, () => {
    const box = paint(0xb4502f);
    b.box(0, 0.1, 0, 2.4, 2.5, 6, box);
    for (let i = 0; i < 11; i += 1)
      for (const s of [-1, 1]) b.box(s * 1.21, 0.2, -2.7 + i * 0.54, 0.05, 2.3, 0.2, paint(0x994326)); // prettier-ignore
    for (const s of [-1, 1]) for (const y of [0, 2.5]) b.box(s * 1.15, y, 0, 0.16, 0.14, 6.04, paint(0x7d3620)); // prettier-ignore
    for (const s of [-0.3, 0.3]) strut(b, [s, 0.25, 3.05], [s, 2.5, 3.05], 0.05, STEEL, 4);
  });
  for (let i = 0; i < 7; i += 1) {
    const [px, pz] = [2852.5 + (i % 4) * 0.72 + roll() * 0.1, 1611 + Math.floor(i / 4) * 0.75];
    put(px, pz, 0, [0.3, 0.3], 0.9, () => {
      const skin = choose(roll, DRUMS, IRON);
      b.tin(0, 0, 0, 0.29, 0.29, 0.86, skin, { sides: 10, top: STEEL });
      b.tin(0, 0.42, 0, 0.305, 0.305, 0.05, skin, { sides: 10, top: null });
    });
  }
  yield;
  const body = putUp(host, 'boat-yard', b.finish(), { x: AT.x, y: floor, z: AT.z });
  const floats = yield* buildMarina(host, 'park-boat-yard-floats', { x: AT.x, y: 0, z: AT.z }, FLOATS); // prettier-ignore
  const docks = meshesOf(host, 'park-boat-yard-docks', floats.docks.finish(), { x: AT.x, y: 0, z: AT.z }); // prettier-ignore
  for (const mesh of docks) mesh.receiveShadow = true;
  return {
    meshes: [body.mesh, ...docks, floats.boats],
    solids,
    step(now): void {
      body.light(now.boost);
      floats.step(now);
    },
    landAt(px, pz): number | null {
      for (const pier of PIERS)
        if (px > PIER_X && px < pier.x1 && Math.abs(pz - pier.z) < PIER_HALF) return PIER_UP;
      return dockAt(px, pz, FLOATS);
    },
  };
}

export const YARD_SITES: readonly ParkSite[] = Object.freeze([
  { name: 'boat yard', ...AT, seenM: 330, build: yard },
]);
