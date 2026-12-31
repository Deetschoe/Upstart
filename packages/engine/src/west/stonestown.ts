/**
 * Stonestown, the mall next to the university: a long pale box with a roof of glass down its middle,
 * shops along its foot, the lot before it, and the farmers who take a corner of that.
 */

import { textWide, write } from '../missionbay/letters.js';
import { laidFloor } from '../park/laid.js';
import { paint, WHITE } from '../park/parts.js';
import { pollard } from '../park/plants.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, facingOut, outlined } from '../sights/shapes.js';
import { pillar, slab, STEEL, WOOD, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { canopy } from './canopy.js';
import { carsAlong } from './cars.js';
import { lively } from './life.js';
import { MALL } from './west-plan.js';

const CREAM = paint(0xe9ddc4);
const TRIM = paint(0xc9a77c);
const FOOT = paint(0x9b7a63);
const PANE = paint(0x9fc0c4);
const PAVING = paint(0xcfc4b2);
const DARK = paint(0x2b2f33);

type Box = readonly [x0: number, z0: number, x1: number, z1: number, topY: number];
/** What it is made of. The big shops at its two ends are the city's own. */
const BOXES: readonly Box[] = [
  [-5137, 5582.5, -5042, 5746, 63.5],
  [-5163, 5745, -5096, 5862, 60],
  [-5097, 5745, -5042, 5765, 61],
  [-5042, 5732, -5019, 5765, 61],
];

/** One shop in a long wall: its window, its awning and its name. Faces +z, `wide` metres. */
function shop(b: PlaceBuilder, wide: number, sign: string, hex: number): void {
  const colour = paint(hex);
  const w = wide - 1.6;
  b.box(0, -3, 0.05, wide, 3.5, 0.3, FOOT);
  b.shining(() => {
    b.box(0, 0.5, 0.1, w, 3.1, 0.14, PANE);
  });
  for (let i = 0; i <= 4; i += 1) b.box(-w / 2 + (w * i) / 4, 0.4, 0.16, 0.14, 3.3, 0.2, WHITE);
  // What it sells, more or less, behind the glass.
  for (let i = 0; i < 4; i += 1) b.box(-w * 0.375 + w * 0.25 * i, 0.5, 0.13, w * 0.12, 0.7 + ((i * 7) % 3) * 0.35, 0.16, i % 2 ? colour : TRIM); // prettier-ignore
  const [z0, z1] = [0.2, 1.7];
  const stripes = Math.max(4, Math.round(w / 1.4));
  for (let i = 0; i < stripes; i += 1) {
    const [l, r] = [-w / 2 + (w * i) / stripes, -w / 2 + (w * (i + 1)) / stripes];
    const wears = i % 2 ? WHITE : colour;
    b.quad([l, 3.5, z1], [r, 3.5, z1], [r, 4.4, z0], [l, 4.4, z0], wears);
    b.quad([r, 3.5, z1], [l, 3.5, z1], [l, 4.4, z0], [r, 4.4, z0], wears);
    b.quad([l, 3.2, z1], [r, 3.2, z1], [r, 3.5, z1], [l, 3.5, z1], wears);
  }
  const high = Math.min(1.6, (w * 0.8) / textWide(sign, 1));
  b.at(0, 5.3, 0.12, 0, () => {
    b.shining(() => {
      write(b, sign, high, colour);
    });
  });
}

/** The way in: a gable of glass between two towers, as high as the mall is proud. */
function gate(b: PlaceBuilder, deep: number): void {
  for (const s of [-1, 1]) {
    b.box(s * 8, -3, -deep / 2, 4, 15, deep, CREAM);
    b.box(s * 8, 12, -deep / 2 + 0.1, 4.6, 0.7, deep + 0.6, TRIM);
    b.box(s * 8, 0, 0.1, 2.2, 7.5, 0.2, TRIM);
  }
  const [eaves, ridge] = [8.4, 14.4];
  b.shining(() => {
    b.quad([-6, 0, -1], [6, 0, -1], [6, eaves, -1], [-6, eaves, -1], PANE);
    b.triangle([-6, eaves, -1], [6, eaves, -1], [0, ridge, -1], PANE);
    b.quad([-6, eaves, -1], [0, ridge, -1], [0, ridge, -deep], [-6, eaves, -deep], PANE);
    b.quad([0, ridge, -1], [6, eaves, -1], [6, eaves, -deep], [0, ridge, -deep], PANE);
  });
  for (const x of [-4, -2, 0, 2, 4]) b.box(x, 0, -0.9, 0.16, ridge - Math.abs(x) - 0.1, 0.16, WHITE); // prettier-ignore
  for (const y of [2.6, 5.4, 8.4]) b.box(0, y, -0.9, 12, 0.18, 0.18, WHITE);
  // The porch, with the name on its edge.
  b.box(0, 3.6, 1.2, 14.4, 1.7, 3, CREAM);
  b.box(0, 3.4, 1.2, 14.8, 0.25, 3.4, TRIM);
  b.at(0, 3.95, 2.74, 0, () => {
    write(b, 'STONESTOWN', 1.05, paint(0xb23a2c), 0.2);
  });
  for (const x of [-6.6, 6.6]) b.box(x, -2, 2.2, 0.5, 5.6, 0.5, CREAM);
  for (const x of [-1.5, 1.5]) b.box(x, 0, -0.86, 2.6, 2.6, 0.08, DARK);
}

/** The glass over the walk down the middle. */
function skylight(b: PlaceBuilder, x: number, y: number, z0: number, z1: number): void {
  const [half, up] = [6, 4.5];
  b.shining(() => {
    b.quad([x - half, y, z0], [x - half, y, z1], [x, y + up, z1], [x, y + up, z0], PANE);
    b.quad([x + half, y, z1], [x + half, y, z0], [x, y + up, z0], [x, y + up, z1], PANE);
    b.triangle([x - half, y, z1], [x + half, y, z1], [x, y + up, z1], PANE);
    b.triangle([x + half, y, z0], [x - half, y, z0], [x, y + up, z0], PANE);
  });
  for (let z = z0; z <= z1; z += 10) {
    const p = (dx: number, dy: number, dz: number): Point => [x + dx, y + dy + 0.05, z + dz];
    b.quad(p(-half, 0, -0.2), p(-half, 0, 0.2), p(0, up, 0.2), p(0, up, -0.2), WHITE);
    b.quad(p(half, 0, 0.2), p(half, 0, -0.2), p(0, up, -0.2), p(0, up, 0.2), WHITE);
  }
}

const FRUIT: readonly (readonly [cloth: number, crates: readonly number[]])[] = [
  [0xe58a4a, [0xf2a65a, 0xe8763f, 0xf5c46a]],
  [0xf0c23c, [0xe0a02c, 0xc98324, 0xf2d27a]],
  [0x3f8f5a, [0x4f9a3f, 0xb9d05a, 0x7d3f7a]],
  [0xc8453a, [0xd8352a, 0xb02a3a, 0xf0ebe0]],
  [0x4a7fb5, [0x4a3f8a, 0xd86a8a, 0x8fbf5a]],
  [0xe9e4d6, [0xd9b27a, 0xb98a52, 0xe8d0a0]],
]; // prettier-ignore

/** A table of crates that lean towards whoever comes by. */
function fruitStand(site: Site, at: Spot2, yaw: number, i: number): void {
  const { b, ground } = site;
  const [cloth, crates] = FRUIT[i % FRUIT.length]!;
  b.at(at[0], ground(...at), at[1], yaw, () => {
    canopy(b, paint(cloth));
    b.box(0, -0.2, 0, 2.5, 0.9, 0.8, WHITE);
    for (const [k, hex] of crates.entries()) {
      const x = (k - 1) * 0.82;
      b.box(x, 0.7, 0, 0.74, 0.18, 0.7, WOOD);
      // Honey and bread do not roll.
      const isSquare = i % 6 === 1 || i % 6 === 5;
      for (let n = 0; n < 9; n += 1) {
        const [px, pz] = [x - 0.22 + (n % 3) * 0.22, -0.2 + Math.floor(n / 3) * 0.2];
        if (isSquare) b.tin(px, 0.88, pz, 0.08, 0.08, 0.17, paint(hex), { sides: 5 });
        else ball(b, px, 0.94, pz, [0.11, 0.1, 0.1], paint(hex), 5, 3);
      }
    }
  });
  slab(site, at, yaw, 2.5, 0.85, 1);
}

export function* stonestown(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground, solids } = site;
  const wall = ([x0, z0, x1, z1, top]: Box, base = 42): void => {
    b.box((x0 + x1) / 2, base, (z0 + z1) / 2, x1 - x0, top - base, z1 - z0, CREAM);
    b.box((x0 + x1) / 2, top - 0.9, (z0 + z1) / 2, x1 - x0 + 0.5, 0.45, z1 - z0 + 0.5, TRIM);
    solids.push(outlined(facingOut([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]), top)); // prettier-ignore
  };
  for (const box of BOXES) wall(box);
  skylight(b, -5089, 63.5, 5594, 5734);
  for (const [x, z] of [[-5122, 5610], [-5060, 5640], [-5118, 5690], [-5064, 5716], [-5140, 5800], [-5112, 5836]] as const) b.box(x, 59, z, 5, 6.4, 4, STEEL); // prettier-ignore
  const trees = dice(88);
  // Piers up the long walls, and a walk along them.
  for (const z of [5588, 5615, 5637.5, 5654.5, 5672.5, 5694])
    b.box(-5137.2, 44, z, 0.7, 18.6, 1.4, TRIM);
  for (const z of [5590, 5616, 5645, 5674, 5702, 5722]) b.box(-5041.8, 44, z, 0.7, 18.6, 1.4, TRIM);
  const slabs = (i: number, k: number): typeof PAVING => ((i + k) % 5 === 0 ? TRIM : PAVING);
  laidFloor(b, ground, [-5145, 5583, -5137, 5703], 2, slabs, 0.06);
  laidFloor(b, ground, [-5042, 5583, -5034, 5732], 2, slabs, 0.06);
  for (const z of [5589, 5615, 5638, 5655, 5673, 5692]) {
    pollard(b, -5143.6, ground(-5143.6, z), z, trees);
    pillar(site, [-5143.6, z], 0.3, 3);
  }
  yield;
  // Shops along its foot: on the lot, on the avenue, and on the street behind.
  const row = (x: number, z: number, yaw: number, wide: number, sign: string, hex: number): void => { b.at(x, ground(x + Math.sin(yaw) * 1.5, z + Math.cos(yaw) * 1.5), z, yaw, () => { shop(b, wide, sign, hex); }); }; // prettier-ignore
  const [W, E] = [-Math.PI / 2, Math.PI / 2];
  row(-5137, 5602, W, 26, 'CINEMA 12', 0xc8352e);
  row(-5137, 5627, W, 20, 'SOFAS', 0x2f6f8a);
  row(-5137, 5646, W, 15, 'SHOES', 0x7a3b6b);
  row(-5137, 5663, W, 16, 'NOODLES', 0xd9772f);
  row(-5137, 5683, W, 18, 'HALF PRICE', 0x2f8f5a);
  yield;
  row(-5042, 5604, E, 20, 'TOYS', 0xe0a02c);
  row(-5042, 5630, E, 24, 'SOCKS', 0x3f5fa8);
  row(-5042, 5660, E, 24, 'MORE SOCKS', 0xb23a5c);
  row(-5042, 5688, E, 22, 'CANDLES', 0x8a6a3f);
  row(-5130, 5862, 0, 34, 'GROCERIES', 0x3f7f3a);
  yield;
  const [gx, gz] = MALL.gate;
  wall([gx + 1, gz - 6, -5136, gz + 6, 57]);
  b.at(gx, ground(gx - 2, gz), gz, W, () => {
    gate(b, 27);
  });
  solids.push(outlined(facingOut([[gx, gz - 10], [-5136, gz - 10], [-5136, gz + 10], [gx, gz + 10]]), 64)); // prettier-ignore
  // Where the road goes in under it, and hardly anybody finds their car again.
  for (const [x, z, yaw] of [
    [-5163, 5772, W],
    [-5096, 5777, E],
  ] as const) {
    b.at(x, ground(x + Math.sin(yaw) * 2, z), z, yaw, () => {
      b.box(0, -0.5, 0, 14, 4.6, 0.2, DARK);
      b.box(0, 4, 0.2, 15, 0.5, 0.6, paint(0xf0c23c));
      b.at(0, 4.9, 0.15, 0, () => {
        write(b, 'PARKING', 1, DARK);
      });
    });
  }
  yield;
  for (const [x, full] of MALL.rows) {
    carsAlong(site, [x, 5575], [x, 5686], full);
    yield;
  }
  MALL.stands.forEach(([x, z, yaw], i) => {
    fruitStand(site, [x, z], yaw, i);
  });
  // A sandwich board, which is as near to marketing as they go.
  const [bx, bz] = MALL.board;
  b.at(bx, ground(bx, bz), bz, W, () => {
    for (const s of [0, Math.PI]) b.at(0, 0, 0, s, () => { b.box(0, 0, 0.12, 1.5, 1.25, 0.05, paint(0x33483a)); for (const [text, y] of [['FARMERS', 0.8], ['REAL ONES', 0.42]] as const) b.at(0, y, 0.16, 0, () => { write(b, text, 0.2, WHITE); }); }); // prettier-ignore
  });

  const roll = dice(1952);
  const said = (lines: readonly string[]): (() => string) => {
    let n = Math.floor(roll() * lines.length);
    return () => lines[n++ % lines.length]!;
  };
  const eats = (what: string, price: number, lines: readonly string[]): Spot => {
    const next = said(lines);
    return {
      prompt: what,
      run: () => {
        if (price > 0 && !host.wallet.spend(price)) {
          host.mixer.cue('refused');
          host.note('He lets you smell one');
          return;
        }
        if (price > 0) host.mixer.cue('coinsOut');
        host.mixer.cue('eat', { delayS: price > 0 ? 0.25 : 0 });
        host.haptics.play('menuConfirm');
        host.note(next());
      },
    };
  };
  const offers = [
    eats('to buy a peach, $4', 4, ['Juice down to the elbow', 'Its name was Gerald', 'You will tell people about this peach']), // prettier-ignore
    eats('to try the honey', 0, ['The bees have roommates, too', 'That was the third sample. He is counting', 'Notes of clover and rent control']), // prettier-ignore
  ];
  return lively({
    offer(now): Spot | null {
      if (!now.onFoot || now.night) return null;
      const i = MALL.stands.findIndex(([x, z]) => Math.hypot(now.x - x, now.z - z) < 2.2);
      return offers[i] ?? null;
    },
  });
}
