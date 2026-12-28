/**
 * Davies Symphony Hall: a quarter circle of glass on the corner of Grove Street, floor over floor
 * between bands of pale concrete, with the drum of the hall itself coming up out of the middle.
 */
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import {
  SINK_M,
  circle,
  paint,
  type Corner,
  type Model,
  type Ring,
  type Skin,
} from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { DECK, block, shifted, stone } from './stonework.js';

/** The middle of the curve, and how wide it is. */
const MIDDLE = [14.5, 4.3] as const;
const RADIUS_M = 36;
const ROOF_M = 18.2;

/** The plan, with the curve drawn out by so much. */
function outline(up: number, out: number, steps: number): Ring {
  const curve = Array.from({ length: steps + 1 }, (_, step): Corner => {
    const turn = ((-6 + (step / steps) * 118) * Math.PI) / 180;
    const radius = RADIUS_M + out;
    return [MIDDLE[0] + radius * Math.cos(turn), MIDDLE[1] + radius * Math.sin(turn), up];
  });
  return [
    [-60.6, -36.6, up],
    [54.4, -36.6, up],
    [54.4, -21, up],
    [50.6 + out, -13, up],
    ...curve,
    [-25.8, 38, up],
    [-25.8, -2.8, up],
    [-60.6, -2.8, up],
  ];
}

function build(model: Model, far: boolean): void {
  const steps = far ? 7 : 20;
  const white = paint(0xded9cc);
  const poured: Skin = { ...stone(SF_DRESS.ashlar, ROOF_M), paint: white };
  const glass = (topM: number): Skin => ({
    kind: SF_LANDMARK_SURFACE.lobby,
    paint: paint(0x8d8a80),
    topM,
  });
  const floors = [
    [-SINK_M, 4.4],
    [5.8, 9.6],
    [11, 14.8],
  ] as const;
  for (const [from, to] of floors) {
    model.walls([outline(from, -1.6, steps), outline(to, -1.6, steps)], glass(to));
    // The balcony over it goes all the way round the curve.
    const [low, high] = [outline(to, 0.7, steps), outline(to + 1.4, 0.7, steps)];
    model.walls([low, high], poured);
    if (!far) {
      model.lid(low, poured, true);
      model.lid(high, poured);
    }
  }
  model.walls([outline(16.2, -1.6, steps), outline(ROOF_M, -1.6, steps)], poured);
  model.lid(outline(ROOF_M, -1.6, steps), DECK);

  // The hall: a wide drum with a ribbed roof that swells and closes.
  const drum = (radius: number, up: number): Ring =>
    shifted(circle(radius, far ? 14 : 36, up), 6, 0.5);
  model.walls(
    [drum(29, ROOF_M), drum(29, 24)],
    { ...poured, pitchM: 4.6, dress: SF_DRESS.attic },
    true,
  );
  const ribs: Skin = { ...stone(SF_DRESS.slate, 32), paint: paint(0xa9a99f) };
  model.walls([drum(29.8, 24), drum(28, 27.4), drum(22, 30.2), drum(12, 31.8)], ribs, true);
  model.lid(drum(12, 31.8), DECK);
  if (far) {
    return;
  }
  for (let rib = 0; rib < 18; rib++) {
    const turn = (rib / 18) * Math.PI * 2;
    const at = (radius: number, up: number): Corner => [
      6 + radius * Math.cos(turn),
      0.5 + radius * Math.sin(turn),
      up,
    ];
    model.bar(at(29.9, 18.2), at(29.9, 24.4), 0.7, poured);
    model.bar(at(29.8, 24.4), at(22, 30.6), 0.6, poured);
  }
  // Two round balconies hang off the ends of the curve like saucers.
  for (const [along, across] of [
    [50.8, -17.5],
    [-6.4, 41.6],
  ] as const) {
    const saucer = (radius: number, up: number): Ring =>
      shifted(circle(radius, 12, up), along, across);
    for (const up of [4.4, 9.6]) {
      model.walls([saucer(2.2, up - 0.5), saucer(4, up + 0.3), saucer(4, up + 1.4)], poured, true);
      model.lid(saucer(4, up + 1.4), poured);
    }
    block(model, (up) => saucer(1.2, up), -SINK_M, 16, poured);
  }
}

export const DAVIES_HALL: Design = {
  name: 'Davies Symphony Hall',
  x: -128.1,
  z: 140.4,
  turnDeg: 9.1,
  heightM: 31.8,
  oldTopsM: [74.81],
  reachM: 78,
  doorways: [{ at: [10, -36.6], out: [0, -1], widthM: 60 }],
  build,
};
