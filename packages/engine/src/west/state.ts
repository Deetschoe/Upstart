/**
 * San Francisco State: the Student Center with its two leaning pyramids, one of them stairs to
 * climb and to sit on, and the plaza before it where every club has a table and nobody a member.
 */

import { write } from '../missionbay/letters.js';
import { lampPost, paint, WHITE } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, facingOut, outlined, strut } from '../sights/shapes.js';
import { cafeTable, court, DARK_GRANITE, pillar, slab, STEEL, turned, type Site } from '../squares/kit.js'; // prettier-ignore
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { lively } from './life.js';
import { STAIR, STATE, stairAt } from './west-plan.js';

const PALE = paint(0xd6cfbf);
const SHADE = paint(0xb9b1a0);
const TREAD = paint(0xe2dbcb);
const RISER = paint(0xcfc7b6);
const GLASS = paint(0x4c6470);
const LIT = paint(0x8fa7a6);
const GOLD = paint(0xe0ac3a);
const PURPLE = paint(0x4b2a7b);
const MURAL = [0xe8b23a, 0xd9552f, 0x2f7f86, 0xf0dca8, 0x7a3b6b, 0x3f9a6a].map(paint);

type Face = readonly [Point, Point, Point, Point];

/** A point of a face: its share along the foot, and up it. */
function onFace([a, b, c, d]: Face, u: number, v: number, off: Point = [0, 0, 0]): Point {
  const at = (n: 0 | 1 | 2): number => {
    const [low, high] = [a[n] + (b[n] - a[n]) * u, d[n] + (c[n] - d[n]) * u];
    return low + (high - low) * v + off[n];
  };
  return [at(0), at(1), at(2)];
}
const band = (b: PlaceBuilder, face: Face, [u0, v0, u1, v1]: Face[0] | readonly number[], off: Point, wears: Paint): void => {
  b.quad(onFace(face, u0!, v0!, off), onFace(face, u1!, v0!, off), onFace(face, u1!, v1!, off), onFace(face, u0!, v1!, off), wears);
}; // prettier-ignore

/** The pyramid with offices in it, whose top is not over its middle. */
function pyramid(b: PlaceBuilder): void {
  const foot: Point[] = [[-28, 0, 8], [-4, 0, 8], [-4, 0, -28], [-28, 0, -28]]; // prettier-ignore
  const top: Point[] = [[-14, 19, -5], [-8, 19, -5], [-8, 19, -12], [-14, 19, -12]]; // prettier-ignore
  const off: Point[] = [[0, 0.03, 0.05], [0.05, 0.03, 0], [0, 0.03, -0.05], [-0.05, 0.03, 0]]; // prettier-ignore
  const faces = foot.map((p, i): Face => [p, foot[(i + 1) % 4]!, top[(i + 1) % 4]!, top[i]!]);
  faces.forEach((face, i) => {
    b.quad(...face, i % 2 ? SHADE : PALE);
    for (const [k, v] of [0.42, 0.56, 0.7, 0.84].entries()) {
      const pane = [0.14, v, 0.86, v + 0.065];
      if ((i + k) % 3 === 1)
        b.shining(() => { band(b, face, pane, off[i]!, LIT); }); // prettier-ignore
      else band(b, face, pane, off[i]!, GLASS);
    }
  });
  b.quad(top[0]!, top[1]!, top[2]!, top[3]!, SHADE);
}

/** Rays of a sun that comes up behind the bicycle racks, along the wall of the low part. */
function mural(b: PlaceBuilder): void {
  const [z, left, right, high] = [5.84, 14.6, 12.6, 4.7];
  const edge = (t: number): Point => {
    const a = Math.PI * (1 - t);
    const [u, v] = [Math.cos(a), Math.sin(a)];
    const m = Math.min((u < 0 ? left : right) / Math.max(1e-3, Math.abs(u)), high / Math.max(1e-3, v)); // prettier-ignore
    return [-14 + u * m, 0.15 + v * m, z];
  };
  for (let i = 0; i < 26; i += 1) b.triangle([-14, 0.15, z], edge((i + 1) / 26), edge(i / 26), MURAL[(i * 5) % 6]!); // prettier-ignore
  const disc = (n: number, r: number): Point => [-14 - Math.cos((n / 14) * Math.PI) * r, 0.15 + Math.sin((n / 14) * Math.PI) * r, z + 0.04]; // prettier-ignore
  for (let i = 0; i < 14; i += 1) b.triangle([-14, 0.15, z + 0.04], disc(i + 1, 2.6), disc(i, 2.6), MURAL[1]!); // prettier-ignore
}

