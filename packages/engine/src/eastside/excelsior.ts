/**
 * Mission Street in the Excelsior, between Persia and Russia: a bakery with a crown, pupusas out of
 * a fairy tale, a doughnut that is open all night, a boxing hall and a jeepney at the kerb.
 */

import { write } from '../missionbay/letters.js';
import { paint, parkBuilder, STONE } from '../park/parts.js';
import { palm } from '../park/plants.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import { cloth, slab, turned, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { EXCELSIOR } from './east-plan.js';
import { awning, counter, CREAM, DARK, house, lifeOf, pane, sign, torus, WARM, type Deed } from './kit.js'; // prettier-ignore

const { at: HOME, yaw: YAW, over: OVER } = EXCELSIOR;
/** Of the row: so far south along it, so far out into the street. */
const spot = (along: number, out: number): readonly [number, number] =>
  turned(HOME, YAW, along, out);

const TILE_GREEN = paint(0x2f7d5e);
const TILE_GOLD = paint(0xe8b63a);
const BREAD = [0xd99a4e, 0xf0a8bd, 0xf3dc8a, 0xf6ead2].map(paint);
const ORANGE = paint(0xe98a3c);
const ROOF_RED = paint(0xb4452f);
const TIMBER = paint(0x5a3a28);
const PINK = paint(0xf28fb0);
const DOUGH = paint(0xd89a55);
const ICING = paint(0xf25f96);
const BRICK = paint(0x96503c);
const CANVAS = paint(0xe9e2d2);
const RED = paint(0xc8362c);
const BLUE = paint(0x2c5aa8);
const LEATHER = paint(0x8a2f24);
const UBE = paint(0x7350a8);
const STEEL = paint(0xc9d0d4);
const TAR_TOP = paint(0x5d4a44);

/** The Royal: tiles in green and gold under three points of a crown. */
function bakery(b: PlaceBuilder, roll: () => number): void {
  house(b, [-8.9, 8.9], 31, 7, TILE_GOLD, CREAM);
  b.box(0, -0.8, 0.06, 17.8, 1.5, 0.14, TILE_GREEN);
  for (const y of [3.62, 6.5]) b.box(0, y, 0.08, 17.8, 0.3, 0.18, TILE_GREEN);
  for (const x of [-8.6, -3.2, 3.2, 8.6]) b.box(x, 0.7, 0.1, 0.6, 7, 0.22, TILE_GREEN);
  for (const x of [-5.9, 0, 5.9]) {
    // Each point in steps, the way it was done in 1935.
    [[4.6, 0.6], [3.2, 0.6], [1.8, 0.6], [0.7, 0.8]].reduce((y, [w, h], i) => {
      b.box(x, y, -0.15, w!, h!, 0.45, i % 2 === 0 ? TILE_GREEN : TILE_GOLD);
      return y + h!;
    }, 7); // prettier-ignore
    b.shining(() => {
      ball(b, x, 9.8, -0.1, [0.2, 0.28, 0.2], WARM, 6, 4);
    });
  }
  sign(b, [0, 5.35, 0.12], 'ROYAL', 0.95, RED);
  sign(b, [0, 4.15, 0.12], 'BAKING CO', 0.62, RED);
  // A sheaf on either side, for who cannot read it.
  for (const side of [-5.9, 5.9])
    for (let i = -3; i <= 3; i += 1) {
      const tip: Point = [side + i * 0.36, 6.1 - Math.abs(i) * 0.14, 0.12];
      strut(b, [side + i * 0.05, 4.15, 0.12], tip, 0.05, TILE_GREEN, 3);
      ball(b, tip[0], tip[1], tip[2], [0.13, 0.26, 0.06], BREAD[0]!, 5, 3);
    }
  for (const x of [-5.9, 5.9]) {
    pane(b, [x, 0.85, 0.12], 4.5, 2.5, TILE_GREEN, 3);
    b.box(x, 0.95, 0.3, 4.4, 0.06, 0.36, CREAM);
    b.box(x, 1.75, 0.27, 4.4, 0.05, 0.3, CREAM);
    // Conchas, by the metre.
    for (let i = 0; i < 18; i += 1) {
      const y = i < 9 ? 1.06 : 1.85;
      ball(b, x - 1.95 + (i % 9) * 0.48, y, 0.32, [0.2, 0.13, 0.15], BREAD[Math.floor(roll() * 4)]!, 6, 3); // prettier-ignore
    }
  }
  pane(b, [0, 0.05, 0.12], 2.4, 2.9, TILE_GREEN, 2, 1);
  awning(b, [0, 3.55, 0.15], 3.2, 1.2, [TILE_GREEN, CREAM]);
}

