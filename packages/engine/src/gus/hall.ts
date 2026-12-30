/**
 * The hall: a food market that thinks it is a museum. Mountains of fruit nobody takes from, and
 * on a cushion here and there the one thing that is for sale, with its price beside it.
 *
 * Coming in, the till is on the right with the bread behind it, cheese and the counter for hot
 * things at the far end, the wine and the cooler along the left.
 */

import { baguette, batard, boule, toned } from '../places/eateries/food.js';
import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import { WARM, WHITE, type Lamp, type RoomKit } from '../places/room-kit.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import { priceSign, type Pile } from './art.js';
import { drawBasket } from './goods.js';
import { bucket, DARK_WOOD, FRUITS, mountain, tray, WOOD, type Fruit } from './produce.js';
import { SHELVES } from './shelves.js';
import type { WareId } from './wares.js';

export const HALL = Object.freeze({ width: 14, depth: 15, height: 4.2 });
const lamp = (x: number, y: number, z: number, power: number, reachM = 2.7, tint = WARM): Lamp =>
  Object.freeze({ x, y, z, reachM, power, tint });

/** What light there is, for the hall and for whatever is put down in it later. */
export const HALL_LIGHT = Object.freeze({
  size: HALL,
  ambient: [0.6, 0.57, 0.52] as const,
  lamps: Object.freeze([
    lamp(-3.9, 2.7, 4, 0.4),
    lamp(3, 2.7, 5.4, 0.42),
    lamp(0, 2.7, 9, 0.4),
    lamp(-3.4, 2.5, 12, 0.36, 2.4),
    lamp(1.4, 2.5, 12, 0.36, 2.4),
    lamp(0, 3, 2.6, 0.36),
    // On the best tomato, and on nothing round it.
    lamp(0, 2.4, 3.8, 0.45, 0.9, WHITE),
    lamp(-5.4, 2.7, 8, 0.36, 2.2),
    lamp(5.6, 2.5, 5, 0.3, 2.2, WHITE),
    lamp(5.4, 2.7, 10.9, 0.34, 2.2),
  ]),
});
/** Where the till is, and who stands about it. */
export const TILL = Object.freeze({
  desk: { x: -4.3, z: 4.1, w: 0.8, d: 2.4 },
  pay: { x: -3.35, z: 4 },
  cashier: { x: -5.15, z: 4 },
  behind: { x: -3.25, z: 6.7 },
});

const { width: W, depth: D, height: H } = HALL;
const CREAM = 0xf4eddc;
const GREEN = 0x24523f;
const TIMBER: Paint = { region: 'wood', hex: 0xd2a572 };
const DARK_TIMBER: Paint = { region: 'wood', hex: 0x9a6f48 };
const VELVET = 0x5b2768;
const STEEL = 0xb9c1c5;
const BRASS = 0xd9b25c;

/** The price of something, standing where it is said to stand and facing local +z. */
function sign(
  b: PlaceBuilder,
  what: WareId | Pile,
  x: number,
  y: number,
  z: number,
  high = 0.22,
): void {
  // prettier-ignore
  b.at(x, y, z, 0, () => {
    priceSign(b, what, high);
  });
}

/** A cushion under something for sale, with its price in front of it. */
function cushion(b: PlaceBuilder, ware: WareId, wide = 0.44): void {
  const { x, y, z, turn } = SHELVES[ware];
  b.at(x, y, z, turn, () => {
    b.box(0, -0.05, 0, wide, 0.05, 0.36, { hex: VELVET });
    b.box(0, -0.052, 0, wide + 0.03, 0.018, 0.39, { hex: BRASS });
    b.at(wide / 2 + 0.24, -0.09, 0.08, -0.2, () => {
      priceSign(b, ware, 0.17);
    });
  });
}