/** The pyramid that is a staircase: steps in the middle, and seats as wide as a mattress beside them. */
function stairs(b: PlaceBuilder): void {
  const { x0, x1, foot, top, back, high, tiers, aisle } = STAIR;
  const middle = (x0 + x1) / 2;
  const run = foot - top;
  const steps = tiers * 3;
  for (let i = 0; i < steps; i += 1) {
    const [z, y] = [foot - (run * i) / steps, (high * i) / steps];
    const [zz, yy] = [foot - (run * (i + 1)) / steps, (high * (i + 1)) / steps];
    const [l, r] = [middle - aisle, middle + aisle];
    b.quad([l, y, z], [r, y, z], [r, yy, z], [l, yy, z], i % 2 ? RISER : SHADE);
    b.quad([l, yy, z], [r, yy, z], [r, yy, zz], [l, yy, zz], TREAD);
  }
  for (let i = 0; i < tiers; i += 1) {
    const [z, y] = [foot - (run * i) / tiers, (high * i) / tiers];
    const [zz, yy] = [foot - (run * (i + 1)) / tiers, (high * (i + 1)) / tiers];
    for (const [l, r] of [
      [x0, middle - aisle],
      [middle + aisle, x1],
    ] as const) {
      // prettier-ignore
      b.quad([l, y, z], [r, y, z], [r, yy - 0.3, z], [l, yy - 0.3, z], SHADE);
      b.quad([l, yy - 0.3, z], [r, yy - 0.3, z], [r, yy, z], [l, yy, z], TREAD);
      b.quad([l, yy, z], [r, yy, z], [r, yy, zz], [l, yy, zz], TREAD);
      // Where a tier ends beside the steps.
      const inner = l === x0 ? r : l;
      const side: Face = [[inner, y, z], [inner, y, zz], [inner, yy, zz], [inner, yy, z]]; // prettier-ignore
      b.quad(...side, RISER);
      b.quad(side[1], side[0], side[3], side[2], RISER);
    }
  }
  b.quad([x0, high, top], [x1, high, top], [x1, high, back], [x0, high, back], PALE);
  for (const s of [-1, 1]) {
    const [near, far] = [middle + s * (middle - x0), middle + s * (middle - x0 + 3)];
    const cheek: Point[] = [[near, 0, foot], [near, high, top], [near, high, back], [far, 0, back - 8], [far, 0, foot - 4]]; // prettier-ignore
    const [f, t, k, g, h] = cheek as [Point, Point, Point, Point, Point];
    // The same corners the other way round on the other side.
    if (s > 0) {
      b.triangle(f, h, t, SHADE);
      b.quad(h, g, k, t, SHADE);
    } else {
      b.triangle(h, f, t, SHADE);
      b.quad(g, h, t, k, SHADE);
    }
    const rail = near - s * 0.12;
    strut(b, [rail, 0.95, foot], [rail, high + 1, top], 0.07, STEEL);
    strut(b, [rail, high + 1, top], [rail, high + 1, back], 0.07, STEEL);
    for (let i = 0; i <= 11; i += 1) {
      const z = foot - (run * i) / 11;
      strut(b, [rail, (high * i) / 11, z], [rail, (high * i) / 11 + 1, z], 0.05, STEEL, 3);
    }
    for (const at of [-1, 1]) strut(b, [middle + at * aisle, 0.9, foot], [middle + at * aisle, high + 0.9, top], 0.05, STEEL, 3); // prettier-ignore
  }
  strut(b, [x0, high + 1, back + 0.1], [x1, high + 1, back + 0.1], 0.07, STEEL);
  b.quad([x1 + 3, 0, back - 8], [x0 - 3, 0, back - 8], [x0, high, back], [x1, high, back], PALE);
}

