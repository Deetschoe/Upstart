/**
 * What the traffic looks like. Every body is lofted from a side profile, the way a clay model
 * is: a line for the bonnet, belt and boot, a width that pulls in towards the bumpers, and
 * wheel arches cut out of the flanks.
 *
 * Each vehicle comes in pieces. `paint` is white and tinted per car; `trim` keeps its colours;
 * `glass` is see-through, because the best joke about a robotaxi is the empty seat. `far` is all
 * of it again in a tenth of the triangles.
 */

import { Color } from 'three';

import { FINISH } from '../render/car-finish.js';
import { PALETTE } from '../render/materials.js';
import { createDriverShapes, SEATS, type DriverShapes } from './driver-shapes.js';
import { Shape, type Point } from './shape.js';
import { VEHICLES, type VehicleKind } from './vehicles.js';

const WHITE = new Color(0xffffff);
const DARK = new Color(0x17191d);
/** As dark, with slats in it. */
const GRILLE = new Color(0x17191d);
const PLASTIC = new Color(PALETTE.carPlastic);
const GAP = new Color(0x55585e);
const PANE = new Color(0x20262d);
const SEAT = new Color(0x3b3f47);
const CHROME = new Color(PALETTE.carRim);
const HEAD = new Color(PALETTE.carHeadLamp);
const TAIL = new Color(PALETTE.carTailLamp);
const PLATE = new Color(PALETTE.carPlate);
const INK = new Color(0x27303c);
const TEAL = new Color(0x1f8f8a);
const TYRE = new Color(PALETTE.tyre);
const BRAKE = new Color(0xff2a18);
const AMBER = new Color(0xff9a1c);
const BLUE = new Color(0x2a55ff);

const FINISHES: ReadonlyMap<Color, number> = new Map([
  // Only what is sprayed is white on a car: doors, roof, the top of a van.
  [WHITE, FINISH.paint],
  [CHROME, FINISH.chrome],
  [HEAD, FINISH.lens],
  [TAIL, FINISH.prisms],
  [GRILLE, FINISH.grille],
  [PLASTIC, FINISH.plastic],
  [PANE, FINISH.pane],
]);
const finishOf = (colour: Color): number => FINISHES.get(colour) ?? FINISH.none;
/** Bodywork, whose faces know what they are made of. */
const bodywork = (): Shape => new Shape(finishOf);
const WHEEL_FINISHES: ReadonlyMap<Color, number> = new Map([
  [TYRE, FINISH.tyre],
  [PLASTIC, FINISH.brake],
  [CHROME, FINISH.chrome],
]);

export interface VehicleShape {
  readonly paint: Shape;
  readonly trim: Shape;
  readonly glass: Shape | null;
  readonly farPaint: Shape;
  readonly farTrim: Shape;
  readonly brake: Shape;
  /** Its left, then its right. */
  readonly blinkers: readonly [Shape, Shape];
  /** Where a number goes, if it has one. */
  readonly plates: Plates | null;
  /** Lettering, one of which each car wears. */
  readonly signs: readonly Shape[];
}

/** The middle of either plate, as [z, y]. */
interface Plates {
  readonly front: readonly [number, number];
  readonly rear: readonly [number, number];
}

/** The same with nobody in it, or on it. `null` where there is nothing to see. */
export interface VacantShape {
  readonly paint: Shape | null;
  readonly trim: Shape;
  readonly farPaint: Shape | null;
  readonly farTrim: Shape;
}

export interface Profile {
  /** Bumper to bumper. */
  readonly front: number;
  readonly rear: number;
  readonly half: number;
  readonly sill: number;
  /** Top of the lower body from the back to the front: [z, y]. */
  readonly deck: readonly (readonly [number, number])[];
  readonly wheels: readonly number[];
  readonly wheelRadius: number;
  /** How far the corners pull in. */
  readonly tuck: number;
  /** How far the top edge leans in from the flank. */
  readonly shoulder: number;
}

interface House {
  /** Base, back to front, then the roof. */
  readonly z0: number;
  readonly z1: number;
  readonly r0: number;
  readonly r1: number;
  readonly y: number;
  readonly roofY: number;
  readonly half: number;
  readonly roofHalf: number;
  /** Pillars between the ends, as fractions from the back. */
  readonly posts: readonly number[];
}

function profileOf(
  kind: VehicleKind,
  rest: Omit<Profile, 'front' | 'rear' | 'half' | 'wheels' | 'wheelRadius'>,
): Profile {
  const { lengthM, widthM, wheelBaseM, noseM, wheelRadiusM } = VEHICLES[kind];
  const axle = lengthM / 2 - noseM;
  return {
    front: lengthM / 2,
    rear: -lengthM / 2,
    half: widthM / 2,
    wheels: [axle, axle - wheelBaseM],
    wheelRadius: wheelRadiusM,
    ...rest,
  };
}

function deckAt(profile: Profile, z: number): number {
  const { deck } = profile;
  for (let i = 1; i < deck.length; i += 1) {
    const [z0, y0] = deck[i - 1] ?? [0, 0];
    const [z1, y1] = deck[i] ?? [0, 0];
    if (z <= z1) return y0 + ((y1 - y0) * Math.max(0, z - z0)) / Math.max(1e-6, z1 - z0);
  }
  return deck[deck.length - 1]?.[1] ?? 0;
}

function halfAt(profile: Profile, z: number): number {
  const near = Math.min(z - profile.rear, profile.front - z);
  const in01 = Math.max(0, 1 - near / 0.55);
  return profile.half - profile.tuck * in01 * in01;
}

function bottomAt(profile: Profile, z: number): number {
  const radius = profile.wheelRadius + 0.075;
  let y = profile.sill;
  for (const wheel of profile.wheels) {
    const away = Math.abs(z - wheel);
    if (away < radius) {
      y = Math.max(y, profile.wheelRadius + Math.sqrt(radius * radius - away * away));
    }
  }
  return y;
}

/** Flank height, from the sill to where the glass or the bonnet starts, as [x, y]. */
function section(profile: Profile, z: number, isFine: boolean): (readonly [number, number])[] {
  const half = halfAt(profile, z);
  const deck = deckAt(profile, z);
  const bottom = isFine ? bottomAt(profile, z) : profile.sill;
  const crease = profile.sill + (deck - profile.sill) * 0.62;
  const edge = deck - Math.min(0.1, (deck - profile.sill) * 0.2);
  return [
    [half - 0.035, bottom],
    [half - 0.008, Math.max(bottom + 0.01, Math.min(crease - 0.12, 0.52))],
    [half, Math.max(bottom + 0.02, crease)],
    [half - 0.018, edge],
    [half - profile.shoulder, deck],
  ];
}

/** Outside of the flank at a height, for anything drawn on it. */
function flankAt(profile: Profile, z: number, y: number): number {
  const rows = section(profile, z, false);
  for (let i = 1; i < rows.length; i += 1) {
    const [x0, y0] = rows[i - 1] ?? [0, 0];
    const [x1, y1] = rows[i] ?? [0, 0];
    if (y <= y1) return x0 + ((x1 - x0) * Math.max(0, y - y0)) / Math.max(1e-6, y1 - y0);
  }
  return rows[rows.length - 1]?.[0] ?? 0;
}

const axisHeart =
  (y: number): ((x: number, my: number, z: number) => Point) =>
  (_x, _y, z) => [0, y, z * 0.6];

function loft(shape: Shape, profile: Profile, colour: Color, isFine: boolean): void {
  const cuts = new Set<number>(profile.deck.map(([z]) => z));
  for (const end of [profile.rear, profile.front]) {
    for (const inM of isFine ? [0, 0.09, 0.24, 0.5] : [0, 0.3]) {
      cuts.add(end + (end < 0 ? inM : -inM));
    }
  }
  if (isFine) {
    const radius = profile.wheelRadius + 0.075;
    for (const wheel of profile.wheels) {
      for (let i = 0; i <= 8; i += 1) cuts.add(wheel - radius * Math.cos((i / 8) * Math.PI));
    }
  }
  const zs = [...cuts]
    .filter((z) => z >= profile.rear && z <= profile.front)
    .sort((a, b) => a - b)
    .filter((z, i, all) => i === 0 || z - (all[i - 1] ?? 0) > 0.012);
  shape.around(axisHeart((profile.sill + deckAt(profile, 0)) / 2));
  const at = (z: number, row: number, side: number): Point => {
    const [x, y] = section(profile, z, isFine)[row] ?? [0, 0];
    return [x * side, y, z];
  };
  for (let i = 1; i < zs.length; i += 1) {
    const a = zs[i - 1] ?? 0;
    const b = zs[i] ?? 0;
    for (const side of [-1, 1]) {
      for (let row = 0; row < 4; row += 1) {
        shape.face([at(a, row, side), at(b, row, side), at(b, row + 1, side)], colour);
        shape.face([at(a, row, side), at(b, row + 1, side), at(a, row + 1, side)], colour);
      }
    }
    shape.face([at(a, 4, -1), at(b, 4, -1), at(b, 4, 1), at(a, 4, 1)], colour);
  }
  for (const z of [profile.rear, profile.front]) {
    for (let row = 0; row < 4; row += 1) {
      shape.face([at(z, row, -1), at(z, row + 1, -1), at(z, row + 1, 1), at(z, row, 1)], colour);
    }
  }
}

/** Everything under the skin: dark behind the wheels, and no daylight through the floor. */
function chassis(shape: Shape, profile: Profile): void {
  const long = profile.front - profile.rear - 0.24;
  shape.box([0, 0.42, 0], [profile.half * 2 - 0.5, 0.44, long], DARK);
}

