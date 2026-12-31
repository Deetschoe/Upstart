/** Visitacion Valley: gardens one behind the other, all the way up between the houses, and a library with a round room. */

import { bench, DARK_WOOD, IRON, paint, parkBuilder, STONE, WHITE } from '../park/parts.js';
import { DARK_LEAF, FRESH_LEAF, LEAF, shrub } from '../park/plants.js';
import type { Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, facingOut, lathe, outlined, strut } from '../sights/shapes.js';
import { GLASS, slab, turned, WOOD, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { GREENWAY, LIBRARY } from './east-plan.js';
import { CREAM, DARK, lifeOf, pane, sign, walls, WARM } from './kit.js';

const TERRACOTTA = [paint(0xb9785a), paint(0xb27054)];
const SOIL = paint(0x5a4030);
const TILES = [0x2f6f9f, 0xe2a63a, 0xc8452f, 0x3f8f7a, 0xf0e4c4, 0x7a4f9a].map((hex) => paint(hex));
const BLOOMS = [0x8f6fc0, 0xe8a23a, 0xd94f6a, 0xf3efe0].map((hex) => paint(hex));
const ROOF = paint(0xb5553c);
const STUCCO = paint(0xecd9b4);

/** Along a line: a point every `every` metres, and which way it goes there. */
function* along(line: readonly Spot2[], every: number): Generator<readonly [Spot2, number]> {
  let left = 0;
  for (let i = 1; i < line.length; i += 1) {
    const [[x0, z0], [x1, z1]] = [line[i - 1]!, line[i]!];
    const long = Math.hypot(x1 - x0, z1 - z0);
    for (; left < long; left += every)
      yield [[x0 + ((x1 - x0) * left) / long, z0 + ((z1 - z0) * left) / long], Math.atan2(x1 - x0, z1 - z0)]; // prettier-ignore
    left -= long;
  }
}

/** Two posts of broken tiles and over them a bow of steel with whatever grows here. */
function gate({ b, ground, solids }: Site, [x, z]: Spot2, yaw: number, kind: number): void {
  const y = ground(x, z);
  b.at(x, y, z, yaw, () => {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) b.tin(side * 1.9, i * 0.38 - 0.3, 0, 0.27, 0.27, 0.38, TILES[(i * 5 + kind * 2 + (side > 0 ? 3 : 0)) % 6]!, { sides: 7 }); // prettier-ignore
      ball(b, side * 1.9, 2.6, 0, [0.3, 0.3, 0.3], TILES[(kind + 1) % 6]!, 7, 5);
    }
    const bow = (i: number, r: number): Point => [Math.cos((i * Math.PI) / 8) * r, 2.3 + Math.sin((i * Math.PI) / 8) * r * 0.62, 0]; // prettier-ignore
    for (let i = 0; i < 8; i += 1) {
      for (const r of [1.85, 1.3]) strut(b, bow(i, r), bow(i + 1, r), 0.07, IRON, 3);
      strut(b, bow(i, 1.3), bow(i, 1.85), 0.05, IRON, 3);
    }
    // A sun, a snail and a leaf, cut out of a plate.
    if (kind % 3 === 0) {
      ball(b, 0, 2.75, 0, [0.28, 0.28, 0.06], TILES[1]!, 9, 4);
      for (let i = 0; i < 9; i += 1) strut(b, [0, 2.75, 0], [Math.sin(i * 0.698) * 0.55, 2.75 + Math.cos(i * 0.698) * 0.55, 0], 0.05, TILES[1]!, 3); // prettier-ignore
    } else if (kind % 3 === 1) {
      ball(b, 0.1, 2.75, 0, [0.36, 0.34, 0.1], TILES[2]!, 9, 5);
      strut(b, [-0.75, 2.45, 0], [0.55, 2.45, 0], 0.12, TILES[1]!);
      for (const x of [-0.85, -0.68]) strut(b, [-0.72, 2.48, 0], [x, 2.85, 0], 0.04, IRON, 3);
    } else {
      ball(b, 0, 2.8, 0, [0.24, 0.55, 0.06], FRESH_LEAF, 6, 5);
      strut(b, [0, 2.2, 0], [0, 3.2, 0.03], 0.05, DARK_LEAF, 3);
    }
  });
  for (const side of [-1.9, 1.9]) {
    const [px, pz] = turned([x, z], yaw, side, 0);
    solids.push({ minX: px - 0.3, maxX: px + 0.3, minZ: pz - 0.3, maxZ: pz + 0.3, maxY: y + 2.8 });
  }
}