/** A cottage that got lost on its way to a wood. */
function pupuseria(b: PlaceBuilder, roll: () => number): void {
  house(b, [-6.2, 6.2], 31, 4.3, ORANGE, CREAM);
  b.box(0, -0.8, 0.12, 12.4, 1.45, 0.3, STONE);
  for (let i = 0; i < 22; i += 1)
    b.box(-5.8 + (i % 11) * 1.16 + roll() * 0.3, 0.02 + Math.floor(i / 11) * 0.32, 0.28, 0.5 + roll() * 0.4, 0.24, 0.06, [CANVAS, CREAM, STONE][i % 3]!); // prettier-ignore
  // Tiles along the whole eave, and a gable that is much too steep.
  const slope = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => {
    b.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], ROOF_RED);
    for (let x = x0 + 0.2; x < x1; x += 0.42)
      strut(b, [x, y0 + 0.03, z0], [x, y1 + 0.03, z1], 0.14, ROOF_RED, 3);
  };
  slope(-6.3, 6.3, 3.9, 5.5, 0.75, -1.3);
  b.quad([6.3, 5.5, -1.3], [-6.3, 5.5, -1.3], [-6.3, 3.9, -3], [6.3, 3.9, -3], ROOF_RED);
  const gable = -2.6;
  const [foot, peak, half] = [3.1, 7.7, 2.7];
  b.triangle([gable - half, foot, 0.4], [gable + half, foot, 0.4], [gable, peak, 0.4], ORANGE);
  for (const side of [-1, 1]) {
    const [near, far]: Point[] = [[gable + side * (half + 0.35), foot - 0.3, 0.7], [gable, peak + 0.2, 0.7]]; // prettier-ignore
    const back = (p: Point): Point => [p[0], p[1], -4];
    const sheet = [near!, back(near!), back(far!), far!] as const;
    if (side > 0) b.quad(...sheet, ROOF_RED);
    else b.quad(sheet[1], sheet[0], sheet[3], sheet[2], ROOF_RED);
    strut(b, near!, far!, 0.26, TIMBER);
  }
  strut(b, [gable - 1.6, 4.9, 0.44], [gable + 1.6, 4.9, 0.44], 0.2, TIMBER);
  strut(b, [gable, 4.9, 0.44], [gable, peak - 0.3, 0.44], 0.18, TIMBER);
  for (const [x, high] of [
    [4.7, 7.3],
    [1.4, 6.7],
  ] as const) {
    b.box(x, 4.2, -1.4, 0.8, high - 4.2, 0.7, STONE);
    b.tin(x, high, -1.4, 0.24, 0.18, 0.5, ROOF_RED, { sides: 6 });
  }
  pane(b, [gable, 3.6, 0.42], 0.9, 1, TIMBER, 2, 2);
  pane(b, [gable, 0, 0.24], 1.3, 2.4, TIMBER, 2, 3);
  for (const x of [-5.1, 0.6, 3, 5.2]) pane(b, [x, 1.25, 0.05], 1.3, 1.35, TIMBER, 3, 3);
  sign(b, [2.8, 2.95, 0.12], 'PUPUSAS', 0.62, CREAM);
  // The griddle is out on the pavement, where it can do its own advertising.
  b.at(2.6, 0, 1.75, 0, () => {
    b.box(0, 0, 0, 2.2, 0.86, 0.75, BLUE);
    b.box(0, 0.86, 0, 2.3, 0.05, 0.85, DARK);
    for (let i = 0; i < 7; i += 1) lathe(b, -0.85 + (i % 4) * 0.42 + (i > 3 ? 0.2 : 0), 0.91, i > 3 ? 0.18 : -0.16, [[0.17, 0], [0.16, 0.04], [0, 0.05]], BREAD[i % 2 === 0 ? 0 : 3]!, 8); // prettier-ignore
    b.tin(0.95, 0.91, 0.15, 0.15, 0.17, 0.3, CREAM, { sides: 7, top: RED });
    for (const x of [-1.05, 1.05]) strut(b, [x, 0.9, -0.36], [x, 2.35, -0.36], 0.05, STEEL, 3);
    awning(b, [0, 2.5, -0.5], 2.5, 1.35, [BLUE, CREAM]);
  });
  palm(b, -5.6, 0, 1.3, 5.6, 9, 1.9, roll);
}

