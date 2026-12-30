/**
 * The one thing in an office that moves by itself: a robot that takes a tip, visits its plates and
 * comes back for the next one. It does so at any hour, whether or not somebody is looking.
 */

import type { BufferGeometry } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';

/** Where its column stands on the bench, seen by somebody in front of it, and how high its arm is. */
export const ARM_AT = Object.freeze({ x: 0.46, y: 1.4, z: -0.06 });
/** From the column to the tips. */
export const REACH_M = 0.62;

const DARK = 0x2c2a2b;
const GLASS = 0xcfe2e4;

interface Stop {
  /** Turned this far from pointing along the bench, towards whoever is watching. */
  readonly turnRad: number;
  readonly downM: number;
}

export interface ArmPose extends Stop {
  /** For which of its stops it is on its way or at work. */
  readonly stop: number;
}

/** The box of tips, and then two plates, one behind the other, twice. */
export const ARM_STOPS: readonly Stop[] = Object.freeze([
  { turnRad: -0.34, downM: 0.07 },
  { turnRad: 0.13, downM: 0.1 },
  { turnRad: 0.43, downM: 0.1 },
  { turnRad: 0.13, downM: 0.1 },
  { turnRad: 0.43, downM: 0.1 },
]);
/** Seconds for one stop: first the turn, then down, a moment there, and up again. */
const STOP_S = 2.4;
const [TURN, DOWN, THERE] = [0.38, 0.55, 0.8];

const ease = (t: number): number => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** Where it is after so many seconds. It never begins anywhere: it has been at it since four. */
export function armPose(seconds: number): ArmPose {
  const at = Math.max(0, seconds) / STOP_S;
  const stop = Math.floor(at) % ARM_STOPS.length;
  const part = at - Math.floor(at);
  const to = ARM_STOPS[stop] ?? { turnRad: 0, downM: 0 };
  const from = ARM_STOPS[(stop + ARM_STOPS.length - 1) % ARM_STOPS.length] ?? to;
  const down = ease((part - TURN) / (DOWN - TURN)) - ease((part - THERE) / (1 - THERE));
  return {
    stop,
    turnRad: from.turnRad + (to.turnRad - from.turnRad) * ease(part / TURN),
    downM: to.downM * down,
  };
}

/** The arm alone, about the column it turns on. */
export function buildArm(accent: number): BufferGeometry {
  const b = new PlaceBuilder();
  b.tin(0, -0.06, 0, 0.095, 0.085, 0.16, { hex: DARK }, { sides: 10 });
  b.box(-REACH_M / 2, 0, 0, REACH_M, 0.075, 0.085, { hex: 0xf1f3f3 });
  b.box(-REACH_M / 2, 0.075, 0, REACH_M * 0.6, 0.02, 0.04, { hex: accent });
  b.tin(-REACH_M, -0.04, 0, 0.065, 0.065, 0.16, { hex: DARK }, { sides: 8 });
  b.box(-REACH_M, -0.3, 0, 0.05, 0.27, 0.05, { hex: accent });
  b.panel(-REACH_M, -0.16, 0.027, 0.02, 0.06, { hex: 0x9fe3b4, glow: 1.2 });
  for (const tip of [-1, 0, 1]) {
    b.box(-REACH_M + tip * 0.022, -0.41, 0, 0.012, 0.12, 0.012, { hex: GLASS });
  }
  return b.build();
}
