/**
 * What the kerbs have besides the city's own furniture, what flies off things that are hit, and
 * the birds. A few dozen triangles each, for the one batch `street-batch.ts` draws them in.
 *
 * As in `sf-furniture-shapes.ts`: standing on `y = 0`, facing `+z`.
 */

import type { BufferGeometry } from 'three';

import {
  bench,
  busShelter,
  litterBin,
  planter,
  Shape,
  streetLamp,
  type Point,
} from './sf-furniture-shapes.js';

const ENAMEL = 0xe9e6dc;
const IRON = 0x4a4f52;
const BURIED_M = 0.25;

/** A tube through a row of rings, along `y` for a thing that stands and along `z` for a bird. */
interface Ring {
  readonly at: number;
  /** Half the width and half the height of it. */
  readonly wide: number;
  readonly high: number;
  /** How far its middle is off the line. */
  readonly off?: number;
  /** The colour from here to the next ring. */
  readonly hex: number;
}

function loft(
  shape: Shape,
  along: 'y' | 'z',
  sides: number,
  rings: readonly Ring[],
  shiftX = 0,
): void {
  const corner = ({ at, wide, high, off = 0 }: Ring, side: number): Point => {
    const turn = ((side + 0.5) / sides) * Math.PI * 2;
    const a = Math.sin(turn) * wide;
    const b = Math.cos(turn) * high;
    // Turned the other way round with the axis, so that the outside stays the outside.
    return along === 'y' ? [a + shiftX, at, b + off] : [-a + shiftX, b + off, at];
  };
  for (let i = 1; i < rings.length; i += 1) {
    const low = rings[i - 1]!;
    const high = rings[i]!;
    for (let side = 0; side < sides; side += 1) {
      shape.quad(
        corner(low, side),
        corner(low, side + 1),
        corner(high, side + 1),
        corner(high, side),
        low.hex,
      );
    }
  }
}

/** Painted on one side and on the other, for anything as thin as paper. */
function sheet(shape: Shape, corners: readonly [Point, Point, Point], hex: number): void {
  shape.triangle(corners, hex);
  shape.triangle([corners[0], corners[2], corners[1]], hex);
}

/** White, with the cap in the colour of the main it is on, as they are in San Francisco. */
export function hydrant(cap: number): BufferGeometry {
  const shape = new Shape();
  loft(shape, 'y', 8, [
    { at: -BURIED_M, wide: 0.17, high: 0.17, hex: IRON },
    { at: 0.05, wide: 0.17, high: 0.17, hex: IRON },
    { at: 0.05, wide: 0.115, high: 0.115, hex: ENAMEL },
    { at: 0.54, wide: 0.105, high: 0.105, hex: ENAMEL },
    { at: 0.54, wide: 0.155, high: 0.155, hex: ENAMEL },
    { at: 0.6, wide: 0.155, high: 0.155, hex: cap },
    { at: 0.6, wide: 0.13, high: 0.13, hex: cap },
    { at: 0.72, wide: 0.085, high: 0.085, hex: cap },
    { at: 0.76, wide: 0.035, high: 0.035, hex: cap },
    { at: 0.82, wide: 0.035, high: 0.035, hex: cap },
    { at: 0.82, wide: 0, high: 0, hex: cap },
  ]);
  // The one the hose goes on, towards the road.
  loft(shape, 'z', 6, [
    { at: 0.08, wide: 0.075, high: 0.075, off: 0.4, hex: ENAMEL },
    { at: 0.17, wide: 0.075, high: 0.075, off: 0.4, hex: cap },
    { at: 0.17, wide: 0.09, high: 0.09, off: 0.4, hex: cap },
    { at: 0.215, wide: 0.09, high: 0.09, off: 0.4, hex: cap },
    { at: 0.215, wide: 0, high: 0, off: 0.4, hex: cap },
  ]);
  for (const side of [-1, 1]) {
    shape.box([side * 0.14, 0.42, 0], [0.05, 0.05, 0.05], ENAMEL);
    shape.box([side * 0.2, 0.42, 0], [0.022, 0.065, 0.065], cap);
  }
  return shape.build('lamp');
}

