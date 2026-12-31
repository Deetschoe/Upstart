/** What is hung out, parked and put on at Haight and Ashbury. */

import { paint } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { write } from '../missionbay/letters.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe, strut } from '../sights/shapes.js';

const IRON = paint(0x2f3136);
const BRASS = paint(0xd2a240);
const PURPLE = paint(0x6d2f8e);
const PLUM = paint(0x47205f);
const GOLD = paint(0xf0bd3e);
const PINK = paint(0xf05a9c);
const DARK = paint(0x2a1f33);
const GLASS: Paint = Object.freeze({ hex: 0x8d6cb0, glow: 0.45 });
const BULB: Paint = Object.freeze({ hex: 0xffe9a8, glow: 1.2 });
const SKIN = paint(0xeab393);
const NET = paint(0x3a2030);
const SHOE = paint(0xe0232f);
const WHITE = paint(0xf5f1e6);
const RUBBER = paint(0x27262b);
const CHROME = paint(0xd8dde0);
const PANE = paint(0x9fc3cc);
const SWIRL = [0xf23d5e, 0xf99a2c, 0xf8df4b, 0x3cb878, 0x2f8fd0, 0x7a4fc0].map(paint);

/** A round face with four strokes for the quarters, in a case on two arms. */
export function clockFace(b: PlaceBuilder, face: Paint): void {
  const circle = (r: number, out: number, wears: Paint, n = 20): void => {
    for (let i = 0; i < n; i += 1) {
      const [a, c] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      b.triangle([0, 0, out], [Math.cos(a) * r, Math.sin(a) * r, out], [Math.cos(c) * r, Math.sin(c) * r, out], wears); // prettier-ignore
    }
  };
  for (let i = 0; i < 20; i += 1) {
    const [a, c] = [(i / 20) * Math.PI * 2, ((i + 1) / 20) * Math.PI * 2];
    const at = (turn: number, r: number, z: number): Point => [Math.cos(turn) * r, Math.sin(turn) * r, z]; // prettier-ignore
    b.quad(at(a, 0.78, -0.16), at(c, 0.78, -0.16), at(c, 0.78, 0.18), at(a, 0.78, 0.18), IRON);
    b.quad(at(a, 0.78, 0.18), at(c, 0.78, 0.18), at(c, 0.68, 0.2), at(a, 0.68, 0.2), BRASS);
    b.triangle([0, 0, -0.16], at(c, 0.78, -0.16), at(a, 0.78, -0.16), IRON);
  }
  b.shining(() => {
    circle(0.69, 0.17, face);
  });
  for (let i = 0; i < 12; i += 1) {
    const turn = (i / 12) * Math.PI * 2;
    const isQuarter = i % 3 === 0;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    strut(b, [sin * 0.63, cos * 0.63, 0.18], [sin * (isQuarter ? 0.5 : 0.56), cos * (isQuarter ? 0.5 : 0.56), 0.18], isQuarter ? 0.055 : 0.03, IRON); // prettier-ignore
  }
  ball(b, 0, 0, 0.2, [0.05, 0.05, 0.03], BRASS, 7, 3);
  for (const y of [-0.45, 0.45]) strut(b, [0, y, -0.1], [0, y * 1.4, -2.6], 0.08, IRON);
  lathe(b, 0, 0.78, 0, [[0.16, 0], [0.12, 0.09], [0.03, 0.2], [0.05, 0.27], [0, 0.34]], BRASS, 7); // prettier-ignore
}

