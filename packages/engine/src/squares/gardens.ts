/** Yerba Buena Gardens: the falls, the carousel, three dancers and somebody late for the office. */

import type { Paint, Point } from '../places/place-builder.js';
import { LAMP, paint, round } from '../park/parts.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import type { Building } from '../sights/scene.js';
import {
  bronze, CONCRETE, DARK_GRANITE, disc, FOAM, GRANITE, LINE, pillar, plinth, slab, STEEL, TIN_RED, under, WOOD, type Site,
} from './kit.js'; // prettier-ignore
import { chessTable } from './northbeach.js';
import { YERBA, type Spot2 } from './squares-plan.js';

const SLATE = paint(0x6e7276);
const SHEET = paint(0xcfe4e6);
const GOLD = paint(0xe0ae45);
const BLUE = paint(0x2560a8);
const RED = paint(0xc92f2a);
const YELLOW = paint(0xf0bd2f);

/** Water that comes down before a wall of stone, with a walk between the two. */
function falls(site: Site): void {
  const { b, ground, roll } = site;
  const [x, z] = YERBA.falls;
  const [low, high] = under(ground, x, z, 11);
  const [w, up] = [26, 6.2];
  const yaw = Math.PI * 1.25;
  b.at(x, low - 0.3, z, yaw, () => {
    const floor = high - low + 0.3;
    // The wall behind, in courses, and the slab the water runs over.
    for (let i = 0; i < 6; i += 1)
      b.box(0, i * ((floor + up) / 6), -2.6 - (i % 2) * 0.06, w, (floor + up) / 6 - 0.05, 0.8, i % 2 === 0 ? SLATE : DARK_GRANITE); // prettier-ignore
    b.box(0, floor + up - 0.6, -1.1, w, 0.6, 3.6, GRANITE);
    for (const px of [-w / 2 + 0.6, -w / 6, w / 6, w / 2 - 0.6]) b.box(px, 0, -0.1, 1.2, floor + up - 0.6, 1, GRANITE); // prettier-ignore
    const top = floor + up - 0.02;
    b.quad([-w / 2, top, 0.72], [w / 2, top, 0.72], [w / 2, top, -2.2], [-w / 2, top, -2.2], SHEET);
    const bays = [[-w / 2 + 1.3, -w / 6 - 0.7], [-w / 6 + 0.7, w / 6 - 0.7], [w / 6 + 0.7, w / 2 - 1.3]] as const; // prettier-ignore
    for (const [from, to] of bays) {
      const strips = Math.round((to - from) / 0.55);
      for (let i = 0; i < strips; i += 1) {
        const [a, c] = [from + ((to - from) * i) / strips, from + ((to - from) * (i + 1)) / strips];
        const out = 0.85 + roll() * 0.35;
        const wears = roll() < 0.3 ? FOAM : SHEET;
        const foot = 0.3 + roll() * 0.3;
        const [p, q]: [Point, Point] = [[a, foot, out + 0.35], [c, foot, out + 0.35]]; // prettier-ignore
        const [r, s]: [Point, Point] = [[c, top, 0.75], [a, top, 0.75]]; // prettier-ignore
        b.quad(p, q, r, s, wears);
        b.quad(q, p, s, r, wears);
      }
      for (let i = 0; i < 9; i += 1)
        ball(b, from + ((to - from) * i) / 8, floor - 0.15, 1.5 + roll() * 0.5, [0.55, 0.28, 0.4], FOAM, 5, 3); // prettier-ignore
    }
    // At night the wall is lit from the walk.
    b.shining(() => {
      for (const px of [-w / 3, 0, w / 3]) b.box(px, floor, -2.05, 1.6, 0.08, 0.12, LAMP);
    });
  });
  const back: Spot2 = [x + Math.sin(yaw) * -2.6, z + Math.cos(yaw) * -2.6];
  slab(site, back, yaw, w, 0.9, 6);
}

