/**
 * The Fairmont on Nob Hill: finished in time to burn in 1906, and open a year later all the same.
 * Pale terracotta round a yard, a porch of columns to Mason Street, and the tower of 1961 behind.
 * The outline is that of OpenStreetMap, from its middle.
 */
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import {
  circle,
  paint,
  rectangle,
  type Corner,
  type Model,
  type Ring,
  type Skin,
} from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { DECK, block, shifted } from './stonework.js';

const CREAM = 0xeae2d0;
/** It stands on the top of the hill, and Powell Street is a long way down behind it. */
const DEEP_M = 24;
const FLOOR_M = 6.2;
const ORDER_M = 21;
const EAVES_M = 27;
const TOWER_M = 99;

const plain = (dress: number, topM: number, pitchM = 0, hex = CREAM): Skin => ({
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(hex),
  topM,
  dress,
  pitchM,
});

const [AT, HALF, WIDE] = [0.6, 55.1, 42.3];
const house =
  (by: number) =>
  (up: number): Ring =>
    rectangle(HALF + by, WIDE + by, up, [AT, -1.2]);
const YARD = (up: number): Ring => rectangle(11, 19.3, up, [-21.2, -2]);
const inwards = (ring: Ring): Ring => [...ring].reverse();

/** A wing with its yard left open. */
function storey(model: Model, by: number, low: number, high: number, skin: Skin): void {
  model.walls([house(by)(low), house(by)(high)], skin);
}

/** The pavilion to Mason Street: six columns two storeys tall, and flags over them. */
function porch(model: Model, far: boolean): void {
  const smooth = plain(SF_DRESS.ashlar, FLOOR_M);
  const base = (up: number): Ring => rectangle(4.2, 11.2, up, [-58.4, -0.2]);
  block(model, base, -DEEP_M / 3, FLOOR_M, plain(SF_DRESS.portal, FLOOR_M, 4.4), DECK);
  if (far) return;
  const top = 17.6;
  for (let k = 0; k < 6; k += 1) {
    const across = -0.2 + (k - 2.5) * 4.05;
    const round = (radius: number, up: number): Ring =>
      shifted(circle(radius, 10, up), -61.2, across);
    model.walls([round(0.72, FLOOR_M), round(0.6, top - 0.8), round(0.95, top)], smooth, true);
  }
  const beam = (up: number): Ring => rectangle(4.2, 11.2, up, [-58.4, -0.2]);
  block(model, beam, top, top + 2.2, plain(SF_DRESS.ashlar, top + 2.2), DECK);
  model.lid(beam(top), smooth, true);
  // The awning that the taxis stop under.
  const awning = (up: number): Ring => rectangle(3.4, 6, up, [-65.6, -0.2]);
  block(model, awning, 4.3, 4.8, plain(0, 4.8, 0, 0x8c2f36));
  model.lid(awning(4.3), plain(0, 4.8, 0, 0xf4e9cf), true);
  for (const s of [-1, 1]) {
    const post = (up: number): Ring => rectangle(0.14, 0.14, up, [-68.6, -0.2 + s * 5.6]);
    model.walls([post(-3), post(4.3)], plain(0, 4.3, 0, 0xb08a3c));
  }
}

const FLAGS = [0xc23b2c, 0x2f5ba8, 0xf0c14b, 0x2f7d4f, 0xf2efe6, 0xc23b2c, 0x3b8ac4] as const;

function flags(model: Model): void {
  FLAGS.forEach((hex, k) => {
    const across = -0.2 + (k - 3) * 3.4;
    const [foot, head] = [19.8, 27.5];
    model.bar([-61.6, across, foot], [-61.6, across, head], 0.16, plain(0, head, 0, 0xf2efe6));
    const at = (t: number, up: number): Corner => [
      -61.6 - t * 2.4,
      across + Math.sin(t * 3 + k) * 0.3,
      head - 0.2 - up - t * 0.5,
    ];
    for (const [s, t] of [
      [0, 0.5],
      [0.5, 1],
    ] as const) {
      const cloth = plain(0, head, 0, hex);
      model.plate([at(s, 1.5), at(t, 1.5), at(t, 0), at(s, 0)], cloth);
      model.plate([at(t, 1.5), at(s, 1.5), at(s, 0), at(t, 0)], cloth);
    }
  });
}