function walls(kit: RoomKit): void {
  const { b } = kit;
  const plaster: Paint = { hex: CREAM };
  const tile: Paint = { region: 'tile', hex: 0xbfd5c4 };
  for (const side of ['west', 'east'] as const) {
    kit.onWall(side, () => {
      b.tiledPanel(0, 1.2, 0, D, H - 1.2, 1, plaster);
      b.tiledPanel(0, 0, 0, D, 1.2, 1.2, tile);
      b.box(0, 1.2, 0.02, D, 0.06, 0.04, { hex: GREEN });
      b.box(0, H - 0.18, 0.05, D, 0.18, 0.1, TIMBER);
    });
  }
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, W, 2.6, 1.3, tile);
    b.tiledPanel(0, 2.6, 0, W, H - 2.6, 1, plaster);
    b.box(0, 2.58, 0.02, W, 0.06, 0.04, { hex: GREEN });
  });
  // Beams from a barn. The barn was in good health.
  for (const z of [2.4, 5.6, 8.8, 12]) b.box(0, H - 0.26, z, W, 0.24, 0.2, DARK_TIMBER);
}

/** The best tomato, on a plinth, behind a rope. The rope is for the others. */
function theTomato(kit: RoomKit): void {
  const { b } = kit;
  const { x, y, z } = SHELVES.tomato;
  b.box(x, 0, z, 0.62, 0.08, 0.62, { hex: 0xe8e2d2 });
  b.box(x, 0.08, z, 0.48, y - 0.22, 0.48, { hex: 0xf6f2e8 });
  b.box(x, y - 0.14, z, 0.58, 0.07, 0.58, { hex: 0xe8e2d2 });
  b.box(x, y - 0.07, z, 0.36, 0.07, 0.36, { hex: VELVET });
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) ball(b, x + cx * 0.18, y - 0.045, z + cz * 0.18, [0.028, 0.02, 0.028], { hex: BRASS }, 5, 3); // prettier-ignore
  b.at(x, 0.62, z - 0.245, Math.PI, () => {
    priceSign(b, 'tomato', 0.17);
  });
  kit.solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1.1);
  const posts = [[-0.72, 3.95], [-0.72, 5.05], [0.72, 5.05], [0.72, 3.95]] as const; // prettier-ignore
  for (const [px, pz] of posts) {
    b.tin(px, 0, pz, 0.11, 0.1, 0.03, { hex: BRASS }, { sides: 8 });
    b.box(px, 0.03, pz, 0.03, 0.8, 0.03, { hex: BRASS });
    ball(b, px, 0.86, pz, [0.04, 0.04, 0.04], { hex: BRASS }, 6, 4);
  }
  posts.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = posts[i] ?? [x1, z1];
    const at = (t: number): readonly [number, number, number] => [
      x0 + (x1 - x0) * t,
      0.78 - Math.sin(t * Math.PI) * 0.16,
      z0 + (z1 - z0) * t,
    ];
    for (let k = 0; k < 4; k += 1)
      strut(b, at(k / 4), at((k + 1) / 4), 0.035, { hex: 0x8f2430 }, 4);
  });
}

function pile(
  b: PlaceBuilder,
  fruit: Fruit,
  price: Pile,
  x: number,
  y: number,
  z: number,
  columns: number,
  rows: number,
): void {
  // prettier-ignore
  const [w, d] = [columns * fruit.r * 1.86 + 0.1, rows * fruit.r * 1.86 + 0.1];
  tray(b, x, y, z, w, d);
  mountain(b, fruit, [x, y + 0.07, z], columns, rows);
  sign(b, price, x, y + 0.02, z + d / 2 + 0.04, 0.16);
}