/** The lowest house has the largest roof. */
function doughnuts(b: PlaceBuilder): void {
  house(b, [-3.8, 3.8], 22, 4.2, PINK, CREAM);
  b.box(0, 3.5, 0.2, 7.6, 0.85, 0.5, CREAM);
  sign(b, [0, 3.62, 0.47], 'DONUTS', 0.6, ICING);
  b.box(0, -0.8, 0.06, 7.6, 1.6, 0.14, CREAM);
  pane(b, [-1.2, 0.9, 0.06], 4.4, 2, CREAM, 4);
  pane(b, [2.6, 0.02, 0.06], 1.3, 2.85, CREAM, 1);
  sign(b, [2.6, 2.1, 0.15], 'ALL NIGHT', 0.16, ICING);
  for (const [row, y] of [0.92, 1.6].entries()) {
    b.box(-1.2, y, 0.24, 4.3, 0.05, 0.42, STEEL);
    for (let i = 0; i < 9; i += 1)
      torus(b, [-3.1 + i * 0.48, y + 0.05, 0.27], 0.115, 0.065, (ring) => (ring > 1 ? [ICING, TIMBER, CREAM][(i + row) % 3]! : DOUGH), 7, 4); // prettier-ignore
  }
  strut(b, [-0.7, 4.2, -2], [0, 5.5, -2], 0.16, STEEL);
  strut(b, [0.7, 4.2, -2], [0, 5.5, -2], 0.16, STEEL);
}

/** The one on the roof, lying flat round its own middle. */
function giant(b: PlaceBuilder): void {
  b.shining(() => {
    torus(b, [0, -0.72, 0], 1.45, 0.72, (ring, side) => (ring > 3 + (side % 3 === 0 ? 1 : 0) && ring < 9 ? ICING : DOUGH), 20, 10); // prettier-ignore
    for (let i = 0; i < 34; i += 1) {
      const a = i * 2.4;
      const r = 1.05 + ((i * 7) % 9) * 0.1;
      const y = Math.sqrt(Math.max(0, 0.52 - (r - 1.45) ** 2)) + 0.03;
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      strut(b, [x - 0.09, y, z], [x + 0.09, y, z + (i % 3) * 0.08], 0.07, [CREAM, TILE_GOLD, BLUE, TILE_GREEN][i % 4]!, 3); // prettier-ignore
    }
  });
}

const HALL = Object.freeze({ half: 7.65, door: 3.2, high: 6.6, lintel: 3.8, room: 7.6 });
/** From the pavement he can reach it, and the camera is still in the street. */
const BAG = Object.freeze({ x: -1.7, y: 3.6, z: -0.9 });

