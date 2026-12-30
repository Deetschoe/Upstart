/** What the people of the street do with their arms and legs. Everything is a function of time. */

import { BONES } from './folk-shapes.js';
import type { Limb, Pose } from './folk.js';

const HAND_M = 0.27;

/** 0 to 1 and back in the course of `every` seconds, resting at 0 for all but `share` of it. */
export function everySo(t: number, every: number, share: number): number {
  const at = (((t / every) % 1) + 1) % 1;
  if (at >= share) return 0;
  const s = at / share;
  return Math.min(1, Math.min(s, 1 - s) * 5);
}
export const smooth = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

/** Bends two bones so that their end is `ahead` and `down` from where they hang. */
function bendTo(limb: Limb, a: number, b: number, ahead: number, down: number, knee: 1 | -1): void {
  const far = Math.min(a + b - 0.005, Math.max(0.08, Math.hypot(ahead, down)));
  const between = Math.acos((a * a + b * b - far * far) / (2 * a * b));
  const off = Math.acos((a * a + far * far - b * b) / (2 * a * far));
  limb.fore = Math.atan2(ahead, down) + knee * off;
  limb.bend = Math.PI - between;
}
/** Puts a foot somewhere, measured from the hip. */
export function step(limb: Limb, ahead: number, down: number): void {
  bendTo(limb, BONES.thigh, BONES.shin, ahead, down, 1);
}
/** Puts a hand somewhere, measured from the shoulder of a body that leans `lean`. */
export function reach(limb: Limb, ahead: number, down: number, lean = 0): void {
  bendTo(limb, BONES.upperArm, HAND_M, ahead, down, -1);
  limb.fore += lean;
  // The arms are drawn a little bent already.
  limb.bend -= 0.12;
}

function rest(pose: Pose): void {
  pose.drop = pose.shift = pose.lean = pose.twist = pose.tilt = pose.look = pose.up = 0;
  for (const limb of [pose.left, pose.right, pose.legLeft, pose.legRight]) {
    limb.fore = limb.out = limb.turn = limb.bend = 0;
  }
}

/** Standing about: weight from one leg to the other, and a look round. */
export function stand(pose: Pose, t: number, seed: number): void {
  rest(pose);
  const s = t + seed * 7.3;
  const sway = Math.sin(s * 0.45 + seed);
  pose.tilt = sway * 0.025;
  pose.lean = 0.02 + Math.sin(s * 1.5) * 0.008;
  pose.look = Math.sin(s * 0.31) * 0.3 + Math.sin(s * 0.83 + seed) * 0.2;
  pose.up = Math.sin(s * 0.23) * 0.06 - 0.04;
  pose.left.fore = 0.06 + Math.sin(s * 0.7) * 0.05;
  pose.right.fore = 0.06 + Math.cos(s * 0.6) * 0.05;
  pose.left.bend = pose.right.bend = 0.15;
  pose.legLeft.out = pose.legRight.out = 0.05;
  if (sway > 0) pose.legRight.bend = sway * 0.16;
  else pose.legLeft.bend = -sway * 0.16;
  pose.legLeft.fore = pose.legLeft.bend * 0.5;
  pose.legRight.fore = pose.legRight.bend * 0.5;
}

/** A cup in the right hand, held at the chest and drunk from now and then. */
export function hold(pose: Pose, t: number, seed: number): void {
  const sip = smooth(everySo(t + seed * 5, 11 + (seed % 4), 0.2));
  pose.right.fore = 0.25 + sip * 0.75;
  pose.right.bend = 1.35 + sip * 0.75;
  pose.right.turn = 0.35 + sip * 0.3;
  pose.up += sip * 0.16;
  pose.look *= 1 - sip;
}

/** An ice cream in the right hand, up to the mouth again before it runs. */
export function lick(pose: Pose, t: number, seed: number): void {
  const up = smooth(everySo(t + seed * 1.7, 3.4 + (seed % 5) * 0.35, 0.5));
  pose.right.fore = 0.35 + up * 0.7;
  pose.right.bend = 1.3 + up * 0.8;
  pose.right.turn = 0.3 + up * 0.35;
  pose.right.out = 0;
  pose.look *= 1 - up;
  pose.up += up * (0.02 + Math.sin(t * 7 + seed) * 0.05);
}