/** The island on the left: citrus and thistles, and along its front what comes by the piece. */
function island(kit: RoomKit): void {
  const { b } = kit;
  const [x, z, w, d] = [3, 5.4, 2.7, 3];
  b.box(x, 0, z, w - 0.16, 0.1, d - 0.16, { hex: 0x2c2a2b });
  b.box(x, 0.1, z, w, 0.62, d, TIMBER);
  b.box(x, 0.72, z, w + 0.1, 0.07, d + 0.1, DARK_TIMBER);
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1.1);
  // A step at the front, for the two that have names.
  b.box(x, 0.79, z - d / 2 + 0.24, w, 0.14, 0.46, TIMBER);
  cushion(b, 'avocado');
  cushion(b, 'strawberries');
  // Turned to the back, so that the prices face whoever comes from there.
  pile(b, FRUITS.orange, 'oranges', x - 0.68, 0.79, z + 0.02, 7, 5);
  pile(b, FRUITS.lemon, 'lemons', x + 0.68, 0.79, z + 0.02, 8, 6);
  pile(b, FRUITS.apple, 'apples', x - 0.68, 0.79, z + 0.98, 7, 4);
  pile(b, FRUITS.artichoke, 'artichokes', x + 0.68, 0.79, z + 0.98, 6, 4);
}

/** Leaves by the bunch: a spray of three folded blades, both sides of each. */
function bunch(b: PlaceBuilder, x: number, y: number, z: number, n: number): void {
  const hex = [0x3f6b3a, 0x57873f, 0x7a4a6e][n % 3] ?? 0x3f6b3a;
  for (let k = 0; k < 4; k += 1) {
    const turn = n * 1.9 + k * 1.57;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const at = (out: number, up: number, side: number): readonly [number, number, number] => [
      x + sin * out + cos * side,
      y + up,
      z + cos * out - sin * side,
    ];
    const paint = { hex: toned(hex, 0.85 + k * 0.1) };
    b.quad(at(0, 0, -0.03), at(0, 0, 0.03), at(0.15, 0.24, 0.085), at(0.13, 0.27, -0.085), paint);
    b.quad(at(0, 0, 0.03), at(0, 0, -0.03), at(0.13, 0.27, -0.085), at(0.15, 0.24, 0.085), paint);
  }
}

/** Behind the tomato: the eggs in a light of their own, with greens for company. */
function eggs(kit: RoomKit): void {
  const { b } = kit;
  const [x, z, w, d] = [0, 9, 3.6, 1.7];
  b.box(x, 0, z, w - 0.16, 0.1, d - 0.16, { hex: 0x2c2a2b });
  b.box(x, 0.1, z, w, 0.62, d, TIMBER);
  b.box(x, 0.72, z, w + 0.1, 0.07, d + 0.1, DARK_TIMBER);
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1.1);
  const shelf = SHELVES.eggs;
  b.box(shelf.x, 0.79, shelf.z, 0.74, shelf.y - 0.84, 0.5, { hex: 0x1f2322 });
  cushion(b, 'eggs', 0.5);
  // The edges of a glass case. The glass itself is very clean.
  const [low, high] = [shelf.y - 0.05, shelf.y + 0.42];
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.box(shelf.x + cx * 0.36, low, shelf.z + cz * 0.24, 0.018, high - low, 0.018, { hex: BRASS }); // prettier-ignore
  for (const side of [-1, 1]) {
    b.box(shelf.x, high, shelf.z + side * 0.24, 0.74, 0.02, 0.02, { hex: BRASS });
    b.box(shelf.x + side * 0.36, high, shelf.z, 0.02, 0.02, 0.5, { hex: BRASS });
  }
  b.box(shelf.x, high - 0.012, shelf.z, 0.3, 0.012, 0.06, { hex: 0xfff3d0, glow: 1.3 });
  b.at(0, 0, 9, Math.PI, () => {
    // Seen from the front: pumpkins to one side, plums to the other.
    pile(b, FRUITS.pumpkin, 'pumpkins', -1.2, 0.79, -0.02, 3, 3);
    pile(b, FRUITS.plum, 'plums', 1.2, 0.79, -0.02, 7, 6);
  });
  for (let i = 0; i < 9; i += 1) bunch(b, -0.75 + (i % 5) * 0.38, 0.79, 9.35 + Math.floor(i / 5) * 0.28, i); // prettier-ignore
  sign(b, 'kale', 0, 0.8, 9.83, 0.17);
}

