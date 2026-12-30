/**
 * A face for somebody who is only ever a few boxes: eyes, brows and a mouth, sixteen triangles.
 * Whoever comes close gets a real one (`people/step-in.ts`). This is for the ones beyond that, who
 * would otherwise look back with nothing.
 */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';

export interface Front {
  /** The middle of the head. */
  readonly x?: number;
  readonly y: number;
  readonly z: number;
  /** Half of it across, up and ahead. */
  readonly half: readonly [x: number, y: number, z: number];
  /** `ball` of six sides, with an edge down the middle of the face, or the side of a box. */
  readonly isBox?: boolean;
  readonly skin: number;
  readonly hair: number;
}

const EYE: Paint = { hex: 0x1d1714 };
const WHITE: Paint = { hex: 0xf7f3ea };
/** Off the skin, so that the two do not fight for the same pixels. */
const LIFT_M = 0.004;

/** Somewhat of one colour in another. */
export function mixed(from: number, to: number, share: number): number {
  let hex = 0;
  for (const shift of [16, 8, 0]) {
    const [a, b] = [(from >> shift) & 255, (to >> shift) & 255];
    hex |= Math.round(a + (b - a) * share) << shift;
  }
  return hex;
}

export function paintFace(b: PlaceBuilder, front: Front): void {
  const { x = 0, y, z, half, isBox = false, skin, hair } = front;
  const [rx, ry, rz] = half;
  /** `u` across and `v` up, both from the middle and of half the head. */
  const at = (u: number, v: number, lift: number): [number, number, number] => {
    if (isBox) return [x + u * rx, y + v * ry, z + rz + lift];
    // Four rings from top to bottom: what is above the widest one leans in.
    const share = 1 - Math.abs(v) * 0.414;
    return [
      x + u * rx * 0.866 * share,
      y + v * ry,
      z + rz * (1 - Math.abs(u) * 0.5) * share + lift,
    ];
  };
  const patch = (
    [u0, u1]: readonly [number, number],
    [low, high]: readonly [number, number],
    paint: Paint,
    lift = LIFT_M,
    slant = 0,
  ): void =>
    b.quad(at(u0, low, lift), at(u1, low + slant, lift), at(u1, high + slant, lift), at(u0, high, lift), paint); // prettier-ignore
  const brow: Paint = { hex: mixed(hair, 0x1d1714, 0.35) };
  const lips: Paint = { hex: mixed(skin, 0x7a2320, 0.6) };
  for (const side of [1, -1] as const) {
    const pair = (near: number, far: number): readonly [number, number] =>
      side > 0 ? [near, far] : [-far, -near];
    patch(pair(0.2, 0.68), [0.02, 0.26], WHITE);
    patch(pair(0.32, 0.56), [0.02, 0.25], EYE, LIFT_M * 2);
    patch(pair(0.16, 0.74), [0.36, 0.46], brow);
    // Up a little at the corners. It costs nothing to be pleasant.
    const [low, high] = [-0.46, -0.37];
    if (side > 0) patch([0, 0.36], [low, high], lips, LIFT_M, 0.07);
    else patch([-0.36, 0], [low + 0.07, high + 0.07], lips, LIFT_M, -0.07);
  }
}
