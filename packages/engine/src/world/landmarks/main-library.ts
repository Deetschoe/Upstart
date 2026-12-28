/**
 * The Main Library, 1996: the same granite and the same cornice height as the old one it faces,
 * drawn with a ruler. Between flat piers its windows run from floor to eaves.
 */
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SINK_M, circle, paint, rectangle, type Model, type Ring } from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { DECK, block, shifted, stone } from './stonework.js';

const FLOOR_M = 6;
const ORDER_M = 19.4;
const EAVES_M = 25.6;
const BAY_M = 5.7;

function build(model: Model, far: boolean): void {
  const house =
    (inset: number) =>
    (up: number): Ring =>
      rectangle(53.1 - inset, 28.5 - inset, up);
  const ashlar = stone(SF_DRESS.ashlar, EAVES_M);
  const outer = house(0);
  model.walls([outer(-SINK_M), outer(FLOOR_M)], stone(SF_DRESS.rustic, FLOOR_M, BAY_M));
  model.lid(outer(FLOOR_M), ashlar);
  const inner = house(far ? 0.2 : 0.8);
  model.walls([inner(FLOOR_M), inner(ORDER_M)], stone(SF_DRESS.bays, ORDER_M, BAY_M));
  const band = house(0.1);
  if (!far) {
    model.lid(band(ORDER_M), ashlar, true);
  }
  model.walls([band(ORDER_M), band(EAVES_M - 0.8)], stone(SF_DRESS.attic, 23.6, BAY_M / 2));
  const cornice = house(-0.6);
  block(model, cornice, EAVES_M - 0.8, EAVES_M, ashlar, DECK);
  model.lid(cornice(EAVES_M - 0.8), ashlar, true);
  block(model, house(7), EAVES_M, 28.4, stone(SF_DRESS.bands, 28.4, 4), DECK);
  // The skylight over the round hall in the middle.
  const light = (radius: number, up: number): Ring =>
    shifted(circle(radius, far ? 8 : 16, up), 6, 0);
  model.walls(
    [light(10, 28.4), light(10, 29.6), light(6, 31.4), light(0.4, 32)],
    {
      kind: SF_LANDMARK_SURFACE.folded,
      paint: paint(0x9db4b8),
    },
    true,
  );
  if (far) {
    return;
  }
  const piers = (
    halfM: number,
    place: (at: number, side: number) => readonly [number, number],
  ): void => {
    const count = Math.round((2 * halfM) / BAY_M);
    for (let pier = 0; pier <= count; pier++) {
      for (const side of [1, -1]) {
        const at = place(-halfM + 0.5 + (pier * (2 * halfM - 1)) / count, side);
        const post = (up: number): Ring => rectangle(0.55, 0.55, up, at);
        model.walls([post(FLOOR_M), post(ORDER_M)], ashlar);
      }
    }
  };
  piers(53.1, (at, side) => [at, side * 27.9]);
  piers(28.5, (at, side) => [side * 52.5, at]);
  // The doors on Larkin Street, under a plain square frame.
  const porch = (up: number): Ring => rectangle(1.2, 8.7, up, [-53.4, 0]);
  model.walls([porch(-SINK_M), porch(FLOOR_M + 1)], stone(SF_DRESS.portal, FLOOR_M + 1, 5.8));
  model.lid(porch(FLOOR_M + 1), ashlar);
}

export const MAIN_LIBRARY: Design = {
  name: 'San Francisco Main Library',
  x: 298.8,
  z: -27.2,
  turnDeg: 9.1,
  heightM: 32,
  oldTopsM: [70.91],
  reachM: 64,
  doorways: [{ at: [-54.6, 0], out: [-1, 0], widthM: 16 }],
  build,
};