function tillAndBaskets(kit: RoomKit): void {
  const { b } = kit;
  const { x, z, w, d } = TILL.desk;
  b.at(x, 0, z, Math.PI / 2, () => {
    kit.counter(d, w, 0.98, TIMBER, 0xe9e2d2);
    kit.till(0.15, 1, 0.02, Math.PI);
    // The belt, and somebody's shopping that has been there since they saw the total.
    b.box(-0.72, 0.985, 0.05, 0.8, 0.02, 0.5, { hex: 0x2c2f31 });
    b.box(0.75, 0.99, 0.1, 0.34, 0.03, 0.26, { hex: 0x2c2a2b });
    // Bags are extra.
    for (let k = 0; k < 4; k += 1) b.box(0.75, 1.02 + k * 0.012, 0.1, 0.28, 0.01, 0.22, { hex: k % 2 === 0 ? 0xc79a62 : 0xb58850 }); // prettier-ignore
    sign(b, 'bags', 0.75, 1.08, 0.12, 0.15);
    // A display on a pole, for the people behind to read as well.
    b.box(0.15, 1, -0.24, 0.035, 0.72, 0.035, { hex: 0x2c2a2b });
    b.box(0.15, 1.68, -0.22, 0.44, 0.17, 0.07, { hex: 0x2c2a2b });
    for (let k = 0; k < 7; k += 1) b.box(-0.02 + k * 0.057, 1.735, -0.18, 0.036, 0.066, 0.006, { hex: 0xff6a4a, glow: 1.25 }); // prettier-ignore
  });
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1.1);
  // The wall behind: how eggs are doing, and who did best.
  kit.onWall('west', () => {
    // The middle of this wall is half the hall in, and z runs the other way along it.
    const at = (into: number): number => D / 2 - into;
    for (const [into, art] of [
      [3.2, 'poster'],
      [4.7, 'posterTwo'],
    ] as const) {
      b.box(at(into), 1.62, 0.02, 0.96, 1.26, 0.04, { hex: 0x3a2a1e });
      b.panel(at(into), 1.68, 0.045, 0.86, 1.14, { art });
    }
  });
  // Baskets, one in the other, as many as anybody believed there would be need of.
  b.at(-2.35, 0, 1.05, 0.25, () => {
    b.box(0, 0, 0, 0.56, 0.06, 0.44, { hex: DARK_WOOD });
    for (let k = 0; k < 4; k += 1) b.box(0, 0.06 + k * 0.07, 0, 0.42, 0.06, 0.3, { hex: k % 2 === 0 ? WOOD : 0xa9763c }); // prettier-ignore
    b.at(0, 0.34, 0, 0, () => {
      drawBasket(b, []);
    });
  });
  kit.solid(-2.65, 0.8, -2.05, 1.3, 0.6);
}

/** Flowers under the window, by the stem. */
function flowers(kit: RoomKit): void {
  const { b } = kit;
  b.box(4.4, 0, 1, 3.4, 0.26, 0.8, TIMBER);
  for (let n = 0; n < 7; n += 1) bucket(b, 3 + n * 0.46, 0.26, 0.86 + (n % 2) * 0.26, n, 7);
  sign(b, 'flowers', 4.4, 0.02, 1.43, 0.24);
  kit.solid(2.7, 0.6, 6.1, 1.4, 1);
}

