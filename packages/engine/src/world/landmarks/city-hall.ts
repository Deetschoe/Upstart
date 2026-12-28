/**
 * City Hall, 1915: a palace of pale granite with a colonnade on every side and, over the middle of
 * it, a dome of lead and gold that stands higher than the one in Washington.
 *
 * The plan is the surveyed outline with its two fronts, Polk Street to the east (`along` grows
 * that way) and Van Ness Avenue to the west. Nought is the marble floor under the dome. The hill
 * passes through at that height: Polk Street is six feet below it, hence the steps, and Van Ness
 * six feet above.
 */
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import {
  SINK_M,
  circle,
  paint,
  rectangle,
  type Corner,
  type Model,
  type Ring,
  type Skin,
} from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { DECK, GILT, LEAD, block, column, gable, shifted, stone } from './stonework.js';

const HEIGHT_M = 93.7;
/** Top of the ground floor, of the columns on it, and of the cornice over those. */
const BASE_M = 9;
const ORDER_M = 22.5;
const EAVES_M = 25.6;
const PARAPET_M = 26.9;
const ATTIC_M = 30.4;
/** The same for the porches, which stand taller. */
const PORCH_ORDER_M = 27;
const PORCH_EAVES_M = 30.6;
/** From one column to the next, and so from window to window. */
const BAY_M = 4.1;

/** The fronts of the two porches, from the middle of the dome. */
const POLK_M = 47.5;
const VAN_NESS_M = -50.3;
const PORCH_M = 12.4;

/** The outline, counterclockwise from the south-east. `inset` draws every wall in by as much. */
function plan(up: number, inset = 0, porches = true): Ring {
  const half: (readonly [number, number])[] = [
    [44.9, 48.3],
    [44.9, 60.6],
    [40.4, 60.6],
    [40.4, 63.7],
    [22.4, 63.7],
    [22.4, 61.5],
  ];
  const east: (readonly [number, number])[] = porches
    ? [
        [43.7, -48.3],
        [43.7, -15.5],
        [44.9, -15.5],
        [44.9, -PORCH_M],
        [POLK_M, -PORCH_M],
        [POLK_M, -7.5],
        [POLK_M, 7.5],
        [POLK_M, PORCH_M],
        [44.9, PORCH_M],
        [44.9, 15.5],
        [43.7, 15.5],
        [43.7, 48.3],
      ]
    : [
        [43.7, -48.3],
        [43.7, 48.3],
      ];
  const west = east.map(([a, c]): [number, number] => [
    a === POLK_M ? VAN_NESS_M : -a + (a === 43.7 ? 1.2 : 0.3),
    -c,
  ]);
  const turn = (points: readonly (readonly [number, number])[]): [number, number][] =>
    points.map(([a, c]) => [-a + (a > 44 ? 1.3 : 0), -c]);
  const mirrorA = half.map(([a, c]): [number, number] => [-a + (a > 44 ? 1.3 : 0), c]).reverse();
  const mirrorC = half.map(([a, c]): [number, number] => [a, -c]).reverse();
  const outline = [...east, ...half, ...mirrorA, ...west, ...turn(half), ...mirrorC];
  // Every wall is square to the plan, so each corner moves in along both axes.
  return outline.map(([a, c]): Corner => [a - Math.sign(a) * inset, c - Math.sign(c) * inset, up]);
}

/** Rows of columns, and the gilded rail of the balcony that runs behind their feet. */
function colonnades(model: Model): void {
  const at = (axis: 'along' | 'across', line: number, places: readonly number[]): void => {
    for (const place of places) {
      column(model, axis === 'along' ? [line, place] : [place, line], 0.72, BASE_M, ORDER_M);
    }
  };
  const row = (count: number, middle: number): number[] =>
    Array.from({ length: count }, (_, i) => middle + (i - (count - 1) / 2) * BAY_M);
  for (const side of [1, -1]) {
    at('along', 42.75, row(7, side * 31.9));
    at('along', -41.55, row(7, side * 31.9));
    at('across', side * 60.4, row(9, 0));
    for (const front of [44, -42.7]) {
      for (const place of [49.4, 51.6, 57.2, 59.4]) {
        at('along', front, [side * place]);
      }
    }
  }

  const gilt: Skin = {
    kind: SF_LANDMARK_SURFACE.plain,
    paint: GILT,
    topM: BASE_M + 1.1,
    dress: SF_DRESS.gold,
  };
  const rail = (from: readonly [number, number], to: readonly [number, number]): void => {
    for (const up of [0.35, 1.05]) {
      model.bar([...from, BASE_M + up], [...to, BASE_M + up], up > 1 ? 0.2 : 0.1, gilt);
    }
  };
  for (const side of [1, -1]) {
    rail([43.3, side * 15.6], [43.3, side * 48.2]);
    rail([-42.1, side * 15.6], [-42.1, side * 48.2]);
  }
  rail([POLK_M - 0.2, -PORCH_M], [POLK_M - 0.2, PORCH_M]);
  rail([VAN_NESS_M + 0.2, -PORCH_M], [VAN_NESS_M + 0.2, PORCH_M]);
}