/** A shirt that has been in every pot, on a hanger at the point given. */
function tieDye(b: PlaceBuilder, x: number, y: number, z: number, first: number): void {
  const ring = (i: number): Paint => SWIRL[(first + i) % SWIRL.length]!;
  for (const face of [1, -1])
    b.at(x, y, z, face > 0 ? Math.PI / 2 : -Math.PI / 2, () => {
      const out = 0.03;
      for (let i = 0; i < 4; i += 1) {
        const [r1, r0] = [0.25 - i * 0.06, 0.25 - (i + 1) * 0.06];
        for (const side of [-1, 1])
          for (const up of [-1, 1]) {
            const p = (r: number, k: number): Point => [side * r * (k === 0 ? 0 : 1), -0.36 + up * r * (k === 2 ? 0 : 1.3), out]; // prettier-ignore
            const [a, c, d, e] = [p(r0, 0), p(r1, 0), p(r1, 1), p(r0, 1)];
            const [f, g] = [p(r1, 2), p(r0, 2)];
            if (side * up > 0) {
              b.quad(d, c, a, e, ring(i));
              b.quad(f, d, e, g, ring(i));
            } else {
              b.quad(c, d, e, a, ring(i));
              b.quad(d, f, g, e, ring(i));
            }
          }
      }
      for (const side of [-1, 1]) b.box(side * 0.29, -0.2, 0, 0.14, 0.17, 0.05, ring(4));
    });
}

function rail(b: PlaceBuilder, roll: () => number): void {
  for (const x of [-0.85, 0.85]) {
    strut(b, [x, 0.05, 0], [x, 1.5, 0], 0.045, CHROME);
    strut(b, [x, 0.06, -0.3], [x, 0.06, 0.3], 0.05, CHROME);
  }
  strut(b, [-0.85, 1.5, 0], [0.85, 1.5, 0], 0.045, CHROME);
  for (let i = 0; i < 9; i += 1) tieDye(b, -0.72 + i * 0.18, 1.45, 0, Math.floor(roll() * 6));
}

function* shop(b: PlaceBuilder, [x, y, z]: Point, yaw: number, roll: () => number): Building<void> {
  const inside = (draw: () => void): void => {
    b.at(x, y, z, yaw, draw);
  };
  inside(() => {
    b.box(0, -1, -0.09, 12.4, 4.05, 0.62, PURPLE);
    b.box(0, 3.05, 0, 12.7, 0.75, 0.8, PLUM);
    b.box(0, 3.78, 0.24, 12.8, 0.09, 0.5, GOLD);
    b.box(0, 3, 0.24, 12.8, 0.07, 0.5, GOLD);
    b.at(0, 3.2, 0.41, 0, () => {
      write(b, 'PIEDMONT BOUTIQUE', 0.44, GOLD, 0.075);
    });
    for (const side of [-1, 1]) {
      b.box(side * 3.5, 0.5, 0.24, 4, 2.2, 0.06, GOLD);
      b.shining(() => {
        b.panel(side * 3.5, 0.6, 0.28, 3.8, 2, GLASS);
      });
      b.box(side * 1.05, 0, 0.23, 0.16, 2.9, 0.1, GOLD);
    }
    b.box(0, 0, 0.23, 1.5, 2.45, 0.08, PINK);
    b.shining(() => {
      b.panel(0, 0.9, 0.28, 0.9, 1.3, GLASS);
    });
    for (let i = 0; i < 22; i += 1)
      b.shining(() => {
        ball(b, -6.1 + i * 0.58, 2.94, 0.46, [0.06, 0.06, 0.06], BULB, 5, 3);
      });
  });
  yield;
  // Four who never get tired of it, in wigs, feathers and very little else.
  inside(() => {
    [-4.6, -2.5, 2.5, 4.6].forEach((at, i) => {
      const [wears, boa, wig] = [SWIRL[i]!, SWIRL[(i + 3) % 6]!, SWIRL[(i + 4) % 6]!];
      b.at(at, 0.62, 0.36, i % 2 === 0 ? 0.25 : -0.25, () => {
        for (const side of [-1, 1]) strut(b, [side * 0.09, 0, 0], [side * 0.08, 0.78, 0], 0.1, SKIN); // prettier-ignore
        lathe(
          b,
          0,
          0.72,
          0,
          [
            [0.16, 0],
            [0.12, 0.2],
            [0.17, 0.42],
            [0.05, 0.54],
          ],
          wears,
          7,
        );
        ball(b, 0, 1.4, 0, [0.09, 0.12, 0.09], SKIN, 7, 4);
        ball(b, 0, 1.5, -0.02, [0.2, 0.16, 0.16], wig, 7, 4);
        for (let k = 0; k < 7; k += 1) {
          const a = (k / 6) * Math.PI - Math.PI / 2;
          ball(b, Math.sin(a) * 0.22, 1.18 - Math.cos(a) * 0.16, 0.09, [0.075, 0.075, 0.06], boa, 5, 3); // prettier-ignore
        }
        for (const side of [-1, 1]) strut(b, [side * 0.16, 1.1, 0], [side * 0.34, 0.85 + (side > 0 && i % 2 === 0 ? 0.6 : 0), 0.05], 0.06, SKIN); // prettier-ignore
      });
    });
  });
  yield;
  for (const side of [-3.4, 3.4]) {
    inside(() => {
      b.at(side, 0, 1.35, 0, () => {
        rail(b, roll);
      });
    });
    yield;
  }
  // The window that the legs come out of.
  const beside = (build: () => void): void => inside(() => b.at(LEGS_M, 0, 0, 0, build));
  beside(() => {
    b.box(0, 4, 0.1, 2.3, 2.1, 0.2, GOLD);
    b.box(0, 4.1, 0.12, 2, 1.9, 0.2, DARK);
    b.box(0, 3.88, 0.3, 2.6, 0.13, 0.6, GOLD);
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i += 1)
        b.quad([side * (1 - i * 0.12) - 0.12, 4.1, 0.24], [side * (1 - i * 0.12) + 0.12, 4.1, 0.24], [side * (1 - i * 0.2) + 0.12, 6, 0.24], [side * (1 - i * 0.2) - 0.12, 6, 0.24], i % 2 === 0 ? PINK : PURPLE); // prettier-ignore
  });
}