function boxing(b: PlaceBuilder): void {
  const { half, door, high, lintel, room } = HALL;
  const wing = (half - door) / 2;
  for (const side of [-1, 1]) b.box(side * (door + wing), -1, -11, wing * 2, high + 1, 22, BRICK);
  b.box(0, -1, -(room + 22) / 2, door * 2, high + 1, 22 - room, BRICK);
  b.box(0, lintel, -room / 2, door * 2, high - lintel, room, BRICK);
  b.box(0, high, -11, half * 2 + 0.2, 0.3, 22.2, TAR_TOP);
  b.box(0, lintel - 0.02, 0.06, door * 2 + 0.4, 0.3, 0.3, DARK);
  sign(b, [0, 5.35, 0.06], 'EXCELSIOR', 0.72, CREAM);
  sign(b, [0, 4.35, 0.06], 'BOXING', 0.72, RED);
  b.shining(() => {
    // What is inside is lit, day and night: nobody can hit what he cannot see.
    b.panel(0, 0, -room + 0.02, door * 2, lintel, paint(0xb9a78c));
    for (const side of [-1, 1])
      b.at(side * (door - 0.02), 0, -room / 2, (-side * Math.PI) / 2, () => {
        b.panel(0, 0, 0, room, lintel, paint(0xa39378));
        b.panel(0, 0, 0.01, room, 1.1, LEATHER);
        // Fights that everybody here has seen.
        for (let i = 0; i < 3; i += 1) {
          b.panel(-2.2 + i * 2.1, 1.4, 0.02, 1.15, 1.7, [TILE_GOLD, CREAM, RED][i]!);
          b.panel(-2.2 + i * 2.1, 1.55, 0.03, 0.85, 0.8, DARK);
          b.panel(-2.2 + i * 2.1, 2.55, 0.03, 0.9, 0.18, DARK);
        }
      });
    // The ring fills what there is of room.
    b.box(0, -0.6, -4.9, 5.4, 1.5, 4.7, BLUE);
    b.box(0, 0.9, -4.9, 5.3, 0.06, 4.6, CANVAS);
    for (const x of [-2.5, 2.5])
      for (const [i, z] of [-7, -2.75].entries())
        b.tin(x, 0.96, z, 0.07, 0.07, 1.3, i === 0 ? RED : BLUE, { sides: 6 });
    for (const [i, up] of [1.4, 1.78, 2.16].entries()) {
      const wears = [RED, CANVAS, BLUE][i]!;
      const ring: Point[] = [[-2.5, up, -7], [2.5, up, -7], [2.5, up, -2.75], [-2.5, up, -2.75]]; // prettier-ignore
      ring.forEach((from, k) => {
        strut(b, from, ring[(k + 1) % 4]!, 0.05, wears, 3);
      });
    }
    b.box(0, 3.55, -4.9, 2.6, 0.08, 1.2, WARM);
  });
  b.panel(0, 2.2, -room + 0.05, 3.2, 1, DARK);
  sign(b, [0, 2.45, -room + 0.07], 'HANDS UP', 0.5, TILE_GOLD);
  strut(b, [BAG.x, lintel - 0.15, 0.1], [BAG.x, lintel - 0.15, -2.2], 0.12, STEEL);
  // Everybody on the wall has been waiting for the 52 since the wall was painted.
  b.panel(5.4, 0.25, 0.03, 4, 3.1, TILE_GOLD);
  sign(b, [5.4, 2.9, 0.05], 'WAITING FOR THE 52', 0.24, DARK);
  [RED, UBE, TILE_GREEN, BLUE, ICING].forEach((coat, i) => {
    const [x, tall] = [3.9 + i * 0.75, [1.6, 1.85, 1.45, 1.75, 1.05][i]!];
    b.panel(x, 0.35, 0.045, 0.34, tall * 0.45, DARK);
    b.panel(x, 0.35 + tall * 0.42, 0.05, 0.5, tall * 0.4, coat);
    b.panel(x, 0.35 + tall * 0.84, 0.055, 0.25, 0.28, [BREAD[0]!, TIMBER, BREAD[3]!][i % 3]!);
  });
  for (const [x, wears] of [
    [-6.4, RED],
    [-4.7, BLUE],
  ] as const) {
    b.panel(x, 1, 0.03, 1.3, 1.9, wears);
    sign(b, [x, 2.35, 0.05], x < -5 ? 'FRI' : 'SAT', 0.34, CREAM);
    b.panel(x, 1.2, 0.04, 0.9, 0.9, CREAM);
  }
}

/** Hanging from its chain at nought. */
function bagOn(b: PlaceBuilder): void {
  for (const x of [-0.12, 0.12]) strut(b, [0, 0, 0], [x, -0.8, 0], 0.04, STEEL, 3);
  lathe(b, 0, -2.6, 0, [[0, 0], [0.2, 0.02], [0.24, 0.3], [0.24, 1.7], [0.17, 1.82], [0, 1.82]], (ring) => (ring === 2 ? LEATHER : DARK), 10); // prettier-ignore
  lathe(
    b,
    0,
    -1.9,
    0,
    [
      [0.248, 0],
      [0.248, 0.4],
    ],
    CANVAS,
    10,
  );
}