/**
 * The porch in the middle of a front. Its columns are taller than all the others, and in the gable
 * over them a crowd of figures leans together.
 */
function porch(model: Model, front: number, wall: number, far: boolean): void {
  const out = Math.sign(front);
  const slab =
    (near: number, half: number) =>
    (up: number): Ring =>
      rectangle((Math.abs(near) - 34) / 2, half, up, [(out * (Math.abs(near) + 34)) / 2, 0]);
  const behind = slab(wall, 15.5);
  const over = slab(front + out * 0.3, PORCH_M + 0.5);
  const ashlar = stone(SF_DRESS.ashlar, PORCH_EAVES_M);
  model.walls([behind(BASE_M), behind(PORCH_ORDER_M)], stone(SF_DRESS.bays, PORCH_ORDER_M, 4.43));
  block(model, behind, PORCH_ORDER_M, PORCH_EAVES_M, ashlar);
  model.lid(over(PORCH_ORDER_M), ashlar, true);
  model.walls(
    [
      over(PORCH_ORDER_M),
      over(PORCH_EAVES_M - 0.8),
      slab(front + out * 0.9, PORCH_M + 1.1)(PORCH_EAVES_M),
    ],
    ashlar,
  );
  const eavesM = PORCH_EAVES_M;
  gable(model, { front, back: out * 20, middle: 0, halfM: PORCH_M + 1.1, eavesM, riseM: 5.4 }, far);
  if (far) {
    return;
  }
  for (const place of [-11.2, -8.5, -3.1, 3.1, 8.5, 11.2]) {
    column(model, [front - out * 1.05, place], 0.88, BASE_M, PORCH_ORDER_M);
  }
  [3.5, 2.7, 2.8, 2, 1.9, 1.2].forEach((tall, i) => {
    for (const side of i === 0 ? [1] : [1, -1]) {
      const across = side * i * 1.75;
      const along = front - out * 0.45;
      model.bar(
        [along, across, eavesM],
        [along, across - side * 0.35, eavesM + tall],
        0.95,
        ashlar,
        0.4,
      );
    }
  });
}