/** The low part between and beside them, with the doors. */
function hall(b: PlaceBuilder): void {
  b.box(-1, 0, -11, 58, 5, 33.6, PALE);
  b.box(-1, 5, -11, 59, 0.7, 35, SHADE);
  // Its glass front, the roof running out over it on four posts.
  b.box(23.8, 4.55, 7.6, 8.6, 0.5, 4.4, SHADE);
  for (const x of [20.6, 23.8, 27]) b.box(x, 0, 9.2, 0.4, 4.6, 0.4, PALE);
  b.shining(() => {
    for (let i = 0; i < 4; i += 1) b.box(20.9 + i * 1.95, 0.25, 5.82, 1.75, 3.9, 0.06, LIT);
  });
  b.box(23.8, 2.5, 5.87, 7.8, 0.12, 0.08, STEEL);
  b.at(23.8, 4.62, 9.83, 0, () => {
    write(b, 'STUDENT CENTER', 0.36, PURPLE);
  });
  for (const [x, w] of [[28.03, Math.PI / 2], [-30.03, -Math.PI / 2]] as const) b.at(x, 0, -11, w, () => { for (let i = 0; i < 7; i += 1) b.box(-12 + i * 4, 1.4, 0, 2.6, 2, 0.06, GLASS); }); // prettier-ignore
}

/** The mascot, five metres of him, asleep with his eyes open. */
function gator(b: PlaceBuilder): void {
  b.box(0, -0.3, 0, 2.2, 0.95, 5.4, DARK_GRANITE);
  b.at(0, 0.65, 0, 0, () => {
    ball(b, 0, 0.4, -0.2, [0.5, 0.36, 1.05], GOLD, 8, 5);
    ball(b, 0, 0.45, 0.95, [0.36, 0.28, 0.42], GOLD, 7, 4);
    b.box(0, 0.38, 1.6, 0.42, 0.16, 1.1, GOLD);
    b.box(0, 0.2, 1.55, 0.36, 0.1, 1, GOLD);
    b.box(0, 0.3, 1.58, 0.37, 0.08, 0.98, WHITE);
    ball(b, 0, 0.53, 2.05, [0.13, 0.07, 0.1], paint(0xf4d27a), 6, 3);
    const tail: Point[] = [[0, 0.4, -1], [0.18, 0.32, -1.6], [0.1, 0.24, -2.1], [-0.25, 0.18, -2.45]]; // prettier-ignore
    for (let i = 0; i < 3; i += 1) strut(b, tail[i]!, tail[i + 1]!, 0.46 - i * 0.13, GOLD, 4);
    for (const s of [-1, 1]) {
      ball(b, s * 0.2, 0.74, 0.9, [0.1, 0.1, 0.12], GOLD, 6, 4);
      ball(b, s * 0.24, 0.77, 0.97, [0.05, 0.05, 0.05], paint(0x1d1a18), 5, 3);
      for (const z of [-0.8, 0.5]) {
        strut(b, [s * 0.4, 0.35, z], [s * 0.72, 0.22, z + 0.1], 0.22, GOLD, 4);
        strut(b, [s * 0.72, 0.25, z + 0.1], [s * 0.74, 0.02, z + 0.3], 0.17, GOLD, 4);
      }
    }
    for (let i = 0; i < 8; i += 1) b.tin(0, 0.7 - Math.abs(i - 3) * 0.03, 0.55 - i * 0.24, 0.09, 0, 0.17, GOLD, { sides: 4, top: null }); // prettier-ignore
  });
}

interface Club {
  readonly sign: string;
  readonly hex: number;
  readonly prompt: string;
  readonly says: readonly string[];
}
const CLUBS: readonly Club[] = [
  { sign: 'CHESS', hex: 0x2b3440, prompt: 'to move a pawn', says: ['He is thinking. Come back in spring', 'That was his pawn', 'Checkmate. You were the king'] },
  { sign: 'NAP CLUB', hex: 0x5b7fb5, prompt: 'to join', says: ['Meets never. Attendance: full', 'You are the treasurer now. Sleep on it'] },
  { sign: 'DEBATE', hex: 0xb23a48, prompt: 'to join', says: ['You are in. Half of them disagree', 'There is a motion to undo that'] },
  { sign: 'FREE PIZZA', hex: 0xe08a2e, prompt: 'to take a slice', says: ['It was a meeting', 'You are on the committee', 'You chair the committee'] },
]; // prettier-ignore

