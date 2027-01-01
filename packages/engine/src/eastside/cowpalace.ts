/** The Cow Palace, a few steps past the city's line: the hall under its ribs, a derby and a bull. */

import type { Mesh } from 'three';

import { DARK_WOOD, paint, parkBuilder, WHITE } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, strut } from '../sights/shapes.js';
import { CONCRETE, court, disc, LINE, slab, STEEL, turned, type Site } from '../squares/kit.js'; // prettier-ignore
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { COW } from './east-plan.js';
import { CREAM, DARK, lifeOf, pane, sign, WARM } from './kit.js';

const RED = paint(0xc8322a);
const ROOF = paint(0xb4ad9c);
const RIB = paint(0xd8cfb8);
const HIDE = paint(0x8a4f2c);
const SKIN = paint(0xc98f68);
const DENIM = paint(0x3d5a86);
const { half: HALF, deep: DEEP, spring: SPRING, rise: RISE } = COW;
const CUTS = 20;

/** The line of the roof, `more` over it. */
function vault(i: number, more = 0): readonly [across: number, up: number] {
  const r = (HALF * HALF + RISE * RISE) / (2 * RISE);
  const a = (i / CUTS) * 2 * HALF - HALF;
  return [a, SPRING + RISE - r + Math.sqrt(r * r - a * a) + more];
}

/** `foot` is where the land behind it is, which is lower than the avenue. */
function hall(b: PlaceBuilder, foot: number): void {
  for (let i = 0; i < CUTS; i += 1) {
    const [[a0, y0], [a1, y1]] = [vault(i), vault(i + 1)];
    b.quad([a0, y0, 0], [a1, y1, 0], [a1, y1, -DEEP], [a0, y0, -DEEP], ROOF);
    // The front stands a little over the roof, as fronts do.
    b.quad([a0, -3, 0], [a1, -3, 0], [a1, y1 + 1.4, 0], [a0, y0 + 1.4, 0], CREAM);
    b.quad([a0, y0 + 1.4, 0], [a1, y1 + 1.4, 0], [a1, y1 + 1.4, -1], [a0, y0 + 1.4, -1], RED);
    b.quad([a1, y1 - 1, -1], [a0, y0 - 1, -1], [a0, y0 + 1.4, -1], [a1, y1 + 1.4, -1], CREAM);
    b.quad([a1, foot, -DEEP], [a0, foot, -DEEP], [a0, y0, -DEEP], [a1, y1, -DEEP], CREAM);
  }
  for (const s of [-1, 1]) {
    const [p, q] = s > 0 ? [0, -DEEP] : [-DEEP, 0];
    b.quad([s * HALF, foot, p], [s * HALF, foot, q], [s * HALF, SPRING, q], [s * HALF, SPRING, p], CREAM); // prettier-ignore
    b.box(s * HALF, SPRING, -0.5, 0.1, 1.4, 1, CREAM);
  }
  // The ribs are outside, so that nothing inside stands between a horse and a senator.
  for (let k = 0; k < 7; k += 1) {
    const z = -5 - k * 8.6;
    for (let i = 0; i < CUTS; i += 2) {
      const [[a0, y0], [a1, y1]] = [vault(i, 0.9), vault(i + 2, 0.9)];
      strut(b, [a0, y0, z], [a1, y1, z], 1.1, RIB);
    }
    for (const s of [-1, 1]) strut(b, [s * HALF, SPRING + 1, z], [s * (HALF + 3.4), foot, z], 1.3, RIB); // prettier-ignore
  }
}

/** A steer's head, as high as a van, who has seen every show. */
function steer(b: PlaceBuilder): void {
  ball(b, 0, 0, 0, [1.15, 1.5, 0.6], RED, 8, 6);
  ball(b, 0, -1.2, 0.3, [0.75, 0.6, 0.5], CREAM, 8, 4);
  for (const s of [-1, 1]) {
    ball(b, s * 0.55, 0.3, 0.52, [0.16, 0.2, 0.1], DARK, 6, 4);
    ball(b, s * 0.26, -1.15, 0.78, [0.1, 0.13, 0.06], DARK, 5, 3);
    ball(b, s * 1.45, 0.55, 0, [0.6, 0.24, 0.2], RED, 6, 4);
    strut(b, [s * 0.7, 1, 0], [s * 2.4, 1.15, 0.1], 0.42, WHITE);
    strut(b, [s * 2.35, 1.1, 0.1], [s * 3.1, 2.3, 0.2], 0.26, WHITE);
  }
}

