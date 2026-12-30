/**
 * The old cranes of the shipyard: two in the park that is named after them, one out by the dry
 * docks. Each is a tower on four legs with a house that turns on top, and a jib over the water.
 */

import { IRON, paint, parkBuilder, putUp, type ParkPlace, type ParkSite } from '../park/parts.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { layOut, strut } from '../sights/shapes.js';

const GREY = paint(0x8b9a99);
const LIGHT = paint(0xa9b5b1);
const RUST = paint(0x9a5a3c);
const GLASS = paint(0x2b3f4b);
const ROOF = paint(0x5d6a6c);
const LAMP = paint(0xd8492f);
const ROPE = paint(0x3a3f42);

interface Crane {
  readonly x: number;
  readonly z: number;
  /** The way its rails run, and which way the jib has been left. */
  readonly yaw: number;
  readonly turned: number;
}

const CRANES: readonly Crane[] = Object.freeze([
  { x: 2809, z: 1866, yaw: 0.32, turned: 1.9 },
  { x: 2857, z: 1866, yaw: 0.32, turned: 2.75 },
  { x: 3071.5, z: 1838, yaw: 0.08, turned: 0.7 },
]);

/** Half the way between its legs, the deck they carry, and where the house turns. */
const HALF = 4.2;
const DECK_UP = 9;
const TURNS_UP = 16;
const JIB = Object.freeze({ foot: 2.4, out: 21, up: 17 });

/** Two rails with rungs and crosses between them, from one height to another. */
function lattice(b: PlaceBuilder, a: Point, c: Point, wide: number, bays: number): void {
  const at = (t: number, side: number): Point => [
    side * wide * (1 - t * 0.72),
    a[1] + (c[1] - a[1]) * t,
    a[2] + (c[2] - a[2]) * t,
  ];
  for (const s of [-1, 1]) {
    strut(b, at(0, s), at(1, s), 0.3, LIGHT, 4);
    // Its braces cross from one rail to the other.
    for (let k = 0; k < bays; k += 1) {
      const [t0, t1] = [k / bays, (k + 1) / bays];
      strut(b, at(t0, s), at(t1, -s), 0.14, k % 3 === 1 ? RUST : LIGHT, 3);
    }
  }
  for (let k = 1; k <= bays; k += 1) strut(b, at(k / bays, -1), at(k / bays, 1), 0.16, GREY, 3);
}

function portal(b: PlaceBuilder): void {
  for (const x of [-HALF, HALF]) {
    for (const z of [-HALF, HALF]) {
      strut(b, [x, 0.9, z], [x * 0.72, DECK_UP, z * 0.72], 0.62, GREY, 4);
      b.box(x, 0, z, 0.8, 0.95, 2.2, RUST);
    }
    strut(b, [x, 1.4, -HALF], [x, 1.4, HALF], 0.4, GREY, 4);
    for (const s of [-1, 1])
      strut(b, [x * 0.98, 1.6, s * HALF], [x * 0.74, DECK_UP - 0.6, 0], 0.26, LIGHT, 4);
  }
  for (const s of [-1, 1])
    for (const e of [-1, 1])
      strut(b, [e * HALF * 0.86, 4.6, s * HALF * 0.86], [0, DECK_UP - 0.4, s * HALF * 0.74], 0.26, LIGHT, 4); // prettier-ignore
  b.box(0, DECK_UP - 0.3, 0, HALF * 1.7, 0.6, HALF * 1.7, GREY);
  // A rail round the deck, and a ladder up one leg that nobody may use.
  const edge = HALF * 0.83;
  for (const s of [-1, 1])
    for (const up of [0.75, 1.25]) {
      strut(b, [s * edge, DECK_UP + up, -edge], [s * edge, DECK_UP + up, edge], 0.06, RUST, 3);
      strut(b, [-edge, DECK_UP + up, s * edge], [edge, DECK_UP + up, s * edge], 0.06, RUST, 3);
    }
  b.tin(0, DECK_UP + 0.3, 0, 2.3, 1.7, TURNS_UP - DECK_UP - 0.3, GREY, { sides: 10, top: IRON });
  for (const up of [2, 4.4])
    b.tin(0, DECK_UP + up, 0, 2.3 - up * 0.085, 2.27 - up * 0.085, 0.24, RUST, { sides: 10, top: IRON }); // prettier-ignore
}

