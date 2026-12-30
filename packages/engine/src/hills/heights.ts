/**
 * What stands and lies on the bare heights in the middle of the city: the wall at Christmas Tree
 * Point, the floor of the lost tank on Tank Hill, the great cross on Mount Davidson, red rock and
 * dry grass.
 */

import type { Corners } from '../outer/areas/area.js';
import { IRON, paint, PALE_STONE, STONE } from '../park/parts.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { facingOut, outlined, solid, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { DAVIDSON, isOnWay, TANK_HILL, TWIN_PEAKS, type Crag } from './heights-plan.js';
import { crag, tussock, type GroundAt } from './rock.js';

const CONCRETE = paint(0xcfc8b8);
/** Under the arms no floor is near to light them, as `parkBuilder` takes of every ceiling. */
const UNDER_ARM = paint(0x826c92);
const WORN = paint(0xaea795);
const TELESCOPE = paint(0x7f959c);
const PLATE = paint(0xb08a4a);

const WALL_HIGH_M = 0.86;
const WALL_THICK_M = 0.5;
/** So deep that no slope shows under it. */
const FOOT_M = 1.4;

/** A wall along the edge of the pavement, low enough to sit on, and telescopes that look over it. */
export function overlook(b: PlaceBuilder, groundAt: GroundAt, solids: Blocker[]): void {
  const { overlook: line, scopes } = TWIN_PEAKS;
  // Square to the line at each corner, so that one length meets the next.
  const sides = line.map(([x, z], n) => {
    const [ax, az] = line[Math.max(0, n - 1)]!;
    const [bx, bz] = line[Math.min(line.length - 1, n + 1)]!;
    const long = Math.hypot(bx - ax, bz - az);
    const [ox, oz] = [((bz - az) / long) * (WALL_THICK_M / 2), (-(bx - ax) / long) * (WALL_THICK_M / 2)]; // prettier-ignore
    return { out: [x + ox, z + oz], within: [x - ox, z - oz], y: groundAt(x, z) } as const;
  });
  for (let n = 1; n < sides.length; n += 1) {
    const [p, q] = [sides[n - 1]!, sides[n]!];
    const at = ([x, z]: readonly [number, number], y: number): Point => [x, y, z];
    const [py, qy] = [p.y + WALL_HIGH_M, q.y + WALL_HIGH_M];
    b.quad(at(p.within, p.y - FOOT_M), at(q.within, q.y - FOOT_M), at(q.within, qy), at(p.within, py), CONCRETE); // prettier-ignore
    b.quad(at(q.out, q.y - FOOT_M), at(p.out, p.y - FOOT_M), at(p.out, py), at(q.out, qy), CONCRETE); // prettier-ignore
    b.quad(at(p.within, py), at(q.within, qy), at(q.out, qy), at(p.out, py), PALE_STONE);
    solids.push(outlined(facingOut([p.within, q.within, q.out, p.out]), Math.max(py, qy)));
  }
  for (const end of [sides[0]!, sides.at(-1)!]) {
    const [x, z] = [(end.out[0] + end.within[0]) / 2, (end.out[1] + end.within[1]) / 2];
    b.box(x, end.y - FOOT_M, z, 0.8, WALL_HIGH_M + FOOT_M + 0.12, 0.8, STONE);
  }
  for (const [x, z] of scopes) {
    const y = groundAt(x, z);
    b.at(x, y, z, Math.PI, () => {
      b.box(0, 0, 0, 0.5, 0.12, 0.5, WORN);
      b.tin(0, 0.12, 0, 0.09, 0.07, 1.12, IRON, { sides: 6, top: null });
      strut(b, [0, 1.42, -0.26], [0, 1.34, 0.34], 0.3, TELESCOPE, 4);
      strut(b, [0, 1.34, 0.34], [0, 1.31, 0.5], 0.2, IRON, 4);
      b.box(0, 1.05, -0.12, 0.2, 0.22, 0.12, PLATE);
    });
    solids.push(solid({ x, y, z }, 0, 0, 0.5, 0.5, 1.5));
  }
}

const SHAFT_M = [3.05, 2.7] as const;
const ARM_M = 2.7;
const ACROSS_M = 11.9;
/** The middle of the arms. */
const ARMS_AT_M = 23.6;

