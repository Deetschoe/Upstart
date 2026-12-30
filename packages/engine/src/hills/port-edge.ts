/**
 * Where the port's land by Hunters Point ends: the survey stops there in a straight line, which is
 * a wharf wherever goods were landed, and a bank of broken rock wherever they were not.
 */

import { DARK_WOOD, IRON, paint } from '../park/parts.js';
import { boulder } from '../park/rocks.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { outlined, solid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { PORT_EDGE, wharfAt, type Stretch } from './heights-plan.js';
import type { GroundAt } from './rock.js';

const DECK = [paint(0xaaa598), paint(0x9f9a8e)] as const;
const FACE = paint(0x8a867b);
const WET = paint(0x4d5548);
const RAIL = paint(0xc9a43c);
const EARTH = [paint(0x7d7561), paint(0x6b6554)] as const;
const RUBBLE = [paint(0x8f8b80), paint(0x726e65)] as const;
const BOXES = [paint(0xa8482f), paint(0x2f6f8c), paint(0xc9a43c), paint(0x5f7d4f), paint(0x9aa0a0)] as const; // prettier-ignore

const PIECE_M = 8;
/** Over the ground that goes on under it, so that the two never fight. */
const OVER_M = 0.04;
const deckY = (z: number): number => (wharfAt(z) ?? 0) + OVER_M;

/** The floor of the wharf, which has no land under it. */
export const wharfFloorAt = (x: number, z: number): number | null =>
  x < PORT_EDGE.x || x > PORT_EDGE.x + PORT_EDGE.wideM || wharfAt(z) === null ? null : deckY(z);

/** Down to here the wall goes, under the lowest water. */
const DEEP_Y = -1.4;
const RAIL_M = [0.5, 0.42] as const;
const BOX_M = [2.44, 2.59, 6.1] as const;
/** Left over from the last ship, `[x out, z, how many high, colour]`. */
const STACKS = Object.freeze([
  [4, 4030, 2, 0], [4, 4037, 1, 1], [7.2, 4030.4, 1, 3], [4.4, 4121, 1, 2], [4, 4214, 2, 1], [7.4, 4213.4, 2, 4], [4.2, 4221, 1, 0], [5, 3842, 1, 3],
]) as readonly (readonly [number, number, number, number])[]; // prettier-ignore

/** The stretch cut into pieces of about the same length. */
function piecesOf([from, to]: Stretch): readonly number[] {
  const count = Math.max(1, Math.round((to - from) / PIECE_M));
  return Array.from({ length: count + 1 }, (_, n) => from + ((to - from) * n) / count);
}

function* wharf(b: PlaceBuilder, stretch: Stretch, solids: Blocker[]): Building<void> {
  const { x, wideM } = PORT_EDGE;
  const outX = x + wideM;
  const zs = piecesOf(stretch);
  const deck = (dx: number, z: number): Point => [x + dx, deckY(z), z];
  for (let n = 1; n < zs.length; n += 1) {
    const [z0, z1] = [zs[n - 1]!, zs[n]!];
    for (const [near, far] of [
      [-0.5, wideM / 2],
      [wideM / 2, wideM],
    ] as const)
      b.quad(deck(near, z1), deck(far, z1), deck(far, z0), deck(near, z0), DECK[n % 2]!);
    const [p, q] = [deck(wideM, z1), deck(wideM, z0)];
    b.quad([outX, 0.5, z1], [outX, 0.5, z0], q, p, FACE);
    b.quad([outX, DEEP_Y, z1], [outX, DEEP_Y, z0], [outX, 0.5, z0], [outX, 0.5, z1], WET);
    const [low, high] = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
    b.box(outX - 0.3, low - 0.05, (z0 + z1) / 2, RAIL_M[0], RAIL_M[1] + high - low, z1 - z0 - 0.5, RAIL); // prettier-ignore
    solids.push(solid({ x: outX, y: high, z: (z0 + z1) / 2 }, 0, 0, 1.2, z1 - z0, 1.1));
    // Timber that ships rub along, and something to tie them to.
    for (const z of [z0 + 1, (z0 + z1) / 2 + 1])
      b.box(outX + 0.16, DEEP_Y, z, 0.36, low - DEEP_Y - 0.2, 0.36, DARK_WOOD);
    if (n % 2 === 0) {
      const [cx, cy, cz] = [outX - 1.3, deckY(z0), z0];
      b.tin(cx, cy, cz, 0.2, 0.16, 0.5, IRON, { sides: 6, top: null });
      b.tin(cx, cy + 0.5, cz, 0.3, 0.26, 0.16, IRON, { sides: 6 });
      solids.push(solid({ x: cx, y: cy, z: cz }, 0, 0, 0.6, 0.6, 0.7));
    }
    if (n % 6 === 0) yield;
  }
  // The two ends of it, down to the water.
  stretch.forEach((z, end) => {
    const [a, c] = [deck(-0.5, z), deck(wideM, z)];
    const [low, out]: readonly [Point, Point] = [
      [a[0], DEEP_Y, z],
      [c[0], DEEP_Y, z],
    ];
    if (end === 1) b.quad(low, out, c, a, FACE);
    else b.quad(out, low, a, c, FACE);
    b.box(x + wideM / 2, Math.min(a[1], c[1]), z + (end === 1 ? -0.3 : 0.3), wideM - 1, RAIL_M[1], RAIL_M[0], RAIL); // prettier-ignore
    solids.push(solid({ x: x + wideM / 2, y: a[1], z }, 0, 0, wideM, 1, 1.1));
  });
}