/** How far to the right of the door: a tree of the street stands before the middle. */
const LEGS_M = -4;

interface Shank {
  readonly from: number;
  readonly to: number;
  readonly knee: Point;
}

/** Twice as long as anybody's, in nets, and what kicks of them: from the knee down. */
function legs(b: PlaceBuilder): readonly Shank[] {
  /** A round limb between two points, with the net on it. */
  const limb = (from: Point, to: Point, rs: readonly number[]): void => {
    const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const long = Math.hypot(dx, dy, dz);
    const [uy, uz] = [dy / long, dz / long];
    // Both lie in a plane from the wall outwards, near enough: right is x, up is square to it.
    const n = 9;
    const at = (i: number, k: number, more = 0): Point => {
      const t = i / (rs.length - 1);
      const a = (k / n) * Math.PI * 2;
      const r = rs[i]! + more;
      return [
        from[0] + dx * t + Math.cos(a) * r,
        from[1] + dy * t + Math.sin(a) * r * uz,
        from[2] + dz * t - Math.sin(a) * r * uy,
      ];
    };
    for (let i = 0; i + 1 < rs.length; i += 1)
      for (let k = 0; k < n; k += 1) {
        b.quad(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), SKIN);
        b.quad(at(i, k + 1), at(i, k), at(i + 1, k), at(i + 1, k + 1), SKIN);
        strut(b, at(i, k, 0.004), at(i + 1, k + 1, 0.004), 0.02, NET, 3);
        strut(b, at(i, k + 1, 0.004), at(i + 1, k, 0.004), 0.02, NET, 3);
      }
  };
  const knees = [-1, 1].map((side): Point => [side * 0.42, 4.95, 1.5]);
  knees.forEach((knee) => {
    limb([knee[0] * 0.8, 4.45, 0.1], knee, [0.3, 0.3, 0.27, 0.22]);
    ball(b, ...knee, [0.215, 0.215, 0.215], SKIN, 9, 6);
    b.tin(knee[0] * 0.86, 4.4, 0.45, 0.33, 0.33, 0.01, PINK, { sides: 9 });
  });
  return knees.map((knee) => {
    const from = b.triangles * 3;
    const ankle: Point = [knee[0], knee[1] - 1.75, knee[2] + 0.12];
    limb(knee, ankle, [0.2, 0.225, 0.19, 0.13, 0.1]);
    // A shoe for a night out: the sole goes down steeply to the toes.
    const [x, y, z] = ankle;
    strut(b, [x, y, z], [x, y - 0.36, z + 0.42], 0.17, SHOE);
    ball(b, x, y - 0.4, z + 0.52, [0.13, 0.1, 0.2], SHOE, 8, 4);
    ball(b, x, y - 0.04, z - 0.03, [0.13, 0.13, 0.14], SHOE, 8, 4);
    strut(b, [x, y - 0.08, z - 0.08], [x, y - 0.56, z - 0.1], 0.05, SHOE);
    ball(b, x, y - 0.3, z + 0.42, [0.09, 0.09, 0.05], GOLD, 6, 3);
    return { from, to: b.triangles * 3, knee };
  });
}