/** Come on, go through: a step back, and an arm out along the way. */
export function wave(pose: Pose, t: number, much: number, isLeft: boolean): void {
  const how = smooth(much);
  const arm = isLeft ? pose.left : pose.right;
  pose.look *= 1 - how;
  pose.up += how * 0.08;
  pose.lean += how * 0.07;
  pose.twist += how * (isLeft ? 0.12 : -0.12);
  arm.out += how * (0.95 + Math.sin(t * 3.4) * 0.16);
  arm.fore += how * (0.45 + Math.sin(t * 3.4) * 0.12);
  arm.bend += how * (0.35 - Math.sin(t * 3.4) * 0.2);
}

/** Hands that help with the telling. `much` is 0 while the other one has the word. */
export function tell(pose: Pose, t: number, seed: number, much: number): void {
  if (much <= 0) return;
  const s = t * 2.6 + seed;
  pose.left.fore += much * (0.45 + Math.sin(s) * 0.3);
  pose.left.bend += much * (1.1 + Math.sin(s * 1.3) * 0.4);
  pose.left.turn = much * Math.sin(s * 0.9) * 0.4;
  pose.up += much * Math.sin(s * 1.7) * 0.05;
  pose.lean += much * 0.05;
}

/** On a chair, forearms on the table in front. */
export function sit(pose: Pose, t: number, seed: number, seatM = 0.46): void {
  stand(pose, t, seed);
  pose.tilt = 0;
  pose.drop = BONES.hip - seatM - 0.085;
  pose.lean = 0.12 + Math.sin(t * 0.37 + seed) * 0.05;
  for (const [n, leg] of [pose.legLeft, pose.legRight].entries()) {
    leg.fore = 1.46;
    leg.bend = 1.42 + n * 0.16 + Math.sin(seed) * 0.1;
    leg.out = 0.1;
  }
  for (const arm of [pose.left, pose.right]) {
    reach(arm, 0.36, 0.24, pose.lean);
    arm.turn = 0.3;
  }
}

/** @param phase In steps: one whole is a left and a right. */
export function walk(pose: Pose, phase: number, stride = 1): void {
  rest(pose);
  const s = phase * Math.PI * 2;
  pose.drop = (0.018 + Math.cos(s * 2) * 0.014) * stride;
  pose.lean = 0.05 * stride;
  pose.twist = Math.sin(s) * 0.07 * stride;
  for (const [leg, at] of [[pose.legLeft, s], [pose.legRight, s + Math.PI]] as const) {
    leg.fore = (Math.sin(at) * 0.42 + 0.06) * stride;
    leg.bend = (0.1 + Math.max(0, Math.cos(at)) * 0.85) * stride;
  } // prettier-ignore
  for (const [arm, at] of [[pose.left, s + Math.PI], [pose.right, s]] as const) {
    arm.fore = Math.sin(at) * 0.36 * stride;
    arm.bend = 0.2 + Math.max(0, Math.sin(at)) * 0.3 * stride;
  } // prettier-ignore
}

/** Where a rider sits on the bicycle of `beasts.ts`, and where its pedals and bar are. */
const SADDLE = Object.freeze({ y: 0.965, z: -0.24 });
const CRANK = Object.freeze({ y: 0.34, z: -0.08, r: 0.15 });
const BAR = Object.freeze({ y: 0.98, z: 0.31 });

/**
 * @param turn Of the pedals, in radians.
 * @param lean Over the bar: 0.5 to look about, and a good deal more to get somewhere.
 */
export function ride(pose: Pose, turn: number, t: number, lean = 0.5): void {
  rest(pose);
  pose.drop = BONES.hip - SADDLE.y;
  pose.shift = SADDLE.z;
  pose.lean = lean;
  pose.up = lean * 0.76;
  pose.look = Math.sin(t * 0.4) * 0.2;
  for (const [leg, at] of [[pose.legLeft, turn], [pose.legRight, turn + Math.PI]] as const) {
    const [y, z] = [CRANK.y + Math.cos(at) * CRANK.r, CRANK.z + Math.sin(at) * CRANK.r];
    step(leg, z - SADDLE.z, SADDLE.y - y - 0.06);
  } // prettier-ignore
  const up = SADDLE.y + BONES.shoulder * Math.cos(pose.lean);
  const ahead = SADDLE.z + BONES.shoulder * Math.sin(pose.lean);
  for (const arm of [pose.left, pose.right]) reach(arm, BAR.z - ahead, up - BAR.y, pose.lean);
}