function filipino(b: PlaceBuilder): void {
  house(b, [-3.8, 3.8], 22, 6.2, UBE, CREAM);
  b.box(0, 6.1, 0, 7.9, 0.35, 0.5, CREAM);
  for (const x of [-2.2, 0, 2.2]) pane(b, [x, 4.2, 0.02], 1.2, 1.4, CREAM, 2, 2);
  sign(b, [0, 3.15, 0.06], "TITA'S BAKERY", 0.52, TILE_GOLD);
  pane(b, [-1, 0.85, 0.04], 4.6, 1.75, CREAM, 3);
  pane(b, [2.6, 0.02, 0.04], 1.2, 2.6, CREAM, 1);
  awning(b, [-1, 2.95, 0.1], 4.9, 1.2, [UBE, TILE_GOLD]);
  b.box(-1, 0.86, 0.24, 4.5, 0.05, 0.4, CREAM);
  for (let i = 0; i < 14; i += 1) ball(b, -3 + (i % 7) * 0.63, 1.0, 0.18 + (i > 6 ? 0.17 : 0), [0.24, 0.12, 0.11], i % 7 > 3 ? UBE : BREAD[i % 2 === 0 ? 0 : 3]!, 6, 3); // prettier-ignore
}

/** Longer than a jeep, shorter than a bus, louder than both. Its nose is at +z. */
function jeepney(b: PlaceBuilder): void {
  const wheel = (x: number, z: number): void => {
    b.at(x, 0.36, z, x > 0 ? Math.PI / 2 : -Math.PI / 2, () => {
      for (let i = 0; i < 10; i += 1) {
        const [p, q] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
        b.triangle([0, 0, 0.1], [Math.cos(p) * 0.36, Math.sin(p) * 0.36, 0.1], [Math.cos(q) * 0.36, Math.sin(q) * 0.36, 0.1], DARK); // prettier-ignore
        b.triangle([0, 0, 0.12], [Math.cos(p) * 0.18, Math.sin(p) * 0.18, 0.12], [Math.cos(q) * 0.18, Math.sin(q) * 0.18, 0.12], STEEL); // prettier-ignore
      }
    });
  };
  for (const x of [-0.86, 0.86]) for (const z of [-1.7, 1.75]) wheel(x, z);
  b.box(0, 0.42, -0.9, 1.8, 0.82, 3.7, RED);
  b.box(0, 0.42, 1.75, 1.3, 0.75, 1.7, STEEL);
  for (const x of [-0.8, 0.8]) b.box(x, 0.62, 1.75, 0.34, 0.24, 1.3, BLUE);
  b.box(0, 2.02, -0.75, 1.9, 0.14, 4.1, STEEL);
  b.box(0, 2.16, -0.9, 1.5, 0.08, 3, RED);
  for (const x of [-0.88, 0.88]) {
    for (const z of [-2.7, -1.7, -0.7, 0.3, 0.95]) b.box(x, 1.24, z, 0.07, 0.8, 0.07, STEEL);
    b.box(x * 1.03, 0.98, -0.9, 0.03, 0.1, 3.7, TILE_GOLD);
    b.box(x * 1.03, 0.6, -0.9, 0.03, 0.14, 3.7, TILE_GREEN);
    b.at(x * 1.05, 0.74, -0.9, (Math.sign(x) * Math.PI) / 2, () => {
      write(b, 'EXCELSIOR-MANILA', 0.2, CREAM);
    });
  }
  b.box(0, 0.42, 2.66, 1.75, 0.16, 0.14, STEEL);
  for (let i = 0; i < 6; i += 1) b.box(-0.4 + i * 0.16, 0.62, 2.62, 0.05, 0.5, 0.04, DARK);
  b.shining(() => {
    for (const x of [-0.72, 0.72]) ball(b, x, 0.98, 2.5, [0.13, 0.13, 0.1], WARM, 6, 4);
    b.box(0, 2.2, 1.18, 1.5, 0.3, 0.1, TILE_GOLD);
    b.at(0, 2.27, 1.24, 0, () => {
      write(b, 'DIOS MIO', 0.17, RED);
    });
  });
  // Two horses on the bonnet. It has more under it, in good years.
  for (const x of [-0.3, 0.3]) {
    strut(b, [x, 1.17, 1.6], [x, 1.42, 1.95], 0.08, STEEL, 3);
    strut(b, [x, 1.42, 1.95], [x, 1.55, 2.05], 0.07, STEEL, 3);
    strut(b, [x, 1.32, 1.75], [x, 1.3, 2.1], 0.04, STEEL, 3);
  }
  b.quad([-0.8, 1.24, 1.0], [0.8, 1.24, 1.0], [0.8, 2.02, 0.9], [-0.8, 2.02, 0.9], paint(0x9fb8c0));
}