function* bank(
  b: PlaceBuilder,
  groundAt: GroundAt,
  stretch: Stretch,
  roll: () => number,
  solids: Blocker[],
): Building<void> {
  const { x } = PORT_EDGE;
  const zs = piecesOf(stretch);
  const rows = zs.map((z, n): readonly Point[] => {
    const top = Math.max(0.3, groundAt(x - 0.5, z));
    // The ends run back to the line, so that the bank is no cut slice of a cake.
    const reach = n === 0 || n === zs.length - 1 ? 0.75 : 0.9 + roll() * 0.3;
    return [
      [x - 0.5, top, z],
      [x + 0.6 + top * 0.6 * reach, top * 0.62, z],
      [x + 1.6 + top * 1.7 * reach, DEEP_Y, z],
    ];
  });
  for (let n = 1; n < rows.length; n += 1) {
    const [a, c] = [rows[n - 1]!, rows[n]!];
    for (const k of [0, 1]) b.quad(c[k]!, c[k + 1]!, a[k + 1]!, a[k]!, EARTH[(n + k) % 2]!);
    const top = Math.max(a[0]![1], c[0]![1]);
    solids.push(outlined([[x - 0.4, zs[n - 1]!], [x + 1.4, zs[n - 1]!], [x + 1.4, zs[n]!], [x - 0.4, zs[n]!]], top + 1.4)); // prettier-ignore
    for (let z = zs[n - 1]!; z < zs[n]!; z += 1.7) {
      const share = (z - zs[n - 1]!) / (zs[n]! - zs[n - 1]!);
      const at = (k: number, down: number): Point =>
        [0, 1, 2].map((i) => {
          const [one, two] = [a, c].map((row) => row[k]![i]! + (row[k + 1]![i]! - row[k]![i]!) * down); // prettier-ignore
          return one! + (two! - one!) * share;
        }) as unknown as Point;
      for (const [k, down, size] of [
        [0, 0.05, 0.75],
        [0, 0.6 + roll() * 0.4, 0.6],
        [1, 0.1 + roll() * 0.4, 0.9],
      ] as const) {
        const [px, py, pz] = at(k, down);
        const half = size * (0.75 + roll() * 0.6);
        boulder(b, px, py + half * 0.15, pz, [half, half * 0.8, half * 1.15], RUBBLE, roll);
      }
    }
    yield;
  }
}

/** All of it, on the ground that is there. */
export function* portEdge(
  b: PlaceBuilder,
  groundAt: GroundAt,
  roll: () => number,
  solids: Blocker[],
): Building<void> {
  for (const levels of PORT_EDGE.wharves)
    yield* wharf(b, [levels[0]![0], levels.at(-1)![0]], solids);
  for (const stretch of PORT_EDGE.banks) yield* bank(b, groundAt, stretch, roll, solids);
  const [wide, high, long] = BOX_M;
  for (const [out, z, count, hue] of STACKS) {
    const [x, y] = [PORT_EDGE.x + out, deckY(z)];
    for (let n = 0; n < count; n += 1) {
      const wears = BOXES[(hue + n * 2) % BOXES.length]!;
      b.box(x, y + n * high, z, wide, high - 0.04, long, wears);
      // The ribs, which tell a container from a brick.
      for (let k = -2; k <= 2; k += 1)
        b.box(x, y + n * high + 0.18, z + (k * long) / 5.4, wide + 0.1, high - 0.4, 0.42, wears);
    }
    solids.push(solid({ x, y, z }, 0, 0, wide, long, count * high));
  }
  yield;
}