/** A van of 1967 in two colours, and everything that was at hand painted over it. */
function van(b: PlaceBuilder, roll: () => number): void {
  const [w, low, belt, top] = [0.88, 0.34, 1.12, 1.95];
  for (const z of [-1.3, 1.3])
    for (const side of [-1, 1])
      b.at(side * 0.76, 0.32, z, (side * Math.PI) / 2, () => {
        for (const [r, out, wears] of [
          [0.32, 0.12, RUBBER],
          [0.2, 0.135, WHITE],
          [0.1, 0.15, CHROME],
        ] as const)
          // prettier-ignore
          for (let i = 0; i < 11; i += 1) {
            const [a, c] = [(i / 11) * Math.PI * 2, ((i + 1) / 11) * Math.PI * 2];
            b.triangle([0, 0, out], [Math.cos(a) * r, Math.sin(a) * r, out], [Math.cos(c) * r, Math.sin(c) * r, out], wears); // prettier-ignore
            if (r > 0.3) b.quad([Math.cos(a) * r, Math.sin(a) * r, -0.12], [Math.cos(c) * r, Math.sin(c) * r, -0.12], [Math.cos(c) * r, Math.sin(c) * r, out], [Math.cos(a) * r, Math.sin(a) * r, out], wears); // prettier-ignore
          }
      });
  // Rings round it from the bumper to the roof: narrower at the top, and round at both ends.
  const ring = (y: number, half: number, long: number): readonly Point[] => {
    const bend = 0.34;
    return [[-half, long - bend], [-half + bend, long], [half - bend, long], [half, long - bend], [half, bend - long], [half - bend, -long], [bend - half, -long], [-half, bend - long]]
      .map(([x, z]): Point => [x!, y, z!]); // prettier-ignore
  };
  const rings = [ring(low, w, 2.02), ring(0.6, w + 0.02, 2.1), ring(belt, w, 2.08), ring(top - 0.18, w - 0.1, 1.86), ring(top, w - 0.24, 1.68)]; // prettier-ignore
  const [BLUE, CREAM] = [SWIRL[4]!, WHITE];
  rings.slice(1).forEach((upper, i) => {
    const lower = rings[i]!;
    for (let k = 0; k < 8; k += 1) {
      const next = (k + 1) % 8;
      b.quad(lower[k]!, lower[next]!, upper[next]!, upper[k]!, i < 2 ? BLUE : CREAM);
    }
  });
  const roof = rings[4]!;
  for (let k = 1; k < 7; k += 1) b.triangle(roof[0]!, roof[k]!, roof[k + 1]!, CREAM);
  b.quad([-w, low, 2], [-w, low, -2], [w, low, -2], [w, low, 2], RUBBER);
  // Its nose has a big V, and nobody's badge.
  for (const side of [-1, 1]) {
    strut(b, [side * 0.5, belt + 0.02, 2.1], [0, 0.52, 2.13], 0.07, CREAM);
    b.shining(() => {
      ball(b, side * 0.55, 0.82, 2.09, [0.13, 0.13, 0.05], BULB, 9, 4);
    });
    b.at(side * (w - 0.045), 0, 0, (side * Math.PI) / 2, () => {
      for (const at of [-1.25, -0.42, 0.42, 1.25]) {
        b.quad([at - 0.35, belt + 0.1, 0.035], [at + 0.35, belt + 0.1, 0.035], [at + 0.33, belt + 0.52, -0.02], [at - 0.33, belt + 0.52, -0.02], PANE); // prettier-ignore
        b.quad([at - 0.35, belt + 0.1, 0.045], [at - 0.12, belt + 0.1, 0.045], [at - 0.22, belt + 0.52, -0.01], [at - 0.33, belt + 0.52, -0.01], SWIRL[side > 0 ? 1 : 0]!); // prettier-ignore
      }
    });
    // Flowers and suns, by whoever had a brush.
    b.at(side * (w + 0.025), 0, 0, (side * Math.PI) / 2, () => {
      for (let i = 0; i < 6; i += 1) {
        const [x, y, r] = [-1.6 + i * 0.62 + (roll() - 0.5) * 0.2, 0.72 + roll() * 0.18, 0.11 + roll() * 0.08]; // prettier-ignore
        if (Math.abs(Math.abs(x) - 1.3) < 0.36 && y - r < 0.7) continue;
        const wears = SWIRL[[0, 1, 2, 5, 3][Math.floor(roll() * 5)]!]!;
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * Math.PI * 2;
          const [px, py] = [x + Math.sin(a) * r, y + Math.cos(a) * r];
          for (let c = 0; c < 5; c += 1) {
            const [e, f] = [(c / 5) * Math.PI * 2, ((c + 1) / 5) * Math.PI * 2];
            b.triangle([px, py, 0], [px + Math.cos(e) * r * 0.5, py + Math.sin(e) * r * 0.5, 0], [px + Math.cos(f) * r * 0.5, py + Math.sin(f) * r * 0.5, 0], wears); // prettier-ignore
          }
        }
        for (let c = 0; c < 6; c += 1) {
          const [e, f] = [(c / 6) * Math.PI * 2, ((c + 1) / 6) * Math.PI * 2];
          b.triangle([x, y, 0.006], [x + Math.cos(e) * r * 0.55, y + Math.sin(e) * r * 0.55, 0.006], [x + Math.cos(f) * r * 0.55, y + Math.sin(f) * r * 0.55, 0.006], CREAM); // prettier-ignore
        }
      }
    });
  }
  for (const side of [-1, 1])
    b.quad([side * 0.36 - 0.33, belt + 0.1, 2.075], [side * 0.36 + 0.33, belt + 0.1, 2.075], [side * 0.34 + 0.3, belt + 0.55, 1.93], [side * 0.34 - 0.3, belt + 0.55, 1.93], PANE); // prettier-ignore
  b.quad([0.5, belt + 0.12, -2.075], [-0.5, belt + 0.12, -2.075], [-0.45, belt + 0.5, -1.95], [0.45, belt + 0.5, -1.95], PANE); // prettier-ignore
  for (const z of [2.16, -2.16]) b.box(0, 0.4, z, 1.8, 0.14, 0.09, CREAM);
  // A board, a rolled carpet and a trunk go wherever it goes.
  for (const z of [-1, 1]) b.box(0, top + 0.02, z, 1.3, 0.06, 0.06, CHROME);
  strut(b, [-0.4, top + 0.2, -1.4], [-0.4, top + 0.2, 1.3], 0.22, SWIRL[0]!);
  ball(b, 0.15, top + 0.15, 0.1, [0.24, 0.045, 1.35], SWIRL[2]!, 10, 4);
  b.box(0.3, top + 0.18, -0.9, 0.5, 0.3, 0.7, BRASS);
}

export const dress = Object.freeze({ shop, legs, van, legsM: LEGS_M });
