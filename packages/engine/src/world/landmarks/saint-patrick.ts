/**
 * Saint Patrick, the red brick church among the towers across Mission Street from Yerba Buena
 * Gardens, with the bell tower in the middle of its front.
 *
 * `along` points out of that front, south-east over the gardens, and the parish house stands
 * beside it. Mission Street is the low end of the plot.
 */
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import { SINK_M, paint, type Corner, type Model, type Skin } from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import {
  DARK,
  STAINED,
  lancet,
  pinnacle,
  plot,
  quarter,
  rose,
  saddle,
  verge,
  type Roof,
} from './gothic.js';
import { block } from './stonework.js';

const FRONT_M = 22;
const DOOR_M = -3;
const HEIGHT_M = 41;
const TOWER = { from: 18.4, to: 27, half: 4.4, belfry: 23.4, top: 33.6 } as const;

const brick = (topM: number, dress: number = SF_DRESS.ashlar, pitchM?: number): Skin => ({
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0xb26a51),
  topM,
  dress,
  ...(pitchM === undefined ? {} : { pitchM }),
});
const STONE: Skin = {
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0xe9dfca),
  dress: SF_DRESS.ashlar,
};
const SLATE: Skin = {
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0x6b6a70),
  dress: SF_DRESS.slate,
};
const GREEN: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x4f7a5c) };

const plan = quarter(0);

function tower(model: Model, far: boolean): void {
  const { from, to, half, belfry, top } = TOWER;
  const shaft = (by: number) => plot(plan, [from - by, to + by], [-half - by, half + by]);
  model.walls([shaft(0)(-SINK_M), shaft(0)(belfry)], brick(belfry));
  block(model, shaft(-0.3), belfry, top, brick(top));
  const point = plot(plan, [(from + to) / 2 - 0.1, (from + to) / 2 + 0.1], [-0.1, 0.1]);
  model.walls([shaft(-0.5)(top + 0.6), point(HEIGHT_M - 1.4)], SLATE);
  if (far) {
    model.walls([shaft(0.3)(top - 0.1), shaft(0.3)(top + 0.7)], STONE);
    model.bar([(from + to) / 2, 0, HEIGHT_M - 2], [(from + to) / 2, 0, HEIGHT_M], 0.2, STONE);
    return;
  }
  for (const [up, by] of [
    [8.8, 0.18],
    [belfry - 0.5, 0.4],
    [top - 0.1, 0.3],
  ] as const) {
    block(model, shaft(by), up, up + 0.7, STONE);
    model.lid(shaft(by)(up), STONE, true);
  }
  const centre = [(from + to) / 2, 0] as const;
  for (const a of [1, -1]) {
    for (const b of [1, -1]) {
      const at = [centre[0] + a * 4, b * 4] as const;
      pinnacle(model, at, 0.55, [-SINK_M, top + 1.8, top + 4.6], STONE);
    }
  }
  for (const turns of [0, 1, 2, 3] as const) {
    const wall = quarter(turns, centre);
    for (const middle of [-1.5, 1.5]) {
      const open = { middle, half: 0.95, sill: belfry + 1.4, top: top - 1.2 };
      lancet(model, (out, right, up) => wall(4 + out, right, up), open, DARK, STONE);
    }
  }
  const face = (out: number, right: number, up: number): Corner => plan(to + out, right, up);
  rose(model, face, [0, 18], 2.3, STAINED, STONE);
  lancet(model, face, { middle: 0, half: 1.3, sill: 9.9, top: 14.6 }, STAINED, STONE);
  lancet(model, face, { middle: 0, half: 1.9, sill: DOOR_M, top: 4.6 }, GREEN, STONE);
  const at = centre[0];
  model.bar([at, 0, HEIGHT_M - 2], [at, 0, HEIGHT_M], 0.18, STONE);
  model.bar([at, -0.6, HEIGHT_M - 0.7], [at, 0.6, HEIGHT_M - 0.7], 0.18, STONE);
}

function build(model: Model, far: boolean): void {
  const nave: Roof = { from: -21, to: FRONT_M, half: 7.4, eaves: 14.4, ridge: 21.4 };
  const body = plot(plan, [nave.from, nave.to], [-nave.half, nave.half]);
  model.walls([body(-SINK_M), body(nave.eaves)], brick(13.8, SF_DRESS.arched, 2.4));
  saddle(model, plan, nave, brick(40), SLATE);
  const aisles = plot(plan, [-20.8, FRONT_M - 0.4], [-13.2, 13.2]);
  const lean = plot(plan, [-20.8, FRONT_M - 0.4], [-7.6, 7.6]);
  model.walls([aisles(-SINK_M), aisles(8)], brick(7.4, SF_DRESS.arched, 3.4));
  model.walls([aisles(8), lean(11)], SLATE);
  tower(model, far);
  const parish = plot(plan, [-21.4, 28], [-24, -13.6]);
  block(model, parish, -SINK_M, 7.6, brick(7, SF_DRESS.arched, 2.7), SLATE);
  if (far) return;
  const coping = plot(plan, [-21.7, 28.3], [-24.3, -13.6]);
  block(model, coping, 7.6, 8.1, STONE, SLATE);
  model.lid(coping(7.6), STONE, true);
  verge(model, plan, nave, 0.6, STONE);
  const face = (out: number, right: number, up: number): Corner =>
    plan(FRONT_M - 0.4 + out, right, up);
  for (const middle of [-9.4, 9.4]) {
    lancet(model, face, { middle, half: 1.4, sill: DOOR_M, top: 3.2 }, GREEN, STONE);
  }
  for (const side of [1, -1]) {
    pinnacle(model, [FRONT_M - 0.6, side * 13], 0.6, [-SINK_M, 9.6, 12.4], STONE);
  }
}

export const SAINT_PATRICK: Design = {
  name: 'Saint Patrick Church',
  x: 1373.6,
  z: -745.1,
  turnDeg: -45,
  heightM: HEIGHT_M,
  oldTopsM: [66.81, 37.03],
  reachM: 48,
  doorways: [{ at: [TOWER.to, 0], out: [1, 0], widthM: 8 }],
  build,
};
