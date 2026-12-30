/**
 * What the people who sit in the grass of the park all day have brought, and dogs. They themselves
 * move, and are put there by `layers/alamo-layer.ts`.
 */

import { type Kit, paint, type Spot } from './kit.js';
import type { HeightAt } from './park-ground.js';
import { beside, type Group, type Place, seedOf, seatsOf, turnOf } from './park-plan.js';
import { beam, board } from './timber.js';

const TOWELS = [0x4f9db0, 0xe0a23c, 0xc8606f] as const;
const FUR = [0xc08a4e, 0x2f2a28, 0xe9dfcc, 0x7b5233, 0xd9b27a] as const;

const pick = <T>(from: readonly [T, ...T[]], i: number): T => from[i % from.length] ?? from[0];

export function picnic(kit: Kit, group: Group, groundAt: HeightAt): void {
  const { x, z, turn, blanket } = group;
  if (blanket !== null) rug(kit, [x, z], turn, blanket, groundAt);
  const seed = seedOf(group);
  seatsOf(group).forEach((at, i) => {
    const own = turnOf(group, i);
    // Straight on the grass, somebody seen from behind looks sunk into it up to the waist.
    if (blanket === null) rug(kit, at, own, pick(TOWELS, seed + i), groundAt, 0.5);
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