/** Everything over the roof: the podium, the ring of columns, the dome, the lantern, the spire. */
function dome(model: Model, far: boolean): void {
  const sides = far ? 12 : 32;
  const ashlar = (top: number): Skin => stone(SF_DRESS.ashlar, top);
  const podium = (half: number, up: number): Ring => {
    const cut = half * 0.3;
    return [
      [half, -half + cut, up],
      [half, half - cut, up],
      [half - cut, half, up],
      [-half + cut, half, up],
      [-half, half - cut, up],
      [-half, -half + cut, up],
      [-half + cut, -half, up],
      [half - cut, -half, up],
    ];
  };
  model.walls([podium(21, ATTIC_M - 0.5), podium(21, 35.2)], stone(SF_DRESS.attic, 34.6, 4.4));
  model.lid(podium(21, 35.2), DECK);
  model.walls([podium(19.4, 35.2), podium(19.4, 37.4), podium(18.3, 38.6)], ashlar(38.6));
  model.lid(podium(18.3, 38.6), DECK);
  const drum = (radius: number, up: number): Ring => circle(radius, sides, up);
  const ledge = (radius: number, from: number, to: number): void => {
    model.walls([drum(radius, from), drum(radius + 0.35, to)], ashlar(to), true);
    model.lid(drum(radius + 0.35, to), ashlar(to));
  };
  ledge(17.4, 38.2, 44.6);

  // Two and two they stand all the way round, sixteen pairs, with a tall window between.
  const [foot, head] = [44.6, 55.4];
  model.walls([drum(13.7, foot), drum(13.7, head)], stone(SF_DRESS.arched, head, 5.38), true);
  if (far) {
    ledge(15.6, head, 57.4);
  } else {
    for (let pair = 0; pair < 16; pair++) {
      const turn = (pair / 16) * Math.PI * 2;
      for (const step of [-0.052, 0.052]) {
        const place: [number, number] = [
          15.9 * Math.cos(turn + step),
          15.9 * Math.sin(turn + step),
        ];
        column(model, place, 0.56, foot, head, 6);
      }
      // An urn over each pair.
      const urn = [16.2 * Math.cos(turn), 16.2 * Math.sin(turn)] as const;
      model.bar([...urn, 57.4], [...urn, 58.6], 0.5, ashlar(60), 1.05);
      model.bar([...urn, 58.6], [...urn, 59.8], 1.05, ashlar(60), 0.12);
    }
    model.lid(drum(16.7, head), ashlar(head), true);
    ledge(16.6, head, 57.4);
  }
  model.walls([drum(14.6, 57.4), drum(14.6, 60.4)], stone(SF_DRESS.attic, 60.6, 5.7), true);
  ledge(14.9, 60.4, 61.2);

  const shell: readonly (readonly [number, number])[] = far
    ? [
        [14.2, 61.2],
        [13, 66.8],
        [9.4, 72.8],
        [5.3, 76.2],
      ]
    : [
        [14.2, 61.2],
        [14, 63.6],
        [13.2, 66.6],
        [11.8, 69.6],
        [9.9, 72.4],
        [7.7, 74.7],
        [5.3, 76.4],
      ];
  model.walls(
    shell.map(([radius, up]) => drum(radius, up)),
    { ...stone(SF_DRESS.lead, 76.4, 5.58), paint: LEAD },
    true,
  );
  const gilt = (top: number, dress: number = SF_DRESS.gold, pitchM?: number): Skin => ({
    ...stone(dress, top, pitchM),
    paint: GILT,
  });
  // The gallery at the top of the shell, the lantern on it, and its cap with the long spire.
  const small = (radius: number, up: number): Ring => circle(radius, far ? 6 : 16, up);
  model.walls([small(5.5, 75.8), small(5.7, 77.4)], gilt(77.4), true);
  model.lid(small(5.7, 77.4), { ...ashlar(77.4), paint: LEAD });
  model.walls([small(3.1, 77.2), small(3.1, 83.2)], gilt(83.2, SF_DRESS.lantern, 2.43), true);
  model.walls([small(3.6, 83.2), small(3.8, 84)], gilt(84), true);
  model.lid(small(3.8, 84), { ...ashlar(84), paint: LEAD });
  if (!far) {
    for (let post = 0; post < 8; post++) {
      const turn = ((post + 0.5) / 8) * Math.PI * 2;
      const at = [3.75 * Math.cos(turn), 3.75 * Math.sin(turn)] as const;
      model.bar([...at, 77.4], [...at, 83.4], 0.5, gilt(84));
      model.bar([...at, 84], [...at, 85.6], 0.45, gilt(86), 0.08);
    }
    model.lid(small(3.6, 83.2), gilt(84), true);
  }
  model.walls(
    [small(2.6, 84), small(2.2, 85.2), small(1.1, 86.4), small(0.62, 88), small(0.12, HEIGHT_M)],
    gilt(HEIGHT_M),
    true,
  );
}

/** From the marble floor down to Polk Street, twelve of them, between two blocks with a lamp on. */
function steps(model: Model): void {
  const [count, tread, rise] = [13, 0.36, 0.155];
  const landing = POLK_M + 2.2;
  const between = 10.85;
  /** Worn dark along the edge, or from above thirteen steps of one stone are one slope. */
  const [top, edge] = [0xd6d1c4, 0x8f887b].map((hex): Skin => ({
    kind: SF_LANDMARK_SURFACE.plain,
    paint: paint(hex),
  })) as [Skin, Skin];
  const slab = (from: number, to: number, up: number): Ring =>
    rectangle((to - from) / 2, between, up, [(from + to) / 2, 0]);
  for (let step = 0; step < count; step++) {
    const up = -step * rise;
    const front = landing + step * tread;
    const back = step === 0 ? POLK_M - 1 : front - tread;
    const box = (at: number): Ring => slab(POLK_M - 1, front, at);
    model.walls([box(up - rise - 0.02), box(up)], stone(SF_DRESS.ashlar, 40));
    model.lid(slab(back, front - 0.07, up), top);
    model.lid(slab(front - 0.07, front, up), edge);
  }
  for (const side of [1, -1]) {
    const at: [number, number] = [POLK_M + 2.1, side * 11.6];
    const cheek = (up: number): Ring => rectangle(2.4, 0.75, up, at);
    model.walls([cheek(-SINK_M), cheek(0.9)], stone(SF_DRESS.ashlar, 0.9));
    model.lid(cheek(0.9), stone(SF_DRESS.ashlar, 0.9));
    const lamp = [POLK_M + 3.6, side * 11.6] as const;
    const bronze: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x4a4334), topM: 3.2 };
    model.bar([...lamp, 0.9], [...lamp, 3.2], 0.42, bronze, 0.16);
    model.walls(
      [0.12, 0.42, 0.42, 0.12].map((radius, i) =>
        shifted(circle(radius, 6, 3.2 + ([0, 0.2, 0.75, 1][i] ?? 0)), ...lamp),
      ),
      { ...stone(SF_DRESS.lantern, 5.4, 0.8), paint: GILT },
      true,
    );
  }
}