/** Bulbs from house to house, and the name of the place in the middle of the street. */
function* overStreet({ b, ground }: Site): Building<void> {
  const bulb: Paint = { hex: 0xffdf9a, glow: 1 };
  for (const [n, along] of OVER.strings.entries()) {
    const [a, c] = [spot(along, 0.1), spot(along + (n % 2 === 0 ? 5 : -5), OVER.wide)];
    const [ya, yc] = [a, c].map((p) => ground(p[0], p[1]) + 5.7);
    const sag = (t: number): Point => [
      a[0] + (c[0] - a[0]) * t,
      ya! + (yc! - ya!) * t - 4 * t * (1 - t) * 0.7,
      a[1] + (c[1] - a[1]) * t,
    ];
    for (let i = 0; i < 9; i += 1) strut(b, sag(i / 9), sag((i + 1) / 9), 0.03, DARK, 3);
    b.shining(() => {
      for (let i = 1; i < 26; i += 1) {
        const [x, y, z] = sag(i / 26);
        ball(b, x, y - 0.12, z, [0.09, 0.12, 0.09], bulb, 4, 3);
      }
    });
    yield;
  }
}

export function* excelsior(site: Site, { host, hang }: SquareTools): Building<SquareLife> {
  const { b, ground, roll } = site;
  const at = (along: number, build: () => void): void => {
    b.at(...floorAt(along), YAW, build);
  };
  const floorAt = (along: number, out = 0): Point => {
    const [x, z] = spot(along, out);
    return [x, ground(...spot(along, 2)), z];
  };
  const { royal, metapan, donut, hall, tita, jeep } = EXCELSIOR;
  at(royal, () => { bakery(b, roll); }); // prettier-ignore
  yield;
  at(metapan, () => { pupuseria(b, roll); }); // prettier-ignore
  yield;
  at(donut, () => { doughnuts(b); }); // prettier-ignore
  yield;
  at(hall, () => { boxing(b); }); // prettier-ignore
  const { half, door, room } = HALL;
  cloth(site, spot(hall, 0), YAW, [-door, -room, door, 0.3], paint(0x6a5f56), 0.05, 1.6);
  yield;
  at(tita, () => { filipino(b); }); // prettier-ignore
  const jeepAt = spot(tita, jeep);
  b.at(jeepAt[0], host.streetAt(...jeepAt), jeepAt[1], YAW - Math.PI / 2, () => { jeepney(b); }); // prettier-ignore
  yield;
  yield* overStreet(site);
  yield* nameOver(site);

  const wall = (from: number, to: number, back: number, front: number): void => {
    slab(site, spot((from + to) / 2, (back + front) / 2), YAW, to - from, front - back, 9);
  };
  wall(royal - 8.9, royal + 8.9, -31, 0.1);
  wall(metapan - 6.2, metapan + 6.2, -31, 0.2);
  wall(donut - 3.8, donut + 3.8, -22, 0.1);
  wall(tita - 3.8, tita + 3.8, -22, 0.1);
  wall(hall - half, hall - door, -22, 0);
  wall(hall + door, hall + half, -22, 0);
  wall(hall - door, hall + door, -22, -2.5);
  slab(site, spot(metapan + 2.6, 1.75), YAW, 2.2, 0.8, 1);
  slab(site, spot(metapan - 5.6, 1.3), YAW, 0.5, 0.5, 4);
  slab(site, jeepAt, YAW, 5.4, 1.9, 2.2);

  const roof = parkBuilder();
  giant(roof);
  const big = hang('excelsior-doughnut', 'the doughnut that turns over Mission Street', roof.finish()); // prettier-ignore
  const [rx, ry, rz] = floorAt(donut, -2);
  big.position.set(rx, ry + 7.5, rz);
  big.rotation.order = 'YXZ';
  const sack = parkBuilder();
  bagOn(sack);
  const bag = hang('excelsior-bag', 'the heavy bag of the boxing hall', sack.finish());
  const [bx, by, bz] = floorAt(hall + BAG.x, BAG.z);
  bag.position.set(bx, by + BAG.y, bz);
  bag.rotation.order = 'YXZ';
  bag.rotation.y = YAW;
  yield;

  const swing = { x: 0, dx: 0, z: 0, dz: 0 };
  let hits = 0;
  let sinceS = 99;
  const bell = (times: number): void => {
    host.mixer.musicBox(Array.from({ length: times * 2 }, (_, i) => ({ hz: i % 2 === 0 ? 1175 : 1760, atS: Math.floor(i / 2) * 0.28 }))); // prettier-ignore
  };
  const punch: Deed = {
    at: [bx, bz],
    within: 2.3,
    prompt: 'Punch',
    isOpen: () => sinceS > 0.22,
    run() {
      hits = sinceS > 4 ? 1 : hits + 1;
      sinceS = 0;
      swing.dx += 2.1;
      swing.dz += hits % 2 === 0 ? 0.8 : -0.8;
      host.mixer.cue(hits % 10 === 0 ? 'punchFinisher' : 'punch', { at: { x: bx, z: bz }, strength: 0.6 }); // prettier-ignore
      host.haptics.play('punchSwing');
      const said = ROUNDS[hits];
      if (said === undefined) return;
      bell(hits >= 10 ? 3 : 1);
      host.note(said);
    },
  };
  return lifeOf(
    [
      punch,
      counter(host, spot(metapan + 2.6, 3), 'Pupusa', 4, ['Two of everything, she says. It was one', 'The cheese is winning', 'You are too thin, she says to everybody']), // prettier-ignore
      counter(host, spot(royal, 1.6), 'Concha', 2, ['It is a shell. It is mostly sugar', 'Crumbs down to your shoes', 'The pink one tastes of pink']), // prettier-ignore
      counter(host, spot(donut + 1, 1.5), 'Doughnut', 2, ['Still warm', 'The hole was free', 'Doughnut number two is a decision'], 'food'), // prettier-ignore
      counter(host, spot(tita - 1, 1.6), 'Ube roll', 3, ['Purple all the way through', 'Your tongue has changed parties', 'Tita wants to know if you are married']), // prettier-ignore
    ],
    {
      step({ held, deltaS, elapsedS, x, z }) {
        if (held || Math.hypot(x - bx, z - bz) > 240) return;
        big.rotation.set(Math.PI / 2 - 0.12, YAW + elapsedS * 0.5, 0);
        sinceS += deltaS;
        swing.dx -= (swing.x * 7.5 + swing.dx * 0.9) * deltaS;
        swing.dz -= (swing.z * 7.5 + swing.dz * 0.9) * deltaS;
        swing.x += swing.dx * deltaS;
        swing.z += swing.dz * deltaS;
        bag.rotation.x = Math.max(-0.2, Math.min(0.8, swing.x));
        bag.rotation.z = swing.z;
      },
    },
  );
}

