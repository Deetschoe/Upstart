/**
 * Saints Peter and Paul, on the north side of Washington Square: two white spires that are seen
 * from everywhere in North Beach, and between them a gable with a rose over three doors.
 *
 * `along` points out of its front, south over the square. Filbert Street climbs past it, so the
 * doors are below the pavement at its higher corner, which is where its heights are counted from.
 */
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import { SINK_M, paint, rectangle, type Model, type Skin } from '../landmark-model.js';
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
  spire,
  verge,
  type Roof,
} from './gothic.js';
import { block } from './stonework.js';

const FRONT_M = 24;
const TOWER = { across: 12, half: 4.3, belfry: 30.5, top: 41 } as const;
const DOOR_M = -1.7;
const HEIGHT_M = 58.4;

const cream = (topM: number, dress: number = SF_DRESS.ashlar, pitchM?: number): Skin => ({
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0xf4eddd),
  topM,
  dress,
  ...(pitchM === undefined ? {} : { pitchM }),
});
const SLATE: Skin = {
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0x6d6f78),
  dress: SF_DRESS.slate,
};
const WOOD: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x5d3d2a) };

function tower(model: Model, side: number, far: boolean): void {
  const { across, half, belfry, top } = TOWER;
  const at: readonly [number, number] = [FRONT_M - half, side * across];
  const stone = cream(top);
  const square = (by: number) => (up: number) => rectangle(half + by, half + by, up, at);
  model.walls([square(0)(-SINK_M), square(0)(belfry)], stone);
  block(model, square(-0.35), belfry, top, stone);
  spire(model, at, half - 0.5, [top, far ? HEIGHT_M : HEIGHT_M - 1.2], stone);
  for (const [a, b] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const corner = [at[0] + a * (half - 0.65), at[1] + b * (half - 0.65)] as const;
    pinnacle(model, corner, 0.62, [far ? top : belfry, top + 1.6, top + 6.6], stone);
  }
  if (far) return;
  for (const [up, by] of [
    [9.6, 0.25],
    [20.4, 0.25],
    [belfry - 0.6, 0.45],
    [top - 0.6, 0.2],
  ] as const) {
    block(model, square(by), up, up + 0.6, stone);
    model.lid(square(by)(up), stone, true);
  }
  for (const turns of [0, 1, 2, 3] as const) {
    const wall = quarter(turns, at);
    for (const middle of [-1.45, 1.45]) {
      const open = { middle, half: 0.98, sill: belfry + 1.6, top: top - 1.2 };
      lancet(model, (out, right, up) => wall(half - 0.35 + out, right, up), open, DARK, stone);
    }
    // Between the corners a small gable leans on the spire.
    pinnacle(
      model,
      [wall(half - 0.9, 0, 0)[0], wall(half - 0.9, 0, 0)[1]],
      0.5,
      [top, top + 1.2, top + 3.8],
      stone,
    );
    // On the front and on the outer side only: the nave is behind the others.
    if (turns !== 0 && turns !== (side > 0 ? 1 : 3)) continue;
    const face = (out: number, right: number, up: number) => wall(half + out, right, up);
    for (const middle of [-1.5, 1.5]) {
      lancet(model, face, { middle, half: 0.72, sill: 22, top: 28.4 }, STAINED, stone);
      lancet(model, face, { middle, half: 0.72, sill: 11.6, top: 18.6 }, STAINED, stone);
    }
    lancet(model, face, { middle: 0, half: 1.05, sill: 2.4, top: 7.6 }, STAINED, stone);
  }
  model.bar([...at, HEIGHT_M - 1.6], [...at, HEIGHT_M], 0.16, WOOD);
  model.bar([at[0], at[1] - 0.5, HEIGHT_M - 0.6], [at[0], at[1] + 0.5, HEIGHT_M - 0.6], 0.16, WOOD);
}