/** A thin upright line on both flanks, a shade under the paint: the edge of a door. */
function shutLine(shape: Shape, profile: Profile, z: number, from: number, to: number): void {
  shape.around(axisHeart(0.7));
  // Broken where the flank bends, or the line would cut the corner and vanish into the paint.
  const bends = section(profile, z, false).map(([, y]) => y);
  const ys = [from, ...bends.filter((y) => y > from + 0.01 && y < to - 0.01), to];
  for (const side of [-1, 1]) {
    for (let step = 1; step < ys.length; step += 1) {
      const y0 = ys[step - 1] ?? 0;
      const y1 = ys[step] ?? 0;
      const x0 = (flankAt(profile, z, y0) + 0.005) * side;
      const x1 = (flankAt(profile, z, y1) + 0.005) * side;
      shape.face(
        [
          [x0, y0, z - 0.008],
          [x0, y0, z + 0.008],
          [x1, y1, z + 0.008],
          [x1, y1, z - 0.008],
        ],
        GAP,
      );
    }
  }
}

/** A patch on both flanks, following them. */
export function flankPatch(
  shape: Shape,
  profile: Profile,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
  colour: Color,
  proud = 0.006,
  sides: readonly number[] = [-1, 1],
): void {
  shape.around(axisHeart(0.7));
  for (const side of sides) {
    const at = (z: number, y: number): Point => [(flankAt(profile, z, y) + proud) * side, y, z];
    shape.face([at(z0, y0), at(z1, y0), at(z1, y1), at(z0, y1)], colour);
  }
}

/** A rectangle flat on a bumper. */
export function badge(
  shape: Shape,
  z: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  colour: Color,
  lamp = 0,
): void {
  shape.around([0, 0.6, 0]);
  shape.face(
    [
      [x0, y0, z],
      [x1, y0, z],
      [x1, y1, z],
      [x0, y1, z],
    ],
    colour,
    lamp,
  );
}

/** Roof, pillars and panes. */
function greenhouse(house: House, paint: Shape | null, panes: Shape, paneColour: Color): void {
  const { z0, z1, r0, r1, y, roofY, half, roofHalf } = house;
  const heart: Point = [0, (y + roofY) / 2, (z0 + z1) / 2];
  const rail = roofY - 0.05;
  const on = (t: number, up: number, side: number): Point => {
    const base = z0 + (z1 - z0) * t;
    const top = r0 + (r1 - r0) * t;
    return [(half + (roofHalf - half) * up) * side, y + (rail - y) * up, base + (top - base) * up];
  };
  panes.around(heart);
  for (const side of [-1, 1]) {
    panes.face([on(0, 0, side), on(1, 0, side), on(1, 1, side), on(0, 1, side)], paneColour);
  }
  for (const t of [0, 1]) {
    panes.face([on(t, 0, -1), on(t, 0, 1), on(t, 1, 1), on(t, 1, -1)], paneColour);
  }
  if (paint === null) return;
  paint.around(heart);
  const proud = (point: Point): Point => [point[0] * 1.006, point[1], point[2]];
  const long = z1 - z0;
  for (const side of [-1, 1]) {
    for (const t of [0, ...house.posts, 1]) {
      const wide = (t === 0 ? 0.13 : t === 1 ? 0.07 : 0.075) / long;
      const a = t === 1 ? 1 - wide : t === 0 ? 0 : t - wide / 2;
      const b = a + wide;
      paint.face(
        [on(a, 0, side), on(b, 0, side), on(b, 1, side), on(a, 1, side)].map(proud),
        WHITE,
      );
    }
    // The corner posts seen from the front and the back.
    for (const [t, out] of [
      [0, -0.005],
      [1, 0.005],
    ] as const) {
      const low = on(t, 0, side);
      const high = on(t, 1, side);
      paint.face(
        [
          [low[0], low[1], low[2] + out],
          [low[0] - 0.06 * side, low[1], low[2] + out],
          [high[0] - 0.06 * side, high[1], high[2] + out],
          [high[0], high[1], high[2] + out],
        ],
        WHITE,
      );
    }
  }
  // The roof: a rail round the edge, then a crown that is not quite flat.
  const edge = (t: number, side: number): Point => on(t, 1, side);
  const crown = (t: number, side: number): Point => [
    (roofHalf - 0.12) * side,
    roofY,
    r0 + (r1 - r0) * t + (t === 0 ? 0.12 : -0.12),
  ];
  for (const side of [-1, 1])
    paint.face([edge(0, side), edge(1, side), crown(1, side), crown(0, side)], WHITE);
  for (const t of [0, 1]) paint.face([edge(t, -1), edge(t, 1), crown(t, 1), crown(t, -1)], WHITE);
  paint.face([crown(0, -1), crown(1, -1), crown(1, 1), crown(0, 1)], WHITE);
}

/**
 * Seats and a dash, seen through the glass. Whoever is in charge is a piece of their own, out of
 * `driver-shapes.ts`, and the player brings a body along.
 */
function inside(
  shape: Shape,
  house: House,
  front: number,
  who: 'theirs' | 'player' = 'theirs',
  hasBench = true,
): void {
  const { y, half, z0, z1 } = house;
  const wide = half * 2 - 0.12;
  shape.around([0, -5, 0]);
  shape.face(
    [
      [-wide / 2, y + 0.004, z0 + 0.1],
      [wide / 2, y + 0.004, z0 + 0.1],
      [wide / 2, y + 0.004, z1 - 0.1],
      [-wide / 2, y + 0.004, z1 - 0.1],
    ],
    DARK,
  );
  for (const x of [-0.38, 0.38]) {
    shape.box([x, y + 0.14, front - 0.1], [0.46, 0.28, 0.13], SEAT);
    // Whoever is tall leans back past where this would be, and hair past that.
    if (who === 'player' && x > 0) continue;
    shape.box([x, y + 0.36, front - 0.12], [0.24, 0.15, 0.09], SEAT);
  }
  if (hasBench) shape.box([0, y + 0.1, z0 + (z1 - z0) * 0.2], [wide - 0.12, 0.2, 0.14], SEAT);
  shape.box([0, y + 0.03, z1 - 0.3], [wide - 0.04, 0.06, 0.26], PLASTIC);
  // The wheel, on the left.
  shape.drum([0.38, y + 0.1, front + 0.42], 'z', 0.17, 0.03, 10, DARK);
}

interface Lights {
  readonly headY: number;
  readonly tailY: number;
  readonly headW: number;
  readonly headH: number;
  readonly tailW: number;
  readonly tailH: number;
}

const PLATE_HALF_M = 0.165;

/**
 * Three letters among digits, as California has them. The state never starts the three with an I, an
 * O or a Q, which could be read as numbers, so none of these is on a real car.
 */
export const NUMBERS = Object.freeze([
  '7OWN042',
  '8OAK316',
  '6INK204',
  '9OWL125',
  '7IVY608',
  '8QUA738',
  '5OAT951',
  '9ICE470',
  '6OPT293',
  '4IPO000',
  '8OFF404',
  '7QED314',
]);

/** What is written on a plate, about its own middle and facing +z. */
function number(what: string): Shape {
  const shape = new Shape();
  shape.text(what, [0, -0.011, 0.003], [1, 0, 0], [0, 0, 1], 0.041, INK);
  badge(shape, 0.003, -0.05, 0.05, 0.034, 0.042, TAIL);
  for (const side of [-1, 1]) badge(shape, 0.003, 0.125 * side, 0.15 * side, 0.03, 0.044, AMBER);
  return shape;
}

/** Lamps, plates and bumpers, and the lit copies that come and go. */
function ends(
  profile: Profile,
  lights: Lights,
  trim: Shape,
  isFine: boolean,
  bumper = PLASTIC,
): Pick<VehicleShape, 'brake' | 'blinkers' | 'plates'> {
  const { front, rear } = profile;
  const edge = halfAt(profile, front);
  const f = front + 0.006;
  const b = rear - 0.006;
  const { headY, tailY, headW, headH, tailW, tailH } = lights;
  const plates: Plates = {
    front: [f + 0.036, profile.sill + 0.085],
    rear: [b - 0.036, profile.sill + 0.205],
  };
  const brake = new Shape();
  const left = new Shape();
  const right = new Shape();
  for (const side of [-1, 1]) {
    const out = (edge - 0.05) * side;
    badge(trim, f, out - headW * side, out, headY - headH / 2, headY + headH / 2, HEAD, 1);
    badge(trim, b, out - tailW * side, out, tailY - tailH / 2, tailY + tailH / 2, TAIL, 0.32);
    badge(
      brake,
      b - 0.006,
      out - tailW * side,
      out,
      tailY - tailH / 2,
      tailY + tailH / 2,
      BRAKE,
      1,
    );
    const blinker = side > 0 ? left : right;
    badge(
      blinker,
      f + 0.006,
      out - 0.11 * side,
      out + 0.02 * side,
      headY - headH / 2 - 0.09,
      headY - headH / 2 - 0.01,
      AMBER,
      1,
    );
    badge(
      blinker,
      b - 0.008,
      out - 0.13 * side,
      out + 0.02 * side,
      tailY - tailH / 2 - 0.09,
      tailY - tailH / 2 - 0.01,
      AMBER,
      1,
    );
    // Round the corner too, or from the side nobody would know.
    const z = profile.wheels[0] ?? 0;
    const y = headY - 0.02;
    const x = (flankAt(profile, z + 0.5, y) + 0.01) * side;
    blinker.around([0, y, z]);
    blinker.face(
      [
        [x, y - 0.03, z + 0.44],
        [x, y - 0.03, z + 0.58],
        [x, y + 0.03, z + 0.58],
        [x, y + 0.03, z + 0.44],
      ],
      AMBER,
      1,
    );
  }
  if (isFine) {
    const wide = edge * 2 + 0.02;
    trim.box([0, profile.sill + 0.07, front - 0.02], [wide, 0.16, 0.1], bumper);
    trim.box([0, profile.sill + 0.07, rear + 0.02], [wide, 0.16, 0.1], bumper);
    for (const [z, y] of [plates.rear, plates.front]) {
      badge(trim, z, -PLATE_HALF_M, PLATE_HALF_M, y - 0.055, y + 0.055, PLATE);
    }
  }
  return { brake, blinkers: [left, right], plates };
}

