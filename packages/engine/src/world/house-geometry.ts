/**
 * The shapes of the buildings a player puts down.
 *
 * A box with a colour ramp was enough to prove that placing worked, and not enough for the story,
 * which spends a chapter earning one. So the two small kinds are proper San Francisco houses: a
 * bay window, steps up to a painted door, a cornice on brackets, sash windows on every side.
 *
 * ## Windows and night come from the city's own shader
 *
 * The `buildings` material already draws walls, sashes and lamplight from two vertex attributes
 * (`stream/city-surface.ts`), so nothing here needs a texture or a material of its own. A window is
 * one quad that claims to be a single bay of a side wall, stretched to whatever size it should be.
 * Walls claim to be a wall too short for a window, which keeps the clapboard, the dirt at the foot
 * and the darkening after sunset without the shader putting windows of its own on them.
 *
 * ## Everything stays inside the box
 *
 * Collision is the kind's footprint and height, and was before there was anything to see. So the
 * steps, the bay and the cornice are cut out of that box rather than added on to it: nobody walks
 * into an invisible wall, and nothing sticks out that could be walked through.
 *
 * The front is local -z, because a building is placed with its -z side towards the player.
 */

import { BufferAttribute, BufferGeometry, Color } from 'three';

import { SURFACE } from '../stream/city-surface.js';

/** The size a building has to fit in. The catalogue's kinds are this and more. */
export interface BuildingBox {
  readonly widthM: number;
  readonly depthM: number;
  readonly heightM: number;
  readonly roofM: number;
  readonly wallColour: number;
  readonly roofColour: number;
}

interface HousePaint {
  readonly wall: number;
  /** The bay, the frieze and the gable. */
  readonly accent: number;
  readonly door: number;
}

/**
 * One street of painted ladies. The first two are the ones people picture; the rest keep a row of
 * them from repeating. Saturated less than paint is, because the sun here adds its own.
 */
const HOUSE_PAINTS: readonly HousePaint[] = Object.freeze([
  Object.freeze({ wall: 0x8fb0bd, accent: 0x5f8596, door: 0xa8402f }),
  Object.freeze({ wall: 0xe0b765, accent: 0xb9813c, door: 0x2f5a62 }),
  Object.freeze({ wall: 0xd2938a, accent: 0xa45f5c, door: 0x2f4a3b }),
  Object.freeze({ wall: 0x9db389, accent: 0x67805a, door: 0x8a3a2a }),
  Object.freeze({ wall: 0xb3a3c4, accent: 0x7c6a96, door: 0xc98a2e }),
]);

export const HOUSE_VARIANTS = HOUSE_PAINTS.length;

const TRIM = 0xe9e2d0;
const STEP = 0xb3aa9c;
const FOUNDATION = 0x8d8478;
const ROOF = 0x5a5750;
const BRASS = 0xd8a94a;
const LAMPLIGHT = 0xffe2b0;

/**
 * Seeds the shader reads its per-wall dice from. These are not arbitrary: each was searched for,
 * by running the shader's hash, for cream trim and a window that is there at all, and either lit
 * after dark or not. They are all small because the hash magnifies rounding, and a small seed
 * leaves less of it.
 */
const CLAPBOARD_SEED = 0.32;
const SMOOTH_SEED = 0.3;
const LIT_SEEDS = Object.freeze([0.008664, 0.007681, 0.010946, 0.012168, 0.008354, 0.011638]);
const DARK_SEEDS = Object.freeze([0.007679, 0.009367, 0.010201]);

/** The bay of a side wall that a window quad claims to be, in the shader's own metres. */
const CARD = Object.freeze({
  runM: 2.2,
  topM: 6.55,
  /** Half the width of the trim, including its ledge. */
  halfM: 0.78,
  fromM: 3.65,
  toM: 5.95,
});

/** Far enough off the wall not to flicker against it from across the street. */
const PROUD_M = 0.025;

type Point = readonly [x: number, y: number, z: number];

interface Finish {
  readonly colour: number;
  readonly kind: number;
  readonly seed: number;
}