/** Twenty-nine storeys of bays, with a ring of glass on top that is all view. */
function tower(model: Model, far: boolean): void {
  const at = [33, 32.6] as const;
  const body = (by: number) => (up: number) => rectangle(20.4 + by, 9.6 + by, up, at);
  const roof = TOWER_M - 9;
  model.walls([body(0)(EAVES_M - 1), body(0)(roof)], {
    kind: SF_LANDMARK_SURFACE.granite,
    paint: paint(0xe9e3d6),
    topM: roof,
  });
  const crown = body(1.3);
  const glass: Skin = { kind: SF_LANDMARK_SURFACE.lobby, paint: paint(0xd9d2c2), topM: roof + 6 };
  model.walls([crown(roof), crown(roof + 6)], glass);
  if (!far) model.lid(crown(roof), plain(0, roof), true);
  block(model, body(1.9), roof + 6, roof + 7.2, plain(0, roof + 7.2), DECK);
  block(model, body(-5), roof + 7.2, TOWER_M, plain(0, TOWER_M), DECK);
  // The glass lift that goes up its outside.
  const shaft = (up: number): Ring => rectangle(1.6, 1.6, up, [at[0] + 21.8, at[1] - 2]);
  model.walls([shaft(EAVES_M - 1), shaft(roof)], plain(0, roof, 0, 0x5d7f8c));
  model.lid(shaft(roof), DECK);
}

function build(model: Model, far: boolean): void {
  storey(model, 0, -DEEP_M, 0, plain(SF_DRESS.arched, 0, 5.4));
  storey(model, 0, 0, FLOOR_M, plain(SF_DRESS.rustic, FLOOR_M, 5.4));
  const smooth = plain(SF_DRESS.ashlar, EAVES_M);
  if (!far) model.lid(house(0)(FLOOR_M), smooth, false, [YARD(FLOOR_M)]);
  const inset = far ? 0 : -0.6;
  storey(model, inset, FLOOR_M, ORDER_M, plain(SF_DRESS.bays, ORDER_M, 4.5));
  storey(model, far ? 0 : -0.1, ORDER_M, EAVES_M - 0.9, plain(SF_DRESS.attic, 25.2, 2.7));
  if (!far) model.lid(house(-0.1)(ORDER_M), smooth, true, [YARD(ORDER_M)]);
  const edge = far ? 0 : 1.1;
  storey(model, edge, EAVES_M - 0.9, EAVES_M, smooth);
  if (!far) model.lid(house(edge)(EAVES_M - 0.9), smooth, true, [YARD(EAVES_M)]);
  model.lid(house(edge)(EAVES_M), DECK, false, [YARD(EAVES_M)]);
  model.walls([inwards(YARD(-2)), inwards(YARD(EAVES_M))], plain(SF_DRESS.attic, EAVES_M, 3));
  model.lid(YARD(-2), DECK);
  porch(model, far);
  tower(model, far);
  if (far) return;
  flags(model);
  // Pilasters between the windows, on the three sides that streets go along.
  for (const s of [-1, 1])
    for (let k = 0; k <= 12; k += 1) {
      const along = AT - HALF + 1 + (k * (2 * HALF - 2)) / 12;
      const post = (up: number): Ring => rectangle(0.5, 0.35, up, [along, -1.2 + s * (WIDE - 0.3)]);
      model.walls([post(FLOOR_M), post(ORDER_M)], smooth);
    }
}

export const FAIRMONT: Design = {
  name: 'Fairmont Hotel',
  x: 803,
  z: -1511,
  turnDeg: 9,
  heightM: TOWER_M,
  oldTopsM: [112.22, 208.47],
  reachM: 84,
  doorways: [{ at: [-62.6, -0.2], out: [-1, 0], widthM: 7 }],
  build,
};