/** Boards, soil, and four rows of something. */
function bed(site: Site, at: Spot2, kind: number): void {
  const { b, ground, roll } = site;
  const y = ground(...at);
  b.at(at[0], y, at[1], GREENWAY.yaw, () => {
    b.box(0, -0.5, 0, 1.7, 1, 4.2, WOOD, SOIL);
    for (let i = 0; i < 10; i += 1) {
      const [x, z] = [(i % 2) * 0.8 - 0.4, Math.floor(i / 2) * 0.8 - 1.6];
      if (kind === 0) ball(b, x, 0.62, z, [0.3, 0.2, 0.3], i % 3 ? FRESH_LEAF : LEAF, 6, 4);
      else if (kind === 1) {
        strut(b, [x, 0.4, z], [x, 1.8, z], 0.05, DARK_WOOD, 3);
        ball(b, x, 1.1, z, [0.26, 0.55, 0.26], LEAF, 5, 4);
        for (const dy of [0.9, 1.3]) ball(b, x + 0.2, dy, z + 0.12, [0.08, 0.08, 0.08], TILES[2]!, 5, 3); // prettier-ignore
      } else if (kind === 2) {
        const high = 1.7 + roll() * 0.7;
        strut(b, [x, 0.4, z], [x, high, z], 0.05, LEAF, 3);
        ball(b, x, high, z + 0.05, [0.26, 0.26, 0.05], TILES[1]!, 8, 3);
        ball(b, x, high, z + 0.09, [0.12, 0.12, 0.05], DARK_WOOD, 6, 3);
      } else shrub(b, x, 0.45, z, 0.55 + roll() * 0.2, 5, roll, i % 2 ? BLOOMS[2] : FRESH_LEAF);
    }
  });
  slab(site, at, GREENWAY.yaw, 1.7, 4.2, 0.6);
}

/** What the squash has been called, from small to embarrassing. */
export const SIZES = [
  'It drinks. Nobody knows who planted it',
  'It has grown. It did that while you looked',
  'It has moved in with the tomatoes',
  'The tomatoes have moved out',
  'It has its own postcode',
  'Somebody took it home for soup. It took four of them',
];