export function parkingMeter(): BufferGeometry {
  const shape = new Shape();
  shape.post([0, -BURIED_M, 0], [0, 1.08, 0], 0.035, 0.035, 5, 0x6d7478);
  loft(shape, 'y', 6, [
    { at: 1.05, wide: 0.05, high: 0.05, hex: 0x39454d },
    { at: 1.12, wide: 0.1, high: 0.085, hex: 0x39454d },
    { at: 1.36, wide: 0.11, high: 0.09, hex: 0x39454d },
    { at: 1.47, wide: 0.075, high: 0.06, hex: 0x5a6a73 },
    { at: 1.5, wide: 0, high: 0, hex: 0x5a6a73 },
  ]);
  // The side the driver reads is the pavement's.
  shape.box([0, 1.33, -0.085], [0.055, 0.045, 0.012], 0xb9d2b0, 0.35);
  shape.box([0, 1.2, -0.085], [0.05, 0.035, 0.01], 0xd8b13d);
  shape.box([0, 1.25, 0.08], [0.05, 0.07, 0.01], 0x3f8f58);
  return shape.build('lamp');
}

export function newspaperBox(paint: number): BufferGeometry {
  const shape = new Shape();
  for (const x of [-0.17, 0.17]) {
    shape.box([x, 0.1, 0], [0.025, 0.3, 0.16], IRON);
  }
  shape.box([0, 0.72, 0], [0.235, 0.32, 0.2], paint);
  shape.box([0, 1.09, -0.03], [0.235, 0.06, 0.17], paint);
  // The window and the front page in it, for whoever walks by.
  shape.box([0, 0.86, -0.2], [0.18, 0.14, 0.012], 0x2b3236);
  shape.box([0, 0.85, -0.21], [0.13, 0.11, 0.006], 0xefece2);
  shape.box([0, 0.9, -0.215], [0.1, 0.018, 0.004], 0x33383c);
  shape.box([0, 0.62, -0.205], [0.15, 0.045, 0.012], ENAMEL);
  return shape.build('lamp');
}

/** A shelter that has been hit has no more glass in it, nor a light behind the poster. */
export function brokenShelter(): BufferGeometry {
  return busShelter(true);
}

export const PIECES = ['plank', 'shard', 'lump', 'page', 'leaf', 'plate'] as const;
export type Piece = (typeof PIECES)[number];

/** White, all of them: the batch paints each one. */
export function piece(kind: Piece): BufferGeometry {
  const shape = new Shape();
  const white = 0xffffff;
  switch (kind) {
    case 'plank':
      shape.box([0, 0, 0], [0.24, 0.016, 0.045], white);
      break;
    case 'plate':
      shape.box([0, 0, 0], [0.11, 0.012, 0.09], white);
      break;
    case 'lump':
      shape.leaves([0, 0, 0], [0.075, 0.06, 0.07], white, 0);
      break;
    case 'shard':
      sheet(
        shape,
        [
          [-0.07, 0, -0.05],
          [0.08, 0, -0.02],
          [-0.01, 0, 0.09],
        ],
        white,
      );
      break;
    case 'leaf':
      sheet(
        shape,
        [
          [-0.06, 0, 0],
          [0, 0.02, 0.1],
          [0.06, 0, 0],
        ],
        white,
      );
      sheet(
        shape,
        [
          [-0.06, 0, 0],
          [0.06, 0, 0],
          [0, 0.02, -0.1],
        ],
        white,
      );
      break;
    case 'page': {
      // Folded down the middle, so that one half always catches the light.
      const spine: readonly [Point, Point] = [
        [0, 0, -0.19],
        [0, 0, 0.19],
      ];
      for (const side of [-1, 1]) {
        const far: Point = [side * 0.15, 0.045, 0.19];
        sheet(shape, [spine[0], spine[1], far], white);
        sheet(shape, [spine[0], far, [side * 0.15, 0.045, -0.19]], white);
      }
    }
  }
  return shape.build('lamp');
}

export const BIRD_POSES = ['stand', 'peck', 'up', 'level', 'down'] as const;
export type BirdPose = (typeof BIRD_POSES)[number];
export type BirdKind = 'pigeon' | 'gull';