/** The guitar of `folk-shapes.ts`: his left on the neck, his right going over the strings. */
export function strum(pose: Pose, t: number, isPlaying: boolean): void {
  stand(pose, t, 2);
  const s = t * 5.2;
  pose.lean = 0.06 + (isPlaying ? Math.sin(s / 2) * 0.02 : 0);
  pose.tilt = isPlaying ? Math.sin(s / 4) * 0.035 : 0;
  pose.look = 0.25 + Math.sin(t * 0.4) * 0.25;
  pose.up = isPlaying ? -0.12 + Math.sin(s / 2) * 0.05 : 0;
  pose.left.fore = 0.62;
  pose.left.out = 0.5;
  pose.left.bend = 1.35;
  pose.left.turn = -0.5;
  pose.right.fore = 0.3;
  pose.right.out = 0.18;
  pose.right.bend = 1.15 + (isPlaying ? Math.sin(s) * 0.18 : 0);
  pose.right.turn = 0.75;
}

/** Bent over to something at the height `eyeM`, one hand by it and the other on a knee. */
export function peer(pose: Pose, t: number, much: number, eyeM: number): void {
  const how = smooth(much);
  pose.lean += how * (0.35 + (1.6 - eyeM) * 1.3);
  pose.shift -= how * 0.12;
  pose.drop += how * 0.05;
  pose.look *= 1 - how;
  pose.up += how * (0.5 - (1.6 - eyeM) * 0.4 + Math.sin(t * 0.9) * 0.02);
  pose.legLeft.fore = pose.legRight.fore = how * 0.3;
  pose.legLeft.bend = pose.legRight.bend = how * 0.42;
  pose.left.fore += how * 0.9;
  pose.left.bend += how * 0.9;
  pose.right.fore += how * 0.75;
  pose.right.bend += how * 0.25;
}

/** Upright again and a step back, hands to the head: it is really there. */
export function marvel(pose: Pose, t: number, much: number): void {
  const how = smooth(much);
  pose.lean -= how * 0.1;
  pose.up += how * (0.5 + Math.sin(t * 3) * 0.04);
  pose.look *= 1 - how;
  for (const [arm, off] of [[pose.left, 0], [pose.right, 0.7]] as const) {
    arm.fore += how * (1.35 + Math.sin(t * 5 + off) * 0.06);
    arm.out += how * 0.35;
    arm.bend += how * 1.75;
    arm.turn += how * 0.35;
  } // prettier-ignore
}

/** One arm up at the sky, and the eyes after it. */
export function point(pose: Pose, t: number, much: number): void {
  const how = smooth(much);
  pose.up += how * 0.55;
  pose.look *= 1 - how;
  pose.right.fore += how * (2.25 + Math.sin(t * 1.1) * 0.04);
  pose.right.bend *= 1 - how;
  pose.right.out += how * 0.1;
}

/** @param phase In steps, as {@link walk}. */
export function trot(pose: Pose, phase: number, t: number): void {
  rest(pose);
  const s = phase * Math.PI * 2;
  pose.drop = Math.cos(s * 2) * 0.008;
  pose.twist = Math.sin(t * 9) * 0.35;
  pose.tilt = 0.15;
  pose.up = Math.sin(s) * 0.04;
  pose.look = Math.sin(t * 0.6) * 0.35;
  pose.left.fore = pose.legRight.fore = Math.sin(s) * 0.5;
  pose.right.fore = pose.legLeft.fore = -Math.sin(s) * 0.5;
}

/** Sitting down to wait for somebody, with the tail going whenever `glad`. */
export function heel(pose: Pose, t: number, glad: number): void {
  rest(pose);
  pose.drop = 0.17;
  pose.lean = -0.42;
  pose.twist = Math.sin(t * 13) * 0.6 * glad;
  pose.tilt = -0.75;
  pose.look = Math.sin(t * 0.5) * 0.5 * (1 - glad * 0.7);
  pose.up = 0.05 + glad * 0.3;
  pose.legLeft.fore = pose.legRight.fore = 1.35;
  pose.legLeft.out = pose.legRight.out = 0.1;
}
