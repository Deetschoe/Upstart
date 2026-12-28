/**
 * The War Memorial across Van Ness Avenue: the Opera House and the Veterans Building, twins but for
 * the tower over the stage, by the architect of City Hall and to go with it.
 *
 * Both turn their fronts to City Hall, which is where `along` points.
 */
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import { SINK_M, paint, rectangle, type Model, type Ring } from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { DECK, LEAD, block, column, stone } from './stonework.js';

const FLOOR_M = 7.2;
const LOGGIA_M = 18.8;
const EAVES_M = 21.4;
const ATTIC_M = 24.4;
const BAY_M = 5.4;

interface Twin {
  /** The front wall, and the back of the front block, and of the whole. */
  readonly frontM: number;
  readonly lobbyM: number;
  readonly backM: number;
  /** The middle of the front, and half the widths of front, wings and house. */
  readonly middleM: number;
  readonly halfFrontM: number;
  readonly halfWingsM: number;
  readonly halfHouseM: number;
  /** The tower over the stage: how far back it starts and how high it goes. */
  readonly tower: { readonly fromM: number; readonly toM: number; readonly topM: number };
}

function twin(model: Model, far: boolean, at: Twin): void {
  const { frontM, lobbyM, backM, middleM, halfFrontM, halfWingsM, halfHouseM, tower } = at;
  const slab =
    (from: number, to: number, half: number) =>
    (up: number): Ring =>
      rectangle((to - from) / 2, half, up, [(from + to) / 2, middleM]);
  const rustic = stone(SF_DRESS.rustic, FLOOR_M, BAY_M);
  const ashlar = stone(SF_DRESS.ashlar, EAVES_M);
  const arched = stone(SF_DRESS.arched, LOGGIA_M, BAY_M);

  // The house behind, plainer than the front.
  const house = slab(backM, lobbyM + 1, halfHouseM);
  model.walls([house(-SINK_M), house(FLOOR_M)], rustic);
  model.walls([house(FLOOR_M), house(LOGGIA_M)], arched);
  block(model, house, LOGGIA_M, EAVES_M - 1, ashlar, DECK);

  // The wings to either side of the front step back from it, and hold its corners.
  const wings = slab(lobbyM, frontM - 6.5, halfWingsM);
  model.walls([wings(-SINK_M), wings(FLOOR_M)], rustic);
  model.walls([wings(FLOOR_M), wings(LOGGIA_M)], stone(SF_DRESS.bays, LOGGIA_M, 4.4));
  block(model, wings, LOGGIA_M, EAVES_M, ashlar, DECK);

  const front = slab(lobbyM, frontM, halfFrontM);
  model.walls([front(-SINK_M), front(FLOOR_M)], stone(SF_DRESS.portal, FLOOR_M, BAY_M));
  model.lid(front(FLOOR_M), ashlar);
  const loggia = slab(lobbyM, frontM - (far ? 0.4 : 2.3), halfFrontM - (far ? 0 : 0.6));
  model.walls([loggia(FLOOR_M), loggia(LOGGIA_M)], arched);
  const cornice = (from: number, to: number, out: number): void => {
    const proud = slab(lobbyM, frontM + out, halfFrontM + out);
    block(model, proud, from, to, ashlar);
    if (!far) {
      model.lid(proud(from), ashlar, true);
    }
  };
  cornice(LOGGIA_M, EAVES_M - 0.7, -0.1);
  cornice(EAVES_M - 0.7, EAVES_M, 0.7);
  const attic = slab(lobbyM + 1, frontM - 1.4, halfFrontM - 1);
  block(model, attic, EAVES_M, ATTIC_M, stone(SF_DRESS.attic, ATTIC_M, BAY_M), DECK);

  // The steep grey roof everybody remembers, with a flat top.
  const slate = { ...stone(SF_DRESS.slate, 31), paint: LEAD };
  const roof = slab(lobbyM + 1.6, frontM - 2, halfFrontM - 1.6);
  const ridge = slab(lobbyM + 5.4, frontM - 6, halfFrontM - 5.6);
  model.walls([roof(ATTIC_M), ridge(ATTIC_M + 6)], slate);
  model.lid(ridge(ATTIC_M + 6), DECK);

  const stage = slab(tower.fromM, tower.toM, halfHouseM - 5);
  model.walls([stage(EAVES_M - 1), stage(tower.topM - 3)], ashlar);
  const cap = slab(tower.fromM + 3, tower.toM - 3, halfHouseM - 8.5);
  model.walls([stage(tower.topM - 3), cap(tower.topM)], slate);
  model.lid(cap(tower.topM), DECK);
  if (far) {
    return;
  }
  // Pairs of columns between the arches, seven of those, and one at either end.
  const bays = Math.round((2 * halfFrontM) / BAY_M);
  const bay = (2 * (halfFrontM - 0.6)) / bays;
  for (let pier = 0; pier <= bays; pier++) {
    const middle = middleM - halfFrontM + 0.6 + pier * bay;
    const sides = pier === 0 ? [0.3, 1.5] : pier === bays ? [-1.5, -0.3] : [-0.68, 0.68];
    for (const side of sides) {
      column(model, [frontM - 1.1, middle + side], 0.5, FLOOR_M, LOGGIA_M);
    }
  }
  for (const [from, to] of [[-halfFrontM + 0.6, halfFrontM - 0.6]] as const) {
    const rail = [FLOOR_M + 1.05, frontM - 1.1] as const;
    model.bar(
      [rail[1], middleM + from, rail[0]],
      [rail[1], middleM + to, rail[0]],
      0.28,
      stone(SF_DRESS.ashlar, 9),
    );
  }
  // Lanterns between the doors.
  const lamp = { ...stone(SF_DRESS.lantern, 5.2, 0.6), paint: paint(0x6d6248) };
  for (let post = 1; post < bays; post++) {
    const across = middleM - halfFrontM + (post * 2 * halfFrontM) / bays;
    const box = (up: number): Ring => rectangle(0.28, 0.28, up, [frontM + 0.32, across]);
    model.walls([box(3.3), box(4.5)], lamp);
    model.lid(box(4.5), lamp);
  }
}

export const OPERA_HOUSE: Design = {
  name: 'War Memorial Opera House',
  x: -155.4,
  z: 29.6,
  turnDeg: 9.1,
  heightM: 43,
  oldTopsM: [73.94],
  reachM: 78,
  doorways: [{ at: [51, -5.1], out: [1, 0], widthM: 40 }],
  build: (model, far) => {
    twin(model, far, {
      frontM: 51,
      lobbyM: 27,
      backM: -52.6,
      middleM: -5.1,
      halfFrontM: 24.5,
      halfWingsM: 36.6,
      halfHouseM: 28.2,
      tower: { fromM: -45, toM: -14, topM: 43 },
    });
  },
};

export const VETERANS_BUILDING: Design = {
  name: 'War Memorial Veterans Building',
  x: -164.1,
  z: -77.3,
  turnDeg: 9.1,
  heightM: 30.4,
  oldTopsM: [58.81],
  reachM: 62,
  doorways: [{ at: [40.6, -3.6], out: [1, 0], widthM: 38 }],
  build: (model, far) => {
    twin(model, far, {
      frontM: 40.6,
      lobbyM: 18.2,
      backM: -41.6,
      middleM: -3.6,
      halfFrontM: 22.9,
      halfWingsM: 33.6,
      halfHouseM: 25.8,
      tower: { fromM: -34, toM: 4, topM: 27.5 },
    });
  },
};