/** Wheels as part of the car, for when they are too far off to be seen turning. */
function farWheels(shape: Shape, profile: Profile): void {
  const r = profile.wheelRadius;
  for (const z of profile.wheels) {
    for (const side of [-1, 1]) {
      shape.drum([(profile.half - 0.09) * side, r, z], 'x', r, 0.2, 8, TYRE, TYRE);
      shape.around([0, r, z]);
      const x = (profile.half + 0.014) * side;
      shape.face(
        [
          [x, r - 0.16, z],
          [x, r, z + 0.16],
          [x, r + 0.16, z],
          [x, r, z - 0.16],
        ],
        CHROME,
      );
    }
  }
}

function mirrors(trim: Shape, profile: Profile, z: number, y: number): void {
  for (const side of [-1, 1]) {
    trim.box([(profile.half + 0.06) * side, y, z], [0.2, 0.13, 0.09], PLASTIC, 0, 0.85);
  }
}

// ---- cars with windows you can see into ---------------------------------------

interface CarPlan {
  readonly kind: VehicleKind;
  readonly profile: Profile;
  readonly house: House;
  readonly lights: Lights;
  readonly doors: readonly number[];
  /** The player is taller than any of them, and wants a headrest out of the way. */
  readonly who?: 'theirs' | 'player' | undefined;
}

function car(
  plan: CarPlan,
  extra?: (paint: Shape, trim: Shape, isFine: boolean) => void,
): VehicleShape {
  const { profile, house, lights } = plan;
  const paint = bodywork();
  const trim = bodywork();
  const glass = new Shape();
  loft(paint, profile, WHITE, true);
  greenhouse(house, paint, glass, WHITE);
  chassis(trim, profile);
  inside(trim, house, SEATS[plan.kind]?.[2] ?? (house.z0 + house.z1) / 2, plan.who);
  const lit = ends(profile, lights, trim, true);
  for (const z of plan.doors) shutLine(trim, profile, z, profile.sill + 0.06, house.y - 0.02);
  const [frontWheel = 0, rearWheel = 0] = profile.wheels;
  const gap = profile.wheelRadius + 0.1;
  flankPatch(
    trim,
    profile,
    rearWheel + gap,
    frontWheel - gap,
    profile.sill,
    profile.sill + 0.09,
    PLASTIC,
  );
  for (const z of plan.doors.slice(0, 2)) {
    flankPatch(trim, profile, z + 0.08, z + 0.24, house.y - 0.16, house.y - 0.13, CHROME, 0.016);
  }
  mirrors(trim, profile, house.z1 - 0.42, house.y + 0.09);
  // Bonnet and boot, cut out of the deck.
  const bonnet = profile.front - 0.16;
  trim.around([0, -5, 0]);
  const strip = (za: number, zb: number, xa: number, xb: number): void => {
    trim.face(
      [
        [xa, deckAt(profile, za) + 0.004, za],
        [xb, deckAt(profile, za) + 0.004, za],
        [xb, deckAt(profile, zb) + 0.004, zb],
        [xa, deckAt(profile, zb) + 0.004, zb],
      ],
      GAP,
    );
  };
  const lip = profile.half - 0.2;
  if (bonnet > house.z1 + 0.3) {
    strip(bonnet, bonnet + 0.014, -lip, lip);
    for (const side of [-1, 1]) strip(house.z1 + 0.06, bonnet, lip * side, lip * side + 0.014);
  }

  // Where the petrol goes, on the side away from the kerb. What drives itself has a socket there.
  // Behind the arch and between two bends of the flank, so that it lies flat.
  const flap = Math.max(profile.rear + 0.2, rearWheel - gap - 0.11);
  const rows = section(profile, flap, false);
  const flapY = ((rows[2]?.[1] ?? 0) + (rows[3]?.[1] ?? 0)) / 2;
  for (const [reach, colour, proud] of [
    [0.076, GAP, 0.004],
    [0.068, WHITE, 0.007],
  ] as const) {
    const z = [flap - reach, flap + reach] as const;
    const y = [flapY - reach * 0.85, flapY + reach * 0.85] as const;
    flankPatch(paint, profile, z[0], z[1], y[0], y[1], colour, proud, [1]);
  }
  // A maker nobody has heard of: a bar through a diamond, on the bonnet's lip and between the lamps.
  for (const [z, y] of [
    [profile.front + 0.012, lights.headY + 0.02],
    [profile.rear - 0.012, lights.tailY + 0.02],
  ] as const) {
    trim.around([0, y, 0]);
    trim.face(
      [
        [-0.05, y, z],
        [0, y - 0.028, z],
        [0.05, y, z],
        [0, y + 0.028, z],
      ],
      CHROME,
    );
  }

  const farPaint = bodywork();
  const farTrim = bodywork();
  loft(farPaint, profile, WHITE, false);
  greenhouse(house, null, farTrim, PANE);
  const { r0, r1, roofY, roofHalf } = house;
  farPaint.box([0, roofY - 0.02, (r0 + r1) / 2], [roofHalf * 2, 0.06, r1 - r0], WHITE);
  ends(profile, lights, farTrim, false);
  farWheels(farTrim, profile);
  extra?.(paint, trim, true);
  extra?.(farPaint, farTrim, false);
  return { paint, trim, glass, farPaint, farTrim, ...lit, signs: [] };
}

function waymore(): VehicleShape {
  const profile = profileOf('waymore', {
    sill: 0.27,
    tuck: 0.17,
    shoulder: 0.1,
    deck: [
      [-2.34, 0.92],
      [-2.2, 1],
      [1.12, 0.98],
      [1.75, 0.9],
      [2.18, 0.8],
      [2.34, 0.7],
    ],
  });
  const shape = car(
    {
      kind: 'waymore',
      profile,
      house: {
        z0: -2.16,
        z1: 1.2,
        r0: -1.8,
        r1: 0.42,
        y: 0.99,
        roofY: 1.62,
        half: 0.85,
        roofHalf: 0.68,
        posts: [0.3, 0.6],
      },
      lights: { headY: 0.66, tailY: 0.86, headW: 0.34, headH: 0.07, tailW: 0.42, tailH: 0.08 },
      doors: [-0.12, 0.98, -1.2],
    },
    (paint, trim, isFine) => {
      // The hat it cannot take off. The part that spins is a piece of its own.
      trim.drum([0, 1.66, -0.62], 'y', 0.36, 0.1, isFine ? 16 : 6, DARK, PLASTIC, 0, 0.3);
      if (!isFine) {
        trim.drum([0, 1.86, -0.62], 'y', 0.2, 0.3, 6, DARK, WHITE);
        return;
      }
      for (const side of [-1, 1]) {
        // Ears, on the front wings, and two more behind.
        trim.box([0.93 * side, 0.93, 1.5], [0.12, 0.05, 0.16], PLASTIC);
        trim.drum([0.98 * side, 1.02, 1.5], 'y', 0.075, 0.14, 10, DARK, WHITE);
        trim.box([0.86 * side, 0.96, -2.14], [0.1, 0.1, 0.12], DARK, 0, 0.8);
        paint.box([0.5 * side, 1.65, -0.62], [0.12, 0.05, 1.5], WHITE);
      }
      trim.box([0, 0.5, 2.36], [0.34, 0.09, 0.05], DARK);
      // No grille, because there is nothing behind it. A thin line of light instead.
      badge(trim, 2.347, -0.4, 0.4, 0.65, 0.668, HEAD, 0.8);
      badge(trim, -2.348, -0.4, 0.4, 0.85, 0.87, TAIL, 0.4);
      flankPatch(trim, profile, -0.93, 0.99, 0.37, 0.395, TEAL, 0.008);
    },
  );
  const sign = new Shape();
  for (const side of [-1, 1]) {
    sign.text(
      'WAYMORE',
      [0.945 * side + 0.012 * side, 0.79, 0.42],
      [0, 0, -side],
      [side, 0, 0],
      0.115,
      INK,
    );
    sign.text(
      'NOBODY IS DRIVING',
      [0.945 * side + 0.012 * side, 0.665, 0.42],
      [0, 0, -side],
      [side, 0, 0],
      0.036,
      TEAL,
    );
  }
  sign.text('WAYMORE', [0, 0.74, -2.35], [-1, 0, 0], [0, 0, -1], 0.07, INK);
  return { ...shape, signs: [sign] };
}

