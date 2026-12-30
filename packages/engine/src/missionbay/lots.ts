/**
 * The cars in the car parks: nose in, in the bays that the ground has painted on it, one draw to a
 * stretch of them. What stands
 * in them is what stands in any car park: mostly white, mostly too big.
 */

import { paint, parkBuilder, putUp, type ParkPlace, type ParkSite } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { choose, dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { layOut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { collectSolid } from '../world/sf-furniture-layer.js';
import { streetFurniture } from '../world/street-standing.js';
import { LOTS } from './lot-plan.js';

const GLASS = paint(0x2f4049);
const TYRE = paint(0x1b1c1e);
const HUB = paint(0x9a9d9f);
const UNDER = paint(0x2a2b2d);
const HEAD = paint(0xf4f1e2);
const TAIL = paint(0xb3271f);
const PLATE = paint(0xe9e7df);
/** White, grey and black for the most part, as anywhere. */
// prettier-ignore
const PAINTS = [
  0xeeeeea, 0xe3e4e4, 0xd8d9d7, 0xb9bdc0, 0xa3a8ab, 0x7f858a, 0x52575c, 0x2c2f33, 0x232a35, 0x33486b, 0x7c2f2d, 0x4b6458, 0x8a9fae,
].map(paint);

/** From the side, nose to the right: the top of the body, then of the glass over it. */
interface Kind {
  readonly long: number;
  readonly wide: number;
  readonly hood: number;
  readonly belt: number;
  /** Along: where the back window starts, the roof, and the windscreen ends. */
  readonly cabin: readonly [number, number, number, number];
  readonly roof: number;
  readonly often: number;
}
// prettier-ignore
const KINDS: readonly Kind[] = [
  { long: 4.6, wide: 1.8, hood: 0.86, belt: 0.95, cabin: [-1.75, -0.85, 0.45, 1.25], roof: 1.44, often: 4 },
  { long: 4.1, wide: 1.76, hood: 0.92, belt: 1, cabin: [-1.98, -1.6, 0.35, 1.15], roof: 1.52, often: 3 },
  { long: 4.65, wide: 1.9, hood: 1.05, belt: 1.12, cabin: [-2.2, -1.85, 0.3, 1.05], roof: 1.74, often: 4 },
  { long: 5, wide: 1.94, hood: 1.08, belt: 1.2, cabin: [-2.42, -2.36, 1.1, 1.85], roof: 2, often: 1 },
];
const DECK: readonly Kind[] = KINDS.flatMap((kind) => Array<Kind>(kind.often).fill(kind));

function car(b: PlaceBuilder, kind: Kind, body: Paint): void {
  const { long, wide, hood, belt, roof, cabin } = kind;
  const [z, x, top] = [long / 2, wide / 2, x4(wide)];
  const low = 0.28;
  const [back, roofBack, roofFront, front] = cabin;
  const slab = (
    z0: number,
    y0: number,
    z1: number,
    y1: number,
    half0: number,
    half1: number,
    wears: Paint,
  ): void => {
    // prettier-ignore
    b.quad([-half0, y0, z0], [half0, y0, z0], [half1, y1, z1], [-half1, y1, z1], wears);
  };
  // Along the top from nose to tail, and then its two sides.
  slab(z, low, z, hood - 0.14, x, x, body);
  slab(z, hood - 0.14, front, belt, x, x, body);
  slab(front, belt, roofFront, roof, x - 0.06, top, GLASS);
  slab(roofFront, roof, roofBack, roof, top, top, body);
  slab(roofBack, roof, back, belt, top, x - 0.06, GLASS);
  slab(back, belt, -z, belt - 0.05, x, x, body);
  slab(-z, belt - 0.05, -z, low, x, x, body);
  slab(-z, 0.03, z, 0.03, x - 0.1, x - 0.1, UNDER);
  for (const side of [-1, 1] as const) {
    const at = (up: number, along: number, out = x): Point => [side * out, up, along];
    const four = (p: Point, q: Point, r: Point, s: Point, wears: Paint): void => {
      if (side > 0) b.quad(p, q, r, s, wears);
      else b.quad(q, p, s, r, wears);
    };
    four(at(low, z), at(low, -z), at(belt - 0.05, -z), at(hood - 0.14, z), body);
    b.triangle(...((side > 0 ? [at(hood - 0.14, z), at(belt - 0.05, -z), at(belt, front)] : [at(belt - 0.05, -z), at(hood - 0.14, z), at(belt, front)]) as [Point, Point, Point]), body); // prettier-ignore
    const [s0, s1] = [x - 0.06, top];
    four(at(belt, front, s0), at(belt, back, s0), at(roof, roofBack, s1), at(roof, roofFront, s1), body); // prettier-ignore
    // Two windows in it, with a post between them.
    const post = (roofBack + roofFront) / 2 - 0.1;
    const pane = (up: number, along: number): Point => {
      const share = (up - belt) / (roof - belt);
      return at(up, along, s0 + (s1 - s0) * share + 0.014);
    };
    const [y0, y1] = [belt + 0.02, roof - 0.07];
    four(pane(y0, front - 0.16), pane(y0, post + 0.05), pane(y1, post + 0.05), pane(y1, roofFront + 0.02), GLASS); // prettier-ignore
    four(pane(y0, post - 0.05), pane(y0, back + 0.2), pane(y1, roofBack + 0.02), pane(y1, post - 0.05), GLASS); // prettier-ignore
    for (const along of [z - 0.86, -z + 0.84]) {
      const rim = (i: number): Point => {
        const turn = (i / 7) * Math.PI * 2;
        return at(0.33 + Math.cos(turn) * 0.33, along + Math.sin(turn) * 0.33 * side, x + 0.015);
      };
      const hub = (i: number): Point => {
        const turn = (i / 4) * Math.PI * 2;
        return at(0.33 + Math.cos(turn) * 0.17, along + Math.sin(turn) * 0.17 * side, x + 0.025);
      };
      const round = (p: Point, q: Point, r: Point, wears: Paint): void => {
        b.triangle(p, q, r, wears);
      };
      for (let i = 1; i < 6; i += 1) round(rim(0), rim(i), rim(i + 1), TYRE);
      for (let i = 1; i < 3; i += 1) round(hub(0), hub(i), hub(i + 1), HUB);
    }
    b.quad([side * x * 0.72 - 0.2, hood - 0.36, z + 0.012], [side * x * 0.72 + 0.2, hood - 0.36, z + 0.012], [side * x * 0.72 + 0.2, hood - 0.2, z + 0.012], [side * x * 0.72 - 0.2, hood - 0.2, z + 0.012], HEAD); // prettier-ignore
    b.quad([side * x * 0.76 + 0.18, belt - 0.32, -z - 0.012], [side * x * 0.76 - 0.18, belt - 0.32, -z - 0.012], [side * x * 0.76 - 0.18, belt - 0.13, -z - 0.012], [side * x * 0.76 + 0.18, belt - 0.13, -z - 0.012], TAIL); // prettier-ignore
  }
  b.quad([0.26, 0.5, -z - 0.012], [-0.26, 0.5, -z - 0.012], [-0.26, 0.64, -z - 0.012], [0.26, 0.64, -z - 0.012], PLATE); // prettier-ignore
}

/** Half the width of the roof. */
const x4 = (wide: number): number => wide / 2 - 0.24;

interface Spot3 {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

function carsOf(line: string): readonly Spot3[] {
  const all = line.split(' ').map(Number);
  const cars: Spot3[] = [];
  for (let i = 0; i + 2 < all.length; i += 3)
    cars.push({ x: all[i]! / 10, z: all[i + 1]! / 10, yaw: all[i + 2]! / 100 });
  return cars;
}

function* lot(host: WorldHost, cars: readonly Spot3[], mid: Spot3, i: number): Building<ParkPlace> {
  const b = parkBuilder();
  const roll = dice(4100 + i);
  const solids: Blocker[] = [];
  const floor = host.streetAt(cars[0]!.x, cars[0]!.z);
  const furniture = streetFurniture();
  const inWay: Blocker[] = [];
  for (const [k, { x, z, yaw }] of cars.entries()) {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    // The trees and lamps are planted by another list, and were there before the car.
    inWay.length = 0;
    if (furniture !== null) collectSolid(furniture, x, z, 3, inWay);
    const isTaken = inWay.some(({ minX, maxX, minZ, maxZ }) => {
      const [dx, dz] = [(minX + maxX) / 2 - x, (minZ + maxZ) / 2 - z];
      return Math.abs(dx * c - dz * s) < 1.3 && Math.abs(dx * s + dz * c) < 2.8;
    });
    if (isTaken) continue;
    const ends = [1.3, -1.3].map((along) => host.streetAt(x + s * along, z + c * along));
    const y = (ends[0]! + ends[1]!) / 2;
    const kind = choose(roll, DECK, KINDS[0]!);
    const body = choose(roll, PAINTS, PLATE);
    // Nobody parks quite straight.
    const turn = yaw + (roll() - 0.5) * 0.06;
    b.at(x - mid.x, y - floor, z - mid.z, turn, () => {
      car(b, kind, body);
    });
    const [w, l] = [kind.wide / 2, kind.long / 2];
    solids.push(layOut({ x, y, z }, turn).solid(-w, -l, w, l, kind.roof));
    if (k % 12 === 11) yield;
  }
  const { mesh } = putUp(host, `lot-${i}`, b.finish(), { x: mid.x, y: floor, z: mid.z });
  return { meshes: [mesh], solids };
}

export const LOT_SITES: readonly ParkSite[] = Object.freeze(
  LOTS.map((line, i): ParkSite => {
    const cars = carsOf(line);
    const mid = cars.reduce(
      (sum, one) => ({ x: sum.x + one.x / cars.length, z: sum.z + one.z / cars.length, yaw: 0 }),
      { x: 0, z: 0, yaw: 0 },
    );
    return {
      name: `car park ${i}`,
      x: mid.x,
      z: mid.z,
      seenM: 330,
      build: (host) => lot(host, cars, mid, i),
    };
  }),
);
