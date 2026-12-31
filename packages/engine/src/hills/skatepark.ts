/**
 * The bowls of Potrero del Sol: a floor of its own, which can be walked, driven and skated, with
 * two holes in it and a run between them.
 */

import { isInside } from '../outer/areas/inside.js';
import { paint, PALE_STONE } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { Building } from '../sights/scene.js';
import { solid, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { awayFromLine, BOWLS } from './heights-plan.js';
import type { GroundAt } from './rock.js';

const { pad, deckM, riseM, bowls, run, runHalfM } = BOWLS;

const FLOOR = paint(0xc4bfb4);
const FLOOR_DARK = paint(0xb7b2a8);
const STEEP = paint(0xaaa69e);
const BOTTOM = paint(0xd2cdc1);
const COPING = paint(0x3f7fa3);
const LEDGE = paint(0x9c4b3a);
/** What has been sprayed on the walls, layer on layer. */
const SPRAYED = [
  paint(0xe2703a), paint(0x2f8f8a), paint(0xe8b23a), paint(0xc2456a), paint(0x5b6fb5), paint(0x7fae52),
] as const; // prettier-ignore

/**
 * The curve of a wall, `[in from the lip, down]`: steep first, flat at last. Straight between them,
 * and drawn with a crease at each, so that what is walked on and what is seen are one.
 */
const WALL = [[0, 0], [0.55, 0.86], [1.25, 1.27], [2.1, 1.42]] as const; // prettier-ignore
const CURVE_M = 2.1;
/** Over the lawn, so that the two never fight. */
const OVER_M = 0.05;
const CELL_M = 0.6;

/** How far inside the holes a place is, or how far outside if less than 0. */
export function inBowlM(x: number, z: number): number {
  let deepest = runHalfM - awayFromLine(run, x, z);
  for (const [bx, bz, radius] of bowls) deepest = Math.max(deepest, radius - Math.hypot(x - bx, z - bz)); // prettier-ignore
  return deepest;
}

const ring = [...pad, pad[0]!];

/** How far over the lawn the concrete is, or null beside it. */
export function deckAt(x: number, z: number): number | null {
  if (!isInside(pad, x, z)) return null;
  const share = Math.min(1, awayFromLine(ring, x, z) / riseM);
  const deck = OVER_M + deckM * share * share * (3 - 2 * share);
  const inM = inBowlM(x, z);
  if (inM <= 0) return deck;
  return Math.max(OVER_M, deck - downAt(inM));
}

function downAt(inM: number): number {
  for (let n = 1; n < WALL.length; n += 1) {
    const [[m0, d0], [m1, d1]] = [WALL[n - 1]!, WALL[n]!];
    if (inM < m1) return d0 + ((d1 - d0) * (inM - m0)) / (m1 - m0);
  }
  return WALL[3][1];
}

/** What stands on the deck: `[x, z, wide, deep, high, turn]`. */
const LEDGES = Object.freeze([
  [1224, 3160.5, 4.4, 0.55, 0.42, 0.9], [1243.5, 3177, 0.6, 4, 0.36, 0.2],
]) as readonly (readonly [number, number, number, number, number, number])[]; // prettier-ignore

function wearing(x: number, z: number): Paint {
  const inM = inBowlM(x, z);
  if (inM > CURVE_M) return BOTTOM;
  if (inM > 0) return STEEP;
  return (Math.floor(x / 3) + Math.floor(z / 3)) % 2 === 0 ? FLOOR : FLOOR_DARK;
}

type Field = (x: number, z: number) => number;
const insideM: Field = (x, z) => (isInside(pad, x, z) ? 1 : -1) * awayFromLine(ring, x, z);
/** The lines that have to be drawn as lines: the edge of the concrete, and the creases of a wall. */
const LINES: readonly Field[] = [insideM, ...WALL.map(([inM]): Field => (x, z) => inBowlM(x, z) - inM)]; // prettier-ignore

interface Corner {
  readonly at: Point;
  /** Which of the lines it is on, or -1. */
  readonly line: number;
}

/** A corner of the grid, moved on to the line that passes nearest to it. */
function cornerAt(gridX: number, gridZ: number, groundAt: GroundAt): Corner {
  let [x, z] = [gridX, gridZ];
  const line = LINES.findIndex((away) => Math.abs(away(gridX, gridZ)) <= CELL_M / 2);
  const away = LINES[line];
  for (let turn = 0; away !== undefined && turn < 2; turn += 1) {
    const here = away(x, z);
    const [gx, gz] = [away(x + 0.01, z) - here, away(x, z + 0.01) - here];
    const long = Math.hypot(gx, gz);
    if (long < 0.005) break;
    x -= (gx / long) * here;
    z -= (gz / long) * here;
  }
  return { at: [x, groundAt(x, z) + (deckAt(x, z) ?? OVER_M), z], line };
}

/** How far the concrete goes down into the lawn where it ends. */
const EDGE_M = 0.4;

function piece(b: PlaceBuilder, three: readonly [Corner, Corner, Corner]): void {
  const [p, q, r] = three.map(({ at }) => at) as [Point, Point, Point];
  const [x, z] = [(p[0] + q[0] + r[0]) / 3, (p[2] + q[2] + r[2]) / 3];
  if (!isInside(pad, x, z)) return;
  b.triangle(p, q, r, wearing(x, z));
  three.forEach((from, n) => {
    const to = three[(n + 1) % 3]!;
    if (from.line !== 0 || to.line !== 0) return;
    const [f, t] = [from.at, to.at];
    b.quad([f[0], f[1] - EDGE_M, f[2]], [t[0], t[1] - EDGE_M, t[2]], t, f, STEEP);
  });
}

/** What has been sprayed round the walls of a bowl, one over the other. */
function murals(b: PlaceBuilder, top: Field, roll: () => number): void {
  const STEP = Math.PI / 30;
  for (const [bx, bz, radius] of bowls) {
    const at = (turn: number, inM: number, offM: number): Point | null => {
      const reach = radius - inM;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      const [x, z] = [bx + sin * reach, bz + cos * reach];
      // Where one hole runs into the next there is no wall.
      if (inBowlM(x, z) > inM + 0.03) return null;
      return [x - sin * offM, top(x, z) + offM, z - cos * offM];
    };
    for (let turn = roll(); turn < Math.PI * 2 - 0.3;) {
      const slices = 3 + Math.floor(roll() * 6);
      const first = Math.floor(roll() * SPRAYED.length);
      for (const [layer, from, to] of [
        [0, 0.16, 1.6],
        [1, 0.4, 1.05],
      ] as const) {
        const wears = SPRAYED[(first + layer * 2) % SPRAYED.length]!;
        const edge = Array.from({ length: slices + 1 - layer }, () => roll() * 0.14);
        for (let n = layer; n < slices - layer; n += 1) {
          const [a, c] = [turn + n * STEP, turn + (n + 1) * STEP];
          // Creases of the wall are creases of the paint, or it would go into the concrete.
          const rows = [from, 0.55, to].map((inM, k): readonly [number, number] => {
            const wave = k === 1 ? 0 : k === 0 ? 1 : -1;
            return [inM + wave * edge[n - layer]!, inM + wave * edge[n + 1 - layer]!];
          });
          const off = 0.035 + layer * 0.02;
          const all = [...rows, [1.25, 1.25] as const].sort((p, q) => p[0] - q[0]);
          const drawn = layer === 0 ? all : rows;
          for (let k = 1; k < drawn.length; k += 1) {
            const [high, low] = [drawn[k - 1]!, drawn[k]!];
            const four = [at(c, low[1], off), at(a, low[0], off), at(a, high[0], off), at(c, high[1], off)]; // prettier-ignore
            const [p, q, r, s] = four;
            if (p && q && r && s) b.quad(p, q, r, s, wears);
          }
        }
      }
      turn += slices * STEP + 0.05 + (roll() < 0.35 ? 0.35 : 0);
    }
  }
}

export function* skatepark(b: PlaceBuilder, groundAt: GroundAt, solids: Blocker[]): Building<void> {
  const xs = pad.map(([x]) => x);
  const zs = pad.map(([, z]) => z);
  const [x0, z0] = [Math.min(...xs) - CELL_M, Math.min(...zs) - CELL_M];
  const [wide, deep] = [
    Math.ceil((Math.max(...xs) - x0) / CELL_M) + 1,
    Math.ceil((Math.max(...zs) - z0) / CELL_M) + 1,
  ];
  const rowAt = (k: number): readonly Corner[] =>
    Array.from({ length: wide + 1 }, (_, i) => cornerAt(x0 + i * CELL_M, z0 + k * CELL_M, groundAt)); // prettier-ignore
  let row = rowAt(0);
  for (let k = 0; k < deep; k += 1) {
    const next = rowAt(k + 1);
    for (let i = 0; i < wide; i += 1) {
      const [p, q, r, s] = [next[i]!, next[i + 1]!, row[i + 1]!, row[i]!];
      // Cut along the line that goes through it, or else the way the slope runs.
      const isAlong = p.line === r.line && p.line >= 0;
      const isAcross = q.line === s.line && q.line >= 0;
      const isLevel = Math.abs(p.at[1] - r.at[1]) < Math.abs(q.at[1] - s.at[1]);
      if (isAlong === isAcross ? isLevel : isAlong) {
        piece(b, [p, q, r]);
        piece(b, [p, r, s]);
      } else {
        piece(b, [p, q, s]);
        piece(b, [q, r, s]);
      }
    }
    row = next;
    if (k % 8 === 7) yield;
  }
  const top = (x: number, z: number): number => groundAt(x, z) + (deckAt(x, z) ?? 0);
  for (const [n, [bx, bz, radius]] of bowls.entries()) {
    const PIECES = 28;
    const lip = (at: number): Point | null => {
      const turn = (at / PIECES) * Math.PI * 2;
      const [x, z] = [bx + Math.sin(turn) * radius, bz + Math.cos(turn) * radius];
      return inBowlM(x, z) > 0.15 ? null : [x, top(x, z) + 0.03, z];
    };
    for (let at = 0; at < PIECES; at += 1) {
      const [from, to] = [lip(at), lip(at + 1)];
      if (from !== null && to !== null) strut(b, from, to, 0.13, n < 2 ? COPING : PALE_STONE, 4);
    }
  }
  yield;
  murals(b, top, dice(2009));
  yield;
  for (const [x, z, w, d, high, turn] of LEDGES) {
    const y = top(x, z);
    b.at(x, y - 0.3, z, turn, () => {
      b.box(0, 0, 0, w, high + 0.3, d, LEDGE);
      b.box(0, high + 0.3, 0, w + 0.06, 0.05, d + 0.06, PALE_STONE);
    });
    const [sin, cos] = [Math.abs(Math.sin(turn)), Math.abs(Math.cos(turn))];
    solids.push(solid({ x, y, z }, 0, 0, w * cos + d * sin, w * sin + d * cos, high));
  }
}