/** The spinning part of the hat. */
function dome(): Shape {
  const shape = bodywork();
  shape.drum([0, 0.07, 0], 'y', 0.2, 0.14, 16, WHITE, WHITE);
  shape.drum([0, 0.2, 0], 'y', 0.2, 0.12, 16, DARK, DARK);
  shape.drum([0, 0.3, 0], 'y', 0.2, 0.08, 16, WHITE, WHITE, 0, 0.15);
  // Something has to be off centre, or nobody would see it turn.
  shape.box([0, 0.2, 0.17], [0.2, 0.09, 0.09], TEAL, 0.5);
  shape.box([0, 0.2, -0.18], [0.09, 0.09, 0.06], CHROME);
  return shape;
}

/** One body for two cars: somebody's saloon, and the one the police bought forty of. */
export const SALOON = {
  profile: profileOf('sedan', {
    sill: 0.23,
    tuck: 0.16,
    shoulder: 0.1,
    deck: [
      [-2.3, 0.82],
      [-2.2, 0.92],
      [-1.45, 0.94],
      [1.05, 0.88],
      [1.8, 0.78],
      [2.2, 0.7],
      [2.3, 0.62],
    ],
  }),
  house: {
    z0: -1.72,
    z1: 1.1,
    r0: -1.02,
    r1: 0.3,
    y: 0.89,
    roofY: 1.43,
    half: 0.8,
    roofHalf: 0.6,
    posts: [0.48],
  },
  lights: { headY: 0.57, tailY: 0.72, headW: 0.36, headH: 0.12, tailW: 0.4, tailH: 0.13 },
  doors: [-0.2, 0.82, -1.1],
} as const;

function saloon(
  kind: 'sedan' | 'police',
  who: 'player' | undefined,
  extra: (paint: Shape, trim: Shape, isFine: boolean) => void,
): VehicleShape {
  return car({ ...SALOON, kind, who }, extra);
}

const sedan = (who?: 'player'): VehicleShape =>
  saloon('sedan', who, (_paint, trim) => {
    badge(trim, 2.305, -0.36, 0.36, 0.42, 0.6, GRILLE);
  });

/** Where the saloon's flank bends, from above the sill to under the glass. */
export const DOOR_BANDS = [
  [0.34, 0.52],
  [0.52, 0.63],
  [0.63, 0.77],
  [0.77, 0.86],
] as const;

/**
 * The black-and-white: the saloon with white doors, a white roof and a bar of lamps on it.
 *
 * Its blinkers are the bar, red and then blue. That is all the flashing there is. It lights
 * nothing up, and costs what a blinker costs.
 */
function police(): VehicleShape {
  const barY = SALOON.house.roofY + 0.075;
  const shape = saloon('police', undefined, (_paint, trim, isFine) => {
    const { profile, house } = SALOON;
    if (isFine) {
      // The gap between the two doors is the black underneath, which saves drawing the line. In
      // bands, because the flank bulges: one flat sheet would lie inside it.
      for (const [low, high] of DOOR_BANDS) {
        flankPatch(trim, profile, -1.08, -0.21, low, high, WHITE, 0.012);
        flankPatch(trim, profile, -0.19, 0.81, low, high, WHITE, 0.012);
      }
    } else {
      flankPatch(trim, profile, -1.08, 0.81, 0.45, 0.78, WHITE, 0.03);
    }
    trim.box(
      [0, house.roofY + 0.004, (house.r0 + house.r1) / 2],
      [house.roofHalf * 2 - 0.03, 0.03, house.r1 - house.r0 - 0.03],
      WHITE,
    );
    if (!isFine) return;
    trim.box([0, barY - 0.045, -0.36], [1.16, 0.05, 0.3], DARK);
    // The bar across the front that says it does not mind bumping into you.
    for (const side of [-1, 1]) trim.box([0.42 * side, 0.55, 2.37], [0.07, 0.42, 0.1], DARK);
    trim.box([0, 0.62, 2.36], [0.91, 0.07, 0.08], DARK);
  });
  const lamp = (side: number, colour: Color): Shape =>
    new Shape()
      .box([0.33 * side, barY + 0.03, -0.36], [0.48, 0.15, 0.28], colour, 1, 0.92)
      .box([0.2 * side, 0.62, 2.39], [0.16, 0.05, 0.03], colour, 1);
  const sign = new Shape();
  for (const side of [-1, 1]) {
    // In the middle of the two doors, whichever way it reads.
    sign.text('POLICE', [0.935 * side, 0.64, -0.135], [0, 0, -side], [side, 0, 0], 0.2, INK);
  }
  sign.text('POLICE', [0, 0.86, -2.32], [-1, 0, 0], [0, 0, -1], 0.09, WHITE);
  return { ...shape, blinkers: [lamp(1, BRAKE), lamp(-1, BLUE)], signs: [sign] };
}

export const HATCH_PROFILE = profileOf('hatch', {
    sill: 0.23,
    tuck: 0.15,
    shoulder: 0.1,
    deck: [
      [-1.95, 0.88],
      [-1.86, 0.94],
      [0.95, 0.9],
      [1.5, 0.82],
      [1.84, 0.72],
      [1.95, 0.62],
    ],
  });

function hatch(who?: 'player'): VehicleShape {
  return car(
    {
      kind: 'hatch',
      profile: HATCH_PROFILE,
      house: {
        z0: -1.84,
        z1: 1.02,
        r0: -1.5,
        r1: 0.26,
        y: 0.92,
        roofY: 1.5,
        half: 0.78,
        roofHalf: 0.62,
        posts: [0.34, 0.62],
      },
      lights: { headY: 0.6, tailY: 0.76, headW: 0.26, headH: 0.18, tailW: 0.16, tailH: 0.26 },
      doors: [-0.24, 0.76],
      who,
    },
    (_paint, trim, isFine) => {
      badge(trim, 1.956, -0.3, 0.3, 0.4, 0.48, GRILLE);
      // A surfboard-shaped thing on the roof. It has not been in the water.
      if (isFine) trim.box([-0.2, 1.56, -0.6], [0.4, 0.05, 1.9], new Color(0xd8c48a), 0, 0.86);
    },
  );
}

export const PICKUP_PROFILE = profileOf('pickup', {
  sill: 0.36,
  tuck: 0.12,
  shoulder: 0.07,
  deck: [
    [-2.65, 1.06],
    [-2.55, 1.1],
    [0.1, 1.1],
    [1.3, 1.08],
    [2.3, 1.02],
    [2.65, 0.92],
  ],
});

function pickup(who?: 'player'): VehicleShape {
  const profile = PICKUP_PROFILE;
  return car(
    {
      kind: 'pickup',
      profile,
      house: {
        z0: -0.72,
        z1: 1.36,
        r0: -0.5,
        r1: 0.62,
        y: 1.09,
        roofY: 1.8,
        half: 0.87,
        roofHalf: 0.72,
        posts: [0.42],
      },
      lights: { headY: 0.82, tailY: 0.86, headW: 0.26, headH: 0.18, tailW: 0.14, tailH: 0.32 },
      doors: [-0.62, 0.2, 1.1],
      who,
    },
    (_paint, trim, isFine) => {
      trim.around([0, -5, 0]);
      trim.face(
        [
          [-0.76, 1.106, -2.5],
          [0.76, 1.106, -2.5],
          [0.76, 1.106, -0.84],
          [-0.76, 1.106, -0.84],
        ],
        DARK,
      );
      badge(trim, 2.656, -0.5, 0.5, 0.62, 0.9, GRILLE);
      if (!isFine) return;
      // Hauling: one single oat-milk crate.
      trim.box([0.25, 1.2, -1.2], [0.5, 0.3, 0.4], new Color(0xa88554));
      trim.box([-0.3, 1.14, -1.9], [0.5, 0.14, 0.7], new Color(0x5a6b84));
    },
  );
}

// ---- boxes on wheels ------------------------------------------------------------

export const VAN_PROFILE = profileOf('van', {
  sill: 0.3,
  tuck: 0.09,
  shoulder: 0.09,
  deck: [
    [-2.65, 2.1],
    [-2.5, 2.2],
    [0.95, 2.2],
    [1.1, 2.12],
    [1.95, 1.22],
    [2.5, 1.04],
    [2.65, 0.9],
  ],
});

function van(): VehicleShape {
  const profile = VAN_PROFILE;
  const lights: Lights = {
    headY: 0.8,
    tailY: 1.05,
    headW: 0.24,
    headH: 0.2,
    tailW: 0.1,
    tailH: 0.46,
  };
  const signs = (
    [
      ['PMF PLUMBING', 'WE STOP LEAKS. AND CHURN.'],
      ["KARL'S FOG REMOVAL", 'BACK BY 4 PM'],
      ['SOURDOUGH AS A SERVICE', 'NOW IN BETA'],
    ] as const
  ).map(([name, motto]) => {
    const sign = new Shape();
    for (const side of [-1, 1]) {
      const x = (profile.half + 0.006) * side;
      const size = Math.min(0.24, 3.05 / (name.length * 0.97));
      sign.text(name, [x, 1.52, -0.92], [0, 0, -side], [side, 0, 0], size, INK);
      sign.text(motto, [x, 1.24, -0.92], [0, 0, -side], [side, 0, 0], 0.085, INK);
    }
    return sign;
  });
  const house: House = {
    z0: 0.62,
    z1: 1.95,
    r0: 0.62,
    r1: 1.14,
    y: 1.22,
    roofY: 2.2,
    half: profile.half - 0.03,
    roofHalf: profile.half - 0.09,
    posts: [],
  };
  const detail = (paint: Shape, trim: Shape, isFine: boolean): void => {
    if (!isFine) windscreen(trim, profile, 1.16, 1.9);
    // Side glass, front doors only.
    trim.around(axisHeart(1));
    for (const side of isFine ? [] : [-1, 1]) {
      const x = (profile.half + 0.004) * side;
      trim.face(
        [
          [x, 1.24, 0.72],
          [x, 1.24, 1.62],
          [x, 1.8, 1.14],
          [x, 1.8, 0.72],
        ],
        PANE,
      );
    }
    badge(trim, -2.658, -0.72, -0.06, 1.35, 1.95, PANE);
    badge(trim, -2.658, 0.06, 0.72, 1.35, 1.95, PANE);
    if (!isFine) return;
    badge(trim, 2.656, -0.5, 0.5, 0.56, 0.74, GRILLE);
    shutLine(trim, profile, 0.58, 0.36, 2.02);
    shutLine(trim, profile, 1.72, 0.36, 1.2);
    shutLine(trim, profile, -0.62, 0.36, 2.02);
    mirrors(trim, profile, 1.6, 1.34);
    // A ladder, so that everybody knows it means business.
    for (const x of [-0.35, 0.05]) paint.box([x, 2.27, -0.8], [0.05, 0.06, 2.8], CHROME);
    for (let i = 0; i < 7; i += 1)
      paint.box([-0.15, 2.27, -2 + i * 0.4], [0.4, 0.04, 0.04], CHROME);
  };
  return boxy(profile, lights, signs, detail, { kind: 'van', house });
}