/** Collects quads with every attribute the `buildings` material reads. */
class HouseBuilder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly colour: number[] = [];
  private readonly surfaceA: number[] = [];
  private readonly surfaceB: number[] = [];
  private readonly index: number[] = [];
  private readonly tint = new Color();

  /**
   * A flat face from its corners, anticlockwise from outside. `across` gives each corner's
   * (along, up) on the surface; without it the face is as tall as it stands and plain.
   */
  face(
    corners: readonly Point[],
    finish: Finish,
    across?: { readonly at: readonly (readonly [number, number])[]; run: number; top: number },
  ): void {
    const [a, b, c] = corners;
    if (a === undefined || b === undefined || c === undefined) return;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    const first = this.position.length / 3;
    this.tint.set(finish.colour);
    corners.forEach((corner, at) => {
      this.position.push(...corner);
      this.normal.push(nx / length, ny / length, nz / length);
      this.colour.push(this.tint.r, this.tint.g, this.tint.b);
      const on = across?.at[at];
      this.surfaceA.push(on?.[0] ?? 0, on?.[1] ?? corner[1], across?.run ?? 1, across?.top ?? 100);
      this.surfaceB.push(finish.kind, finish.seed, 0, 0);
    });
    for (let at = 2; at < corners.length; at += 1) {
      this.index.push(first, first + at - 1, first + at);
    }
  }

  /** An upright rectangle standing on the line from `a` to `b`, left to right from outside. */
  wall(
    a: readonly [number, number],
    b: readonly [number, number],
    from: number,
    to: number,
    f: Finish,
  ): void {
    this.face(
      [
        [a[0], from, a[1]],
        [b[0], from, b[1]],
        [b[0], to, b[1]],
        [a[0], to, a[1]],
      ],
      f,
    );
  }

  /** A box without its underside, which nobody can get beneath. `top` defaults to the sides. */
  box(
    x: readonly [number, number],
    y: readonly [number, number],
    z: readonly [number, number],
    side: Finish,
    top: Finish = side,
  ): void {
    this.prism(
      [
        [x[1], z[0]],
        [x[0], z[0]],
        [x[0], z[1]],
        [x[1], z[1]],
      ],
      y,
      side,
      top,
    );
  }

  /** An upright prism over an outline listed left to right as seen from outside. */
  prism(
    outline: readonly (readonly [number, number])[],
    y: readonly [number, number],
    side: Finish,
    top: Finish = side,
    soffit = false,
  ): void {
    outline.forEach((from, at) => {
      const to = outline[(at + 1) % outline.length];
      if (to !== undefined) this.wall(from, to, y[0], y[1], side);
    });
    const lid = outline.map(([px, pz]): Point => [px, y[1], pz]);
    this.face(lid, top);
    if (soffit) {
      this.face(outline.map(([px, pz]): Point => [px, y[0], pz]).reverse(), side);
    }
  }

  /** A sash window, trim and all, in the middle of the wall from `a` to `b`. */
  window(
    a: readonly [number, number],
    b: readonly [number, number],
    along: number,
    y: readonly [number, number],
    widthM: number,
    seed: number,
  ): void {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dx = (b[0] - a[0]) / length;
    const dz = (b[1] - a[1]) / length;
    // Outward is the wall's direction turned a quarter: the same rule `face` gets its normal by.
    const cx = a[0] + dx * along - dz * PROUD_M;
    const cz = a[1] + dz * along + dx * PROUD_M;
    const half = widthM / 2;
    const middle = CARD.runM / 2;
    this.face(
      [
        [cx - dx * half, y[0], cz - dz * half],
        [cx + dx * half, y[0], cz + dz * half],
        [cx + dx * half, y[1], cz + dz * half],
        [cx - dx * half, y[1], cz - dz * half],
      ],
      { colour: TRIM, kind: SURFACE.wallSide, seed },
      {
        at: [
          [middle - CARD.halfM, CARD.fromM],
          [middle + CARD.halfM, CARD.fromM],
          [middle + CARD.halfM, CARD.toM],
          [middle - CARD.halfM, CARD.toM],
        ],
        run: CARD.runM,
        top: CARD.topM,
      },
    );
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    const add = (name: string, values: readonly number[], size: number): void => {
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
    };
    add('position', this.position, 3);
    add('normal', this.normal, 3);
    add('color', this.colour, 3);
    add('surfaceA', this.surfaceA, 4);
    add('surfaceB', this.surfaceB, 4);
    geometry.setIndex(this.index);
    // `BatchedMesh` culls each instance against a per-geometry box and will not compute one.
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

const smooth = (colour: number): Finish => ({ colour, kind: SURFACE.wallSide, seed: SMOOTH_SEED });
const boards = (colour: number): Finish => ({
  colour,
  kind: SURFACE.wallSide,
  seed: CLAPBOARD_SEED,
});
const roofing = (colour: number): Finish => ({ colour, kind: SURFACE.roof, seed: SMOOTH_SEED });
/** Shines a little by itself after dark, like a shop's sign. */
const glowing = (colour: number): Finish => ({ colour, kind: SURFACE.sign, seed: SMOOTH_SEED });

const paintOf = (variant: number): HousePaint => {
  const paint = HOUSE_PAINTS[variant % HOUSE_PAINTS.length] ?? HOUSE_PAINTS[0];
  if (paint === undefined) throw new Error('No house paints.');
  return paint;
};

const pick = (from: readonly number[], at: number): number => from[at % from.length] ?? 0;

/** Lit most of the time, so a house looks lived in and not like a lantern. */
const windowSeed = (at: number): number =>
  at % 3 === 2 ? pick(DARK_SEEDS, at) : pick(LIT_SEEDS, at);

interface House {
  /** Half the width, the front and the back of the main walls. */
  readonly halfM: number;
  readonly frontZ: number;
  readonly backZ: number;
  readonly floorsM: readonly number[];
  /** Where the walls stop and the cornice begins. */
  readonly eavesM: number;
  readonly corniceM: number;
  readonly overhangM: number;
  readonly bay: {
    readonly x: number;
    readonly halfM: number;
    readonly outM: number;
    readonly fromM: number;
    readonly toM: number;
  };
  readonly door: { readonly x: number; readonly widthM: number; readonly heightM: number };
  readonly steps: number;
  readonly treadM: number;
  readonly window: {
    readonly widthM: number;
    readonly heightM: number;
    /** Above the floor. */
    readonly sillM: number;
    readonly perSide: number;
    readonly perBack: number;
  };
  readonly bracketM: number;
  readonly brackets: number;
}

/** One storey and a false front, on the smallest lot anyone ever built on. */
const COTTAGE: House = Object.freeze({
  halfM: 1.84,
  frontZ: -1.24,
  backZ: 1.86,
  floorsM: Object.freeze([0.32]),
  eavesM: 2.62,
  corniceM: 0.2,
  overhangM: 0.12,
  bay: Object.freeze({ x: 0.76, halfM: 0.84, outM: 0.56, fromM: 0.34, toM: 2.42 }),
  door: Object.freeze({ x: -1.02, widthM: 0.8, heightM: 1.72 }),
  steps: 2,
  treadM: 0.34,
  window: Object.freeze({ widthM: 0.95, heightM: 1.45, sillM: 0.5, perSide: 2, perBack: 2 }),
  bracketM: 0.16,
  brackets: 7,
});

/** Two storeys over a flight of steps. */
const VICTORIAN: House = Object.freeze({
  halfM: 3.78,
  frontZ: -2.02,
  backZ: 3.3,
  floorsM: Object.freeze([0.96, 3.28]),
  eavesM: 5.46,
  corniceM: 0.3,
  overhangM: 0.2,
  bay: Object.freeze({ x: 1.72, halfM: 1.62, outM: 1.02, fromM: 0.5, toM: 5.2 }),
  door: Object.freeze({ x: -1.78, widthM: 1.05, heightM: 1.95 }),
  steps: 6,
  treadM: 0.2,
  window: Object.freeze({ widthM: 1.25, heightM: 1.75, sillM: 0.38, perSide: 3, perBack: 4 }),
  bracketM: 0.22,
  brackets: 13,
});

function buildHouse(house: House, box: BuildingBox, paint: HousePaint): BufferGeometry {
  const b = new HouseBuilder();
  const { halfM, frontZ, backZ, floorsM, eavesM, bay, door } = house;
  const floor = floorsM[0] ?? 0;
  const trim = smooth(TRIM);
  const accent = smooth(paint.accent);

  // The body, on a foundation that shows as a line of stone along the ground.
  b.box([-halfM, halfM], [0, eavesM], [frontZ, backZ], boards(paint.wall), roofing(ROOF));
  const foot = floor * 0.55;
  b.box(
    [-halfM - 0.05, halfM + 0.05],
    [0, foot],
    [frontZ - 0.05, backZ + 0.05],
    smooth(FOUNDATION),
  );
  for (const x of [-halfM, halfM]) {
    b.box([x - 0.07, x + 0.07], [foot, eavesM], [frontZ - 0.04, frontZ + 0.1], trim);
    b.box([x - 0.07, x + 0.07], [foot, eavesM], [backZ - 0.1, backZ + 0.04], trim);
  }

  // The cornice: a painted frieze, brackets under a deep shelf, and a parapet behind it.
  const shelfY = eavesM + house.corniceM;
  const out = house.overhangM;
  b.box(
    [-halfM - 0.03, halfM + 0.03],
    [eavesM - house.bracketM - 0.05, eavesM],
    [frontZ - 0.03, backZ + 0.03],
    accent,
  );
  for (let at = 0; at < house.brackets; at += 1) {
    const x = -halfM + 0.08 + ((2 * halfM - 0.16) * at) / (house.brackets - 1);
    b.box(
      [x - 0.045, x + 0.045],
      [eavesM - house.bracketM, eavesM],
      [frontZ - out * 0.8, frontZ],
      trim,
    );
  }
  const shelf = halfM + out;
  b.prism(
    [
      [shelf, frontZ - out],
      [-shelf, frontZ - out],
      [-shelf, backZ + out * 0.6],
      [shelf, backZ + out * 0.6],
    ],
    [eavesM, shelfY],
    trim,
    roofing(ROOF),
    true,
  );
  const crown = box.heightM - (box.heightM - shelfY) * 0.55;
  b.box([-halfM, halfM], [shelfY, crown], [frontZ - 0.02, frontZ + 0.16], smooth(paint.wall), trim);

  // A gable over the bay, up to the very top of the height the kind is allowed.
  const peakHalf = bay.halfM * 0.9;
  for (const [z, turn] of [
    [frontZ - out * 0.7, 1],
    [frontZ + 0.2, -1],
  ] as const) {
    b.face(
      [
        [bay.x + peakHalf * turn, shelfY, z],
        [bay.x - peakHalf * turn, shelfY, z],
        [bay.x, box.heightM - 0.03, z],
      ],
      accent,
    );
  }
  for (const side of [-1, 1]) {
    // Each half of its roof is a thin slab, cream from the street and dark from above.
    const low: Point = [bay.x + side * (peakHalf + 0.06), shelfY, 0];
    const front = frontZ - out;
    const back = frontZ + 0.24;
    const top = box.heightM;
    const slab: Point[] = [
      [low[0], low[1] + 0.02, front],
      [low[0], low[1] + 0.02, back],
      [bay.x, top, back],
      [bay.x, top, front],
    ];
    b.face(side > 0 ? slab.reverse() : slab, roofing(ROOF));
    const drop = 0.09;
    const edge: Point[] = [
      [low[0], low[1] + 0.02, front],
      [bay.x, top, front],
      [bay.x, top - drop, front],
      [low[0] - side * drop * 1.6, low[1] + 0.02, front],
    ];
    b.face(side > 0 ? edge.reverse() : edge, trim);
  }

  // The bay window, slanted at both sides like every one of them on the street.
  const slant = bay.outM * 0.72;
  const bayFront = frontZ - bay.outM;
  const outline = [
    [bay.x + bay.halfM, frontZ],
    [bay.x + bay.halfM - slant, bayFront],
    [bay.x - bay.halfM + slant, bayFront],
    [bay.x - bay.halfM, frontZ],
  ] as const;
  const grown = (by: number): (readonly [number, number])[] => [
    [bay.x + bay.halfM + by, frontZ],
    [bay.x + bay.halfM - slant + by * 0.6, bayFront - by],
    [bay.x - bay.halfM + slant - by * 0.6, bayFront - by],
    [bay.x - bay.halfM - by, frontZ],
  ];
  b.prism(outline, [bay.fromM, bay.toM], boards(paint.wall), trim, true);
  b.prism(grown(0.05), [bay.fromM, bay.fromM + 0.12], trim, trim, true);
  b.prism(grown(0.07), [bay.toM - 0.02, bay.toM + 0.1], trim, trim, true);

  const sash = house.window;
  floorsM.forEach((level, storey) => {
    const sill = level + sash.sillM;
    const y = [sill, sill + sash.heightM] as const;
    // A painted panel under each row of the bay's windows, which is where the second colour goes.
    b.prism(grown(0.02), [sill - 0.26, sill - 0.04], accent, trim);
    for (let at = 0; at < 3; at += 1) {
      const from = outline[at];
      const to = outline[at + 1];
      if (from === undefined || to === undefined) continue;
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const width = Math.min(length * 0.92, sash.widthM * 1.1);
      // The front of the bay is always lit. It is the face of the house.
      b.window(from, to, length / 2, y, width, pick(LIT_SEEDS, storey * 2 + (at === 1 ? 0 : 3)));
    }

    const rows = [
      { a: [halfM, backZ], b: [halfM, frontZ], count: sash.perSide },
      { a: [-halfM, frontZ], b: [-halfM, backZ], count: sash.perSide },
      { a: [-halfM, backZ], b: [halfM, backZ], count: sash.perBack },
    ] as const;
    rows.forEach((row, side) => {
      const length = Math.hypot(row.b[0] - row.a[0], row.b[1] - row.a[1]);
      for (let at = 0; at < row.count; at += 1) {
        const along = (length * (at + 0.5)) / row.count;
        b.window(row.a, row.b, along, y, sash.widthM, windowSeed(at + side + storey * 2));
      }
    });
    // Over the door, on the floors that have one there.
    if (storey > 0) {
      b.window([halfM, frontZ], [-halfM, frontZ], halfM - door.x, y, sash.widthM, windowSeed(1));
    }
  });

  // The door: a cream frame, panels, a brass knob, and a light over it that comes on at dusk.
  const doorTop = floor + door.heightM;
  const half = door.widthM / 2;
  const light = door.heightM * 0.14;
  b.box(
    [door.x - half - 0.12, door.x + half + 0.12],
    [floor, doorTop + 0.1],
    [frontZ - 0.07, frontZ],
    trim,
  );
  b.box([door.x - half, door.x + half], [floor, doorTop], [frontZ - 0.09, frontZ], {
    ...smooth(paint.door),
  });
  b.box(
    [door.x - half + 0.06, door.x + half - 0.06],
    [doorTop - light, doorTop - 0.05],
    [frontZ - 0.11, frontZ],
    glowing(LAMPLIGHT),
  );
  for (const [low, high] of [
    [0.12, 0.4],
    [0.48, 0.8],
  ] as const) {
    for (const side of [-1, 1]) {
      const x = door.x + side * half * 0.46;
      b.box(
        [x - half * 0.33, x + half * 0.33],
        [floor + door.heightM * low, floor + door.heightM * high],
        [frontZ - 0.105, frontZ],
        smooth(new Color(paint.door).multiplyScalar(1.35).getHex()),
      );
    }
  }
  b.box(
    [door.x + half * 0.72, door.x + half * 0.88],
    [floor + door.heightM * 0.42, floor + door.heightM * 0.47],
    [frontZ - 0.15, frontZ],
    smooth(BRASS),
  );

  // The steps up to it, one block per tread so the sides close by themselves.
  const landing = 0.24;
  const wide = half + 0.24;
  const rise = floor / house.steps;
  for (let at = 0; at < house.steps; at += 1) {
    const top = floor - rise * at;
    const reach = frontZ - landing - house.treadM * at;
    b.box([door.x - wide, door.x + wide], [0, top], [reach, frontZ], smooth(STEP));
  }

  // A hood over the door on two posts, or on two brackets where there is no room for posts.
  const hoodY = doorTop + 0.14;
  const hoodOut = landing + 0.08;
  b.prism(
    [
      [door.x + wide, frontZ - hoodOut],
      [door.x - wide, frontZ - hoodOut],
      [door.x - wide, frontZ],
      [door.x + wide, frontZ],
    ],
    [hoodY, hoodY + 0.12],
    trim,
    roofing(ROOF),
    true,
  );
  const posts = floorsM.length > 1;
  for (const side of [-1, 1]) {
    const x = door.x + side * (wide - 0.07);
    const z = frontZ - landing + 0.04;
    b.box(
      [x - 0.045, x + 0.045],
      [posts ? floor : hoodY - 0.24, hoodY],
      [z - 0.045, z + 0.045],
      trim,
    );
    if (posts) {
      // A sloping rail down each side of the flight, to a post at the bottom of it.
      const foot_ = frontZ - landing - house.treadM * (house.steps - 1) + 0.06;
      const railY = 0.72;
      b.box([x - 0.05, x + 0.05], [0, rise + railY], [foot_ - 0.05, foot_ + 0.05], trim);
      for (const face of [-1, 1]) {
        const at = x + face * 0.03;
        const rail: Point[] = [
          [at, floor + railY - 0.1, z],
          [at, floor + railY, z],
          [at, rise + railY, foot_],
          [at, rise + railY - 0.1, foot_],
        ];
        b.face(face > 0 ? rail : rail.reverse(), trim);
      }
    }
  }
  return b.build();
}

export function cottageGeometry(box: BuildingBox, variant: number): BufferGeometry {
  return buildHouse(COTTAGE, box, paintOf(variant));
}

export function victorianGeometry(box: BuildingBox, variant: number): BufferGeometry {
  return buildHouse(VICTORIAN, box, paintOf(variant));
}

/**
 * The larger kinds: a plain block, wearing the windows and shopfronts of the streets around it.
 *
 * The shader fits whole bays and storeys to the size it is told, so there is nothing here to model
 * but a cornice.
 */
export function blockGeometry(box: BuildingBox, front: 'shop' | 'home'): BufferGeometry {
  const b = new HouseBuilder();
  const lip = 0.18;
  const x = box.widthM / 2 - lip;
  const z = box.depthM / 2 - lip;
  const eaves = box.heightM - box.roofM;
  const outline = [
    [x, -z],
    [-x, -z],
    [-x, z],
    [x, z],
  ] as const;
  outline.forEach((from, at) => {
    const to = outline[(at + 1) % outline.length];
    if (to === undefined) return;
    const run = Math.hypot(to[0] - from[0], to[1] - from[1]);
    // A shop has one shop window. Everything taller looks out on all four sides.
    const kind =
      front === 'home' ? SURFACE.wallHome : at === 0 ? SURFACE.wallShop : SURFACE.wallSide;
    b.face(
      [
        [from[0], 0, from[1]],
        [to[0], 0, to[1]],
        [to[0], eaves, to[1]],
        [from[0], eaves, from[1]],
      ],
      { colour: box.wallColour, kind, seed: 0.3 + at * 0.004 },
      {
        at: [
          [0, 0],
          [run, 0],
          [run, eaves],
          [0, eaves],
        ],
        run,
        // The parapet the shader paints is ours to build, so tell it the wall is taller by one.
        top: eaves + 0.4,
      },
    );
  });
  b.prism(
    [
      [x + lip, -z - lip],
      [-x - lip, -z - lip],
      [-x - lip, z + lip],
      [x + lip, z + lip],
    ],
    [eaves, box.heightM],
    smooth(box.roofColour),
    roofing(box.roofColour),
    true,
  );
  return b.build();
}
