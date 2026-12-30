/**
 * How a full body holds itself in place of a simple figure: the same angles, limb by limb, so that
 * nothing moves when the one is put in the other's stead.
 *
 * A simple figure has one piece to a limb and swings it from the shoulder or the hip. A body has
 * elbows and knees, which are given just enough of a bend not to look like sticks.
 */

import { Vector3 } from 'three';

import type { Extra, ExtraDoing } from './extras.js';

/** Hips of a figure over the nought it is built from, at full size. */
export const FIGURE_HIPS_M = 0.88;

const [ARM_L, ARM_R, LEG_L, LEG_R] = [2, 3, 4, 5] as const;

/** What the clips of a full body do better than any puppet does. */
const OWN_LEGS: ReadonlySet<ExtraDoing> = new Set([
  'walk',
  'jog',
  'stand',
  'look',
  'throw',
  'play',
  'juggle',
  'serve',
  'kite',
]);
const OWN_ARMS: ReadonlySet<ExtraDoing> = new Set(['walk', 'jog', 'stand']);

/** How much further than the upper arm the forearm comes up. */
const ELBOW: Readonly<Partial<Record<ExtraDoing, number>>> = Object.freeze({
  play: 1.15,
  drum: 0.6,
  dance: 0.7,
  'tai-chi': 0.5,
  ride: 0.25,
  skate: 0.7,
  lounge: 0,
  lie: 0.9,
  serve: 0.6,
});

/** Stays where he is while he talks: somebody in a chair, on a blanket, a saddle or in a boat. */
export function isBound(extra: Extra): boolean {
  return extra.isSeated || extra.doing === 'ride' || extra.doing === 'row';
}

/** The eight directions, in the frame of the body: x to their left, y up, z ahead. */
export interface Limbs {
  readonly leftUpper: Vector3;
  readonly leftFore: Vector3;
  readonly rightUpper: Vector3;
  readonly rightFore: Vector3;
  readonly leftThigh: Vector3;
  readonly leftShin: Vector3;
  readonly rightThigh: Vector3;
  readonly rightShin: Vector3;
  hasArms: boolean;
  hasLegs: boolean;
}

export function createLimbs(): Limbs {
  const v = (): Vector3 => new Vector3(0, -1, 0);
  return {
    leftUpper: v(),
    leftFore: v(),
    rightUpper: v(),
    rightFore: v(),
    leftThigh: v(),
    leftShin: v(),
    rightThigh: v(),
    rightShin: v(),
    hasArms: false,
    hasLegs: false,
  };
}

/** Swung forward and then out, in the order that `park/puppets.ts` has them. */
function turned(to: Vector3, x: number, y: number, z: number, swing: number, out: number): void {
  const [ss, cs] = [Math.sin(swing), Math.cos(swing)];
  const [sa, ca] = [Math.sin(out), Math.cos(out)];
  const down = y * cs + z * ss;
  to.set(x * ca - down * sa, x * sa + down * ca, z * cs - y * ss).normalize();
}

export function limbsOf(extra: Extra, to: Limbs): Limbs {
  const { swing, out, doing, isSeated } = extra;
  to.hasArms = !OWN_ARMS.has(doing);
  to.hasLegs = isSeated || !OWN_LEGS.has(doing);
  const elbow = ELBOW[doing] ?? 0.35;
  for (const side of [1, -1] as const) {
    const [arm, leg] = side > 0 ? [ARM_L, LEG_L] : [ARM_R, LEG_R];
    const [upper, fore] = side > 0 ? [to.leftUpper, to.leftFore] : [to.rightUpper, to.rightFore];
    // Behind him to lean on, an arm is straight.
    const bend = swing[arm]! < -0.3 ? 0 : elbow;
    turned(upper, side * (doing === 'dance' ? 0.7 : 0.1), -1, 0, swing[arm]!, out[arm]!);
    // What is held up before the chest has the hands together.
    const isTogether = doing === 'play' || doing === 'ride';
    const inward = side * (isTogether ? -0.12 : doing === 'dance' ? 0.4 : 0.03);
    turned(fore, inward, -1, 0, swing[arm]! + bend, out[arm]!);
    const [thigh, shin] = side > 0 ? [to.leftThigh, to.leftShin] : [to.rightThigh, to.rightShin];
    if (isSeated) {
      // On a bench the feet are drawn in a little, or they would go through the floor.
      const isOnBench = doing === 'sit' || doing === 'drum';
      turned(thigh, side * 0.18, isOnBench ? -0.05 : -0.16, 0.34, swing[leg]!, out[leg]!);
      turned(shin, side * 0.009, -0.4, isOnBench ? -0.17 : -0.08, swing[leg]!, out[leg]!);
    } else {
      // On the pedals the knee is high and the shin comes back under it.
      const knee = doing === 'ride' ? 0.95 : 0.14;
      turned(thigh, side * 0.03, -1, 0, swing[leg]! + knee * 0.5, out[leg]!);
      turned(shin, side * 0.03, -1, 0, swing[leg]! - knee * 0.5, out[leg]!);
    }
  }
  return to;
}