/** A bill in its frame: a picture, a word and the small print. */
function bill(b: PlaceBuilder, x: number, ground: Paint, title: string, small: readonly string[], picture: () => void): void {
  b.box(x, 1, 6.02, 4.1, 5.6, 0.16, DARK);
  b.panel(x, 1.12, 6.12, 3.86, 5.36, ground);
  sign(b, [x, 2.15, 6.16], title, title.length > 6 ? 0.42 : 0.62, WHITE);
  for (const [i, line] of small.entries()) sign(b, [x, 1.72 - i * 0.34, 6.16], line, 0.2, WHITE);
  b.at(x, 4.6, 6.16, 0, picture);
} // prettier-ignore

/** What the bull is made of, over its spring at the origin. The nose is to +z. */
function bull(): PlaceBuilder {
  const b = parkBuilder();
  ball(b, 0, 0, 0, [0.42, 0.44, 0.92], HIDE, 8, 6);
  ball(b, 0, 0.22, 1.02, [0.25, 0.3, 0.36], HIDE, 7, 5);
  ball(b, 0, 0.3, 0.1, [0.36, 0.2, 0.34], RED, 7, 4);
  for (const s of [-1, 1]) {
    strut(b, [s * 0.15, 0.44, 1], [s * 0.52, 0.72, 1.1], 0.09, WHITE, 3);
    for (const z of [-0.6, 0.6])
      strut(b, [s * 0.26, -0.2, z], [s * 0.3, -0.72, z * 1.1], 0.15, HIDE);
  }
  strut(b, [0, 0.2, -0.86], [0.1, -0.35, -1.12], 0.06, DARK, 3);
  return b;
}

/** Vest, hat, one arm up. The origin is what he sits on. */
function rider(): PlaceBuilder {
  const b = parkBuilder();
  strut(b, [0, 0, 0], [0, 0.55, -0.03], 0.38, DENIM);
  ball(b, 0, 0.78, 0, [0.15, 0.18, 0.15], SKIN, 7, 5);
  disc(b, 0, 0.88, 0, 0.32, DARK_WOOD, 9);
  ball(b, 0, 0.92, 0, [0.17, 0.16, 0.19], DARK_WOOD, 7, 4);
  for (const s of [-1, 1]) {
    strut(b, [s * 0.1, 0.05, 0], [s * 0.44, -0.05, 0.3], 0.18, DENIM);
    strut(b, [s * 0.44, -0.02, 0.3], [s * 0.5, -0.5, 0.16], 0.15, DARK_WOOD);
  }
  strut(b, [0.16, 0.5, 0], [0.1, 0.16, 0.42], 0.11, SKIN, 3);
  strut(b, [-0.16, 0.5, 0], [-0.46, 1.05, -0.1], 0.11, SKIN, 3);
  return b;
}

/** Seconds on the bull, in the air, and on the mat before he gets up again. */
export const RIDE = Object.freeze({ s: 6.2, airS: 0.8, matS: 3 });