/** The tallest cross in the city, bare concrete, over the tops of its wood. */
export function cross(b: PlaceBuilder, solids: Blocker[]): void {
  const { x, z, y, highM } = DAVIDSON;
  b.at(x, y, z, 0, () => {
    b.box(0, -1.6, 0, 7.4, 1.75, 7.4, STONE);
    b.box(0, 0.15, 0, 5.6, 0.45, 5.6, PALE_STONE);
    const ring = (half: number, up: number): readonly Point[] => [[-half, up, half], [half, up, half], [half, up, -half], [-half, up, -half]]; // prettier-ignore
    const [low, high] = [ring(SHAFT_M[0] / 2, 0.6), ring(SHAFT_M[1] / 2, highM)];
    for (let n = 0; n < 4; n += 1) {
      const next = (n + 1) % 4;
      b.quad(low[n]!, low[next]!, high[next]!, high[n]!, CONCRETE);
    }
    b.quad(high[0]!, high[1]!, high[2]!, high[3]!, PALE_STONE);
    const [half, lowY, highY] = [ARM_M / 2, ARMS_AT_M - ARM_M / 2, ARMS_AT_M + ARM_M / 2];
    const arm = (end: number, up: number, side: number): Point => [side * half, up, end];
    for (const way of [-1, 1]) {
      const [from, to] = way < 0 ? [-ACROSS_M / 2, 0] : [0, ACROSS_M / 2];
      b.quad(arm(to, lowY, 1), arm(from, lowY, 1), arm(from, highY, 1), arm(to, highY, 1), CONCRETE); // prettier-ignore
      b.quad(arm(from, lowY, -1), arm(to, lowY, -1), arm(to, highY, -1), arm(from, highY, -1), CONCRETE); // prettier-ignore
      b.quad(arm(to, highY, -1), arm(from, highY, -1), arm(from, highY, 1), arm(to, highY, 1), CONCRETE); // prettier-ignore
      b.quad(arm(from, lowY, -1), arm(from, lowY, 1), arm(to, lowY, 1), arm(to, lowY, -1), UNDER_ARM); // prettier-ignore
      const end = (way * ACROSS_M) / 2;
      b.quad(arm(end, lowY, -way), arm(end, lowY, way), arm(end, highY, way), arm(end, highY, -way), CONCRETE); // prettier-ignore
    }
    b.box(1.62, 1.3, 0, 0.1, 0.8, 1.2, PLATE);
  });
  solids.push(solid({ x, y, z }, 0, 0, 5.6, 5.6, 0.6), solid({ x, y, z }, 0, 0, 3.05, 3.05, highM));
}

const RING_PIECES = 32;

/** What is left of the tank: a round kerb, broken where the path comes in. */
export function tankRing(b: PlaceBuilder, groundAt: GroundAt): void {
  const { x, z, radius } = TANK_HILL.tank;
  const at = (n: number, r: number): readonly [number, number] => {
    const turn = (n / RING_PIECES) * Math.PI * 2;
    return [x + Math.sin(turn) * r, z + Math.cos(turn) * r];
  };
  for (let n = 0; n < RING_PIECES; n += 1) {
    if (n % 11 === 4) continue;
    const corners = [at(n, radius), at(n + 1, radius), at(n + 1, radius - 0.45), at(n, radius - 0.45)]; // prettier-ignore
    const top = corners.map(([cx, cz]): Point => [cx, groundAt(cx, cz) + 0.32, cz]);
    const foot = top.map(([cx, y, cz]): Point => [cx, y - 0.9, cz]);
    b.quad(top[0]!, top[1]!, top[2]!, top[3]!, n % 3 === 0 ? WORN : CONCRETE);
    for (let k = 0; k < 4; k += 1) {
      const next = (k + 1) % 4;
      b.quad(foot[k]!, foot[next]!, top[next]!, top[k]!, WORN);
    }
  }
}

export interface Slope {
  readonly crags: readonly Crag[];
  readonly ways: readonly Corners[];
  readonly meadows?: readonly (readonly [x: number, z: number, radius: number])[];
}

/** Grass grows this thick, a tussock to so many square metres. */
const TUSSOCK_M2 = 26;

/** The rock and the grass of a hill, off its paths and off `isTaken`. */
export function* bareSlope(
  b: PlaceBuilder,
  { crags, ways, meadows = [] }: Slope,
  groundAt: GroundAt,
  isTaken: (x: number, z: number) => boolean,
  roll: () => number,
  solids: Blocker[],
): Building<void> {
  const isFull = (x: number, z: number, wideM: number): boolean =>
    isOnWay(ways, x, z, wideM) || isTaken(x, z);
  for (const [x, z, wide, big] of crags) {
    const sizeOf = (n: number): number => big * (n < 3 ? 1 - n * 0.16 : 0.18 + roll() * 0.4);
    crag(b, groundAt, isFull, roll, solids, [x, z, wide], sizeOf, 8 + Math.round(big * 1.5));
    yield;
  }
  for (const [cx, cz, radius] of meadows) {
    const count = Math.round((Math.PI * radius ** 2) / TUSSOCK_M2);
    for (let n = 0; n < count; n += 1) {
      if (n % 40 === 39) yield;
      const [turn, off] = [roll() * Math.PI * 2, Math.sqrt(roll()) * radius];
      const [x, z] = [cx + Math.sin(turn) * off, cz + Math.cos(turn) * off];
      if (!isFull(x, z, 0)) tussock(b, x, groundAt(x, z), z, roll);
    }
  }
}
