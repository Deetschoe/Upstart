/** The animals of the park that nobody keeps in a paddock, and the dogs: a few parts each. */

import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, strut } from '../sights/shapes.js';
import { paint } from './parts.js';
import type { Body } from './puppets.js';

/** The parts of a dog and of a coyote, in order. */
export const [BODY, HEAD, TAIL, FORE_L, FORE_R, HIND_L, HIND_R] = [0, 1, 2, 3, 4, 5, 6] as const;

interface Coat {
  readonly back: number;
  readonly belly: number;
  readonly legs: number;
  /** Height of the back, metres. */
  readonly high: number;
  readonly stout: number;
  readonly ears: 'up' | 'down';
  /** How thick the tail is. */
  readonly tail: number;
  readonly collar?: number;
}

export function fourLegs(coat: Coat): Body {
  const { high: h, stout } = coat;
  const [back, belly, legs, nose] = [coat.back, coat.belly, coat.legs, 0x1d1917].map(paint) as [ReturnType<typeof paint>, ReturnType<typeof paint>, ReturnType<typeof paint>, ReturnType<typeof paint>]; // prettier-ignore
  const w = 0.11 * stout;
  return {
    joints: [[0, h * 0.7, 0], [0, h * 0.92, 0.3], [0, h * 0.9, -0.33], [w * 0.8, h * 0.68, 0.24], [-w * 0.8, h * 0.68, 0.24], [w * 0.8, h * 0.72, -0.26], [-w * 0.8, h * 0.72, -0.26]], // prettier-ignore
    build(b: PlaceBuilder, mark): void {
      ball(b, 0, h * 0.8, 0.16, [w * 1.15, h * 0.26, 0.24], back, 6, 4);
      ball(b, 0, h * 0.82, -0.16, [w, h * 0.2, 0.26], back, 6, 4);
      ball(b, 0, h * 0.72, 0.06, [w * 0.9, h * 0.18, 0.28], belly, 5, 3);
      mark();
      strut(b, [0, h * 0.88, 0.26], [0, h * 1.16, 0.42], w * 1.25, back, 4);
      if (coat.collar !== undefined)
        strut(b, [0, h * 1.0, 0.32], [0, h * 1.06, 0.36], w * 1.55, paint(coat.collar), 4);
      ball(b, 0, h * 1.22, 0.46, [w * 0.82, h * 0.15, 0.12], back, 6, 4);
      strut(b, [0, h * 1.18, 0.52], [0, h * 1.14, 0.68], w * 0.8, belly, 4);
      ball(b, 0, h * 1.17, 0.69, [0.025, 0.022, 0.02], nose, 4, 2);
      for (const s of [1, -1]) {
        ball(b, s * w * 0.5, h * 1.27, 0.545, [0.014, 0.014, 0.014], nose, 4, 2);
        const root: Point = [s * w * 0.55, h * 1.32, 0.42];
        const tip: Point = coat.ears === 'up' ? [s * w * 0.75, h * 1.56, 0.42] : [s * w * 1.05, h * 1.14, 0.44]; // prettier-ignore
        strut(b, root, tip, 0.055, coat.ears === 'up' ? back : legs, 3);
      }
      mark();
      strut(b, [0, h * 0.9, -0.36], [0, h * 0.72, -0.56], coat.tail, back, 4);
      strut(b, [0, h * 0.73, -0.55], [0, h * 0.62, -0.72], coat.tail * 0.7, coat.ears === 'up' ? nose : belly, 4); // prettier-ignore
      mark();
      for (const [s, z] of [
        [1, 0.24],
        [-1, 0.24],
        [1, -0.26],
        [-1, -0.26],
      ] as const) {
        // prettier-ignore
        strut(b, [s * w * 0.8, h * 0.74, z], [s * w * 0.8, h * 0.36, z - 0.02], 0.085 * stout, z > 0 ? legs : back, 4); // prettier-ignore
        strut(b, [s * w * 0.8, h * 0.4, z - 0.02], [s * w * 0.8, 0, z], 0.05 * stout, legs, 4);
        b.box(s * w * 0.8, 0, z + 0.02, 0.06, 0.035, 0.09, legs);
        mark();
      }
    },
  };
}

/** Its body, its head, and the tail that is as big as both. */
export const SQUIRREL: Body = {
  joints: [[0, 0.04, -0.06], [0, 0.14, 0.09], [0, 0.07, -0.1]], // prettier-ignore
  build(b, mark): void {
    const [fur, pale, tail] = [paint(0x8d7058), paint(0xe3d3bd), paint(0xa18a74)];
    ball(b, 0, 0.09, -0.02, [0.05, 0.065, 0.1], fur, 6, 4);
    ball(b, 0, 0.075, 0.03, [0.036, 0.045, 0.07], pale, 5, 3);
    for (const s of [1, -1]) {
      strut(b, [s * 0.03, 0.08, 0.06], [s * 0.028, 0, 0.09], 0.022, fur, 3);
      strut(b, [s * 0.042, 0.06, -0.06], [s * 0.045, 0, -0.03], 0.035, fur, 3);
    }
    mark();
    ball(b, 0, 0.16, 0.12, [0.036, 0.036, 0.05], fur, 6, 4);
    for (const s of [1, -1]) {
      strut(b, [s * 0.022, 0.185, 0.1], [s * 0.028, 0.222, 0.095], 0.018, fur, 3);
      ball(b, s * 0.031, 0.168, 0.14, [0.008, 0.009, 0.009], paint(0x171310), 4, 2);
    }
    mark();
    ball(b, 0, 0.13, -0.15, [0.035, 0.09, 0.045], tail, 5, 4);
    ball(b, 0, 0.23, -0.17, [0.042, 0.07, 0.05], tail, 5, 4);
    mark();
  },
};