/** A person as somebody would draw them on a wall of the underground, cut out of thick steel. */
function dancer(site: Site, at: Spot2, yaw: number, wears: Paint, bend: number): void {
  const { b, ground } = site;
  b.at(at[0], ground(...at), at[1], yaw, () => {
    const limb = (...points: readonly (readonly [number, number])[]): void => {
      for (let i = 0; i + 1 < points.length; i += 1) {
        const [[ax, ay], [cx, cy]] = [points[i]!, points[i + 1]!];
        const long = Math.hypot(cx - ax, cy - ay);
        const [nx, ny] = [(-(cy - ay) / long) * 0.27, ((cx - ax) / long) * 0.27];
        const f = (sx: number, sy: number, side: number, out: number): Point => [sx + nx * side, sy + ny * side, out]; // prettier-ignore
        const [t0, t1] = [0.16, -0.16];
        b.quad(f(ax, ay, 1, t0), f(ax, ay, -1, t0), f(cx, cy, -1, t0), f(cx, cy, 1, t0), wears);
        b.quad(f(ax, ay, -1, t1), f(ax, ay, 1, t1), f(cx, cy, 1, t1), f(cx, cy, -1, t1), wears);
        b.quad(f(ax, ay, -1, t0), f(ax, ay, -1, t1), f(cx, cy, -1, t1), f(cx, cy, -1, t0), wears);
        b.quad(f(ax, ay, 1, t1), f(ax, ay, 1, t0), f(cx, cy, 1, t0), f(cx, cy, 1, t1), wears);
        round(8, 0.27, (dx, dy, turn) => {
          const n = turn + Math.PI / 4;
          const [ex, ey] = [Math.sin(n) * 0.27, Math.cos(n) * 0.27];
          b.triangle([cx, cy, t0], [cx + ex, cy + ey, t0], [cx + dx, cy + dy, t0], wears);
          b.triangle([cx, cy, t1], [cx + dx, cy + dy, t1], [cx + ex, cy + ey, t1], wears);
          b.quad([cx + dx, cy + dy, t0], [cx + ex, cy + ey, t0], [cx + ex, cy + ey, t1], [cx + dx, cy + dy, t1], wears); // prettier-ignore
        });
      }
    };
    limb([-0.9, 0.1], [-0.75, 0.9], [-0.25, 1.5], [bend * 0.3, 2.2], [0, 3]);
    limb([1.1, 0.25], [0.6, 0.95], [0.1, 1.5]);
    limb([-1.25, 3.7], [-0.95, 2.9], [0, 2.9], [0.95, 2.75], [1.2, 3.5]);
    limb([0, 3], [bend * 0.25, 3.5]);
    ball(b, bend * 0.3, 3.95, 0, [0.44, 0.46, 0.17], wears, 12, 6);
  });
  pillar(site, at, 0.8, 3);
}

/** Forty horses under a tent, in a pavilion of glass. */
function carousel(site: Site): void {
  const { b, ground } = site;
  const [x, z] = YERBA.carousel;
  const [low, high] = under(ground, x, z, 8.5);
  const floor = high - low + 0.35;
  b.at(x, low, z, 0, () => {
    lathe(b, 0, -0.3, 0, [[9, 0], [9, floor + 0.3]], CONCRETE, 20);
    disc(b, 0, floor, 0, 9, DARK_GRANITE, 20);
    b.tin(0, floor, 0, 7.1, 7.1, 0.3, WOOD, { sides: 20 });
    b.tin(0, floor + 0.3, 0, 1.5, 1.5, 3.3, LINE, { sides: 10, top: null });
    round(10, 1.52, (dx, dz, turn, i) => {
      b.at(dx * 0.96, floor + 0.9, dz * 0.96, turn, () => {
        b.box(0, 0, 0.02, 0.7, 1.7, 0.06, i % 2 === 0 ? SHEET : GOLD);
      });
    });
    // The tent, in wedges of two colours, and a rim of lights.
    round(20, 7.3, (dx, dz, turn, i) => {
      const n = turn + Math.PI / 10;
      const [ex, ez] = [Math.sin(n) * 7.3, Math.cos(n) * 7.3];
      const wears = i % 2 === 0 ? TIN_RED : LINE;
      b.triangle([0, floor + 5.6, 0], [dx, floor + 3.9, dz], [ex, floor + 3.9, ez], wears);
      b.triangle([0, floor + 5.5, 0], [ex, floor + 3.9, ez], [dx, floor + 3.9, dz], GOLD);
      b.quad([dx, floor + 3.35, dz], [ex, floor + 3.35, ez], [ex, floor + 3.95, ez], [dx, floor + 3.95, dz], i % 2 === 0 ? GOLD : BLUE); // prettier-ignore
      b.quad([ex, floor + 3.35, ez], [dx, floor + 3.35, dz], [dx, floor + 3.95, dz], [ex, floor + 3.95, ez], LINE); // prettier-ignore
      b.shining(() => {
        ball(b, dx, floor + 3.35, dz, [0.11, 0.11, 0.11], LAMP, 5, 3);
      });
    });
    for (const [ring, count] of [[6, 12], [4.1, 9]] as const)
      round(count, ring, (dx, dz, turn, i) => {
        b.at(dx, floor + 0.3 + (i % 3) * 0.28, dz, turn + Math.PI / 2, () => {
          horse(site, [LINE, WOOD, DARK_GRANITE, GOLD][(i * 3 + count) % 4]!, i % 2 === 0 ? RED : BLUE); // prettier-ignore
        });
      });
    // A pavilion of thin steel round it, whose glass is left out so that it can be seen.
    round(10, 8.7, (dx, dz) => {
      b.box(dx, floor, dz, 0.16, 4.4, 0.16, STEEL);
    });
    lathe(b, 0, floor + 4.4, 0, [[8.9, 0], [8.9, 0.3], [7.4, 0.36]], STEEL, 20);
    lathe(b, 0, floor + 4.4, 0, [[7.4, 0.36], [7.4, 0], [8.9, 0]], STEEL, 20, true);
    lathe(b, 0, floor + 5.4, 0, [[0.5, 0], [0.6, 0.5], [0, 1.6]], GOLD, 8);
  }); // prettier-ignore
  pillar(site, YERBA.carousel, 8.6, 5);
}