export function* greenway(site: Site, { hang, host }: SquareTools): Building<SquareLife> {
  const { b, ground, roll, solids } = site;
  const { path, gates, beds, squash, yaw } = GREENWAY;
  // The path in the colour of flower pots, as in all six gardens.
  let last: readonly [Point, Point] | null = null;
  let [n, y] = [0, Infinity];
  for (const [at, way] of along(path, 1.6)) {
    // It only ever goes down: what goes up is the roof of a shed beside it.
    y = Math.min(ground(...at), y + 0.12);
    const [p, q] = [-1.35, 1.35].map((side): Point => {
      const [x, z] = turned(at, way, side, 0);
      return [x, y + 0.07, z];
    }) as [Point, Point];
    // Not over the streets: those lie between the gates.
    const isInStreet = GREENWAY.streets.some(([z0, z1]) => at[1] > z0 && at[1] < z1);
    if (last !== null && !isInStreet) b.quad(p, q, last[1], last[0], TERRACOTTA[n % 2]!);
    last = isInStreet ? null : [p, q];
    n += 1;
  }
  yield;
  for (const [i, [x, z, turn]] of gates.entries()) gate(site, [x, z], turn, i);
  // Lavender and poppies on both sides, and nothing in a straight line.
  n = 0;
  for (const [at, way] of along(path, 2.4)) {
    n += 1;
    if (GREENWAY.streets.some(([z0, z1]) => at[1] > z0 - 3 && at[1] < z1 + 3)) continue;
    for (const side of [-1, 1]) {
      const [x, z] = turned(at, way, side * (1.75 + roll() * 0.5), 0);
      const y = ground(x, z);
      if (Math.abs(y - ground(...at)) > 0.7) continue;
      shrub(b, x, y - 0.05, z, 0.4 + roll() * 0.45, 6, roll, (n + side) % 3 === 0 ? BLOOMS[n % 4] : n % 2 ? LEAF : FRESH_LEAF); // prettier-ignore
    }
  }
  yield;
  for (const [i, at] of beds.entries()) bed(site, at, i % 4);
  // Two glass houses, and a scarecrow in the clothes of the trade the birds fear most.
  for (const at of GREENWAY.glass) {
    b.at(at[0], ground(...at), at[1], yaw, () => {
      b.box(0, -0.6, 0, 2.6, 1.1, 3.6, STONE);
      b.box(0, 0.5, 0, 2.5, 1.5, 3.5, GLASS);
      for (const side of [-1, 1]) {
        const [x, z] = [1.3 * side, 1.8 * side];
        b.quad([x, 2, z], [x, 2, -z], [0, 2.9, -z], [0, 2.9, z], GLASS);
        b.triangle([-1.25 * side, 2, 1.75 * side], [1.25 * side, 2, 1.75 * side], [0, 2.86, 1.75 * side], GLASS); // prettier-ignore
        for (const z of [-1.8, -0.6, 0.6, 1.8]) {
          strut(b, [1.28 * side, 0.5, z], [1.28 * side, 2, z], 0.06, WHITE, 3);
          strut(b, [1.3 * side, 2.02, z], [0, 2.92, z], 0.06, WHITE, 3);
        }
      }
      b.box(0, 0.05, 1.78, 0.9, 1.9, 0.06, WHITE);
    });
    slab(site, at, yaw, 2.6, 3.6, 2.6);
  }
  const { scarecrow } = GREENWAY;
  b.at(scarecrow[0], ground(...scarecrow), scarecrow[1], yaw + 0.5, () => {
    strut(b, [0, 0, 0], [0, 2, 0], 0.09, DARK_WOOD);
    strut(b, [-0.85, 1.5, 0], [0.85, 1.5, 0], 0.08, DARK_WOOD);
    b.box(0, 0.85, 0, 0.5, 0.75, 0.24, DARK);
    for (const side of [-1, 1]) b.box(side * 0.48, 1.38, 0, 0.5, 0.2, 0.2, DARK);
    ball(b, 0, 1.95, 0, [0.22, 0.25, 0.22], CREAM, 7, 5);
    lathe(b, 0, 2.08, 0, [[0.42, 0], [0.4, 0.04], [0.2, 0.06], [0.16, 0.26], [0, 0.28]], TILES[1]!, 8); // prettier-ignore
    b.at(0, 1.2, 0.13, 0, () => {
      sign(b, [0, 0, 0], 'FOUNDER', 0.1, WHITE);
    });
  });
  for (const [x, z, turn] of GREENWAY.benches) {
    bench(b, x, ground(x, z), z, turn);
    slab(site, [x, z], turn, 1.8, 0.7, 0.9);
  }
  yield;

  const grown = parkBuilder();
  ball(grown, 0, 0.42, 0, [0.62, 0.42, 0.46], TILES[1]!, 10, 6);
  for (let i = 0; i < 5; i += 1) ball(grown, i * 0.24 - 0.48, 0.45, 0, [0.09, 0.41, 0.45], paint(0xf0c064), 5, 6); // prettier-ignore
  strut(grown, [0.55, 0.5, 0], [0.85, 0.72, 0.1], 0.1, DARK_LEAF);
  const fruit = hang('valley-squash', 'a squash nobody planted', grown.finish());
  fruit.position.set(squash[0], ground(...squash) - 0.05, squash[1]);
  const wall = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: ground(...squash) + 1 };
  solids.push(wall);
  let [size, shown] = [0, 0.5];
  const put = (): void => {
    fruit.scale.setScalar(shown);
    const r = shown * 0.5;
    Object.assign(wall, { minX: squash[0] - r, maxX: squash[0] + r, minZ: squash[1] - r, maxZ: squash[1] + r }); // prettier-ignore
  };
  put();
  return lifeOf(
    [
      {
        at: squash,
        within: 3,
        prompt: 'Water the squash',
        run() {
          host.mixer.cue('wade', { at: { x: squash[0], z: squash[1] }, strength: 0.5 });
          host.note(SIZES[size]!);
          size = (size + 1) % SIZES.length;
        },
      },
    ],
    {
      step({ deltaS }) {
        const wanted = 0.5 + size * 0.28;
        if (Math.abs(wanted - shown) < 0.005) return;
        shown += (wanted - shown) * Math.min(1, deltaS * 3);
        put();
      },
    },
  );
}

