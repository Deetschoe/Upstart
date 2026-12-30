/** The squares people live round: South Park, Patricia's Green, Sydney Walton Square, Victoria Manalo Draves Park. */

import type { Point } from '../places/place-builder.js';
import { flowerBed } from '../park/plants.js';
import { paint, round, WHITE } from '../park/parts.js';
import { archedWall, ball, lathe, strut } from '../sights/shapes.js';
import type { Building } from '../sights/scene.js';
import {
  AT_REST, basin, BRONZE, bronze, cloth, CONCRETE, court, fence, GRANITE, GREEN_BRONZE, jet, LINE, picnic, pillar, playground, plinth, seatWall, slab, STEEL, TIN_RED, under, WOOD, type Site,
} from './kit.js'; // prettier-ignore
import { DRAVES, PATRICIA, SOUTH_PARK, SYDNEY, type Spot2 } from './squares-plan.js';

const PAVERS = [0xcdc8bb, 0xc2bdaf, 0xd6d1c5].map(paint);
const SOFT = paint(0xa7a08c);
const YELLOW = paint(0xe5b13a);
const BLUE = paint(0x2f6fa8);
const GREENS = [0x5f8f3f, 0xb8433c, 0xd9a93c].map(paint);
const NET = paint(0x3a3f42);

/** Point and heading at a share of the way along a line, the same length for the same share. */
function along(line: readonly Spot2[], every: number): readonly (readonly [Spot2, number])[] {
  const out: (readonly [Spot2, number])[] = [];
  let left = 0;
  for (let i = 0; i + 1 < line.length; i += 1) {
    const [[ax, az], [cx, cz]] = [line[i]!, line[i + 1]!];
    const long = Math.hypot(cx - ax, cz - az);
    for (; left < long; left += every)
      out.push([[ax + ((cx - ax) * left) / long, az + ((cz - az) * left) / long], Math.atan2(az - cz, cx - ax)]); // prettier-ignore
    left -= long;
  }
  return out;
}

/** The path of South Park: long slabs side by side, some longer than others, and wide where people meet. */
export function* southPark(site: Site): Building<void> {
  const { b, ground, roll } = site;
  const spine = along(SOUTH_PARK.path, 0.72);
  const heading = 0.785;
  for (const [i, [at]] of spine.entries()) {
    const near = Math.min(...SOUTH_PARK.tables.map(([x, z]) => Math.hypot(x - at[0], z - at[1])));
    const wide = 3.4 + 3.4 * Math.max(0, 1 - near / 11) + (roll() - 0.5) * 1.5;
    const off = (roll() - 0.5) * 0.8;
    // Every slab lies across the way, and all of them the same way round.
    const yaw = -heading + Math.PI / 2;
    for (const [from, to] of [
      [-wide / 2 + off, off],
      [off, wide / 2 + off],
    ] as const) {
      const p = (u: number, v: number): Point => {
        const x = at[0] + u * Math.cos(yaw) + v * Math.sin(yaw);
        const z = at[1] - u * Math.sin(yaw) + v * Math.cos(yaw);
        return [x, ground(x, z) + 0.09, z];
      };
      b.quad(p(from, 0.24), p(to, 0.24), p(to, -0.24), p(from, -0.24), PAVERS[(i * 7) % 3]!);
    }
    if (i % 24 === 0) yield;
  }
  // Two hoops as high as a house lean on each other, and between them hangs a net to climb in.
  {
    const [x, z] = SOUTH_PARK.play;
    const y = ground(x, z);
    const hoop = (lean: number, turn: number, r: number): readonly Point[] =>
      Array.from({ length: 25 }, (_, i): Point => {
        const a = (i / 24) * Math.PI * 2;
        const [u, v] = [Math.sin(a) * r * 1.25, r + Math.cos(a) * r];
        const [ox, oz] = [u, v * Math.sin(lean)];
        return [x + ox * Math.cos(turn) + oz * Math.sin(turn), y - 0.25 + v * Math.cos(lean), z - ox * Math.sin(turn) + oz * Math.cos(turn)]; // prettier-ignore
      });
    const [one, two] = [hoop(0.62, heading, 2.6), hoop(-0.62, heading, 2.6)];
    for (const ring of [one, two])
      ring.slice(1).forEach((to, i) => {
        strut(b, ring[i]!, to, 0.24, WHITE);
      });
    for (let i = 2; i < 23; i += 1) {
      const [p, q] = [one[i]!, two[i]!];
      strut(b, p, q, 0.045, NET, 3);
      if (i > 2)
        for (const t of [0.25, 0.5, 0.75]) {
          const [r, s] = [one[i - 1]!, two[i - 1]!];
          const m = (a: Point, c: Point): Point => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]; // prettier-ignore
          strut(b, m(r, s), m(p, q), 0.04, NET, 3);
        }
    }
    slab(site, [x, z], heading, 5, 3, 4);
    seatWall(site, [[2179.5, -276], [2183.4, -281.4], [2192.6, -287.8]], CONCRETE); // prettier-ignore
  }
  yield;
  for (const at of SOUTH_PARK.tables) picnic(site, at, heading, STEEL);
}