function horse({ b }: Site, coat: Paint, saddle: Paint): void {
  b.tin(0, -0.3, 0, 0.04, 0.04, 3.4, GOLD, { sides: 5, top: null });
  ball(b, 0, 0.95, 0, [0.22, 0.27, 0.56], coat, 7, 5);
  b.box(0, 1.14, 0, 0.46, 0.09, 0.42, saddle);
  strut(b, [0, 1, 0.42], [0, 1.52, 0.7], 0.24, coat);
  strut(b, [0, 1.55, 0.66], [0, 1.36, 1], 0.18, coat);
  strut(b, [0, 1.62, 0.56], [0, 1.1, 0.36], 0.09, saddle, 3);
  strut(b, [0, 1.1, -0.5], [0, 0.6, -0.78], 0.11, saddle, 3);
  for (const side of [-0.12, 0.12]) {
    strut(b, [side, 0.85, 0.36], [side, 0.5, 0.68], 0.1, coat, 3);
    strut(b, [side, 0.5, 0.68], [side, 0.28, 0.48], 0.08, coat, 3);
    strut(b, [side, 0.85, -0.38], [side, 0.42, -0.55], 0.11, coat, 3);
    strut(b, [side, 0.42, -0.55], [side, 0.18, -0.78], 0.08, coat, 3);
  }
}

export function* yerbaBuena(site: Site): Building<void> {
  const { b } = site;
  falls(site);
  yield;
  const [hx, hz] = YERBA.haring;
  dancer(site, [hx - 1.6, hz + 1.2], 0.6, RED, 1);
  dancer(site, [hx + 1.5, hz + 0.8], -0.4, YELLOW, -1);
  dancer(site, [hx + 0.1, hz - 1.6], 0.1, BLUE, 1);
  yield;
  carousel(site);
  yield;
  for (const at of YERBA.chess) chessTable(site, at, 0.785, WOOD);
  // A man of bronze who hurries by with a case, his tie over his shoulder.
  const at = YERBA.briefcase;
  const y = plinth(site, at, 0.785, [[1.3, 0.12]], GRANITE);
  bronze(b, [at[0], y, at[1]], 2.3, 1.95, { left: [0.2, 0.42, 0.14], right: [-0.2, 0.62, 0.2], robed: false }); // prettier-ignore
  b.at(at[0], y, at[1], 2.3, () => {
    b.box(0.4, 0.42, 0.28, 0.12, 0.36, 0.5, WOOD);
    strut(b, [0.02, 1.5, 0.22], [0.16, 1.62, -0.35], 0.09, TIN_RED, 3);
  });
}