/** What is said after so many in a row. */
const ROUNDS: Readonly<Record<number, string>> = Object.freeze({
  1: 'The bag has had worse',
  5: 'Coach has looked up',
  10: 'Ten. Coach has put down his doughnut',
  20: 'Twenty. The bag wants to talk',
  40: 'Forty. Friday is free, says coach',
});

function* nameOver({ b, ground }: Site): Building<void> {
  const middle = spot(OVER.name, OVER.wide / 2);
  const y = ground(...spot(OVER.name, 2)) + 6.5;
  const [a, c] = [spot(OVER.name, 0.1), spot(OVER.name, OVER.wide)];
  for (const up of [-0.15, 1.15]) strut(b, [a[0], y + up, a[1]], [c[0], y + up, c[1]], 0.05, DARK, 3); // prettier-ignore
  // It is read from the street, up it and down it.
  for (const turn of [0, Math.PI])
    b.at(middle[0], y, middle[1], YAW + Math.PI / 2 + turn, () => {
      if (turn === 0) b.box(0, -0.18, 0, 9.4, 1.36, 0.08, DARK);
      sign(b, [0, 0, 0.06], 'EXCELSIOR', 1, TILE_GOLD);
      b.shining(() => {
        for (let i = 0; i < 20; i += 1)
          for (const up of [-0.12, 1.12]) ball(b, -4.55 + i * 0.479, up, 0.05, [0.05, 0.05, 0.05], WARM, 4, 3); // prettier-ignore
      });
    });
  yield;
}