function bread(kit: RoomKit): void {
  const { b } = kit;
  // Against the right-hand wall, looking across the hall.
  b.at(-W / 2 + 0.36, 0, 8, Math.PI / 2, () => {
    b.box(0, 0, 0, 2.9, 1.08, 0.7, TIMBER);
    b.box(0, 1.03, 0.02, 2.98, 0.05, 0.76, DARK_TIMBER);
    for (const side of [-1, 1]) b.box(side * 1.46, 1.08, -0.18, 0.06, 1.6, 0.34, DARK_TIMBER);
    for (const y of [1.62, 2.12, 2.64]) b.box(0, y, -0.18, 2.9, 0.045, 0.36, DARK_TIMBER);
    for (let i = 0; i < 7; i += 1) boule(b, -1.2 + i * 0.4, 1.665, -0.16, 0.15, i);
    for (let i = 0; i < 6; i += 1) batard(b, -1.16 + i * 0.46, 2.165, -0.16, 0.4, i);
    // Sticks in baskets, either side of the loaf with a past.
    for (const side of [-1, 1]) {
      b.tin(side * 1.05, 1.08, 0.02, 0.17, 0.21, 0.26, { hex: 0xb8843f }, { sides: 9, top: { hex: 0x4a3222 } }); // prettier-ignore
      for (let i = 0; i < 5; i += 1) {
        const [dx, dz] = [Math.sin(i * 1.3) * 0.1, Math.cos(i * 1.3) * 0.08];
        baguette(b, [side * 1.05 + dx * 0.5, 1.16, dz * 0.5], [side * 1.05 + dx * 1.7, 1.58, 0.04 + dz * 1.4], i); // prettier-ignore
      }
    }
  });
  cushion(b, 'sourdough', 0.5);
  kit.solid(-W / 2, 6.5, -W / 2 + 0.76, 9.5, 1.3);
}

/** The chest with the ice. All of the chest, for all of the ice. */
function iceChest(kit: RoomKit): void {
  const { b } = kit;
  const { x, y, z, turn } = SHELVES.ice;
  b.at(x - 0.1, 0, z, turn, () => {
    b.box(0, 0, 0, 1.5, 0.86, 1.1, { hex: 0xe9eff0 });
    b.box(0, 0.08, 0.56, 1.36, 0.5, 0.02, { hex: 0x6fb0cf });
    // Six flakes on the front of it say what is in there.
    for (let i = 0; i < 3; i += 1) {
      b.at(-0.42 + i * 0.42, 0.33, 0.575, 0, () => {
        for (let k = 0; k < 3; k += 1) {
          const turned = (k * Math.PI) / 3;
          const [dx, dy] = [Math.cos(turned) * 0.12, Math.sin(turned) * 0.12];
          strut(b, [-dx, -dy, 0], [dx, dy, 0], 0.02, { hex: 0xffffff }, 3);
        }
      });
    }
    b.shining(() => {
      b.box(0, 0.85, 0, 1.36, 0.02, 0.96, { hex: 0xd5eef6, glow: 1.05 });
    });
    for (const side of [-1, 1]) {
      b.box(side * 0.72, 0.86, 0, 0.06, 0.09, 1.1, { hex: 0xb9c7cc });
      b.box(0, 0.86, side * 0.52, 1.5, 0.09, 0.06, { hex: 0xb9c7cc });
    }
    b.at(0.42, y - 0.02, 0.1, -0.2, () => {
      priceSign(b, 'ice', 0.2);
    });
  });
  kit.solid(x - 0.7, z - 0.76, x + 0.5, z + 0.76, 1);
}

/** A wheel of cheese, some with a piece out of it. */
function wheel(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  high: number,
  rind: number,
  isCut: boolean,
): void {
  // prettier-ignore
  if (!isCut) {
    b.tin(x, y, z, r, r, high, { hex: rind }, { sides: 12, top: { hex: toned(rind, 1.1) } });
    return;
  }
  const sides = 12;
  const at = (i: number, up: number): readonly [number, number, number] => {
    const turn = (i / sides) * Math.PI * 2 + 0.5;
    return [x + Math.sin(turn) * r, y + up, z + Math.cos(turn) * r];
  };
  const paste = { hex: 0xf5dc8e };
  for (let i = 0; i < sides - 2; i += 1) {
    b.quad(at(i, 0), at(i + 1, 0), at(i + 1, high), at(i, high), { hex: rind });
    b.triangle([x, y + high, z], at(i, high), at(i + 1, high), { hex: toned(rind, 1.1) });
  }
  b.quad([x, y, z], at(0, 0), at(0, high), [x, y + high, z], paste);
  b.quad(at(sides - 2, 0), [x, y, z], [x, y + high, z], at(sides - 2, high), paste);
}