/** The house, its jib toward +z, and the weight behind it. */
function house(b: PlaceBuilder): void {
  b.tin(0, TURNS_UP, 0, 2.5, 2.5, 0.5, RUST, { sides: 12, top: IRON });
  const y = TURNS_UP + 0.5;
  b.box(0, y, -1.3, 4.2, 3.3, 7.2, LIGHT);
  b.box(0, y + 3.3, -1.3, 4.5, 0.22, 7.5, ROOF);
  b.box(0, y + 0.2, -5.4, 3.8, 2.2, 1.2, RUST);
  for (const s of [-1, 1])
    for (const z of [-3.8, -2, -0.2]) b.box(s * 2.08, y + 1.5, z, 0.12, 1.1, 1.2, GLASS);
  // Where the driver sat, out in front and to one side.
  b.box(-2.7, y + 0.2, 2.1, 1.7, 2.3, 2, GREY);
  b.box(-2.7, y + 1.1, 2.16, 1.76, 0.95, 2.04, GLASS);
  b.box(-2.7, y + 2.5, 2.1, 1.9, 0.14, 2.2, ROOF);
  const top: Point = [0, y + 8.6, -2.4];
  for (const s of [-1, 1]) {
    strut(b, [s * 1.7, y + 3.4, 1.6], [s * 0.3, top[1], top[2]], 0.28, GREY, 4);
    strut(b, [s * 1.7, y + 3.4, -4.6], [s * 0.3, top[1], top[2]], 0.28, GREY, 4);
  }
  b.box(0, top[1] - 0.2, top[2], 1.1, 0.5, 0.6, RUST);
  const [foot, tip]: [Point, Point] = [[0, y + 0.7, JIB.foot], [0, y + JIB.up, JIB.out]]; // prettier-ignore
  lattice(b, foot, tip, 1.5, 9);
  for (const s of [-0.3, 0.3])
    strut(b, [s, top[1] + 0.1, top[2]], [s, tip[1] - 0.2, tip[2] - 0.2], 0.08, ROPE, 3);
  b.box(0, tip[1] - 0.3, tip[2], 1, 0.6, 0.7, RUST);
  b.box(0, tip[1] + 0.3, tip[2], 0.22, 0.34, 0.22, LAMP);
  // The hook has been left hanging, well over everybody's head.
  const hangs = tip[1] - 13;
  for (const s of [-0.16, 0.16]) strut(b, [s, tip[1], tip[2]], [s, hangs, tip[2]], 0.05, ROPE, 3);
  b.box(0, hangs - 0.9, tip[2], 0.55, 0.95, 0.4, RUST);
  strut(b, [0, hangs - 0.9, tip[2]], [0, hangs - 1.5, tip[2]], 0.14, IRON, 4);
  strut(b, [0, hangs - 1.5, tip[2]], [0.34, hangs - 1.3, tip[2]], 0.13, IRON, 4);
}

function* crane(host: WorldHost, i: number): Building<ParkPlace> {
  const { x, z, yaw, turned } = CRANES[i]!;
  const y = host.streetAt(x, z);
  const b = parkBuilder();
  b.at(0, 0, 0, yaw, () => {
    portal(b);
  });
  yield;
  b.at(0, 0, 0, turned, () => {
    house(b);
  });
  yield;
  const laid = layOut({ x, y, z }, yaw);
  const { mesh, light } = putUp(host, `shipyard-crane-${i}`, b.finish(), { x, y, z });
  return {
    meshes: [mesh],
    solids: [-HALF, HALF].flatMap((lx) =>
      [-HALF, HALF].map((lz) => laid.solid(lx - 0.5, lz - 1.1, lx + 0.5, lz + 1.1, 5)),
    ),
    step(now): void {
      light(now.boost);
    },
  };
}

export const CRANE_SITES: readonly ParkSite[] = Object.freeze(
  CRANES.map((one, i): ParkSite => ({
    name: `shipyard crane ${i}`,
    x: one.x,
    z: one.z,
    seenM: 460,
    build: (host) => crane(host, i),
  })),
);