function truck(): VehicleShape {
  const profile = profileOf('truck', {
    sill: 0.42,
    tuck: 0.09,
    shoulder: 0.1,
    deck: [
      [1.35, 2.3],
      [2.35, 2.26],
      [2.95, 1.45],
      [3.45, 1.32],
      [3.6, 1.2],
    ],
  });
  // Only the cab is lofted. The rest is a box on a frame, which is what a truck is.
  const cab: Profile = { ...profile, rear: 1.35, wheels: [profile.wheels[0] ?? 0] };
  const lights: Lights = {
    headY: 0.95,
    tailY: 0.72,
    headW: 0.28,
    headH: 0.2,
    tailW: 0.24,
    tailH: 0.13,
  };
  const signs = (
    [
      ['BURN RATE LOGISTICS', 'WE ALWAYS RUN OUT EXACTLY ON TIME'],
      ['STEALTH FURNITURE', 'WE CANNOT TELL YOU WHAT IS IN HERE'],
    ] as const
  ).map(([name, motto]) => {
    const sign = new Shape();
    for (const side of [-1, 1]) {
      sign.text(name, [1.107 * side, 2.2, -1.15], [0, 0, -side], [side, 0, 0], 0.26, INK);
      sign.text(motto, [1.107 * side, 1.84, -1.15], [0, 0, -side], [side, 0, 0], 0.105, INK);
    }
    sign.text('HOW IS MY RUNWAY?', [0, 2.3, -3.615], [-1, 0, 0], [0, 0, -1], 0.13, INK);
    return sign;
  });
  const shape = boxy(
    cab,
    lights,
    signs,
    (paint, trim, isFine) => {
      if (!isFine) windscreen(trim, cab, 2.42, 2.9);
      trim.around(axisHeart(1));
      for (const side of isFine ? [] : [-1, 1]) {
        const x = (cab.half + 0.004) * side;
        trim.face(
          [
            [x, 1.46, 1.75],
            [x, 1.46, 2.72],
            [x, 2.05, 2.3],
            [x, 2.05, 1.75],
          ],
          PANE,
        );
      }
      const crate = new Color(0xf0efe9);
      trim.box([0, 1.94, -1.13], [2.2, 2.3, 4.94], crate);
      trim.box([0, 0.66, -1.2], [1, 0.26, 4.7], DARK);
      trim.box([0, 0.72, -3.52], [2.1, 0.12, 0.14], PLASTIC);
      if (!isFine) return;
      for (const side of [-1, 1]) {
        for (const y of [0.83, 3.07]) trim.box([1.09 * side, y, -1.13], [0.05, 0.05, 4.96], CHROME);
      }
      for (let i = 0; i < 6; i += 1)
        badge(trim, -3.606, -0.98, 0.98, 0.98 + i * 0.36, 0.99 + i * 0.36, GAP);
      badge(trim, 3.606, -0.6, 0.6, 0.66, 0.86, GRILLE);
      paint.box([0, 2.45, 1.75], [1.7, 0.36, 0.8], WHITE, 0, 0.75);
      mirrors(trim, cab, 2.72, 1.75);
      shutLine(trim, cab, 1.5, 0.5, 1.4);
      shutLine(trim, cab, 2.8, 0.5, 1.4);
    },
    {
      kind: 'truck',
      house: {
        z0: 1.45,
        z1: 2.95,
        r0: 1.45,
        r1: 2.35,
        y: 1.45,
        roofY: 2.32,
        half: cab.half - 0.03,
        roofHalf: cab.half - 0.1,
        posts: [],
      },
    },
    -3.6,
  );
  farWheels(shape.farTrim, { ...profile, wheels: [profile.wheels[1] ?? 0] });
  return shape;
}

function bus(): VehicleShape {
  const profile = profileOf('bus', {
    sill: 0.34,
    tuck: 0.08,
    shoulder: 0.16,
    deck: [
      [-5.2, 2.9],
      [-5, 3],
      [4.95, 3],
      [5.2, 2.86],
    ],
  });
  const lights: Lights = {
    headY: 0.78,
    tailY: 1,
    headW: 0.34,
    headH: 0.18,
    tailW: 0.16,
    tailH: 0.4,
  };
  const signs = ['14 SOON', '14 NOT IN SERVICE', '14 ASK THE APP'].map((where) => {
    const sign = new Shape();
    const lit = new Color(0xffb53a);
    sign.text(where, [0, 2.62, 5.226], [1, 0, 0], [0, 0, 1], where.length > 9 ? 0.13 : 0.2, lit, 1);
    sign.text(where, [-1.246, 2.66, 3.1], [0, 0, 1], [-1, 0, 0], 0.13, lit, 1);
    return sign;
  });
  const detail = (paint: Shape, trim: Shape, isFine: boolean): void => {
    if (!isFine) badge(trim, 5.212, -1.02, 1.02, 1.2, 2.44, PANE);
    badge(trim, 5.212, -0.9, 0.9, 2.5, 2.76, DARK);
    badge(trim, -5.212, -0.85, 0.85, 1.7, 2.5, PANE);
    flankPatch(trim, profile, -4.62, 4.62, 0.95, 1.07, new Color(0xb5443a));
    trim.around(axisHeart(1.6));
    for (const side of [-1, 1]) {
      const x = (profile.half + 0.006) * side;
      // The seventh of them is the driver's, and that one can be seen through.
      const count = isFine ? 6 : 1;
      const long = isFine ? 1.3 : 9.1;
      for (let i = 0; i < count; i += 1) {
        const z0 = -4.7 + i * long;
        const z1 = z0 + long - 0.12;
        trim.face(
          [
            [x, 1.5, z0],
            [x, 1.5, z1],
            [x, 2.44, z1],
            [x, 2.44, z0],
          ],
          PANE,
        );
      }
      if (side < 0) {
        // Doors, on the kerb side.
        for (const z of isFine ? [4.0, -0.4] : []) {
          const out = x - 0.006;
          trim.face(
            [
              [out, 0.42, z - 0.55],
              [out, 0.42, z + 0.55],
              [out, 2.44, z + 0.55],
              [out, 2.44, z - 0.55],
            ],
            DARK,
          );
          for (const leaf of [-0.27, 0.27]) {
            trim.face(
              [
                [out - 0.006, 0.6, z + leaf - 0.21],
                [out - 0.006, 0.6, z + leaf + 0.21],
                [out - 0.006, 2.3, z + leaf + 0.21],
                [out - 0.006, 2.3, z + leaf - 0.21],
              ],
              PANE,
            );
          }
        }
        trim.face(
          [
            [x - 0.006, 2.54, 2.2],
            [x - 0.006, 2.54, 4],
            [x - 0.006, 2.78, 4],
            [x - 0.006, 2.78, 2.2],
          ],
          DARK,
        );
      }
    }
    if (!isFine) return;
    trim.box([0, 3.06, -2.6], [1.5, 0.16, 1.9], CHROME, 0, 0.9);
    trim.box([0, 3.06, 1.8], [1.4, 0.14, 1.2], CHROME, 0, 0.9);
    mirrors(trim, profile, 5.1, 2.2);
    // A bicycle rack nobody has ever seen folded down.
    trim.box([0, 0.72, 5.3], [1.5, 0.05, 0.12], DARK);
    // What the destination hangs on, over the windscreen.
    paint.box([0, 2.67, 4.25], [profile.half * 2 - 0.04, 0.42, 1.9], WHITE);
    paint.box([0, 2.94, 4.23], [profile.half * 2 - 0.04, 0.12, 1.9], WHITE, 0, 0.88);
  };
  return boxy(profile, lights, signs, detail, {
    kind: 'bus',
    house: {
      z0: 3.32,
      z1: 5.19,
      r0: 3.32,
      r1: 5.16,
      y: 1.2,
      roofY: 2.5,
      half: profile.half - 0.03,
      roofHalf: profile.half - 0.03,
      posts: [],
    },
  });
}

/** The top deck: where it is, and who has a seat up there. */
const TOP_Y = 2.42;
const TOURISTS = Object.freeze([
  0xe9e6dc, 0xd8402f, 0x3f7fae, 0xe3b23c, 0x5c9c64, 0xc8637f, 0x2f3d52, 0xe0702c,
] as const); // prettier-ignore