/** A climbing dome of triangles. */
function dome(site: Site, [x, z]: Spot2): void {
  const { b, ground } = site;
  const y = ground(x, z);
  cloth(site, [x, z], PATRICIA.turnRad, [-5, -5, 5, 5], SOFT, 0.06, 2);
  const row = (n: number): readonly Point[] => {
    const a = (n / 4) * (Math.PI / 2);
    const count = n === 4 ? 1 : 8;
    return Array.from({ length: count }, (_, i): Point => {
      const t = ((i + (n % 2) / 2) / 8) * Math.PI * 2;
      return [x + Math.sin(t) * Math.cos(a) * 2.6, y + Math.sin(a) * 2.1, z + Math.cos(t) * Math.cos(a) * 2.6]; // prettier-ignore
    });
  };
  const rows = [0, 1, 2, 3, 4].map(row);
  rows.forEach((points, n) => {
    const over = rows[n + 1];
    points.forEach((p, i) => {
      if (points.length > 1) strut(b, p, points[(i + 1) % 8]!, 0.07, n % 2 === 0 ? TIN_RED : BLUE);
      if (over === undefined) return;
      strut(b, p, over[i % over.length]!, 0.07, YELLOW, 3);
      if (over.length > 1) strut(b, p, over[(i + 7 + (n % 2)) % 8]!, 0.07, YELLOW, 3);
    });
  });
  pillar(site, [x, z], 2.5, 2.2);
}

export function* patriciasGreen(site: Site): Building<void> {
  const { b } = site;
  // Whatever stands here changes every year. This one is a tower of old doors with a lamp in it.
  const at = PATRICIA.art;
  const y = plinth(
    site,
    at,
    PATRICIA.turnRad,
    [
      [5, 0.35],
      [4.4, 0.12],
    ],
    CONCRETE,
  );
  const doors = [
    0xc4552f, 0x2f7f86, 0xe3b04b, 0x7a4a78, 0x4b7f4f, 0xd9d2bf, 0x355f9a, 0xb03a48,
  ].map(paint);
  b.at(at[0], y, at[1], PATRICIA.turnRad, () => {
    for (let floor = 0; floor < 4; floor += 1) {
      const r = 1.55 - floor * 0.22;
      round(6 - (floor > 1 ? 1 : 0), r, (dx, dz, turn, i) => {
        b.at(dx, floor * 2.05, dz, turn + 0.16, () => {
          b.box(0, 0, 0, 0.92, 2, 0.08, doors[(i * 3 + floor * 5) % doors.length]!);
          b.box(0, 1.15, 0.05, 0.56, 0.6, 0.03, LINE);
          b.box(0, 0.25, 0.05, 0.56, 0.6, 0.03, WOOD);
          ball(b, 0.36, 1, 0.09, [0.045, 0.045, 0.045], YELLOW, 5, 3);
        });
      });
    }
    b.shining(() => {
      ball(b, 0, 8.7, 0, [0.55, 0.62, 0.55], paint(0xf2d9a0), 9, 6);
    });
    for (const side of [-1, 1]) strut(b, [side * 0.7, 8.1, 0], [0, 9.4, 0], 0.08, STEEL, 3);
  });
  yield;
  dome(site, PATRICIA.dome);
  yield;
  for (const spot of PATRICIA.tables) picnic(site, spot, PATRICIA.turnRad);
}