/** The branch library: red tiles, round windows on top, and a room with eight corners in the middle. */
export function* library(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground, solids } = site;
  const { corners, door, middle, high } = LIBRARY;
  const y = Math.max(...corners.map(([x, z]) => ground(x, z)));
  const low = Math.min(...corners.map(([x, z]) => ground(x, z))) - 0.5;
  walls(b, corners, low, y - low + 0.5, STONE, null);
  walls(b, corners, y + 0.5, high - 0.5, STUCCO, ROOF, (long) => {
    b.box(0, high - 0.85, 0.2, long + 0.5, 0.35, 0.6, ROOF);
    if (long < 5) return;
    const count = Math.floor(long / 3.2);
    for (let i = 0; i < count; i += 1) {
      const x = (i - (count - 1) / 2) * 3.1;
      pane(b, [x, 0.6, 0], 1.7, 2.6, WHITE, 2, 3);
      b.tin(x, 3.2, -0.86, 0.95, 0.95, 0.2, WHITE, { sides: 12 });
    }
  });
  solids.push(outlined(facingOut(corners), y + high));
  yield;
  const eight: Spot2[] = Array.from({ length: 8 }, (_, i) => [middle[0] + Math.sin(i * 0.785 + 0.05) * 9.4, middle[1] + Math.cos(i * 0.785 + 0.05) * 9.4]); // prettier-ignore
  walls(b, eight, y + high - 0.2, 4, CREAM, null, () => {
    pane(b, [0, 1, 0], 4.6, 2, WHITE, 5, 1, WARM);
  });
  b.at(middle[0], y + high + 3.8, middle[1], 0.05, () => {
    b.tin(0, 0, 0, 10.3, 0.4, 3.4, ROOF, { sides: 8, top: null });
    b.tin(0, 3.2, 0, 0.7, 0.5, 1, WHITE, { sides: 8, top: ROOF });
  });
  yield;
  b.at(door[0], y, door[1], LIBRARY.yaw, () => {
    b.box(0, -0.6, 1.4, 7.4, 0.66, 3, STONE);
    b.box(0, 0, 0.3, 7, 5.6, 0.9, paint(0x3f7f8a));
    pane(b, [0, 0.06, 0.76], 4.6, 3.4, WHITE, 4, 2, WARM);
    sign(b, [0, 4.1, 0.8], 'LIBRARY', 0.85, CREAM);
    // The flap for books, and it has seen things.
    b.box(3, 0.05, 1.3, 0.9, 1.4, 0.8, TILES[0]!);
    b.box(3, 0.95, 1.72, 0.6, 0.14, 0.04, DARK);
    sign(b, [3, 1.18, 1.72], 'BOOKS', 0.14, CREAM);
  });
  const drop = turned(door, LIBRARY.yaw, 3, 1.3);
  slab(site, drop, LIBRARY.yaw, 0.9, 0.8, 1.5);
  let returned = 0;
  const said = ['Overdue since 2011. The city gave up on fines, so this one is between you and the book', 'Not a library book. They keep it anyway', 'That was your phone bill. It is now in Local History', 'The flap says thank you. Flaps do not usually']; // prettier-ignore
  return lifeOf([
    {
      at: turned(door, LIBRARY.yaw, 3, 2.6),
      within: 1.8,
      prompt: 'Return a book',
      run() {
        host.mixer.cue('stepMetal', { at: { x: drop[0], z: drop[1] }, strength: 0.8 });
        host.note(said[returned % said.length]!);
        returned += 1;
      },
    },
  ]);
}
