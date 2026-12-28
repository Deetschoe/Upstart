/**
 * The Palace of Fine Arts: a rotunda with eight arches under a dome, and a colonnade in two wings
 * round it, all of it open and walked through. It stands where the model has flat-topped blocks of
 * the same outline. The carving close up, the floor and the lagoon are in `sights/palace`.
 */
import { SF_LANDMARK_SURFACE, SF_SURFACE } from '../../render/sf-shader.js';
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
import { PALACE_PLAN as P, onRing } from './palace-plan.js';

const EIGHTH = Math.PI / 4;
/** Down to the ground at the far ends of the wings, which is lower than the rotunda's. */
const FOOT = -SINK_M - 2;
/** An odd number, which puts a flat piece of wall in the middle of the hall's front. */
const HALL_STEPS = 13;

const octagon = (face: number, up: number): Ring =>
  Array.from({ length: 8 }, (_, i): Corner => {
    const turn = (i + 0.5) * EIGHTH;
    const radius = face / Math.cos(EIGHTH / 2);
    return [Math.cos(turn) * radius, Math.sin(turn) * radius, up];
  });

/** A point on a face of the octagon: `side` metres to the left of its middle, seen from inside. */
const onFace = (index: number, face: number, side: number, up: number): Corner => {
  const turn = index * EIGHTH;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return [cos * face - sin * side, sin * face + cos * side, up];
};

/** The pier between two arches, wider the farther up they have closed over it. */
function pier(index: number, up: number): Ring {
  const rise = up - P.spring;
  const half = rise <= 0 ? P.open : Math.sqrt(Math.max(0, P.open ** 2 - rise ** 2));
  const outer = octagon(P.face, up)[index] ?? [0, 0, up];
  const inner = octagon(P.inner, up)[index] ?? [0, 0, up];
  return [
    onFace(index, P.face, half, up),
    outer,
    onFace(index + 1, P.face, -half, up),
    onFace(index + 1, P.inner, -half, up),
    inner,
    onFace(index, P.inner, half, up),
  ];
}

/** A ceiling with a hole in it, which is what the dome is seen through. */
function soffit(model: Model, outer: number, inner: number, up: number, skin: Skin): void {
  const [out, hole] = [octagon(outer, up), octagon(inner, up)];
  for (let i = 0; i < 8; i += 1) {
    const [a, b, c, d] = [out[i], hole[i], hole[(i + 1) % 8], out[(i + 1) % 8]];
    if (a && b && c && d) model.plate([a, b, c, d], skin);
  }
}