export function* sydneyWalton(site: Site): Building<void> {
  const { b, ground } = site;
  // Once the front of a produce market, now an arch that leads from lawn to lawn.
  {
    const at = SYDNEY.arch;
    const yaw = Math.PI / 2 - 0.157;
    const [low, high] = under(ground, at[0], at[1], 5);
    b.at(at[0], low - 0.1, at[1], yaw, () => {
      const up = high - low + 0.1;
      const brick = paint(0xa4553d);
      for (const face of [0, Math.PI])
        b.at(0, 0, 0, face, () => {
          b.at(0, 0, 0.45, 0, () => {
            archedWall(b, { wall: 9, top: up + 5.6, wide: 4.2, spring: up + 2.5, rise: 2.1, deep: 0.45 }, brick, CONCRETE, { paint: CONCRETE, wide: 0.4, out: 0.08 }); // prettier-ignore
          });
        });
      b.box(0, up + 5.6, 0, 9.5, 0.35, 1.3, CONCRETE);
      for (const x of [-4.5, 4.5]) b.box(x, 0, 0, 0.35, up + 5.6, 1.1, CONCRETE);
      b.box(0, up + 5.95, 0, 3.4, 0.8, 0.9, brick);
      b.box(0, up + 6.75, 0, 3.8, 0.2, 1.2, CONCRETE);
    });
    for (const side of [-1, 1]) {
      const out = side * 3.3;
      slab(site, [at[0] + Math.cos(yaw) * out, at[1] - Math.sin(yaw) * out], yaw, 2.4, 1.1, 6);
    }
  }
  yield;
  // Two old walnut heads of bronze pour water for each other.
  {
    const [x, z] = SYDNEY.fountain;
    const y = under(ground, x, z, 3)[1];
    basin(b, x, y, z, 3.1, 0.4, CONCRETE, 14);
    for (const side of [-1, 1]) {
      lathe(b, x + side * 0.95, y + 0.1, z, [[0.5, 0], [0.62, 0.7], [0.5, 1.2], [0.3, 1.5]], GREEN_BRONZE, 7); // prettier-ignore
      ball(b, x + side * 0.95, y + 1.95, z, [0.5, 0.62, 0.55], GREEN_BRONZE, 7, 5);
      jet(b, [x + side * 0.95, y + 2.4, z + 0.3], [x + side * 1.1, y + 0.3, z + 1.9], 0.4);
    }
    pillar(site, SYDNEY.fountain, 3, 2);
  }
  {
    const y = plinth(site, SYDNEY.obelisk, 0.157, [[1.7, 0.35]], CONCRETE);
    const [x, z] = SYDNEY.obelisk;
    b.tin(x, y, z, 0.62, 0.38, 4.6, GRANITE, { sides: 4, top: null });
    b.tin(x, y + 4.6, z, 0.38, 0, 0.6, GRANITE, { sides: 4 });
    const foot = plinth(site, SYDNEY.portrait, 0.4, [[1, 1.1]], CONCRETE);
    const [px, pz] = SYDNEY.portrait;
    bronze(b, [px, foot, pz], 0.4, 1.7, AT_REST, BRONZE);
  }
  yield;
  // A family of penguins holds together against the wind.
  {
    const y = plinth(site, SYDNEY.penguins, 0.4, [[2.4, 0.35]], CONCRETE);
    const [x, z] = SYDNEY.penguins;
    round(5, 0.68, (dx, dz, turn, i) => {
      const m = 0.9 + (i % 3) * 0.2;
      b.at(x + dx, y, z + dz, turn, () => {
        lathe(b, 0, 0, 0, [[0.2 * m, 0], [0.27 * m, 0.35 * m], [0.22 * m, 0.75 * m], [0.1 * m, 0.95 * m]], BRONZE, 7); // prettier-ignore
        ball(b, 0, 0.42 * m, 0.09 * m, [0.18 * m, 0.33 * m, 0.19 * m], GRANITE, 7, 5);
        for (const side of [-1, 1]) strut(b, [side * 0.2 * m, 0.72 * m, 0], [side * 0.32 * m, 0.34 * m, -0.04], 0.08, BRONZE, 3); // prettier-ignore
        ball(b, 0, 1.02 * m, 0.04, [0.12 * m, 0.13 * m, 0.15 * m], BRONZE, 6, 4);
        strut(b, [0, 1.02 * m, 0.12], [0, 0.94 * m, 0.32 * m], 0.05, BRONZE, 3);
      });
    });
  }
}