function front(model: Model, roof: Roof): void {
  const stone = cream(40);
  const place = (out: number, right: number, up: number) => quarter(0)(roof.to + out, right, up);
  verge(model, quarter(0), roof, 0.7, stone);
  rose(model, place, [0, 18.4], 3.3, STAINED, stone);
  // A gallery of small arches under it, from one tower to the other.
  const gallery = plot(quarter(0), [roof.to - 0.5, roof.to + 0.5], [-7.7, 7.7]);
  block(model, gallery, 10.2, 13.4, cream(13.4, SF_DRESS.arched, 1.25));
  model.lid(gallery(10.2), stone, true);
  for (const [middle, half, top] of [
    [0, 1.75, 6.6],
    [-5, 1.35, 5.4],
    [5, 1.35, 5.4],
  ] as const) {
    lancet(
      model,
      (out, right, up) => place(out + 0.55, right, up),
      { middle, half, sill: DOOR_M, top },
      WOOD,
      stone,
    );
    const porch = plot(
      quarter(0),
      [roof.to - 0.2, roof.to + 0.55],
      [middle - half - 0.7, middle + half + 0.7],
    );
    model.walls([porch(-SINK_M), porch(top - half)], stone);
    const hood: Roof = {
      from: roof.to - 0.2,
      to: roof.to + 0.55,
      half: half + 0.7,
      eaves: top - half,
      ridge: top + 2.1,
    };
    const middleOf = (out: number, right: number, up: number) =>
      quarter(0, [0, middle])(out, right, up);
    saddle(model, middleOf, hood, stone, stone, 0.15);
    verge(model, middleOf, hood, 0.4, stone);
  }
  for (const step of [0, 1, 2]) {
    const out = 1.5 + step * 0.45;
    block(
      model,
      plot(quarter(0), [roof.to, roof.to + out], [-7.6, 7.6]),
      -SINK_M,
      DOOR_M - step * 0.22,
      stone,
    );
  }
  pinnacle(
    model,
    [roof.to - 0.4, 0],
    0.4,
    [roof.ridge - 0.6, roof.ridge + 0.8, roof.ridge + 2.6],
    stone,
  );
}

function build(model: Model, far: boolean): void {
  const plan = quarter(0);
  const nave: Roof = { from: -24, to: FRONT_M - 0.8, half: 7.8, eaves: 20.4, ridge: 29 };
  const body = plot(plan, [nave.from, nave.to], [-nave.half, nave.half]);
  model.walls([body(-SINK_M), body(nave.eaves)], cream(19.4, SF_DRESS.arched, 3.2));
  saddle(model, plan, nave, cream(40), SLATE);
  for (const side of [1, -1] as const) {
    const wide = (from: number, to: number) =>
      (side > 0 ? [from, to] : [-to, -from]) as [number, number];
    const aisle = plot(plan, [-23, FRONT_M - 8.4], wide(7.4, 16.2));
    const shed = plot(plan, [-22.4, FRONT_M - 8.6], wide(7.4, 8.2));
    model.walls([aisle(-SINK_M), aisle(11)], cream(10.6, SF_DRESS.arched, 4.2));
    model.walls([aisle(11), shed(14.4)], SLATE);
    model.lid(shed(14.4), SLATE);
    tower(model, side, far);
    if (far) continue;
    // Buttresses between the windows, each with a point.
    const outer = quarter(side > 0 ? 1 : 3);
    for (let bay = 0; bay <= 8; bay += 1) {
      const [along, across] = outer(16.5, side * -(-22.6 + bay * 4.4), 0);
      pinnacle(model, [along, across], 0.42, [-SINK_M, 11.6, 13.4], cream(40));
    }
  }
  const rectory = plot(plan, [-24, -13.6], [-25.2, -16]);
  block(model, rectory, -SINK_M, 9.6, cream(9, SF_DRESS.arched, 3), SLATE);
  if (far) return;
  front(model, nave);
}

export const PETER_PAUL: Design = {
  name: 'Saints Peter and Paul Church',
  x: 787.3,
  z: -2528,
  turnDeg: -80.9,
  heightM: HEIGHT_M,
  oldTopsM: [53],
  reachM: 46,
  doorways: [{ at: [FRONT_M - 0.8, 0], out: [1, 0], widthM: 15 }],
  build,
};