export function* cowPalace(site: Site, { hang, host }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const { front, yaw } = COW;
  const spot = (along: number, out: number): Spot2 => turned(front, yaw, along, out);
  const base = ground(...spot(0, 8));
  const foot = Math.min(...[-HALF, HALF].map((a) => ground(...spot(a, -DEEP)))) - base - 0.6;
  const inside = (draw: () => void): void => {
    b.at(front[0], base, front[1], yaw, draw);
  };
  inside(() => {
    hall(b, foot);
  });
  slab(site, spot(0, -DEEP / 2), yaw, HALF * 2, DEEP, SPRING + RISE);
  for (let k = 0; k < 7; k += 1)
    for (const s of [-1, 1]) slab(site, spot(s * (HALF + 1.8), -5 - k * 8.6), yaw, 3, 1.3, 6);
  yield;
  inside(() => {
    b.box(0, -3, 3, 44, 13.2, 6, CREAM);
    b.box(0, 10.2, 3, 44.6, 0.5, 6.6, RED);
    for (let i = 0; i < 8; i += 1) pane(b, [i * 2.9 - 10.15, 0.1, 6], 2.5, 3.3, STEEL, 2, 1, WARM);
    for (let i = 0; i < 9; i += 1) pane(b, [i * 4.4 - 17.6, 6.9, 6], 3.6, 1.7, STEEL, 3);
    // A roof over the doors, with a bulb for every year that somebody paid for one.
    b.box(0, 4.3, 8, 27, 0.9, 4, RED);
    b.shining(() => {
      for (let i = 0; i < 27; i += 1) b.panel(i - 13, 4.24, 10.02, 0.3, 0.3, WARM);
    });
    sign(b, [0, 4.62, 10.05], 'RODEO / DERBY / DOG SHOW / PITCH DAY', 0.38, WHITE);
    for (const s of [-1, 1])
      for (const a of [26, 32, 38, 43]) b.box(s * a, -3, 0.35, 1.1, vault(CUTS / 2 + (a / HALF) * (CUTS / 2))[1] + 2, 0.7, RIB); // prettier-ignore
    for (const a of [29, 35, 40.5])
      for (const s of [-1, 1]) pane(b, [s * a, 4.4, 0], 2.4, 6.4, STEEL, 2, 4);
    // Where the horses come in, and whoever knows them.
    for (const a of [-24, 0, 24]) b.box(a, foot, -DEEP - 0.1, 7, 5.6 - foot, 0.3, DARK_WOOD);
    sign(b, [0, 12.6, 0.2], 'COW PALACE', 4.4, RED);
    b.at(0, 20.8, 0.3, 0, () => {
      steer(b);
    });
    bill(b, -18.6, paint(0xb5542a), 'RODEO', ['LAST ONE ON', 'GETS THE TERM SHEET'], () => {
      ball(b, 0, 0, 0, [0.95, 0.5, 0.05], DARK, 8, 4);
      ball(b, 1.05, 0.42, 0, [0.34, 0.3, 0.05], DARK, 7, 4);
      for (const [x, y] of [[-1.15, 0.95], [-0.85, -0.85], [0.6, -0.9], [0.95, -0.7]] as const) strut(b, [Math.sign(x) * 0.7, 0, 0], [x, y, 0], 0.14, DARK, 3); // prettier-ignore
      strut(b, [0, 0.4, 0], [-0.2, 1.05, 0], 0.26, WHITE);
      strut(b, [-0.2, 0.95, 0], [-0.75, 1.35, 0], 0.1, WHITE, 3);
    });
    bill(
      b,
      18.6,
      paint(0x2c6a78),
      'ROLLER DERBY',
      ['FOUNDERS VS LAWYERS', 'BRING YOUR OWN ANKLES'],
      () => {
        b.box(0, -0.2, 0, 1.5, 0.5, 0.05, WHITE);
        b.box(-0.45, 0.2, 0, 0.6, 0.85, 0.05, WHITE);
        for (const x of [-0.5, 0.5]) ball(b, x, -0.45, 0.03, [0.27, 0.27, 0.06], RED, 9, 4);
      },
    );
  });
  slab(site, spot(0, 3), yaw, 44, 6, 10);
  yield;
  // The forecourt, one half in either county.
  court(site, front, yaw, [[[-60, -2, 50, COW.yard], CONCRETE]], 0.15, 2);
  // It lies at a slant to the line, and the corner between the two would be lawn.
  const wedge = [-4, 0, 5, 10, 15, 20, 23].map((more) => {
    const x = COW.wedge[0] + more;
    const edge = (at: number): Point => [x, ground(x, at) + 0.15, at];
    // Under the line too, where the pavement of the city stops a hand short of it.
    return [edge(COW.line[2] - 0.6), edge(COW.line[2] + Math.max(0, more) * COW.wedge[1])] as const;
  });
  for (const [i, [low, high]] of wedge.slice(0, -1).entries()) {
    const [lowNext, highNext] = wedge[i + 1]!;
    b.quad(high, highNext, lowNext, low, CONCRETE);
  }
  const { derby } = COW;
  const [cx, cz] = spot(...derby);
  const ring = (r: number, wide: number, wears: Paint, lift: number): void => {
    for (let i = 0; i < 36; i += 1) {
      const point = (at: number, radius: number): Point => {
        const a = (at / 36) * Math.PI * 2;
        const [x, z] = [cx + Math.sin(a) * radius, cz + Math.cos(a) * radius];
        return [x, ground(x, z) + lift, z];
      };
      b.quad(point(i, r + wide), point(i + 1, r + wide), point(i + 1, r), point(i, r), wears);
    }
  };
  ring(4.3, 4.3, paint(0x4f8f93), 0.23);
  for (const r of [4.3, 6.4, 8.5]) ring(r, 0.14, LINE, 0.26);
  // The county line, by somebody with a brush, and a board for whoever does not look down.
  const [from, to, z] = COW.line;
  for (let x = from; x < to; x += 3) {
    const y = [x, x + 3].map((at) => ground(at, z) + 0.2);
    b.quad([x, y[0]!, z + 0.15], [x + 3, y[1]!, z + 0.15], [x + 3, y[1]!, z - 0.15], [x, y[0]!, z - 0.15], LINE); // prettier-ignore
  }
  const post: Spot2 = [from + 11, z];
  b.at(post[0], ground(...post), z, 0, () => {
    b.box(0, -0.4, 0, 0.14, 2.6, 0.14, STEEL);
    b.box(0, 1.6, 0, 2.9, 0.62, 0.1, paint(0x2f6b4a));
    for (const [turn, text] of [
      [0, 'SAN FRANCISCO'],
      [Math.PI, 'DALY CITY'],
    ] as const)
      // prettier-ignore
      b.at(0, 1.78, 0, turn, () => {
        sign(b, [0, 0, 0.07], text, 0.24, WHITE);
      });
  });
  slab(site, post, 0, 0.3, 0.3, 2.2);
  yield;

  // A mat, and in the middle of it a bull that runs on dollars.
  const pen = spot(...COW.bull);
  const penY = ground(...pen);
  disc(b, pen[0], penY + 0.22, pen[1], 2.7, paint(0xd98a3a), 14);
  for (let i = 0; i < 14; i += 1) {
    const [p, q] = [i, i + 1].map(
      (k) =>
        [
          pen[0] + Math.sin((k / 7) * Math.PI) * 2.7,
          pen[1] + Math.cos((k / 7) * Math.PI) * 2.7,
        ] as const,
    );
    b.quad(
      [p![0], penY - 0.6, p![1]],
      [q![0], penY - 0.6, q![1]],
      [q![0], penY + 0.22, q![1]],
      [p![0], penY + 0.22, p![1]],
      RED,
    );
  }
  strut(b, [pen[0], penY, pen[1]], [pen[0], penY + 0.9, pen[1]], 0.3, STEEL);
  slab(site, pen, yaw, 2, 2, 2.2);
  const till = spot(COW.bull[0] + 3.4, COW.bull[1] + 1.4);
  b.at(till[0], ground(...till), till[1], yaw, () => {
    b.box(0, -0.3, 0, 0.5, 1.5, 0.4, RED);
    sign(b, [0, 0.85, 0.21], '1', 0.24, WHITE);
  });
  slab(site, till, yaw, 0.5, 0.4, 1.3);

  const beast: Mesh = hang('cow-palace-bull', 'the bull that runs on dollars', bull().finish());
  const man: Mesh = hang('cow-palace-rider', 'whoever is on it', rider().finish());
  let left = 0;
  let down = 0;
  let rides = 0;
  let facts = 0;
  const after = ['He lasted 6.2 seconds. Longer than most advisors', 'He says he resigned', 'The bull is thinking of a fund of its own']; // prettier-ignore
  const known = ['1935: a paper asks why cows need a palace. Nobody has answered yet', 'The building is in Daly City. The parking is in two minds', 'Tonight is sold out. So is the cow']; // prettier-ignore
  return lifeOf(
    [
      {
        at: till,
        within: 2.2,
        prompt: 'Start the bull · $1',
        isOpen: () => left === 0 && down === 0,
        run() {
          if (!host.wallet.spend(1)) {
            host.note('No dollar, no bull');
            return;
          }
          left = RIDE.s;
          host.mixer.cue('till', { at: { x: till[0], z: till[1] }, strength: 0.7 });
        },
      },
      {
        at: spot(0, 7.6),
        within: 3,
        prompt: 'Ask at the box office',
        run() {
          host.note(known[facts % known.length]!);
          facts += 1;
        },
      },
    ],
    {
      step({ deltaS, elapsedS: t }) {
        if (left > 0) {
          left = Math.max(0, left - deltaS);
          if (left === 0) {
            down = RIDE.airS + RIDE.matS;
            host.mixer.cue('knockDown', { at: { x: pen[0], z: pen[1] }, strength: 0.6 });
            host.note(after[rides % after.length]!);
            rides += 1;
          }
        }
        down = Math.max(0, down - deltaS);
        // Nobody is thrown by a bull that does not get worse.
        const wild = left > 0 ? 0.35 + 0.65 * (1 - left / RIDE.s) : 0;
        const pitch = Math.sin(t * 7.5) * 0.5 * wild;
        const turn = yaw + 0.7 + Math.sin(t * 2.3) * 1.5 * wild;
        beast.position.set(pen[0], penY + 1.35 + Math.abs(Math.sin(t * 3.7)) * 0.2 * wild, pen[1]);
        beast.rotation.set(pitch, turn, Math.sin(t * 5.1) * 0.22 * wild, 'YXZ');
        const flown = down > 0 ? Math.min(1, (RIDE.airS + RIDE.matS - down) / RIDE.airS) : 0;
        const [ox, oz] = [Math.sin(yaw - 0.9) * 1.9 * flown, Math.cos(yaw - 0.9) * 1.9 * flown];
        man.position.set(pen[0] + ox, beast.position.y + 0.42 + Math.sin(flown * Math.PI) * 1.1 - flown * 1.32, pen[1] + oz); // prettier-ignore
        man.rotation.set(-pitch * 0.7 - flown * 1.5, turn, 0, 'YXZ');
      },
    },
  );
}