function build(model: Model, far: boolean): void {
  const lit = (hex: number, topM = 60): Skin => ({
    kind: SF_LANDMARK_SURFACE.fluted,
    paint: paint(hex),
    topM,
    pitchM: 1,
  });
  const stone = lit(0xd8bb8e);
  const pale = lit(0xe3cba2);
  const ochre: Skin = { kind: SF_LANDMARK_SURFACE.fluted, paint: paint(0xc98d5c), topM: 24 };
  const roof: Skin = { kind: SF_SURFACE.roof, paint: paint(0xb9a07c) };

  const crown = P.spring + P.open;
  const ups = far
    ? [FOOT, P.spring, crown]
    : [FOOT, ...[0, 0.35, 0.65, 0.87, 0.97, 1].map((part) => P.spring + part * P.open)];
  for (let i = 0; i < 8; i += 1)
    model.walls(
      ups.map((up) => pier(i, up)),
      stone,
    );
  const { beam, cornice, attic } = P;
  model.walls([octagon(P.face, crown), octagon(P.face, beam)], stone);
  // Two steps out and back again over the columns.
  const over = P.columnOut + 1.1;
  soffit(model, over, P.face, beam, stone);
  model.walls([octagon(over, beam), octagon(over, cornice - 1.2)], pale);
  if (!far) soffit(model, over + 0.9, over, cornice - 1.2, pale);
  model.walls([octagon(over + 0.9, cornice - 1.2), octagon(over + 0.9, cornice)], stone);
  model.lid(octagon(over + 0.9, cornice), roof);
  model.walls([octagon(P.face - 0.6, cornice), octagon(P.face - 0.6, attic)], pale);
  if (!far) soffit(model, P.face + 0.4, P.face - 0.6, attic - 0.9, pale);
  model.walls([octagon(P.face + 0.4, attic - 0.9), octagon(P.face + 0.4, attic)], stone);
  model.lid(octagon(P.face + 0.4, attic), roof);
  const sides = far ? 12 : 25;
  model.walls([circle(16.6, sides, attic), circle(16.3, sides, attic + 2.4)], pale, true);
  const dome = lit(0xb8683c);
  const high = P.dome - attic - 2.4;
  const rows = far ? 3 : 6;
  model.walls(
    Array.from({ length: rows + 1 }, (_, i): Ring => {
      const turn = (i / rows) * (Math.PI / 2) * 0.985;
      return circle(16 * Math.cos(turn), sides, attic + 2.4 + Math.sin(turn) * high);
    }),
    dome,
    true,
  );
  model.lid(circle(16 * Math.cos((Math.PI / 2) * 0.985), sides, P.dome - 0.01), dome);

  // Inside: the ring over the arches, and the dome over that.
  const turnedIn = (ring: Ring): Ring => [...ring].reverse();
  if (!far) {
    model.walls([turnedIn(octagon(P.inner, crown)), turnedIn(octagon(P.inner, cornice))], pale);
    model.walls(
      Array.from({ length: 6 }, (_, i): Ring => {
        const turn = (i / 5) * (Math.PI / 2) * 0.96;
        return turnedIn(circle(15.9 * Math.cos(turn), 24, cornice + Math.sin(turn) * 11));
      }),
      lit(0xa8603c),
      true,
    );
  }

  /** `base` is where the shaft starts. Its foot goes down to whatever ground there is. */
  const column = (a: number, c: number, r: number, base: number, top: number): void => {
    if (far) {
      model.bar([a, c, FOOT], [a, c, top], r * 1.8, ochre);
      return;
    }
    const square = (half: number, up: number): Ring => rectangle(half, half, up, [a, c]);
    const at = (radius: number, up: number): Ring =>
      circle(radius, 8, up).map(([x, y, z]): Corner => [x + a, y + c, z]);
    model.walls([square(r * 1.35, FOOT), square(r * 1.35, base)], stone);
    model.lid(square(r * 1.35, base), stone);
    model.walls([at(r, base), at(r * 0.86, top - r * 2)], ochre, true);
    model.walls([at(r * 0.86, top - r * 2), at(r * 1.4, top)], pale, true);
  };
  if (!far) {
    for (let i = 0; i < 8; i += 1) {
      for (const side of [-1, 1]) {
        const [a, c] = onFace(i, P.columnOut - 0.6, side * P.columnSide, 0);
        column(a, c, 1.02, 2.6, beam);
      }
    }
  }

  const box = (
    turn: number,
    low: number,
    top: number,
    inner: number,
    outer: number,
    half: number,
    skin: Skin,
  ): void => {
    const ring = (up: number): Ring =>
      (
        [
          [outer, -half],
          [outer, half],
          [inner, half],
          [inner, -half],
        ] as const
      ).map(([radius, side]): Corner => {
        const [a, c] = onRing(radius, turn);
        return [a + Math.sin(turn) * side, c + Math.cos(turn) * side, up];
      });
    // Its corners run the way round that turns the walls outwards.
    const placed = (up: number): Ring => turnedIn(ring(up));
    model.walls([placed(low), placed(top)], skin);
    if (low > 0 && !far) model.lid(placed(low), skin, true);
    model.lid(placed(top), skin);
  };

  for (const wing of [-1, 1]) {
    const turnAt = (i: number): number => wing * (P.from + ((P.to - P.from) * i) / (P.columns - 1));
    for (let i = 0; i < P.columns; i += 1) {
      for (const radius of [P.ringIn, P.ringOut]) {
        // From far away one row of them hides the other.
        if (far && (i % 2 === 1 || radius === P.ringOut)) continue;
        const [a, c] = onRing(radius, turnAt(i));
        column(a, c, 0.86, 1.4, P.wingBeam);
      }
      // A beam from one row to the other, and at every third a great box on top of it.
      if (!far) box(turnAt(i), P.wingBeam, P.wingTop - 1.2, P.ringIn, P.ringOut, 0.6, stone);
      if (i % 3 === 0) {
        for (const radius of far ? [P.ringIn] : [P.ringIn, P.ringOut]) {
          box(turnAt(i), P.wingTop - 0.01, P.wingTop + 3.4, radius - 1.7, radius + 1.7, 1.7, pale);
        }
      }
    }
    const steps = far ? 4 : P.columns - 1;
    for (const radius of [P.ringIn, P.ringOut]) {
      for (let i = 0; i < steps; i += 1) {
        const [t0, t1] = [i, i + 1].map(
          (n) => wing * (P.from - 0.02 + ((P.to - P.from + 0.04) * n) / steps),
        ) as [number, number];
        const beamRing = (up: number, by: number): Ring => {
          const ends = [
            onRing(radius + by, t0),
            onRing(radius + by, t1),
            onRing(radius - by, t1),
            onRing(radius - by, t0),
          ];
          const ring = ends.map(([a, c]): Corner => [a, c, up]);
          return wing > 0 ? turnedIn(ring) : ring;
        };
        model.walls([beamRing(P.wingBeam, 1.05), beamRing(P.wingTop, 1.05)], stone);
        model.lid(beamRing(P.wingTop, 1.05), pale);
        if (far) continue;
        model.lid(beamRing(P.wingBeam, 1.05), stone, true);
        model.walls([beamRing(P.wingTop - 0.9, 1.5), beamRing(P.wingTop, 1.5)], pale);
        model.lid(beamRing(P.wingTop - 0.9, 1.5), pale, true);
        model.lid(beamRing(P.wingTop, 1.5), pale);
      }
    }
  }

  // The exhibition hall behind it all, low and plain.
  const steps = far ? 3 : HALL_STEPS;
  const plain: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xcdb189), pitchM: 9 };
  const arc = (radius: number, up: number): Corner[] =>
    Array.from({ length: steps + 1 }, (_, i): Corner => {
      const [a, c] = onRing(radius, P.hallTo * ((2 * i) / steps - 1));
      return [a, c, up];
    });
  const hall = (up: number): Ring =>
    turnedIn([...arc(P.hallOut, up), ...arc(P.hallIn, up).reverse()]);
  model.walls([hall(FOOT), hall(P.hallTop)], plain);
  model.lid(hall(P.hallTop), roof);
}

export const PALACE: Design = {
  name: 'Palace of Fine Arts',
  x: P.x,
  z: P.z,
  turnDeg: P.turnDeg,
  heightM: P.dome,
  oldTopsM: [59.5, 30.15, 30.96, 31.06],
  reachM: 145,
  // The hall's front towards the street behind it.
  doorways: [
    { at: [P.ringAt - P.hallOut * Math.cos(P.hallTo / HALL_STEPS), 0], out: [-1, 0], widthM: 22 },
  ],
  build,
};
