/**
 * Grace Cathedral, across Taylor Street from Huntington Park: concrete that was poured to look like
 * the stone of a French cathedral, two square towers and a thin green needle over the crossing.
 *
 * `along` points out of the front, east over the park, at the head of the great flight of steps.
 * The hill falls to that side, so the doors are below the ground at the other end, which is where
 * its heights are counted from.
 */
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import { paint, type Corner, type Model, type Ring, type Skin } from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import {
  DARK,
  STAINED,
  flight,
  lancet,
  pinnacle,
  plot,
  quarter,
  rose,
  saddle,
  spire,
  verge,
  type Roof,
  type Span,
} from './gothic.js';
import { block } from './stonework.js';

/** Farther than usual, since the steps go down more than six metres. */
const DEEP_M = 13;
const FRONT_M = 47.2;
const DOOR_M = -2.4;
const STREET_M = -6.7;
const HEIGHT_M = 75;
const TOWER = { along: [35.8, 46.8] as Span, across: 9.5, half: 4.4, belfry: 32, top: 47 } as const;

const concrete = (topM: number, dress: number = SF_DRESS.ashlar, pitchM?: number): Skin => ({
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0xd8d0bf),
  topM,
  dress,
  ...(pitchM === undefined ? {} : { pitchM }),
});
const LEADEN: Skin = {
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0x7c8580),
  dress: SF_DRESS.slate,
};
const COPPER: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x86a894) };
/** The doors are casts of the ones in Florence. */
const GATES: Skin = {
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0xc0913c),
  dress: SF_DRESS.gold,
};
const TREAD: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xcfc8ba) };
const RISER: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xa39c90) };

const plan = quarter(0);
const NAVE: Roof = { from: -30, to: 40, half: 8, eaves: 23, ridge: 29.4 };

function tower(model: Model, side: number, far: boolean): void {
  const { along, across, half, belfry, top } = TOWER;
  const stone = concrete(top + 6);
  const middle = side * across;
  const shaft = (by: number) =>
    plot(plan, [along[0] - by, along[1] + by], [middle - half - by, middle + half + by]);
  model.walls([shaft(0)(-DEEP_M), shaft(0)(belfry)], stone);
  block(model, shaft(-0.3), belfry, top, stone);
  for (const p of [along[0] + 0.3, along[1] - 0.3]) {
    for (const q of [-1, 1]) {
      const from = far ? top : -DEEP_M;
      pinnacle(model, [p, middle + q * (half - 0.2)], 0.95, [from, top + 1.2, top + 6], stone);
    }
  }
  if (far) return;
  for (const [up, by] of [
    [7.4, 0.2],
    [belfry - 0.7, 0.35],
    [top - 0.3, 0.2],
  ] as const) {
    block(model, shaft(by), up, up + 0.7, stone);
    model.lid(shaft(by)(up), stone, true);
  }
  const deep = (along[1] - along[0]) / 2;
  const centre = [(along[0] + along[1]) / 2, middle] as const;
  for (const turns of [0, 1, 2, 3] as const) {
    const reach = turns % 2 === 0 ? deep : half;
    const wall = quarter(turns, centre);
    const wide = turns % 2 === 0 ? 1.55 : 2.2;
    for (const right of [-wide, wide]) {
      const open = { middle: right, half: 1, sill: belfry + 2, top: top - 1.6 };
      lancet(model, (out, q, up) => wall(reach - 0.3 + out, q, up), open, DARK, stone);
    }
    if (turns !== 0 && turns !== (side > 0 ? 1 : 3)) continue;
    const face = (out: number, q: number, up: number): Corner => wall(reach + out, q, up);
    for (const right of [-wide, wide]) {
      const open = { middle: right, half: 0.85, sill: 18, top: 29.6 };
      lancet(model, face, open, STAINED, stone);
    }
    lancet(model, face, { middle: 0, half: 1.5, sill: 9.4, top: 16 }, STAINED, stone);
    if (turns === 0) {
      lancet(model, face, { middle: 0, half: 1.35, sill: DOOR_M, top: 4.4 }, WOODEN, stone);
    }
  }
}
const WOODEN: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x5a4030) };

/** Between the towers: the golden doors, a gallery, and the rose under a gable. */
function front(model: Model, far: boolean): void {
  const stone = concrete(40);
  const [half, eaves] = [5.4, 28.6];
  const wall = plot(plan, [36, FRONT_M - 0.9], [-half, half]);
  model.walls([wall(-DEEP_M), wall(eaves)], stone);
  const gable: Roof = { from: 36, to: FRONT_M - 0.9, half, eaves, ridge: 33.4 };
  saddle(model, plan, gable, stone, LEADEN, 0.1);
  if (far) return;
  const face = (out: number, right: number, up: number): Corner =>
    plan(FRONT_M - 0.9 + out, right, up);
  verge(model, plan, gable, 0.7, stone);
  rose(model, face, [0, 21], 4.3, STAINED, stone);
  const gallery = plot(plan, [FRONT_M - 1.2, FRONT_M - 0.4], [-half + 0.4, half - 0.4]);
  block(model, gallery, 9.6, 14.6, concrete(14.6, SF_DRESS.arched, 1.9));
  model.lid(gallery(9.6), stone, true);
  lancet(model, face, { middle: 0, half: 2.5, sill: DOOR_M, top: 7.6 }, DARK, stone);
  const leaf = plot(plan, [FRONT_M - 1.1, FRONT_M - 0.6], [-1.7, 1.7]);
  block(model, leaf, DOOR_M, 2.8, GATES);
}

