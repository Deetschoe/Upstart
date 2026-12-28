/** The door itself: the one thing on a shopfront that moves, and the hole it hangs in. */

import { PlaceBuilder, type Paint } from './place-builder.js';

export const DOOR_W = 1.2;
export const DOOR_H = 2.3;
/** The windows either side, from the pavement up. The same on both sides of the wall. */
export const SILL = 0.6;
export const HEAD = 2.5;

/** As far as it goes: a little past square, out of the way of whoever is coming through. */
export const WIDE_OPEN_RAD = 1.66;
const SWING_RAD_PER_S = 4.6;

/**
 * Hinged at its own origin and closed along +x, with both faces drawn, so that the same leaf
 * hangs in the street and, turned round, in the room behind it.
 *
 * @param sign What hangs in the glass, if anything does.
 */
export function buildLeaf(hex: number, sign: Paint | null): ReturnType<PlaceBuilder['build']> {
  const b = new PlaceBuilder();
  const paint = { hex };
  const [w, h, d] = [DOOR_W - 0.02, DOOR_H - 0.03, 0.055];
  b.box(0.05, 0.02, 0, 0.1, h, d, paint);
  b.box(w - 0.05, 0.02, 0, 0.1, h, d, paint);
  b.box(w / 2, 0.02, 0, w - 0.2, 0.42, d, paint);
  b.box(w / 2, h - 0.1, 0, w - 0.2, 0.12, d, paint);
  b.box(w / 2, 1.02, 0, w - 0.2, 0.05, d, { hex: 0xd9b25c });
  for (const yaw of [0, Math.PI]) {
    b.at(w / 2, 0, 0, yaw, () => {
      if (sign !== null) b.panel(0, 1.55, 0.03, 0.56, 0.28, sign);
      b.box(yaw === 0 ? 0.44 : -0.44, 0.92, 0.06, 0.04, 0.4, 0.05, { hex: 0xd9b25c });
    });
  }
  return b.build();
}

/** From the door to the picture of the other side of the street. */
export const ACROSS_THE_STREET_M = 1.7;

/**
 * A yard of pavement out of the door, in room coordinates. Its own mesh, because it lies over the
 * floor's apron, and that is what a camera out in front of the room should see.
 */
export function buildPavement(night: boolean): ReturnType<PlaceBuilder['build']> {
  const b = new PlaceBuilder();
  const far = -ACROSS_THE_STREET_M;
  b.quad([-5.7, 0.012, -0.02], [5.7, 0.012, -0.02], [5.7, 0.012, far], [-5.7, 0.012, far], {
    hex: night ? 0x4a4d58 : 0xb9b5ab,
    glow: 1,
  });
  return b.build();
}

/** One step of the swing, towards open or shut. */
export function swing(atRad: number, open: boolean, deltaS: number): number {
  const to = open ? WIDE_OPEN_RAD : 0;
  const step = SWING_RAD_PER_S * deltaS;
  return atRad < to ? Math.min(to, atRad + step) : Math.max(to, atRad - step);
}