const RINDS = [0xe0a83a, 0xc4762e, 0xefe3bd, 0x8f3a2c, 0xd8b45a, 0x5b4a3c] as const;

/** The far end: things in dishes on one side, cheese on the other. */
function counters(kit: RoomKit): void {
  const { b } = kit;
  const [z, d, high] = [12.7, 1, 1.06];
  b.at(-1, 0, z, Math.PI, () => {
    // Turned to the door, so that local +x is to the left of somebody coming in from there.
    kit.counter(8.4, d, high, { region: 'tile', hex: 0x3f7a60 }, 0xf0ebdd);
    b.box(0, high - 0.13, d / 2 + 0.012, 8.4, 0.045, 0.03, { hex: BRASS });
    // Hot and cold dishes sunk in the top, a hill of something in each.
    const dishes = [0xc9572f, 0x7d9a3f, 0xe6c35a, 0x8f5a3a, 0xd98f4a, 0x5f7f45, 0xefe4c8, 0xa8382e];
    b.shining(() => {
      dishes.forEach((hex, i) => {
        const [x, dz] = [0.6 + (i % 4) * 0.62 + 0.95, i < 4 ? -0.02 : -0.32];
        b.box(x, high, dz, 0.54, 0.05, 0.27, { hex: STEEL });
        for (let k = 0; k < 3; k += 1) ball(b, x - 0.15 + k * 0.15, high + 0.05, dz, [0.11, 0.07 + ((i + k) % 3) * 0.015, 0.11], { hex: toned(hex, 0.92 + (k % 2) * 0.14) }, 6, 3); // prettier-ignore
      });
    });
    // The brass of the guard in front of them.
    for (const x of [1.2, 3.8]) {
      b.box(x, high, 0.12, 0.025, 0.42, 0.025, { hex: BRASS });
      b.box(x, high + 0.4, -0.08, 0.025, 0.025, 0.42, { hex: BRASS });
    }
    b.box(2.5, high + 0.4, 0.12, 2.64, 0.025, 0.025, { hex: BRASS });
    b.box(2.5, high + 0.415, -0.12, 2.64, 0.02, 0.4, { hex: 0xdfeae6 });
  });
  // Cheese, towers of it, along the left half.
  const tower = (x: number, dz: number, n: number, tall: number): void => {
    let y = high + 0.01;
    for (let k = 0; k < tall; k += 1) {
      const r = 0.27 - k * 0.035;
      const thick = 0.12 + ((n + k) % 3) * 0.035;
      wheel(b, x, y, z + dz, r, thick, RINDS[(n + k * 2) % RINDS.length] ?? 0xe0a83a, k === tall - 1 && n % 2 === 0); // prettier-ignore
      y += thick;
    }
  };
  [[0.35, 0.15, 3], [0.98, 0.2, 2], [2.35, 0.16, 4], [2.88, -0.12, 2]].forEach(([x = 0, dz = 0, tall = 1], n) => { tower(x, dz, n, tall); }); // prettier-ignore
  kit.solid(-5.25, z - d / 2 - 0.05, 3.25, z + d / 2, 1.2);
  cushion(b, 'olive', 0.34);
  cushion(b, 'sandwich', 0.4);
  cushion(b, 'cheese', 0.42);
}