/** The east half of ten sides, and a roof that comes down over them. */
function apse(model: Model): void {
  const bend = (reach: number, up: number): Corner[] =>
    Array.from({ length: 6 }, (_, i): Corner => {
      const turn = Math.PI / 2 + (i / 5) * Math.PI;
      return [-39.4 + Math.cos(turn) * reach, Math.sin(turn) * reach, up];
    });
  const ring = (reach: number, up: number): Ring => [
    [NAVE.from + 1, -reach, up],
    [NAVE.from + 1, reach, up],
    ...bend(reach, up),
  ];
  model.walls([ring(8, -DEEP_M), ring(8, NAVE.eaves)], concrete(22, SF_DRESS.arched, 4.4));
  model.walls([ring(8.3, NAVE.eaves - 0.2), ring(0.2, NAVE.ridge)], LEADEN);
}

function build(model: Model, far: boolean): void {
  const stone = concrete(40);
  const body = plot(plan, [NAVE.from, NAVE.to], [-NAVE.half, NAVE.half]);
  model.walls([body(-DEEP_M), body(NAVE.eaves)], concrete(22, SF_DRESS.arched, 4.4));
  saddle(model, plan, NAVE, stone, LEADEN);
  apse(model);

  const cross: Roof = { from: -22, to: 22, half: 6.4, eaves: 22, ridge: 28.4 };
  const arms = quarter(1, [-13.7, 0]);
  const transept = plot(arms, [cross.from, cross.to], [-cross.half, cross.half]);
  model.walls([transept(-DEEP_M), transept(cross.eaves)], stone);
  saddle(model, arms, cross, stone, LEADEN);

  const aisles = plot(plan, [-7.3, 36.4], [-13.4, 13.4]);
  model.walls([aisles(-DEEP_M), aisles(11.4)], concrete(10.8, SF_DRESS.arched, 4.4));
  const lean = plot(plan, [-7.3, 36.4], [-8.2, 8.2]);
  model.walls([aisles(11.4), lean(14.6)], LEADEN);
  const chapel: Roof = { from: -45, to: -20, half: 4.6, eaves: 9.6, ridge: 13.6 };
  const beside = quarter(0, [0, -14.6]);
  const chapelWalls = plot(beside, [chapel.from, chapel.to], [-chapel.half, chapel.half]);
  model.walls([chapelWalls(-DEEP_M), chapelWalls(chapel.eaves)], concrete(9, SF_DRESS.arched, 3.6));
  saddle(model, beside, chapel, stone, LEADEN);

  // The needle, on a small open lantern of its own.
  const base = plot(plan, [-15.8, -11.6], [-2.1, 2.1]);
  model.walls([base(26), base(33)], COPPER);
  spire(model, [-13.7, 0], 2.5, [33, HEIGHT_M - 2], COPPER);
  model.bar([-13.7, 0, HEIGHT_M - 2.6], [-13.7, 0, HEIGHT_M], 0.3, GATES);

  for (const side of [1, -1]) tower(model, side, far);
  front(model, far);
  const landing = plot(plan, [FRONT_M - 1.2, 50.4], [-14, 14]);
  block(model, landing, -DEEP_M, DOOR_M, TREAD);
  flight(
    model,
    plan,
    { from: 50.4, to: 61.6, high: DOOR_M, low: STREET_M, half: 13.3 },
    TREAD,
    RISER,
    far,
  );
  if (far) return;

  for (const [a, b] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    pinnacle(model, [-13.7 + a * 2, b * 2], 0.35, [28, 34.4, 38.6], COPPER);
  }
  model.bar([-13.7, -0.9, HEIGHT_M - 1], [-13.7, 0.9, HEIGHT_M - 1], 0.26, GATES);
  for (const turns of [1, 3] as const) {
    const wall = quarter(turns, [-13.7, 0]);
    const face = (out: number, right: number, up: number): Corner => wall(22 + out, right, up);
    verge(model, wall, cross, 0.6, stone);
    rose(model, face, [0, 18.6], 3, STAINED, stone);
    for (const middle of [-3.6, 0, 3.6]) {
      lancet(model, face, { middle, half: 1.05, sill: 4.4, top: 13.6 }, STAINED, stone);
    }
    for (const right of [-1, 1]) {
      const [along, across] = wall(21.6, right * 6.2, 0);
      pinnacle(model, [along, across], 0.8, [-DEEP_M, 24, 27.6], stone);
    }
  }
  // Buttresses, and over the roof of the aisles the arch that leans on the nave.
  for (const side of [1, -1]) {
    for (let bay = 0; bay < 6; bay += 1) {
      const along = 0.4 + bay * 6.6;
      pinnacle(model, [along, side * 13.7], 0.62, [-DEEP_M, 15.6, 18.6], stone);
      model.bar([along, side * 13.4, 14.8], [along, side * 7.8, 20.6], 0.6, stone);
    }
  }
}

export const GRACE_CATHEDRAL: Design = {
  name: 'Grace Cathedral',
  x: 498.8,
  z: -1442.9,
  turnDeg: 9,
  heightM: HEIGHT_M,
  oldTopsM: [155.76, 120.84],
  reachM: 62,
  doorways: [{ at: [FRONT_M - 0.9, 0], out: [1, 0], widthM: 10 }],
  build,
};