/** Seven rows of benches in the wind, and more than half of the seats taken. */
function topDeck(paint: Shape, trim: Shape, half: number, isFine: boolean): void {
  const [back, front] = [-4.6, 4.5];
  const middle = (front + back) / 2;
  const [low, high] = [TOP_Y - 0.02, TOP_Y + 0.6];
  const wall = (on: Shape, a: Point, b: Point, colour: Color): void => {
    on.face([a, [b[0], a[1], b[2]], b, [a[0], b[1], a[2]]], colour);
  };
  // Seen from outside, and from inside over the other side.
  for (const [inset, isIn] of [
    [0.02, false],
    [0.09, true],
  ] as const) {
    // prettier-ignore
    const x = half - inset;
    const [z0, z1] = [back - 0.09 + inset, front + 0.09 - inset];
    if (!isIn) paint.around([0, TOP_Y, middle]);
    for (const side of [-1, 1]) {
      if (isIn) paint.around([x * side * 3, TOP_Y, middle]);
      wall(paint, [x * side, low, z0], [x * side, high, z1], WHITE);
    }
    for (const z of [z0, z1]) {
      if (isIn) paint.around([0, TOP_Y, middle + (z - middle) * 3]);
      wall(paint, [-x, low, z], [x, high, z], WHITE);
    }
  }
  trim.around([0, 0, middle]);
  const wide = half - 0.09;
  trim.face([[-wide, TOP_Y + 0.02, back], [wide, TOP_Y + 0.02, back], [wide, TOP_Y + 0.02, front], [-wide, TOP_Y + 0.02, front]], SEAT); // prettier-ignore
  if (isFine) {
    const rail = new Color(0xe9e4d6);
    for (const side of [-1, 1]) {
      trim.box(
        [(half - 0.05) * side, TOP_Y + 0.63, middle],
        [0.09, 0.06, front - back + 0.1],
        rail,
      );
    }
    // Against the worst of the fog.
    trim.box([0, TOP_Y + 0.84, front], [half * 2 - 0.2, 0.42, 0.04], PANE);
  }
  for (let row = 0; row < 7; row += 1) {
    const z = 3.4 - row * 1.14;
    for (const side of [-1, 1]) {
      const from = row * 4 + (side < 0 ? 0 : 2);
      if (isFine) {
        const at = z - 0.2;
        trim.around([0.64 * side, TOP_Y, z]);
        wall(trim, [0.24 * side, TOP_Y, at], [1.04 * side, TOP_Y + 0.7, at], INK);
        trim.around([0.64 * side, TOP_Y, at - 1]);
        wall(trim, [0.24 * side, TOP_Y, at - 0.02], [1.04 * side, TOP_Y + 0.7, at - 0.02], INK);
      }
      const taken = [from, from + 1].filter((n) => (n * 7) % 10 >= 4);
      for (const n of isFine ? taken : taken.slice(0, 1)) {
        const x = (n - from === 0 ? 0.42 : 0.86) * side;
        const shirt = new Color(TOURISTS[(n * 5) % TOURISTS.length] ?? 0xe9e6dc);
        if (!isFine) {
          // Two of them in one, and every other pair.
          if ((row + (side < 0 ? 0 : 1)) % 2 === 0 && row < 6) trim.box([0.64 * side, TOP_Y + 0.68, z], [0.84, 0.8, 0.24], shirt, 0, 0.6); // prettier-ignore
          continue;
        }
        const skin = new Color([0xf0c8a4, 0xc99a78, 0x8a5a3c, 0xe0ac84][(n * 3) % 4] ?? 0xc99a78);
        const hair = new Color([0x2b211c, 0x6b4a2f, 0xb98a4a, 0xe9e6dc][(n * 11) % 4] ?? 0x2b211c);
        trim.box([x, TOP_Y + 0.6, z], [0.38, 0.52, 0.24], shirt, 0, 0.82);
        trim.box([x, TOP_Y + 1, z], [0.2, 0.28, 0.2], hair, 0, 0.9);
        trim.around([x, TOP_Y + 1, z]);
        wall(
          trim,
          [x - 0.085, TOP_Y + 0.87, z + 0.106],
          [x + 0.085, TOP_Y + 1.06, z + 0.106],
          skin,
        );
        // One in five is filming it.
        if (n % 5 !== 0) continue;
        trim.bar(
          [x + 0.16, TOP_Y + 0.72, z + 0.05],
          [x + 0.08, TOP_Y + 1.02, z + 0.34],
          0.07,
          shirt,
        );
        trim.box([x + 0.06, TOP_Y + 1.06, z + 0.37], [0.14, 0.08, 0.02], DARK);
      }
    }
  }
}

function tourbus(): VehicleShape {
  const profile = profileOf('tourbus', {
    sill: 0.34,
    tuck: 0.1,
    shoulder: 0.1,
    deck: [
      [-4.9, TOP_Y - 0.1],
      [-4.7, TOP_Y],
      [4.65, TOP_Y],
      [4.9, TOP_Y - 0.14],
    ],
  });
  const lights: Lights = {
    headY: 0.78, tailY: 1, headW: 0.34, headH: 0.18, tailW: 0.16, tailH: 0.4,
  }; // prettier-ignore
  const signs = ['SEE IT ALL', 'BRIDGE AND BACK', 'HOLD YOUR HAT'].map((what) => {
    const sign = new Shape();
    const size = what.length > 10 ? 0.3 : 0.36;
    for (const side of [-1, 1]) {
      const x = (profile.half - 0.01) * side;
      sign.text(what, [x, TOP_Y + 0.3, -0.4], [0, 0, -side], [side, 0, 0], size, WHITE);
    }
    return sign;
  });
  const detail = (paint: Shape, trim: Shape, isFine: boolean): void => {
    if (!isFine) badge(trim, 4.912, -1.02, 1.02, 1.2, 2.2, PANE);
    badge(trim, -4.912, -0.85, 0.85, 1.4, 2.1, PANE);
    trim.around(axisHeart(1.6));
    for (const side of [-1, 1]) {
      const x = (profile.half + 0.006) * side;
      const count = isFine ? 6 : 1;
      const long = isFine ? 1.24 : 7.6;
      for (let i = 0; i < count; i += 1) {
        const z0 = -4.5 + i * long;
        const z1 = z0 + long - 0.12;
        trim.face([[x, 1.32, z0], [x, 1.32, z1], [x, 2.12, z1], [x, 2.12, z0]], PANE); // prettier-ignore
      }
    }
    topDeck(paint, trim, profile.half, isFine);
    if (isFine) mirrors(trim, profile, 4.8, 2);
  };
  return boxy(profile, lights, signs, detail, {
    kind: 'tourbus',
    house: {
      z0: 3.02,
      z1: 4.89,
      r0: 3.02,
      r1: 4.86,
      y: 1.2,
      roofY: TOP_Y - 0.06,
      half: profile.half - 0.03,
      roofHalf: profile.half - 0.03,
      posts: [],
    },
  });
}

/** The part of a box on wheels that has somebody in it. */
interface Cab {
  readonly kind: VehicleKind;
  readonly house: House;
}

/** From afar the glass is painted on. */
function windscreen(trim: Shape, profile: Profile, back: number, front: number): void {
  trim.around([0, -5, -5]);
  const at = (z: number, side: number): Point => [
    (halfAt(profile, z) - profile.shoulder - 0.05) * side,
    deckAt(profile, z) + 0.008,
    z + 0.006,
  ];
  trim.face([at(back, -1), at(back, 1), at(front, 1), at(front, -1)], PANE);
}

function boxy(
  profile: Profile,
  lights: Lights,
  signs: readonly Shape[],
  detail: (paint: Shape, trim: Shape, isFine: boolean) => void,
  cab: Cab,
  tail = profile.rear,
): VehicleShape {
  const paint = bodywork();
  const trim = bodywork();
  const glass = new Shape();
  // Close to, the front of the box is cut down to the belt and a glasshouse stands on it.
  const { house } = cab;
  const kept = profile.deck.filter(([z]) => z < house.z0 - 0.03);
  const nose = profile.deck.filter(([z, y]) => z > house.z1 && y < house.y);
  loft(
    paint,
    {
      ...profile,
      deck: [
        ...kept,
        [house.z0 - 0.02, deckAt(profile, house.z0 - 0.02)],
        [house.z0, house.y],
        [Math.min(house.z1, profile.front), house.y],
        ...nose,
      ],
    },
    WHITE,
    true,
  );
  greenhouse(house, paint, glass, WHITE);
  inside(trim, house, SEATS[cab.kind]?.[2] ?? (house.z0 + house.z1) / 2, 'theirs', false);
  chassis(trim, profile);
  const lit = ends({ ...profile, rear: tail }, lights, trim, true);
  detail(paint, trim, true);
  const farPaint = bodywork();
  const farTrim = bodywork();
  loft(farPaint, profile, WHITE, false);
  ends({ ...profile, rear: tail }, lights, farTrim, false);
  farWheels(farTrim, profile);
  detail(farPaint, farTrim, false);
  return { paint, trim, glass, farPaint, farTrim, ...lit, signs };
}

// ---- two wheels -------------------------------------------------------------------

export const PEDAL_POSES = 6;