function backWall(kit: RoomKit): void {
  const { b } = kit;
  kit.onWall('back', () => {
    // Local +x is to the left of somebody looking at it from the door... and it is a mirror of
    // the room's own x.
    b.box(1.2, 0, 0.3, 7.6, 0.92, 0.6, TIMBER);
    b.box(1.2, 0.92, 0.31, 7.7, 0.05, 0.66, { hex: 0xf0ebdd });
    // Hams and salami on a rail.
    b.box(3.1, 2.42, 0.42, 3.6, 0.04, 0.04, { hex: BRASS });
    for (let i = 0; i < 9; i += 1) {
      const x = 1.5 + i * 0.4;
      const [isHam, long] = [i % 3 === 1, 0.42 + (i % 2) * 0.14];
      b.box(x, 2.3, 0.42, 0.01, 0.13, 0.01, { hex: 0xe8dcc0 });
      if (isHam) lathe(b, x, 1.78, 0.42, [[0.02, 0], [0.12, 0.09], [0.13, 0.22], [0.05, 0.42], [0.04, 0.53]], { hex: 0xb0584a }, 8); // prettier-ignore
      else b.tin(x, 2.3 - long, 0.42, 0.05, 0.055, long, { hex: i % 2 === 0 ? 0x8a3a30 : 0x9c5540 }, { sides: 7, under: { hex: 0x6a2a22 } }); // prettier-ignore
    }
    for (let i = 0; i < 8; i += 1) b.tin(1.6 + i * 0.42, 0.97, 0.3, 0.09, 0.11, 0.2 + (i % 3) * 0.05, { hex: [0xd9b25c, 0x7d9a3f, 0xc8573a][i % 3] ?? 0xd9b25c }, { sides: 8, top: { hex: 0xf4eddc } }); // prettier-ignore
    // The portrait. She sat for it for eleven days.
    b.box(-1.6, 1.42, 0.05, 2.62, 1.76, 0.1, { hex: BRASS });
    b.box(-1.6, 1.5, 0.06, 2.46, 1.6, 0.11, { hex: 0x8a6a2c });
    b.panel(-1.6, 1.56, 0.12, 2.34, 1.48, { art: 'mural', glow: 1 });
    b.box(-1.6, 3.24, 0.24, 0.9, 0.05, 0.08, { hex: BRASS });
    b.box(-1.6, 3.22, 0.24, 0.8, 0.02, 0.05, { hex: 0xfff0c8, glow: 1.3 });
  });
}

/** Bottles to the ceiling along the left, and a ladder nobody has been seen to use. */
function wine(kit: RoomKit): void {
  const { b } = kit;
  const [z, long] = [10.9, 4.8];
  b.at(W / 2 - 0.2, 0, z, -Math.PI / 2, () => {
    b.box(0, 0, 0.14, long, 0.98, 0.76, TIMBER);
    b.box(0, 0.98, 0.16, long + 0.06, 0.05, 0.82, DARK_TIMBER);
    for (const y of [1.06, 1.74, 2.42, 3.1]) {
      b.box(0, y + 0.6, -0.02, long, 0.05, 0.34, DARK_TIMBER);
      for (let k = 0; k < 3; k += 1) b.panel((k - 1) * (long / 3), y, 0.05, long / 3, 0.6, { art: 'strip', glow: 0.92 }); // prettier-ignore
    }
    for (let k = 0; k <= 4; k += 1) b.box((k / 4 - 0.5) * long, 1.03, 0, 0.07, 2.76, 0.36, DARK_TIMBER); // prettier-ignore
    // Corks out into the room, below: two rows, lying down.
    for (let i = 0; i < 20; i += 1) {
      const [x, y] = [-2.2 + (i % 10) * 0.49, i < 10 ? 0.34 : 0.7];
      b.tin(x, y - 0.045, 0.53, 0.05, 0.05, 0.02, { hex: 0x2a1c16 }, { sides: 6 });
      b.box(x, y - 0.03, 0.54, 0.055, 0.055, 0.05, { hex: i % 3 === 0 ? 0x8f2430 : 0xd9b25c });
    }
    const [foot, head] = [0.95, 0.12];
    for (const x of [1.42, 1.86]) strut(b, [x, 0, foot], [x, 3.5, head], 0.05, { hex: WOOD });
    for (let k = 1; k < 10; k += 1) {
      const t = k / 10;
      strut(b, [1.42, t * 3.5, foot + (head - foot) * t], [1.86, t * 3.5, foot + (head - foot) * t], 0.035, { hex: WOOD }, 3); // prettier-ignore
    }
  });
  cushion(b, 'wine', 0.3);
  kit.solid(W / 2 - 0.75, z - long / 2, W / 2, z + long / 2, 1.45);
}