/** A folding table under a canopy, with the name of the cause across its cloth. */
function stall(site: Site, at: Spot2, yaw: number, { sign, hex }: Club): void {
  const { b, ground } = site;
  const colour = paint(hex);
  b.at(at[0], ground(...at), at[1], yaw, () => {
    b.box(0, 0.05, 0, 1.9, 0.72, 0.75, colour);
    b.box(0, 0.77, 0, 1.96, 0.04, 0.8, WHITE);
    b.at(0, 0.32, 0.39, 0, () => {
      write(b, sign, sign.length > 8 ? 0.2 : 0.26, WHITE);
    });
    for (const x of [-1.35, 1.35]) for (const z of [-1.5, 0.75]) b.box(x, 0, z, 0.05, 2.25, 0.05, WHITE); // prettier-ignore
    const top: Point = [0, 3, -0.37];
    const rim: Point[] = [[-1.45, 2.25, 0.85], [1.45, 2.25, 0.85], [1.45, 2.25, -1.6], [-1.45, 2.25, -1.6]]; // prettier-ignore
    rim.forEach((p, i) => {
      const q = rim[(i + 1) % 4]!;
      b.triangle(p, q, top, colour);
      b.triangle(q, p, top, colour);
      const [low, lowQ]: Point[] = [[p[0], 2.03, p[2]], [q[0], 2.03, q[2]]]; // prettier-ignore
      b.quad(low!, lowQ!, q, p, colour);
      b.quad(lowQ!, low!, p, q, colour);
    });
    if (sign === 'CHESS') {
      for (let i = 0; i < 16; i += 1) b.box(-0.18 + (i % 4) * 0.12, 0.81, -0.18 + Math.floor(i / 4) * 0.12, 0.12, 0.015, 0.12, (i + (i >> 2)) % 2 ? WHITE : paint(0x26211d)); // prettier-ignore
      for (const [x, z, dark] of [[-0.18, -0.18, 1], [0.06, -0.06, 1], [0.18, 0.18, 0], [-0.06, 0.18, 0]] as const) b.tin(x, 0.825, z, 0.035, 0.015, 0.13, dark ? paint(0x3a2f28) : PALE, { sides: 5 }); // prettier-ignore
    } else if (sign === 'FREE PIZZA') {
      for (let i = 0; i < 3; i += 1) b.box(-0.5, 0.81 + i * 0.05, 0, 0.45, 0.045, 0.45, PALE);
      b.tin(0.35, 0.82, 0, 0.21, 0.21, 0.02, paint(0xe3a93c), { sides: 9 });
    } else for (const x of [-0.6, 0, 0.5]) b.box(x, 0.81, 0.05, 0.22, 0.03 + x * 0.02, 0.3, WHITE);
  });
  slab(site, at, yaw, 1.95, 0.85, 1);
}