/** A rider with the legs at one of {@link PEDAL_POSES} places round the crank. */
function rider(pose: number): Shape {
  const shape = new Shape();
  const tights = new Color(0x2a2d35);
  const socks = new Color(0x3d424d);
  const hip: Point = [0, 0.95, -0.28];
  const crank: Point = [0, 0.32, 0.02];
  for (const side of [-1, 1]) {
    const angle = (pose / PEDAL_POSES) * Math.PI * 2 + (side > 0 ? Math.PI : 0);
    const foot: Point = [
      0.1 * side,
      crank[1] + Math.cos(angle) * 0.17,
      crank[2] + Math.sin(angle) * 0.17,
    ];
    const from: Point = [0.1 * side, hip[1], hip[2]];
    // The knee, by the law of cosines, bent forwards.
    const dy = foot[1] - from[1];
    const dz = foot[2] - from[2];
    const reach = Math.min(0.86, Math.hypot(dy, dz));
    const out = Math.sqrt(Math.max(0, 0.44 * 0.44 - (reach / 2) ** 2));
    const knee: Point = [
      0.1 * side,
      from[1] + dy / 2 + (dz / reach) * out,
      from[2] + dz / 2 - (dy / reach) * out,
    ];
    shape.bar(from, knee, 0.13, tights);
    shape.bar(knee, foot, 0.09, socks);
    shape.box([foot[0], foot[1], foot[2] + 0.04], [0.09, 0.07, 0.24], WHITE);
  }
  return shape;
}

/** A bicycle without its wheels and its cranks, which turn. */
function bicycle(trim: Shape): void {
  const frame = new Color(0xd0d4da);
  const front = 0.52;
  const back = -0.53;
  const r = VEHICLES.cyclist.wheelRadiusM;
  trim.bar([0, r, back], [0, 0.32, 0.02], 0.035, frame);
  trim.bar([0, 0.32, 0.02], [0, 0.86, -0.2], 0.04, frame);
  trim.bar([0, 0.32, 0.02], [0, 0.8, 0.36], 0.045, frame);
  trim.bar([0, 0.78, -0.17], [0, 0.82, 0.36], 0.04, frame);
  trim.bar([0, r, back], [0, 0.78, -0.17], 0.03, frame);
  trim.bar([0, r, front], [0, 0.98, 0.36], 0.04, frame);
  trim.bar([-0.24, 1, 0.38], [0.24, 1, 0.38], 0.035, DARK);
  trim.box([0, 0.9, -0.24], [0.14, 0.06, 0.26], DARK);
  trim.box([0, 0.9, 0.42], [0.07, 0.07, 0.05], HEAD, 1);
  trim.box([0, 0.78, -0.3], [0.05, 0.06, 0.04], TAIL, 0.9);
}

function cyclist(): VehicleShape {
  const trim = new Shape();
  const paint = new Shape();
  bicycle(trim);
  // The jacket takes the paint, the laptop bag does not. The head is one of `driver-shapes.ts`.
  paint.around([0, 1.2, -0.1]);
  paint.box([0, 1.02, -0.24], [0.32, 0.2, 0.24], WHITE, 0, 0.95);
  paint.bar([0, 1.06, -0.22], [0, 1.42, 0.02], 0.3, WHITE);
  for (const side of [-1, 1]) {
    paint.bar([0.17 * side, 1.4, 0], [0.2 * side, 1.04, 0.36], 0.09, WHITE);
  }
  trim.box([0, 1.32, -0.22], [0.28, 0.34, 0.14], INK, 0, 0.9);
  const lit = { brake: new Shape(), blinkers: [new Shape(), new Shape()] as const };
  lit.brake.box([0, 0.78, -0.33], [0.07, 0.08, 0.03], BRAKE, 1);
  for (const [i, blinker] of lit.blinkers.entries()) {
    blinker.box([i === 0 ? 0.24 : -0.24, 1.0, 0.3], [0.04, 0.04, 0.04], AMBER, 1);
  }
  const farTrim = new Shape();
  farTrim.box([0, 0.34, 0], [0.05, 0.5, 1.6], DARK);
  farTrim.box([0, 0.7, -0.1], [0.24, 0.6, 0.4], INK);
  farTrim.box([0, 1.66, 0.08], [0.2, 0.3, 0.22], WHITE);
  const farPaint = new Shape();
  farPaint.bar([0, 1, -0.24], [0, 1.45, 0.02], 0.32, WHITE);
  return { paint, trim, glass: null, farPaint, farTrim, ...lit, plates: null, signs: [] };
}

/** A big one, with somebody in leathers on it. The head is one of `driver-shapes.ts`. */
function motorbike(): VehicleShape {
  const [paint, trim] = [new Shape(), new Shape()];
  const leather = new Color(0x2b2e35);
  const boot = new Color(0x1b1d22);
  const [front, back] = [0.725, -0.725];
  const r = VEHICLES.motorbike.wheelRadiusM;
  // Fork, engine and pipes.
  for (const side of [-1, 1]) {
    trim.bar([0.1 * side, r, front], [0.12 * side, 0.92, front - 0.27], 0.05, CHROME);
    trim.bar([0.12 * side, r, back], [0.12 * side, 0.46, -0.1], 0.06, GAP);
    trim.bar([0.17 * side, 0.3, 0.16], [0.19 * side, 0.36, -0.86], 0.085, CHROME);
    trim.bar([0.12 * side, 0.95, 0.42], [0.37 * side, 1, 0.27], 0.035, DARK);
  }
  trim.box([0, 0.46, 0.04], [0.3, 0.38, 0.5], GAP, 0, 0.8);
  trim.box([0, 0.8, -0.42], [0.28, 0.1, 0.66], DARK, 0, 0.85);
  trim.box([0, 0.9, 0.58], [0.18, 0.18, 0.1], HEAD, 1);
  trim.box([0, 0.78, -0.84], [0.14, 0.08, 0.05], TAIL, 0.32);
  paint.around([0, 0.8, 0]);
  paint.box([0, 0.84, 0.14], [0.32, 0.24, 0.48], WHITE, 0, 0.72);
  paint.box([0, 0.72, back + 0.02], [0.18, 0.05, 0.5], WHITE);
  paint.box([0, 0.69, front], [0.14, 0.04, 0.4], WHITE);
  // Whoever rides it sits further back than on a bicycle, with the knees up.
  trim.bar([0, 0.92, -0.34], [0, 1.36, -0.06], 0.36, leather);
  for (const side of [-1, 1]) {
    trim.bar([0.12 * side, 0.92, -0.3], [0.22 * side, 0.8, 0.14], 0.16, leather);
    trim.bar([0.22 * side, 0.8, 0.14], [0.2 * side, 0.36, -0.08], 0.12, leather);
    trim.box([0.2 * side, 0.3, 0], [0.1, 0.1, 0.27], boot);
    trim.bar([0.19 * side, 1.33, -0.05], [0.27 * side, 1.1, 0.14], 0.11, leather);
    trim.bar([0.27 * side, 1.1, 0.14], [0.22 * side, 0.98, 0.32], 0.085, leather);
  }
  const lit = { brake: new Shape(), blinkers: [new Shape(), new Shape()] as const };
  lit.brake.box([0, 0.78, -0.87], [0.17, 0.1, 0.03], BRAKE, 1);
  for (const [i, blinker] of lit.blinkers.entries()) {
    const x = i === 0 ? 0.24 : -0.24;
    blinker.box([x, 0.84, 0.52], [0.06, 0.05, 0.05], AMBER, 1);
    blinker.box([x, 0.78, -0.8], [0.06, 0.05, 0.05], AMBER, 1);
  }
  const farPaint = new Shape();
  farPaint.box([0, 0.8, 0], [0.3, 0.3, 0.9], WHITE, 0, 0.8);
  const farTrim = new Shape();
  farTrim.box([0, 0.36, 0], [0.12, 0.62, 2], DARK);
  farTrim.bar([0, 0.9, -0.34], [0, 1.38, -0.06], 0.4, leather);
  farTrim.box([0, 1.68, 0.06], [0.24, 0.28, 0.26], CHROME);
  farTrim.box([0, 0.9, 0.6], [0.18, 0.18, 0.06], HEAD, 1);
  farTrim.box([0, 0.78, -0.86], [0.16, 0.1, 0.05], TAIL, 0.32);
  return { paint, trim, glass: null, farPaint, farTrim, ...lit, plates: null, signs: [] };
}

function riderless(): VacantShape {
  const trim = new Shape();
  bicycle(trim);
  const farTrim = new Shape();
  farTrim.box([0, 0.34, 0], [0.05, 0.5, 1.6], DARK);
  return { paint: null, trim, farPaint: null, farTrim };
}

/** Both cranks about their own middle, the left one forwards, and one pedal. */
function cranks(): Shape {
  const shape = new Shape();
  shape.drum([-0.045, 0, 0], 'x', 0.085, 0.012, 14, CHROME, CHROME);
  for (const side of [-1, 1]) {
    shape.bar([0.06 * side, 0, 0], [0.06 * side, 0, 0.17 * side], 0.026, DARK);
  }
  return shape;
}

const pedal = (): Shape => new Shape().box([0, 0, 0], [0.09, 0.025, 0.08], DARK);

// ---- parts shared by all of them ----------------------------------------------------

/** One wheel of radius 1, its face towards +x. */
function wheel(): Shape {
  const shape = new Shape((colour) => WHEEL_FINISHES.get(colour) ?? FINISH.none);
  const wide = 0.62;
  shape.drum([-wide / 2, 0, 0], 'x', 1, wide, 18, TYRE, TYRE);
  shape.drum([0.008, 0, 0], 'x', 0.7, 0.012, 18, PLASTIC, PLASTIC);
  shape.around([-1, 0, 0]);
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    const at = (r: number, off: number): Point => [
      0.03,
      Math.cos(a) * r - Math.sin(a) * off,
      Math.sin(a) * r + Math.cos(a) * off,
    ];
    shape.face([at(0.08, -0.12), at(0.68, -0.16), at(0.68, 0.16), at(0.08, 0.12)], CHROME);
  }
  shape.drum([0.03, 0, 0], 'x', 0.17, 0.02, 8, CHROME, CHROME);
  return shape;
}

