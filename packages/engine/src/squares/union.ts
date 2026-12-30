/** Union Square: the column with Victory on it, the palms, the hearts and the cafés' canopies. */

import type { Paint, Point } from '../places/place-builder.js';
import { palm } from '../park/plants.js';
import { LAMP, paint, round } from '../park/parts.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import type { Building } from '../sights/scene.js';
import {
  basin, BRONZE, bronze, cafeTable, GLASS, GRANITE, LINE, pillar, plinth, slab, STEEL, TIN_RED, under, type Site,
} from './kit.js'; // prettier-ignore
import { NORTH_RAD, UNION, type Spot2 } from './squares-plan.js';

const SHADE = paint(0xe9e4d6);
const DARK = paint(0x23282b);
const ART = [0x2f7fb5, 0x55a9c9, 0xe0b04a, 0xd06a4c].map(paint);

/** Eighty-five feet of granite, and nine of bronze on top of it. */
export function deweyMonument(site: Site): void {
  const { b } = site;
  const at = UNION.column;
  const y = plinth(site, at, NORTH_RAD, [[7.2, 0.35], [6, 0.35], [4.9, 0.35], [3.6, 0.5], [2.9, 3.1], [3.4, 0.3], [2.5, 0.35]], GRANITE); // prettier-ignore
  const [x, z] = at;
  lathe(b, x, y, z, [[1.22, 0], [1.22, 0.25], [1.02, 0.45], [0.96, 0.7], [0.94, 7], [0.86, 14], [0.78, 19.2]], GRANITE, 14); // prettier-ignore
  // The leaves of the capital are three rings that lean out.
  for (const [up, r] of [
    [19.2, 0.82],
    [19.75, 0.95],
    [20.3, 1.1],
  ] as const)
    // prettier-ignore
    round(8, r, (dx, dz, turn) => {
      b.at(x + dx, y + up, z + dz, turn, () => {
        b.quad([-0.3, 0, 0], [0.3, 0, 0], [0.2, 0.62, 0.2], [-0.2, 0.62, 0.2], GRANITE);
      });
    });
  lathe(
    b,
    x,
    y + 19.2,
    z,
    [
      [0.78, 0],
      [0.86, 1.5],
      [1.1, 1.75],
    ],
    GRANITE,
    10,
  );
  b.at(x, y + 20.95, z, NORTH_RAD, () => {
    b.box(0, 0, 0, 2.5, 0.3, 2.5, GRANITE);
    b.box(0, 0.3, 0, 1.5, 0.9, 1.5, GRANITE);
  });
  const top = y + 22.15;
  ball(b, x, top + 0.28, z, [0.34, 0.34, 0.34], BRONZE, 8, 5);
  // She looks down Geary Street, with the trident up in one hand and the wreath in the other.
  const yaw = NORTH_RAD;
  bronze(b, [x, top + 0.5, z], yaw, 3, { left: [0.24, 1.02, 0.05], right: [-0.3, 0.86, 0.24], robed: true }); // prettier-ignore
  b.at(x, top + 0.5, z, yaw, () => {
    strut(b, [0.72, 1.6, 0.15], [0.72, 4.6, 0.15], 0.07, BRONZE);
    strut(b, [0.42, 4.6, 0.15], [1.02, 4.6, 0.15], 0.07, BRONZE);
    for (const side of [-0.3, 0, 0.3])
      strut(b, [0.72 + side, 4.6, 0.15], [0.72 + side, 5.2, 0.15], 0.06, BRONZE);
    round(8, 0.32, (dx, dy, turn) => {
      const next = turn + Math.PI / 4;
      const to: Point = [-0.9 + Math.sin(next) * 0.32, 2.75 + Math.cos(next) * 0.32, 0.72];
      strut(b, [-0.9 + dx, 2.75 + dy, 0.72], to, 0.12, BRONZE, 3);
    });
    // Her gown flies out behind her.
    b.quad([0.3, 0.3, -0.35], [-0.3, 0.3, -0.35], [-0.2, 1.7, -0.2], [0.2, 1.7, -0.2], BRONZE);
    b.quad([-0.5, 0.1, -0.9], [-0.3, 0.3, -0.35], [0.3, 0.3, -0.35], [0.3, 0.2, -1], BRONZE);
    b.quad([0.3, 0.2, -1], [0.3, 0.3, -0.35], [-0.3, 0.3, -0.35], [-0.5, 0.1, -0.9], BRONZE);
  });
}

/** The painted hearts that stand all over town, one on every corner of the square. */
const HEARTS: readonly (readonly [ground: number, spots: number])[] = [
  [0xd23a4a, 0xf3d36b],
  [0x2f7fb5, 0xf2efe6],
  [0xe58ab0, 0x7d4fa0],
  [0xf0b63d, 0x2d8a6b],
];
/** The edge of a heart, from its point up one side and down the other. */
const heartEdge = (t: number): readonly [number, number] => {
  const a = t * Math.PI * 2;
  const x = Math.sin(a) ** 3;
  const y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
  return [x * 0.85, y * 0.8 + 0.85];
};

function heart(
  site: Site,
  at: Spot2,
  yaw: number,
  [ground, spots]: readonly [number, number],
): void {
  const y = plinth(site, at, yaw, [[1.5, 0.4]], GRANITE);
  const { b } = site;
  const [main, other] = [paint(ground), paint(spots)];
  const sides = 18;
  b.at(at[0], y, at[1], yaw, () => {
    for (let i = 0; i < sides; i += 1) {
      const [[x0, y0], [x1, y1]] = [heartEdge(i / sides), heartEdge((i + 1) / sides)];
      const wears: Paint = i % 3 === 0 ? other : main;
      for (const side of [1, -1]) {
        const middle: Point = [0, 0.95, side * 0.42];
        const [p, q]: [Point, Point] = [
          [x0 * 0.72, 0.95 + (y0 - 0.95) * 0.72, side * 0.34],
          [x1 * 0.72, 0.95 + (y1 - 0.95) * 0.72, side * 0.34],
        ];
        const [r, s]: [Point, Point] = [[x0, y0, 0], [x1, y1, 0]]; // prettier-ignore
        if (side > 0) {
          b.triangle(middle, q, p, wears);
          b.quad(p, q, s, r, main);
        } else {
          b.triangle(middle, p, q, wears);
          b.quad(q, p, r, s, main);
        }
      }
    }
  });
}