const heronHead = (b: PlaceBuilder, y: number, z: number): void => {
  ball(b, 0, y, z, [0.04, 0.045, 0.08], paint(0xe9ecec), 5, 3);
  strut(b, [0, y + 0.035, z + 0.04], [0, y + 0.02, z - 0.17], 0.03, paint(0x20262c), 3);
  strut(b, [0, y - 0.005, z + 0.06], [0, y - 0.02, z + 0.24], 0.028, paint(0xd9a441), 3);
};

/** As it stands and waits: its legs and body, and the neck that strikes. */
export const HERON_AT_REST: Body = {
  joints: [[0, 0.62, 0], [0, 0.78, 0.14]], // prettier-ignore
  build(b, mark): void {
    const [blue, slate, pale] = [paint(0x7f93a3), paint(0x4d5c69), paint(0xdfe3e2)];
    for (const s of [0.05, -0.05]) strut(b, [s, 0, 0.02], [s, 0.6, 0], 0.024, paint(0x8a7a58), 3);
    ball(b, 0, 0.72, -0.02, [0.12, 0.13, 0.25], blue, 7, 4);
    strut(b, [0, 0.72, -0.16], [0, 0.58, -0.42], 0.13, slate, 4);
    mark();
    strut(b, [0, 0.76, 0.14], [0, 0.95, 0.27], 0.075, pale, 4);
    strut(b, [0, 0.93, 0.27], [0, 1.14, 0.19], 0.058, pale, 4);
    strut(b, [0, 1.12, 0.19], [0, 1.27, 0.25], 0.05, pale, 4);
    heronHead(b, 1.29, 0.28);
    mark();
  },
};

/** On its way: its neck drawn in, its legs out behind, and two great wings. */
export const HERON_ON_THE_WING: Body = {
  joints: [[0, 0, 0], [0.08, 0.03, 0], [-0.08, 0.03, 0]], // prettier-ignore
  build(b, mark): void {
    const [blue, slate, pale] = [paint(0x7f93a3), paint(0x4d5c69), paint(0xdfe3e2)];
    ball(b, 0, 0, 0, [0.11, 0.11, 0.27], blue, 6, 4);
    strut(b, [0, 0.0, 0.2], [0, -0.05, 0.36], 0.09, pale, 4);
    heronHead(b, 0.03, 0.4);
    for (const s of [0.04, -0.04]) strut(b, [s, 0, -0.2], [s, -0.02, -0.75], 0.022, paint(0x8a7a58), 3); // prettier-ignore
    mark();
    for (const s of [1, -1]) {
      const [a, c, d, e, f] = [
        [s * 0.06, 0.04, 0.16],
        [s * 0.06, 0.03, -0.2],
        [s * 0.5, 0.1, 0.2],
        [s * 0.5, 0.08, -0.22],
        [s * 0.95, 0.04, -0.06],
      ] as readonly Point[] as [Point, Point, Point, Point, Point];
      for (const isOver of [true, false]) {
        const face = (p: Point, q: Point, r: Point, wears: typeof blue): void => {
          if (isOver === s > 0) b.triangle(p, q, r, wears);
          else b.triangle(p, r, q, wears);
        };
        face(a, d, e, isOver ? blue : pale);
        face(a, e, c, isOver ? blue : pale);
        face(d, f, e, slate);
      }
      mark();
    }
  },
};

/** A mallard: he has the green head, she does not. */
export const duck = (isDrake: boolean): Body => ({
  joints: [[0, 0.02, 0], [0, 0.1, 0.13]], // prettier-ignore
  build(b, mark): void {
    const [side, breast, tail] = isDrake
      ? [paint(0xb9b8b0), paint(0x6b4632), paint(0x2b2b2d)]
      : [paint(0x9a7c56), paint(0x8b6b48), paint(0x6e5338)];
    ball(b, 0, 0.05, -0.02, [0.09, 0.075, 0.18], side, 7, 4);
    ball(b, 0, 0.055, 0.1, [0.075, 0.07, 0.08], breast, 6, 3);
    strut(b, [0, 0.07, -0.17], [0, 0.12, -0.26], 0.07, tail, 3);
    mark();
    const head = paint(isDrake ? 0x1f6b48 : 0x8b6b48);
    strut(b, [0, 0.08, 0.13], [0, 0.2, 0.16], 0.055, head, 4);
    ball(b, 0, 0.22, 0.17, [0.042, 0.042, 0.055], head, 6, 4);
    b.box(0, 0.195, 0.24, 0.036, 0.018, 0.07, paint(isDrake ? 0xe0b83c : 0xcf8a3a));
    if (isDrake) strut(b, [0, 0.105, 0.135], [0, 0.125, 0.14], 0.066, paint(0xf1f1ec), 4);
    mark();
  },
});

/** The disc of a dog that has one. */
export const DISC: Body = {
  joints: [[0, 0, 0]],
  build(b, mark): void {
    b.tin(0, -0.015, 0, 0.13, 0.12, 0.03, paint(0xf2603a), { sides: 10 });
    mark();
  },
};
