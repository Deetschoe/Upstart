/**
 * The Asian Art Museum, which was the city's library until 1995 and has the front of one: a plain
 * ground floor, and over it one tall arch after another between slim columns.
 */
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SINK_M, paint, type Corner, type Model, type Ring } from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { DECK, block, column, stone } from './stonework.js';

const FLOOR_M = 7.4;
const ORDER_M = 20.4;
const EAVES_M = 26.4;
const BAY_M = 5.9;

/** The front is to the west, on the plaza, and the long side to the south, on the mall. */
const PLAN: readonly (readonly [number, number])[] = [
  [41.6, -23.6],
  [41.6, -11.3],
  [54.6, -11.3],
  [54.6, 15],
  [18.5, 15],
  [18.5, 19.6],
  [11.2, 19.6],
  [11.2, 30.8],
  [-51.4, 30.8],
  [-51.4, -23.6],
];

function outline(up: number, inset = 0): Ring {
  return PLAN.map(([a, c], i): Corner => {
    // Notches turn the other way, so each corner asks its own two walls which way in is.
    const [before, after] = [PLAN.at(i - 1) ?? [0, 0], PLAN[(i + 1) % PLAN.length] ?? [0, 0]];
    const wall = (
      from: readonly [number, number],
      to: readonly [number, number],
    ): [number, number] => [-Math.sign(to[1] - from[1]), Math.sign(to[0] - from[0])];
    const [one, two] = [
      wall(before as [number, number], [a, c]),
      wall([a, c], after as [number, number]),
    ];
    return [a + (one[0] + two[0]) * inset, c + (one[1] + two[1]) * inset, up];
  });
}

function build(model: Model, far: boolean): void {
  const ashlar = stone(SF_DRESS.ashlar, EAVES_M);
  model.walls([outline(-SINK_M), outline(FLOOR_M)], stone(SF_DRESS.rustic, FLOOR_M, BAY_M));
  model.lid(outline(FLOOR_M), ashlar);
  model.walls(
    [outline(FLOOR_M, 0.9), outline(ORDER_M, 0.9)],
    stone(SF_DRESS.arched, ORDER_M, BAY_M),
  );
  if (!far) {
    model.lid(outline(ORDER_M, 0.1), ashlar, true);
  }
  model.walls([outline(ORDER_M, 0.1), outline(22, 0.1)], ashlar);
  model.walls(
    [outline(22, 0.3), outline(EAVES_M - 1, 0.3)],
    stone(SF_DRESS.attic, EAVES_M - 1, BAY_M / 2),
  );
  model.walls([outline(EAVES_M - 1, 0.1), outline(EAVES_M, -0.8)], ashlar);
  model.lid(outline(EAVES_M, -0.8), DECK);
  const hall = (up: number): Ring => outline(up, 9);
  block(model, hall, EAVES_M, 29, stone(SF_DRESS.attic, 28.6, 3.4), DECK);
  if (far) {
    return;
  }
  // Columns between the arches of the front and of the first bays round the corner.
  const front = Math.round(54.4 / BAY_M);
  for (let pier = 0; pier <= front; pier++) {
    const across = -23.6 + 0.9 + (pier * (54.4 - 1.8)) / front;
    column(model, [-51.05, across], 0.46, FLOOR_M, ORDER_M);
  }
  const side = Math.round(91.2 / BAY_M);
  for (let pier = 1; pier <= side; pier++) {
    column(model, [-50.5 + (pier * 91.2) / side, -23.25], 0.46, FLOOR_M, ORDER_M);
  }
  // The way in: three tall doors under a cornice, and the banners either side of them.
  const porch = (up: number): Ring => [
    [-50, -5.7, up],
    [-50, 12.9, up],
    [-52.6, 12.9, up],
    [-52.6, -5.7, up],
  ];
  model.walls([porch(-SINK_M), porch(FLOOR_M)], stone(SF_DRESS.portal, FLOOR_M, 6.2));
  model.lid(porch(FLOOR_M), ashlar);
  const cloth = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xb33a2e) };
  for (const across of [-14.5, 21.7]) {
    model.plate(
      [
        [-52, across + 1.1, 8.4],
        [-52, across - 1.1, 8.4],
        [-52, across - 1.1, 17.4],
        [-52, across + 1.1, 17.4],
      ],
      cloth,
    );
  }
}

export const ASIAN_ART_MUSEUM: Design = {
  name: 'Asian Art Museum',
  x: 278.9,
  z: -151.7,
  turnDeg: 9.1,
  heightM: 29,
  oldTopsM: [70.97],
  reachM: 64,
  doorways: [{ at: [-52.6, 3.6], out: [-1, 0], widthM: 18 }],
  build,
};
