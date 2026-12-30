/**
 * Stern Grove, where the city has heard music for nothing every summer since 1938: a stage under
 * the trees, and a meadow that climbs away from it in banks of stone.
 */

import { DARK_WOOD, paint, WOOD } from '../park/parts.js';
import { boulder } from '../park/rocks.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { facingOut, outlined, solid, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { GROVE } from './greens-plan.js';
import { marks, type GroundAt } from './lines.js';

const GRANITE = [paint(0xb9b3a6), paint(0xa8a196), paint(0xc7c1b2), paint(0x989184)] as const;
const BOULDER = [paint(0xaaa396), paint(0x8f897d)] as const;
const REDWOOD = [paint(0x8a4f36), paint(0x7b452f), paint(0x96583c)] as const;
const DECK = [paint(0xb0906a), paint(0xa58560)] as const;
const STEEL = paint(0x6b5644);
const CANOPY = paint(0xe9e2d0);
const UNDER = paint(0xcdbb9c);
const DOOR = paint(0x4c5a50);
const GLOW = paint(0xffdca0);
const { stage, back } = GROVE;
const WALL_HIGH = 5.6;
/** Where the four trees that carry the roof stand on the stage. */
const TREES = [-9.2, -3.2, 3.2, 9.2] as const;
/** The roof as it runs from the back of the stage to its front: how far out, and how high. */
const ROOF = [[-6.6, 7.3], [-3.4, 8.2], [0.6, 8.9], [4.2, 9.2], [7, 9]] as const; // prettier-ignore

const pick = (from: readonly Paint[], roll: () => number): Paint =>
  from[Math.floor(roll() * from.length)]!;

/** From the axes of the stage to the park. */
const outOf = (x: number, z: number): readonly [number, number] => {
  const [s, c] = [Math.sin(stage.yawRad), Math.cos(stage.yawRad)];
  return [stage.x + x * c + z * s, stage.z - x * s + z * c];
};
const boxed = (
  x: number,
  z: number,
  w: number,
  d: number,
): readonly (readonly [number, number])[] =>
  facingOut([
    outOf(x - w / 2, z - d / 2),
    outOf(x + w / 2, z - d / 2),
    outOf(x + w / 2, z + d / 2),
    outOf(x - w / 2, z + d / 2),
  ]);

export function* bandstand(b: PlaceBuilder, roll: () => number, solids: Blocker[]): Building<void> {
  const { x, z, yawRad, w, d, floorY } = stage;
  const inAxes = (build: () => void): void => {
    b.at(x, floorY, z, yawRad, build);
  };
  inAxes(() => {
    // Blocks of granite round it, in three courses, and boards over them.
    for (let course = 0; course < 3; course += 1) {
      const y = -2.9 + course * 0.93;
      for (const [cx, cz, turn, long] of [[0, d / 2, 0, w], [w / 2, 0, Math.PI / 2, d], [-w / 2, 0, -Math.PI / 2, d]] as const) {
        b.at(cx, y, cz, turn, () => {
          for (let at = -long / 2; at < long / 2 - 0.1; ) {
            const wide = Math.min(long / 2 - at, 1.3 + roll() * 1.5);
            b.box(at + wide / 2, 0, -0.2, wide - 0.04, 0.9, 0.5 + roll() * 0.1, pick(GRANITE, roll));
            at += wide;
          }
        });
      } // prettier-ignore
    }
    b.box(0, -0.6, 0, w - 0.3, 0.45, d - 0.3, DARK_WOOD);
    for (let n = 0; n < 12; n += 1)
      b.box(0, -0.15, -d / 2 + (d / 12) * (n + 0.5), w + 0.1, 0.15, d / 12 - 0.03, DECK[n % 2]!);
    // Four steps up to it from the meadow.
    for (let n = 0; n < 6; n += 1) b.box(7.5, -0.32 * (n + 1) - 0.4, d / 2 + 0.25 + n * 0.36, 4, 0.55, 0.42, GRANITE[n % 3]!); // prettier-ignore
  });
  yield;
  inAxes(() => {
    // The wall behind the band: upright redwood boards, some proud of the others.
    const boards = 44;
    for (let n = 0; n < boards; n += 1)
      b.box(-w / 2 + 1 + ((w - 2) / boards) * (n + 0.5), 0, -d / 2 + 0.25, (w - 2) / boards - 0.03, WALL_HIGH, 0.12 + (n % 3) * 0.05, pick(REDWOOD, roll)); // prettier-ignore
    b.box(0, WALL_HIGH, -d / 2 + 0.25, w - 1.7, 0.18, 0.5, DARK_WOOD);
    b.box(back.x, -1.5, back.z, back.w, back.highM + 1.5, back.d, REDWOOD[1]);
    b.box(back.x, back.highM, back.z, back.w + 1.2, 0.25, back.d + 1.2, STEEL);
    for (const at of [-5, 0, 5]) {
      b.box(back.x + at, 0.6, back.z - back.d / 2, 1.2, 2.2, 0.14, DOOR);
    }
  });
  yield;
  inAxes(() => {
    for (const at of TREES) {
      const crown: Point = [at * 1.03, 5.4, -1.6];
      strut(b, [at, 0, -3], crown, 0.42, STEEL);
      b.box(at, 0, -3, 0.8, 0.12, 0.8, DARK_WOOD);
      for (const [n, [out, up]] of ROOF.entries()) {
        for (const side of [-1.5, 1.5]) {
          const fork: Point = [crown[0] + side * 0.35, crown[1] + 1.1 + (n % 2) * 0.35, crown[2] + (out - crown[2]) * 0.35]; // prettier-ignore
          strut(b, crown, fork, 0.2, STEEL, 3);
          strut(b, fork, [at + side, up - 0.05, out], 0.12, STEEL, 3);
        }
      }
    }
    // Its roof, thin as a leaf, in five that overlap like them.
    for (let leaf = 0; leaf < 5; leaf += 1) {
      const middle = (leaf - 2) * 5.1;
      const lift = leaf % 2 === 0 ? 0.28 : 0;
      const at = (n: number, side: number): Point => {
        const [out, up] = ROOF[n]!;
        const wide = 2.9 - (n === 0 || n === ROOF.length - 1 ? 0.8 : 0);
        return [middle + side * wide, up + lift - Math.abs(side) * 0.25, out];
      };
      for (let n = 0; n + 1 < ROOF.length; n += 1) {
        for (const [left, right] of [
          [-1, 0],
          [0, 1],
        ] as const) {
          const [p, q, r, s] = [at(n + 1, left), at(n + 1, right), at(n, right), at(n, left)];
          b.quad(p, q, r, s, CANOPY);
          b.quad(q, p, s, r, UNDER);
        }
      }
    }
    b.shining(() => {
      for (const at of TREES) b.box(at, 7.9, 1.6, 1.3, 0.14, 0.3, GLOW);
    });
  });
  const under = floorY - 0.02;
  solids.push(
    outlined(boxed(0, 0, w, d), under),
    outlined(boxed(back.x, back.z, back.w, back.d), floorY + back.highM),
    outlined(boxed(0, -d / 2 + 0.2, w - 2, 0.4), floorY + WALL_HIGH),
  );
}