export function* studentCenter(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground, solids } = site;
  const { at, yaw, y } = STATE;
  const place = (x: number, z: number): Spot2 => turned(at, yaw, x, z);
  const block = (ring: readonly Spot2[], high: number): void => {
    solids.push(outlined(facingOut(ring.map(([x, z]) => place(x, z))), y + high));
  };
  b.at(at[0], y, at[1], yaw, () => {
    hall(b);
    mural(b);
    pyramid(b);
    stairs(b);
  });
  const { x0, x1, foot, back, high } = STAIR;
  block([[-30, 6], [-28, 8.3], [-4, 8.3], [x0 - 3, 6], [x0 - 3, -28], [-30, -28]], 6); // prettier-ignore
  block(
    [
      [x1 + 3, 6],
      [28, 6],
      [28, -28],
      [x1 + 3, -28],
    ],
    6,
  );
  block(
    [
      [x0 - 3, back],
      [x1 + 3, back],
      [x1 + 3, -28],
      [x0 - 3, -28],
    ],
    high + 1.5,
  );
  for (const [near, far] of [[x0, x0 - 3], [x1, x1 + 3]] as const) block([[near, foot], [far, foot - 4], [far, back], [near, back]], high + 1.5); // prettier-ignore
  for (const x of [20.6, 23.8, 27]) pillar(site, place(x, 9.2), 0.3, 4);
  yield;
  // Red and pale bands of paving that run at the foot of the stairs.
  const paving = [[[-31, 8, 31, 33], paint(0xc4bcab)]] as [readonly [number, number, number, number], Paint][]; // prettier-ignore
  for (let i = 0; i < 6; i += 1) paving.push([[-29 + i * 11, 8, -28 + i * 11, 33], paint(0xa9685a)]); // prettier-ignore
  paving.push([[-31, 19, 31, 20], paint(0xa9685a)]);
  court(site, at, yaw, paving, 0.05, 4);
  yield;
  STATE.clubs.forEach((spot, i) => {
    stall(site, place(...spot), yaw + STATE.turns[i]!, CLUBS[i]!);
  });
  const nose = place(...STATE.gator);
  b.at(nose[0], ground(...nose), nose[1], yaw + STATE.gatorYaw, () => {
    gator(b);
  });
  slab(site, nose, yaw + STATE.gatorYaw, 2.2, 5.4, 1.4);
  yield;
  // The name of the place, as high as a freshman.
  const wall = place(22, 32);
  b.at(wall[0], ground(...wall), wall[1], yaw, () => {
    b.box(0, -0.2, 0, 11.4, 0.75, 0.9, PALE);
    for (const [z, wears] of [[0.1, GOLD], [0.16, PURPLE]] as const) b.at(z - 0.1, 0.6, z, 0, () => { write(b, 'SF STATE', 1.7, wears, 0.36); }); // prettier-ignore
    b.at(0, 0.6, 0.08, Math.PI, () => {
      write(b, 'SF STATE', 1.7, PURPLE, 0.36);
    });
  });
  slab(site, wall, yaw, 11.4, 0.9, 2.4);
  for (const [x, z] of [
    [21, 15],
    [25.5, 17],
    [22, 20],
  ] as const) {
    cafeTable(site, place(x, z), yaw + x, x > 25 ? PURPLE : GOLD);
    pillar(site, place(x, z), 0.5, 1);
  }
  for (const [x, z] of [
    [-29, 31],
    [-7, 13],
    [13.5, 32],
    [29.5, 11],
  ] as const) {
    const [lx, lz] = place(x, z);
    lampPost(b, lx, ground(lx, lz), lz, 4.4);
    pillar(site, [lx, lz], 0.18, 4);
  }

  const joined = CLUBS.map(() => 0);
  let rubs = 0;
  const joins = CLUBS.map(({ prompt, says, sign }, i): Spot => ({
    prompt,
    run: () => {
      host.note(says[joined[i]!++ % says.length]!);
      host.mixer.cue(sign === 'FREE PIZZA' ? 'eat' : 'bagged');
      host.haptics.play('menuConfirm');
    },
  })); // prettier-ignore
  const rub: Spot = {
    prompt: 'to rub the snout',
    run: () => {
      rubs += 1;
      host.note(rubs === 1 ? 'Luck: +1. Studying: +0' : rubs === 7 ? 'He has had enough' : `Luck: +${rubs}`); // prettier-ignore
      host.mixer.cue('craft', { strength: 0.5 });
      host.haptics.play('menuConfirm');
    },
  };
  const spots = STATE.clubs.map((spot) => place(...spot));
  const snout = turned(nose, yaw + STATE.gatorYaw, 0, 2.6);
  return lively({
    landAt: (x, z, who) => {
      const up = stairAt(x, z);
      return up === null || who.y < y - 1.5 ? null : y + up;
    },
    offer(now): Spot | null {
      if (!now.onFoot || now.y > y + 1.5) return null;
      if (Math.hypot(now.x - snout[0], now.z - snout[1]) < 1.9) return rub;
      const i = spots.findIndex(([x, z]) => Math.hypot(now.x - x, now.z - z) < 2.1);
      return joins[i] ?? null;
    },
  });
}