/** A bicycle's. */
function hoop(): Shape {
  const shape = new Shape();
  const count = 14;
  const at = (i: number, r: number, x: number): Point => [
    x,
    Math.cos((i / count) * Math.PI * 2) * r,
    Math.sin((i / count) * Math.PI * 2) * r,
  ];
  for (let i = 0; i < count; i += 1) {
    shape.around([0, 0, 0]);
    shape.face([at(i, 1, -0.05), at(i + 1, 1, -0.05), at(i + 1, 1, 0.05), at(i, 1, 0.05)], TYRE);
    for (const side of [-1, 1]) {
      shape.around([-side, 0, 0]);
      const x = 0.05 * side;
      shape.face([at(i, 0.88, x), at(i + 1, 0.88, x), at(i + 1, 1, x), at(i, 1, x)], TYRE);
      if (i % 2 === 0)
        shape.face([at(i, 0.88, 0), at(i, 0.05, 0.01 * side), at(i + 0.2, 0.88, 0)], CHROME);
    }
  }
  return shape;
}

/** Where a signal's lenses are, from the top. */
const LENS_Y = [3.42, 3.14, 2.86] as const;

function signalPost(): Shape {
  const pole = new Color(0x3d4a45);
  const shape = new Shape();
  shape.drum([0, 0.12, 0], 'y', 0.17, 0.24, 8, pole, pole, 0, 0.1);
  shape.drum([0, 1.9, 0], 'y', 0.065, 3.4, 8, pole);
  shape.box([0, 3.14, 0.12], [0.34, 0.94, 0.2], DARK);
  const dim = [new Color(0x3a1512), new Color(0x3a2a10), new Color(0x10301e)];
  LENS_Y.forEach((y, i) => {
    shape.drum([0, y, 0.225], 'z', 0.105, 0.012, 10, dim[i] ?? DARK);
    shape.box([0, y + 0.12, 0.29], [0.24, 0.025, 0.14], DARK);
  });
  return shape;
}

function lens(index: number): Shape {
  const lit = [new Color(0xff3a26), new Color(0xffb02a), new Color(0x3cf08a)][index] ?? WHITE;
  return new Shape().drum([0, LENS_Y[index] ?? 0, 0.236], 'z', 0.105, 0.014, 10, lit, lit, 1);
}

function stopSign(): Shape {
  const shape = new Shape();
  const pole = new Color(0x8b9096);
  shape.box([0, 1.15, 0], [0.05, 2.3, 0.05], pole);
  shape.around([0, 2.35, -1]);
  const ring = (r: number, z: number): Point[] =>
    [...Array(8).keys()].map((i): Point => {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      return [Math.cos(a) * r, 2.35 + Math.sin(a) * r, z];
    });
  shape.face(ring(0.38, 0.035), WHITE);
  shape.face(ring(0.35, 0.04), new Color(0xb3261e));
  shape.around([0, 2.35, 1]);
  shape.face(ring(0.38, 0.03), pole);
  shape.text('STOP', [0, 2.35, 0.045], [1, 0, 0], [0, 0, 1], 0.2, WHITE);
  return shape;
}

/**
 * The back seat of a robotaxi, from the inside. Replaces the car while the player rides in it:
 * two empty seats, a wheel that turns by itself, and a screen that is very pleased to have them.
 */
function cabin(): Shape {
  const shape = new Shape();
  const lining = new Color(0xb9b7b0);
  const cloth = new Color(0x4a505b);
  const inner: Point = [0, 1.15, -0.3];
  shape.around(inner);
  // Dash, scuttle and bonnet.
  shape.box([0, 0.86, 1.02], [1.56, 0.3, 0.5], PLASTIC, 0, 0.94);
  shape.box([0, 0.86, 1.72], [1.6, 0.14, 1.1], WHITE, 0, 0.93);
  // Doors, below the glass.
  for (const side of [-1, 1]) {
    shape.box([0.84 * side, 0.68, -0.4], [0.08, 0.6, 3.1], lining);
    shape.box([0.8 * side, 0.94, -0.4], [0.1, 0.06, 3], PLASTIC);
    // Pillars lean in to the roof.
    shape.bar([0.8 * side, 0.97, 1.16], [0.64 * side, 1.66, 0.42], 0.07, lining);
    shape.bar([0.82 * side, 0.97, -0.18], [0.66 * side, 1.66, -0.2], 0.09, lining);
    shape.box([0.66 * side, 1.66, -0.7], [0.08, 0.07, 2.3], lining);
    // Front seats with nobody in them.
    const x = 0.38 * side;
    shape.box([x, 0.82, 0.06], [0.44, 0.6, 0.15], cloth, 0, 0.88);
    shape.box([x, 1.2, 0.05], [0.22, 0.13, 0.09], cloth, 0, 0.88);
    shape.box([x, 0.56, 0.3], [0.5, 0.16, 0.5], cloth);
  }
  shape.box([0, 1.7, -0.7], [1.36, 0.05, 2.3], lining);
  shape.box([0, 1.66, 0.4], [1.3, 0.07, 0.08], lining);
  shape.box([0, 1.56, 0.44], [0.26, 0.07, 0.03], DARK);
  // Between the seats: a screen.
  const glow = new Color(0x4fd0c4);
  shape.box([0, 1.1, 0.72], [0.42, 0.26, 0.03], DARK);
  shape.box([0, 1.1, 0.7], [0.38, 0.22, 0.012], new Color(0x0f2a30), 0.6);
  shape.text('WAYMORE', [0, 1.145, 0.692], [-1, 0, 0], [0, 0, -1], 0.038, glow, 1);
  shape.text('ON THE WAY', [0, 1.07, 0.692], [-1, 0, 0], [0, 0, -1], 0.038, glow, 1);
  shape.box([0, 0.6, 0.3], [0.2, 0.3, 0.7], PLASTIC);
  return shape;
}

/** The steering wheel in {@link cabin}, about its own middle. Nobody is holding it. */
function helm(): Shape {
  const shape = new Shape();
  const at = (i: number): Point => [
    Math.cos((i / 14) * Math.PI * 2) * 0.19,
    Math.sin((i / 14) * Math.PI * 2) * 0.19,
    0,
  ];
  for (let i = 0; i < 14; i += 1) shape.bar(at(i), at(i + 1), 0.03, DARK);
  for (const angle of [0.1, Math.PI - 0.1, -Math.PI / 2]) {
    shape.bar([0, 0, 0], [Math.cos(angle) * 0.18, Math.sin(angle) * 0.18, 0], 0.035, PLASTIC);
  }
  shape.box([0, 0, 0], [0.11, 0.08, 0.04], TEAL);
  return shape;
}

/** A soft enough dark patch to sit a car on the road: a rectangle with its corners off. */
function patch(): Shape {
  const shape = new Shape().around([0, -5, 0]);
  const c = 0.12;
  shape.face(
    [
      [-0.5 + c, 0, -0.5],
      [0.5 - c, 0, -0.5],
      [0.5, 0, -0.5 + c / 2],
      [0.5, 0, 0.5 - c / 2],
      [0.5 - c, 0, 0.5],
      [-0.5 + c, 0, 0.5],
      [-0.5, 0, 0.5 - c / 2],
      [-0.5, 0, -0.5 + c / 2],
    ],
    WHITE,
  );
  return shape;
}

export interface TrafficShapes {
  readonly vehicles: Readonly<Record<VehicleKind, VehicleShape>>;
  /** Only of those that show who is driving. */
  readonly vacant: Readonly<Partial<Record<VehicleKind, VacantShape>>>;
  readonly drivers: DriverShapes;
  readonly cranks: Shape;
  readonly pedal: Shape;
  readonly wheel: Shape;
  readonly hoop: Shape;
  readonly legs: readonly Shape[];
  readonly dome: Shape;
  readonly signalPost: Shape;
  /** Red, amber, green. */
  readonly lenses: readonly Shape[];
  readonly stopSign: Shape;
  readonly cabin: Shape;
  readonly helm: Shape;
  /** One metre square, for the shade under a car. */
  readonly patch: Shape;
  readonly numbers: readonly Shape[];
}

export function createTrafficShapes(): TrafficShapes {
  return {
    vehicles: {
      waymore: waymore(),
      sedan: sedan(),
      hatch: hatch(),
      pickup: pickup(),
      van: van(),
      truck: truck(),
      bus: bus(),
      cyclist: cyclist(),
      police: police(),
      tourbus: tourbus(),
      motorbike: motorbike(),
    },
    vacant: {
      sedan: sedan('player'),
      hatch: hatch('player'),
      pickup: pickup('player'),
      cyclist: riderless(),
    },
    drivers: createDriverShapes(),
    cranks: cranks(),
    pedal: pedal(),
    wheel: wheel(),
    hoop: hoop(),
    legs: [...Array(PEDAL_POSES).keys()].map(rider),
    dome: dome(),
    signalPost: signalPost(),
    lenses: [0, 1, 2].map(lens),
    stopSign: stopSign(),
    cabin: cabin(),
    helm: helm(),
    patch: patch(),
    numbers: NUMBERS.map(number),
  };
}