/** A table of redwood planks with a bench along either side. */
function table(b: PlaceBuilder): void {
  b.box(0, 0.7, 0, 2.1, 0.09, 0.8, WOOD);
  for (const side of [-0.75, 0.75]) b.box(0, 0.4, side, 2.1, 0.08, 0.3, WOOD);
  for (const end of [-0.75, 0.75]) {
    b.box(end, 0.3, 0, 0.1, 0.08, 1.6, DARK_WOOD);
    strut(b, [end, 0, -0.55], [end, 0.7, -0.15], 0.1, DARK_WOOD);
    strut(b, [end, 0, 0.55], [end, 0.7, 0.15], 0.1, DARK_WOOD);
  }
}

/** The banks of the meadow. They are knee-high on their lower side and level with the grass above. */
export function* terraces(
  b: PlaceBuilder,
  groundAt: GroundAt,
  roll: () => number,
  solids: Blocker[],
): Building<void> {
  for (const line of GROVE.walls) {
    for (const [{ x, z, yawRad }, long] of marks(line, 1.15)) {
      const [ux, uz] = [Math.cos(yawRad), -Math.sin(yawRad)];
      const [cx, cz] = [x + (ux * long) / 2, z + (uz * long) / 2];
      // Every line of them runs from west to east, so uphill is to its left.
      const above = groundAt(cx + uz * 0.5, cz - ux * 0.5);
      const top = above + 0.12 + roll() * 0.1;
      b.at(cx + (roll() - 0.5) * 0.12, top, cz + (roll() - 0.5) * 0.12, yawRad + (roll() - 0.5) * 0.12, () => {
        b.box(0, -0.42, 0, long * (0.9 + roll() * 0.12), 0.42, 0.72 + roll() * 0.2, pick(GRANITE, roll));
        b.box((roll() - 0.5) * 0.3, -1.1, 0.06, long * 1.02, 0.72, 0.66, pick(GRANITE, roll));
      }); // prettier-ignore
    }
    // A boulder where each of them stops, and one before it, as if the bank had always been there.
    for (const [[x, z], size] of [
      [line[0]!, 0.75],
      [line.at(-1)!, 0.95],
    ] as const) {
      const y = groundAt(x, z);
      boulder(b, x, y + 0.15, z, [size * 1.2, size * 0.75, size], BOULDER, roll);
      solids.push(solid({ x, y, z }, 0, 0, size * 1.5, size * 1.3, size * 0.8));
    }
    yield;
  }
  for (const [x, z, yaw] of GROVE.tables) {
    const y = groundAt(x, z);
    b.at(x, y, z, yaw, () => {
      table(b);
    });
    solids.push(solid({ x, y, z }, 0, 0, 2, 1.7, 0.75));
  }
}
