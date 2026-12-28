/** The people who sit in the grass of the park all day, what they brought, and dogs. */

import { type Kit, paint, type Spot } from './kit.js';
import type { HeightAt } from './park-ground.js';
import { beside, type Group, type Place, seatsOf } from './park-plan.js';
import { beam, board } from './timber.js';

const SKINS = [0xf0c8a4, 0xc98f62, 0x8a5a3a, 0xe2b088, 0x5f3d29] as const;
const HAIR = [0x2b1d16, 0x6a4125, 0xc79a4b, 0x1c1a1d, 0x9a4a2a] as const;
const TOPS = [0xd9573f, 0x2f7f95, 0xf2ece0, 0xe7b13d, 0x5d7a45, 0x8a5fa3, 0x34506e] as const;
const TROUSERS = [0x3d5575, 0x2d2f38, 0xb79b72, 0x6b7f8f] as const;
const TOWELS = [0x4f9db0, 0xe0a23c, 0xc8606f] as const;
const FUR = [0xc08a4e, 0x2f2a28, 0xe9dfcc, 0x7b5233, 0xd9b27a] as const;

const pick = <T>(from: readonly [T, ...T[]], i: number): T => from[i % from.length] ?? from[0];

export function picnic(kit: Kit, group: Group, groundAt: HeightAt): void {
  const { x, z, turn, blanket } = group;
  if (blanket !== null) rug(kit, [x, z], turn, blanket, groundAt);
  const seed = Math.round(Math.abs(x * 7 + z * 13));
  seatsOf(group).forEach((at, i) => {
    const own = turn + ((seed + i * 5) % 7) * 0.09 - 0.27;
    // Straight on the grass, somebody seen from behind looks sunk into it up to the waist.
    if (blanket === null) rug(kit, at, own, pick(TOWELS, seed + i), groundAt, 0.5);
    sitter(kit, at, own, groundAt, seed + i * 3);
  });
  if (blanket === null || !kit.isFine) return;
  // A basket, and whatever is in the cup.
  const basket = beside([x, z], turn, 1.05, -0.55);
  const y = groundAt(...basket);
  board(kit, basket, turn + 0.4, [0.24, 0.16], [y, y + 0.24], paint('paint', 0xb98a4f));
  board(kit, basket, turn + 0.4, [0.25, 0.09], [y + 0.24, y + 0.27], paint('paint', 0x8c6234));
  const cup = beside([x, z], turn, 0.02, 0.62);
  const under = groundAt(...cup) + 0.04;
  kit.turned(
    cup,
    [
      [0.032, under],
      [0.045, under + 0.12],
      [0, under + 0.125],
    ],
    6,
    paint('paint', 0xf4f0e6),
  );
}

/** A blanket that lies on the slope, with a stripe near either end; at half the size, a towel. */
function rug(kit: Kit, at: Place, turn: number, hex: number, groundAt: HeightAt, size = 1): void {
  const spot = (u: number, w: number): Spot => {
    const [x, z] = beside(at, turn, u * size, w * size);
    return [x, groundAt(x, z) + 0.05, z];
  };
  const bands = [-1.3, -1.05, -0.9, 0.9, 1.05, 1.3] as const;
  for (let i = 1; i < bands.length; i += 1) {
    const [u0, u1] = [bands[i - 1] ?? 0, bands[i] ?? 0];
    const look = paint('paint', i === 2 || i === 4 ? 0xf3ead2 : hex);
    for (const [w0, w1] of [
      [-1.35, -0.2],
      [-0.2, 0.95],
    ] as const) {
      kit.piece([spot(u0, w1), spot(u1, w1), spot(u1, w0), spot(u0, w0)], look);
    }
  }
}