function build(model: Model, far: boolean): void {
  const outline = plan(0);
  /** Which sides of the outline are the doors: the middle of each porch. */
  const sides = outline.map(([a, c], i) => {
    const [nextA = 0, nextC = 0] = outline[(i + 1) % outline.length] ?? [];
    return Math.abs(a) > 47 && a === nextA && Math.abs(c) < 8 && Math.abs(nextC) < 8;
  });
  const groundFloor = plan(-SINK_M);
  sides.forEach((door, i) => {
    const next = (i + 1) % outline.length;
    const [low, right] = [groundFloor[i], groundFloor[next]] as [Corner, Corner];
    model.plate(
      [low, right, [right[0], right[1], BASE_M], [low[0], low[1], BASE_M]],
      door ? stone(SF_DRESS.portal, BASE_M, 5) : stone(SF_DRESS.rustic, BASE_M, BAY_M),
    );
  });
  model.lid(plan(BASE_M), stone(SF_DRESS.ashlar, BASE_M));

  // Behind the columns the wall stands back; where there are none it comes forward as a pavilion.
  const house = (up: number, inset: number): Ring =>
    far ? rectangle(44 - inset, 62 - inset, up) : plan(up, inset, false);
  const order = house(BASE_M, far ? 0.6 : 2.6);
  const topped = order.map(([a, c]): Corner => [a, c, ORDER_M]);
  model.walls([order, topped], stone(SF_DRESS.bays, ORDER_M, BAY_M));
  if (!far) {
    colonnades(model);
  }
  const ashlar = stone(SF_DRESS.ashlar, PARAPET_M);
  model.lid(house(ORDER_M, 0.15), ashlar, true);
  model.walls([house(ORDER_M, 0.15), house(24.8, 0.15), house(EAVES_M, -0.75)], ashlar);
  model.lid(house(EAVES_M, -0.75), ashlar);
  block(model, (up) => house(up, 0.7), EAVES_M, PARAPET_M, ashlar, DECK);
  const attic = (up: number): Ring => rectangle(38.2, 56.5, up);
  model.walls([attic(PARAPET_M), attic(ATTIC_M)], stone(SF_DRESS.attic, ATTIC_M, BAY_M));
  model.lid(attic(ATTIC_M), DECK);
  for (const side of [1, -1]) {
    // The two courts have roofs of glass over them.
    const glass = (long: number, wide: number, up: number): Ring =>
      rectangle(long, wide, up, [-6, side * 38]);
    model.walls([glass(19.5, 9, ATTIC_M), glass(18.5, 0.1, ATTIC_M + 3.4)], {
      kind: SF_LANDMARK_SURFACE.folded,
      paint: paint(0x8fa9b0),
    });
  }
  porch(model, POLK_M, 44.9, far);
  porch(model, VAN_NESS_M, -44.6, far);
  if (!far) {
    // A small gable over each corner of the house.
    for (const side of [1, -1]) {
      const shape = { middle: side * 54.4, halfM: 5.4, eavesM: EAVES_M, riseM: 2.7 };
      gable(model, { ...shape, front: 44.9, back: 39 }, far);
      gable(model, { ...shape, front: -43.6, back: -38 }, far);
    }
  }
  dome(model, far);
  if (!far) {
    steps(model);
  }
}

export const CITY_HALL: Design = {
  name: 'City Hall',
  x: -6,
  z: -43.3,
  turnDeg: 9.1,
  heightM: HEIGHT_M,
  oldTopsM: [],
  reachM: 82,
  doorways: [
    { at: [POLK_M, 0], out: [1, 0], widthM: 14 },
    { at: [VAN_NESS_M, 0], out: [-1, 0], widthM: 14 },
  ],
  // The land under the middle of the dome is as high as the floor there really is.
  footing: [[0, 0]],
  build,
};