/** The cooler, the brightest thing in the hall. Juice to the right of it, oats to the left. */
function cooler(kit: RoomKit): void {
  const { b } = kit;
  const [z, long] = [5.1, 4.6];
  b.at(W / 2 - 0.2, 0, z, -Math.PI / 2, () => {
    const white: Paint = { hex: 0xf2f5f3 };
    b.box(0, 0, 0.14, long, 0.98, 0.76, { hex: GREEN });
    b.box(0, 0.98, 0.16, long + 0.04, 0.05, 0.82, white);
    b.box(0, 2.72, 0.14, long + 0.04, 0.3, 0.8, { hex: GREEN });
    for (const side of [-1, 1]) b.box(side * (long / 2 - 0.03), 1, 0.12, 0.08, 1.74, 0.72, white);
    b.shining(() => {
      b.box(0, 2.68, 0.36, long - 0.2, 0.04, 0.12, { hex: 0xf6fff8, glow: 1.3 });
      for (const y of [1.06, 1.62, 2.18]) {
        for (let k = 0; k < 4; k += 1) b.panel((k - 1.5) * (long / 4), y, 0.06, long / 4, 0.44, { art: 'stripTwo', glow: 1.12 }); // prettier-ignore
        b.box(0, y - 0.05, 0.1, long - 0.1, 0.03, 0.26, white);
      }
    });
    // Real ones before the picture of them, so that the shelf has a depth.
    for (let i = 0; i < 16; i += 1) {
      const x = -2.1 + (i % 8) * 0.6;
      const y = i < 8 ? 1.6 : 2.16;
      const hex = [0xe07a2c, 0x5f9b3a, 0xb52b45, 0xe8c83c][(i * 3) % 4] ?? 0xe07a2c;
      b.tin(x, y, 0.16, 0.05, 0.05, 0.2, { hex }, { sides: 7 });
      b.tin(x, y + 0.2, 0.16, 0.026, 0.026, 0.06, { hex: 0xffffff }, { sides: 6 });
    }
  });
  cushion(b, 'juice', 0.3);
  cushion(b, 'oatMilk', 0.3);
  kit.solid(W / 2 - 0.75, z - long / 2, W / 2, z + long / 2, 1.45);
}

function overhead(kit: RoomKit): void {
  for (const [x, z] of [
    [-3.9, 4],
    [3, 5.4],
    [0, 9],
  ] as const)
    kit.pendant(x, z, 2.75, GREEN);
  for (const x of [-3.4, 1.4]) kit.pendant(x, 12.2, 2.6, GREEN);
  kit.bulbs([-6.8, 3.9, 2.4], [6.8, 3.9, 2.4], 0.2);
  // Garlic and chillies from the beam over the greens. Ask, and somebody will find the price.
  const { b } = kit;
  for (let i = 0; i < 4; i += 1) {
    const x = -5.6 + i * 3.7;
    b.box(x, 3.3, 8.8, 0.02, 0.66, 0.02, { hex: 0xb08a50 });
    for (let k = 0; k < 6; k += 1) {
      const turn = k * 2.1;
      ball(b, x + Math.sin(turn) * 0.06, 3.3 + k * 0.085, 8.8 + Math.cos(turn) * 0.06, [0.055, 0.06, 0.055], { hex: i % 2 === 0 ? 0xf3ead8 : 0xb8322a }, 5, 3); // prettier-ignore
    }
  }
}

function around(kit: RoomKit): void {
  kit.shopfront({ hex: CREAM });
  kit.ceiling(0xf3ecdc);
  kit.floor(1.2, { region: 'checker', hex: 0xf0ead8 });
}

export const furnishHall = walls;
export const HALL_PIECES: readonly ((kit: RoomKit) => void)[] = Object.freeze([
  theTomato,
  tillAndBaskets,
  island,
  eggs,
  flowers,
  bread,
  iceChest,
  counters,
  backWall,
  wine,
  cooler,
  overhead,
  around,
]);