/** Leaning back a little, with the knees up. */
function sitter(kit: Kit, at: Place, turn: number, groundAt: HeightAt, seed: number): void {
  const base = groundAt(...at) + 0.05;
  const spot = (u: number, up: number, w: number): Spot => {
    const [x, z] = beside(at, turn, u, w);
    // The feet are on the slope, and not on a floor.
    const y = up < 0.2 ? groundAt(x, z) + 0.05 : base;
    return [x, y + up, z];
  };
  const top = paint('paint', pick(TOPS, seed));
  const skin = paint('paint', pick(SKINS, seed >> 1));
  const hair = paint('paint', pick(HAIR, seed >> 2));
  const legs = paint('paint', pick(TROUSERS, seed >> 1));
  if (!kit.isFine) {
    board(kit, at, turn, [0.5, 0.2], [base, base + 0.62], top, [0, -0.1]);
    return;
  }
  // One body with corners that its parts share: two beams that lean differently leave a gap at the
  // waist and at the neck, and it is their backs one sees from the lawn.
  const waist = [
    [-0.02, 0.2, 0.19, -0.2],
    [0.2, 0.18, 0.1, -0.22],
    [0.75, 0.21, -0.12, -0.36],
  ] as const;
  const ringAt = ([up, half, front, back]: (typeof waist)[number]): readonly Spot[] =>
    [
      [-half, front],
      [half, front],
      [half, back],
      [-half, back],
    ].map(([u = 0, w = 0]): Spot => {
      const [x, z] = beside(at, turn, u, w);
      return [x, base + up, z];
    });
  const [seat, belt, shoulders] = [ringAt(waist[0]), ringAt(waist[1]), ringAt(waist[2])];
  for (let i = 0; i < 4; i += 1) {
    const next = (i + 1) % 4;
    for (const [low, high, look] of [
      [seat, belt, legs],
      [belt, shoulders, top],
    ] as const) {
      const [p, q, r, t] = [low[i], low[next], high[next], high[i]];
      if (p && q && r && t) kit.piece([p, q, r, t], look);
    }
  }
  kit.level(
    shoulders.map(([x, , z]): Place => [x, z]),
    base + 0.75,
    top,
  );
  const [hx, hz] = beside(at, turn, 0, -0.22);
  const head = base + 0.76;
  kit.turned(
    [hx, hz],
    [
      [0.055, head - 0.05],
      [0.06, head + 0.01],
      [0.105, head + 0.07],
      [0.115, head + 0.17],
      [0.08, head + 0.27],
      [0, head + 0.29],
    ],
    8,
    skin,
  );
  // Hair on the top and at the back, or a hat against the sun.
  const [bx, bz] = beside(at, turn, 0, -0.255);
  const hasHat = seed % 4 === 1;
  kit.turned(
    hasHat ? [hx, hz] : [bx, bz],
    hasHat
      ? [
          [0.21, head + 0.2],
          [0.125, head + 0.215],
          [0.11, head + 0.33],
          [0, head + 0.34],
        ]
      : [
          [0.09, head + 0.02],
          [0.128, head + 0.12],
          [0.125, head + 0.23],
          [0.07, head + 0.31],
          [0, head + 0.325],
        ],
    8,
    hasHat ? paint('paint', 0xead9ae) : hair,
  );
  const isPhoto = seed % 3 === 0;
  for (const side of [-1, 1]) {
    const knee = spot(side * 0.13, 0.46, 0.4);
    beam(kit, spot(side * 0.1, 0.22, 0), knee, 0.075, legs);
    beam(kit, knee, spot(side * 0.12, 0.05, 0.66), 0.062, legs);
    const foot = beside(at, turn, side * 0.12, 0.72);
    const ground = groundAt(...foot);
    const shoe = paint('paint', pick([0xf1eee6, 0x2b2b2e, 0xc8432f], seed));
    board(kit, foot, turn, [0.05, 0.13], [ground, ground + 0.12], shoe);
    // Hands in the grass behind, or up with a telephone that looks at the houses.
    const shoulder = spot(side * 0.235, 0.69, -0.23);
    const elbow = isPhoto ? spot(side * 0.25, 0.55, 0) : spot(side * 0.33, 0.4, -0.42);
    const hand = isPhoto ? spot(side * 0.06, 0.82, 0.16) : spot(side * 0.3, 0.05, -0.5);
    beam(kit, shoulder, elbow, 0.055, top);
    beam(kit, elbow, hand, 0.04, skin);
  }
  if (isPhoto) {
    const [px, pz] = beside(at, turn, 0, 0.18);
    const y = base + 0.8;
    board(kit, [px, pz], turn, [0.085, 0.008], [y, y + 0.09], paint('paint', 0x17181c));
  }
}

/** Standing with its nose up, or lying down when it has been running. */
export function dog(kit: Kit, at: Place, turn: number, groundAt: HeightAt, seed: number): void {
  const isLying = seed % 3 === 0;
  const fur = paint('paint', pick(FUR, seed));
  const y = groundAt(...at) - (isLying ? 0.24 : 0);
  const spot = (u: number, up: number, w: number): Spot => {
    const [x, z] = beside(at, turn, u, w);
    return [x, y + up, z];
  };
  if (!kit.isFine) return;
  board(kit, at, turn, [0.115, 0.31], [y + 0.32, y + 0.56], fur);
  board(kit, at, turn, [0.09, 0.12], [y + 0.56, y + 0.78], fur, [0, 0.36]);
  board(kit, at, turn, [0.05, 0.08], [y + 0.57, y + 0.67], fur, [0, 0.54]);
  board(kit, at, turn, [0.03, 0.015], [y + 0.63, y + 0.68], paint('paint', 0x171415), [0, 0.63]);
  const ears = paint('paint', pick(FUR, seed + 1));
  for (const u of [-0.095, 0.095]) {
    board(kit, at, turn, [0.018, 0.05], [y + 0.62, y + 0.8], ears, [u, 0.32]);
    if (isLying) continue;
    for (const w of [-0.24, 0.24]) beam(kit, spot(u, 0, w), spot(u, 0.36, w), 0.035, fur);
  }
  if (isLying) {
    // Without its paws before it and its haunches beside it, a lying dog is a box with a head.
    for (const side of [-1, 1]) {
      const paw = beside(at, turn, side * 0.075, 0.45);
      const ground = groundAt(...paw);
      board(kit, paw, turn, [0.035, 0.2], [ground, ground + 0.08], fur);
      const haunch = beside(at, turn, side * 0.135, -0.18);
      const under = groundAt(...haunch);
      board(kit, haunch, turn, [0.05, 0.13], [under, under + 0.22], fur);
      const foot = beside(at, turn, side * 0.165, -0.02);
      board(kit, foot, turn, [0.035, 0.1], [groundAt(...foot), groundAt(...foot) + 0.07], fur);
    }
  }
  beam(kit, spot(0, 0.5, -0.3), spot(0.04, 0.74, -0.52), 0.028, fur);
  const collar = paint('paint', 0xc8432f);
  board(kit, at, turn, [0.1, 0.03], [y + 0.55, y + 0.62], collar, [0, 0.27]);
}
