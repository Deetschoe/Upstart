/**
 * Bill Graham Civic Auditorium, on the south side of the plaza: three arches as tall as the house
 * over one long marquee, between two square corners with columns, and the great hall's roof behind.
 */
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SINK_M, paint, rectangle, type Model, type Ring, type Skin } from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { DECK, LEAD, block, column, stone } from './stonework.js';

const FLOOR_M = 6.4;
const ORDER_M = 18.6;
const EAVES_M = 21.6;
const ATTIC_M = 25;
/** The street front, which faces north over the plaza, and the corners that stand out of it. */
const FRONT_M = 37;
const CORNERS_M = 39.7;

function build(model: Model, far: boolean): void {
  const slab =
    (from: number, to: number, south: number, north: number) =>
    (up: number): Ring =>
      rectangle((to - from) / 2, (north - south) / 2, up, [(from + to) / 2, (south + north) / 2]);
  const ashlar = stone(SF_DRESS.ashlar, EAVES_M);

  // The three arches rise from the pavement. The rest of the house has a floor below its windows.
  const middle = slab(-28, 28, 20, FRONT_M);
  model.walls([middle(-SINK_M), middle(ORDER_M)], stone(SF_DRESS.portal, ORDER_M, 18.6));
  const house = slab(-60.4, 60.6, -38.4, FRONT_M - 0.6);
  model.walls([house(-SINK_M), house(FLOOR_M)], stone(SF_DRESS.rustic, FLOOR_M, 5.6));
  model.walls([house(FLOOR_M), house(ORDER_M)], stone(SF_DRESS.arched, ORDER_M, 5.6));
  for (const [from, to] of [
    [-41, -28],
    [29, 42.2],
  ] as const) {
    const corner = slab(from, to, 20, CORNERS_M);
    model.walls([corner(-SINK_M), corner(FLOOR_M)], stone(SF_DRESS.rustic, FLOOR_M, 4.4));
    const wall = far ? corner : slab(from, to, 20, CORNERS_M - 1.9);
    model.walls([wall(FLOOR_M), wall(ORDER_M)], stone(SF_DRESS.bays, ORDER_M, 4.4));
    if (!far) {
      model.lid(corner(FLOOR_M), ashlar);
      for (const share of [0.09, 0.36, 0.64, 0.91]) {
        column(model, [from + (to - from) * share, CORNERS_M - 0.9], 0.68, FLOOR_M, ORDER_M);
      }
      model.lid(corner(ORDER_M), ashlar, true);
    }
    block(model, corner, ORDER_M, EAVES_M, ashlar);
    block(model, slab(from + 0.6, to - 0.6, 20, CORNERS_M - 0.6), EAVES_M, ATTIC_M + 1, ashlar);
  }
  const band = slab(-60.6, 60.8, -38.6, FRONT_M);
  block(model, band, ORDER_M, EAVES_M - 0.7, ashlar);
  const cornice = slab(-61.2, 61.4, -39.2, FRONT_M + 0.7);
  block(model, cornice, EAVES_M - 0.7, EAVES_M, ashlar, DECK);
  model.lid(cornice(EAVES_M - 0.7), ashlar, true);
  const attic = slab(-56, 56, -34, FRONT_M - 2);
  block(model, attic, EAVES_M, ATTIC_M, stone(SF_DRESS.attic, ATTIC_M, 5.6), DECK);

  // Eight sides and a long ridge, over ten thousand seats.
  const eight = (half: number, deep: number, up: number): Ring => {
    const cut = deep * 0.55;
    return [
      [half, -deep + cut, up],
      [half, deep - cut, up],
      [half - cut, deep, up],
      [-half + cut, deep, up],
      [-half, deep - cut, up],
      [-half, -deep + cut, up],
      [-half + cut, -deep, up],
      [half - cut, -deep, up],
    ];
  };
  const slate: Skin = { ...stone(SF_DRESS.slate, 32), paint: LEAD };
  model.walls([eight(38, 27, ATTIC_M), eight(38, 27, 27.5)], stone(SF_DRESS.attic, 28.4, 3.4));
  model.walls([eight(38.6, 27.6, 27.5), eight(12, 7, 32)], slate);
  model.lid(eight(12, 7, 32), DECK);

  // The marquee, from one corner to the other, with its bulbs along the edge.
  const [edge, over] = [FRONT_M + 3.4, 5.2];
  const canopy = slab(-27.4, 27.4, FRONT_M, edge);
  const bronze: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x8c8672) };
  model.lid(canopy(over), bronze, true);
  block(model, canopy, over, over + 0.35, {
    ...stone(SF_DRESS.lantern, over + 1.3, 1.1),
    paint: paint(0x8d7a45),
  });
  block(model, slab(-27.4, 27.4, FRONT_M, edge - 0.2), over + 0.35, over + 1.1, bronze);
}

export const BILL_GRAHAM: Design = {
  name: 'Bill Graham Civic Auditorium',
  x: 161.3,
  z: 92.2,
  turnDeg: 9.1,
  heightM: 32,
  oldTopsM: [67.22],
  reachM: 80,
  doorways: [
    { at: [-50, 36.4], out: [0, 1], widthM: 14 },
    { at: [51, 36.4], out: [0, 1], widthM: 14 },
  ],
  build,
};