interface Plumage {
  readonly body: number;
  readonly neck: number;
  readonly wing: number;
  readonly tip: number;
  readonly tail: number;
  readonly beak: number;
  readonly legs: number;
}
const PLUMAGE: Readonly<Record<BirdKind, Plumage>> = Object.freeze({
  pigeon: {
    body: 0x8b93a0,
    neck: 0x4b6066,
    wing: 0xa7aeb8,
    tip: 0x4a4f59,
    tail: 0x575d68,
    beak: 0x3b3a3c,
    legs: 0xb5533f,
  },
  gull: {
    body: 0xf2f1ec,
    neck: 0xf2f1ec,
    wing: 0xaab2bb,
    tip: 0x2f3236,
    tail: 0xf2f1ec,
    beak: 0xe0a32c,
    legs: 0xd08a70,
  },
});

/** 34 cm from beak to tail. A gull is the same bird, drawn bigger. */
export function bird(kind: BirdKind, pose: BirdPose): BufferGeometry {
  const shape = new Shape();
  const { body, neck, wing, tip, tail, beak, legs } = PLUMAGE[kind];
  const isFlying = pose === 'up' || pose === 'level' || pose === 'down';
  const y = isFlying ? 0 : 0.13;
  loft(shape, 'z', 6, [
    { at: -0.12, wide: 0.012, high: 0.012, off: y - 0.01, hex: body },
    { at: -0.04, wide: 0.055, high: 0.05, off: y, hex: body },
    { at: 0.06, wide: 0.058, high: 0.058, off: y + 0.008, hex: body },
    { at: 0.12, wide: 0.03, high: 0.036, off: y + 0.03, hex: neck },
    { at: 0.135, wide: 0, high: 0, off: y + 0.03, hex: neck },
  ]);
  sheet(
    shape,
    [
      [0, y, -0.09],
      [-0.045, y - 0.005, -0.21],
      [0.045, y - 0.005, -0.21],
    ],
    tail,
  );

  // The head: up on its neck, down at the crumbs, or stretched out in front in the air.
  let from: Point = [0, y + 0.03, 0.09];
  let head: Point = [0, y + 0.13, 0.125];
  if (pose === 'peck') {
    from = [0, y + 0.01, 0.1];
    head = [0, 0.045, 0.19];
  } else if (isFlying) {
    head = [0, y + 0.045, 0.185];
  }
  shape.post(from, head, 0.034, 0.024, 5, neck);
  shape.box(head, [0.024, 0.024, 0.03], kind === 'pigeon' ? 0x5b6670 : neck);
  const beakTo: Point =
    pose === 'peck' ? [0, head[1] - 0.04, head[2] + 0.025] : [0, head[1] - 0.012, head[2] + 0.075];
  for (const x of [-1, 1]) {
    sheet(
      shape,
      [[x * 0.01, head[1] + 0.008, head[2] + 0.02], [0, head[1] - 0.014, head[2] + 0.02], beakTo],
      beak,
    );
  }

  if (!isFlying) {
    for (const side of [-1, 1]) {
      // Folded along its back, with the two dark bars a pigeon has.
      const root: Point = [side * 0.05, y + 0.045, 0.07];
      const low: Point = [side * 0.068, y - 0.012, 0.0];
      const back: Point = [side * 0.022, y + 0.012, -0.17];
      const top: Point = [side * 0.02, y + 0.058, -0.03];
      sheet(shape, [root, low, top], wing);
      sheet(shape, [low, back, top], tip);
      shape.box([side * 0.024, 0.035, 0.015], [0.005, 0.04, 0.005], legs);
      shape.box([side * 0.024, 0.004, 0.03], [0.012, 0.004, 0.022], legs);
    }
    return shape.build('lamp');
  }

  let [elbow, end] = [0.02, 0.0];
  if (pose === 'up') [elbow, end] = [0.13, 0.25];
  else if (pose === 'down') [elbow, end] = [-0.05, -0.17];
  const outM = pose === 'level' ? 0.36 : 0.27;
  for (const side of [-1, 1]) {
    const front: Point = [side * 0.04, y + 0.03, 0.09];
    const rear: Point = [side * 0.04, y + 0.02, -0.07];
    const bendFront: Point = [side * 0.17, y + 0.03 + elbow, 0.115];
    const bendRear: Point = [side * 0.17, y + 0.02 + elbow, -0.06];
    const last: Point = [side * outM, y + 0.02 + end, 0.0];
    sheet(shape, [front, bendFront, rear], wing);
    sheet(shape, [bendFront, bendRear, rear], wing);
    sheet(shape, [bendFront, last, bendRear], tip);
  }
  return shape.build('lamp');
}

export { bench, busShelter, litterBin, planter, streetLamp };