export function* dravesPark(site: Site): Building<void> {
  const { b, ground, roll } = site;
  // The court.
  {
    const at = DRAVES.court;
    const yaw = 0.785;
    const lines = [
      [-11.6, -6.6, 11.6, -6.5],
      [-11.6, 6.5, 11.6, 6.6],
      [-11.6, -6.6, -11.5, 6.6],
      [11.5, -6.6, 11.6, 6.6],
      [-0.05, -6.6, 0.05, 6.6],
      [-7, -1.9, -6.9, 1.9],
      [6.9, -1.9, 7, 1.9],
      [-11.6, -2, -7, -1.9],
      [-11.6, 1.9, -7, 2],
      [7, -2, 11.6, -1.9],
      [7, 1.9, 11.6, 2],
    ] as const;
    court(
      site,
      at,
      yaw,
      [
        [[-13, -7.7, 13, 7.7], paint(0x3f8a63)],
        [[-11.6, -6.6, 11.6, 6.6], BLUE],
        ...lines.map((line) => [line, LINE] as const),
      ],
      0.1,
      2,
    );
    for (const side of [-1, 1]) {
      const [x, z]: Spot2 = [
        at[0] + Math.cos(yaw) * 12.4 * side,
        at[1] - Math.sin(yaw) * 12.4 * side,
      ];
      b.at(x, ground(x, z), z, yaw + (side * Math.PI) / -2, () => {
        b.tin(0, -0.1, 0, 0.1, 0.09, 3.3, STEEL, { sides: 6 });
        strut(b, [0, 3.1, 0], [0, 3.35, 1.1], 0.1, STEEL, 3);
        b.box(0, 2.9, 1.15, 1.8, 1.05, 0.06, LINE);
        b.box(0, 3.1, 1.19, 0.6, 0.45, 0.02, TIN_RED);
        round(8, 0.24, (dx, dz, turn) => {
          const n = turn + Math.PI / 4;
          strut(b, [dx, 3.05, 1.44 + dz], [Math.sin(n) * 0.24, 3.05, 1.44 + Math.cos(n) * 0.24], 0.035, TIN_RED, 3); // prettier-ignore
          strut(b, [dx, 3.05, 1.44 + dz], [dx * 0.6, 2.62, 1.44 + dz * 0.6], 0.02, LINE, 3);
        });
      });
      pillar(site, [x, z], 0.15, 3);
    }
  }
  yield;
  playground(site, DRAVES.playground, -0.785, 16, [BLUE, YELLOW]);
  yield;
  // Beds of planks, in which the neighbours grow what they eat.
  for (let i = 0; i < 4; i += 1)
    for (let k = 0; k < 3; k += 1) {
      const [u, v] = [(i - 1.5) * 3.6, (k - 1) * 2.8];
      const x = DRAVES.garden[0] + (u + v) * 0.707;
      const z = DRAVES.garden[1] + (v - u) * 0.707;
      const y = ground(x, z);
      b.at(x, y - 0.1, z, 0.785, () => {
        b.box(0, 0, 0, 2.6, 0.6, 1.3, WOOD);
      });
      flowerBed(b, () => y + 0.5, (px, pz) => (Math.hypot(px - x, pz - z) < 0.9 ? GREENS[(i + k) % 3]! : null), [x - 0.9, z - 0.9, x + 0.9, z + 0.9], 0.34, roll); // prettier-ignore
      slab(site, [x, z], 0.785, 2.6, 1.3, 0.6);
    }
  yield;
  for (const at of DRAVES.tables) picnic(site, at, 0.785, STEEL);
  // The net behind the batter.
  const [hx, hz] = DRAVES.home;
  fence(site, [[hx - 9, hz - 6], [hx - 2, hz + 2], [hx + 2, hz + 2], [hx + 9, hz - 6]], 4, STEEL, 2); // prettier-ignore
}