/** A thin roof on slim posts, wider than the pavilion it covers. */
function canopy(site: Site, [x, z, w, d]: readonly [number, number, number, number]): void {
  const { b, ground } = site;
  const [low, high] = under(ground, x, z, Math.max(w, d) * 0.6);
  const up = high + 4.6;
  b.at(x, up, z, NORTH_RAD, () => {
    b.box(0, 0, 0, w, 0.22, d, SHADE);
    b.box(0, 0.22, 0, w - 0.5, 0.12, d - 0.5, STEEL);
  });
  b.at(x, low, z, NORTH_RAD, () => {
    for (const px of [-w / 2 + 0.5, w / 2 - 0.5])
      for (const pz of [-d / 2 + 0.6, 0, d / 2 - 0.6])
        b.box(px, 0, pz, 0.16, up - low, 0.16, STEEL);
  });
}

/** Down to the trains: a sloping roof of coloured glass over a stair. */
function station(site: Site): void {
  const { b, ground } = site;
  const at = UNION.station;
  const y = ground(...at);
  const [w, d] = [15, 8];
  b.at(at[0], y - 0.3, at[1], NORTH_RAD, () => {
    // The well, whose far end is dark.
    for (const side of [-1, 1]) b.box(0, 0, (side * d) / 2, w, 1.45, 0.3, GRANITE);
    b.box(-w / 2, 0, 0, 0.3, 1.45, d, GRANITE);
    b.box(-1, 0.32, 0, w - 2.2, 0.03, d - 0.4, DARK);
    for (let i = 0; i < 6; i += 1) b.box(w / 2 - 0.4 - i * 0.55, 0.3, 0, 0.5, 0.12 - i * 0.012, d - 0.6, STEEL); // prettier-ignore
    for (const z of [-d / 2, d / 2])
      for (const x of [-w / 2, -w / 4, 0, w / 4, w / 2])
        b.box(x, 1.4, z, 0.14, 2 + ((x + w / 2) / w) * 1.6, 0.14, STEEL);
    const pane = w / 10;
    b.shining(() => {
      for (let i = 0; i < 10; i += 1) {
        const [x0, x1] = [-w / 2 + i * pane, -w / 2 + (i + 1) * pane];
        const [y0, y1] = [x0, x1].map((x) => 3.45 + ((x + w / 2) / w) * 1.6) as [number, number];
        const wears = ART[(i * 3) % ART.length] ?? GLASS;
        const e = d / 2 + 0.4;
        b.quad([x0, y0, e], [x1, y1, e], [x1, y1, -e], [x0, y0, -e], wears);
        b.quad([x0, y0 - 0.1, -e], [x1, y1 - 0.1, -e], [x1, y1 - 0.1, e], [x0, y0 - 0.1, e], wears);
      }
    });
  });
  slab(site, at, NORTH_RAD, w, d, 3);
}

/** A light of the stage: a mast with a lit cone in a cage. */
function mast(site: Site, at: Spot2): void {
  const { b, ground } = site;
  const [x, z] = at;
  const y = ground(x, z);
  b.tin(x, y - 0.2, z, 0.75, 0.6, 1.1, GRANITE, { sides: 8 });
  b.tin(x, y + 0.9, z, 0.16, 0.12, 6, STEEL, { sides: 6, top: null });
  round(4, 0.62, (dx, dz) => {
    strut(b, [x + dx * 0.3, y + 5.2, z + dz * 0.3], [x + dx, y + 6.8, z + dz], 0.08, STEEL, 3);
    strut(b, [x + dx, y + 6.8, z + dz], [x, y + 10, z], 0.08, STEEL, 3);
  });
  b.shining(() => {
    lathe(
      b,
      x,
      y + 6.4,
      z,
      [
        [0.12, 0],
        [0.42, 0.5],
        [0.3, 1.8],
        [0.05, 2.7],
      ],
      LAMP,
      8,
    );
  });
  pillar(site, at, 0.75, 7);
}

export function* unionSquare(site: Site): Building<void> {
  const { b, ground, roll } = site;
  deweyMonument(site);
  yield;
  UNION.hearts.forEach((at, i) => {
    heart(site, at, Math.atan2(at[0] - UNION.x, at[1] - UNION.z), HEARTS[i % HEARTS.length]!);
  });
  UNION.canopies.forEach((it) => {
    canopy(site, it);
  });
  station(site);
  yield;
  for (const at of UNION.masts) mast(site, at);
  UNION.tables.forEach((at, i) => {
    cafeTable(site, at, i * 1.3, i % 3 === 2 ? LINE : TIN_RED);
  });
  yield;
  for (const at of UNION.palms) {
    const [x, z] = at;
    const y = ground(x, z);
    basin(b, x, y, z, 1.25, 0.5, GRANITE, 8);
    b.tin(x, y, z, 0.9, 0.75, 0.6, paint(0x5a4433), { sides: 8 });
    palm(b, x, y + 0.4, z, 8.5 + roll() * 3, 13, 3.1, roll, paint(0x56773a));
    pillar(site, at, 1.2, 3);
    yield;
  }
}
