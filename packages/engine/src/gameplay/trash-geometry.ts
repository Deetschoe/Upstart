/**
 * The shapes of San Francisco's garbage, built from numbers.
 *
 * A Mission kerb on collection morning is three wheeled carts in three colours: black for
 * landfill, blue for recycling, green for compost. Those colours, the hinged lid, the two
 * wheels and the handle are what make a cart readable from across a street, so they are
 * modelled and everything else is not.
 *
 * Built here rather than downloaded because the bundle has about a megabyte left in it, and
 * coloured in the vertex buffer because that is the house rule: every shape in this file can
 * then share one material and one draw call (see `trash-visuals.ts`).
 *
 * Every geometry is non-indexed, carries exactly `position`, `normal` and `color`, and is in
 * metres with y up. A cart stands on y = 0 with its **front facing +z** and its handle and
 * wheels at the back, the same way a character faces.
 */

import { BufferGeometry, Color, Float32BufferAttribute, SRGBColorSpace } from 'three';

import type { ItemKind } from './inventory.js';

export const CART_KINDS = Object.freeze(['landfill', 'recycling', 'compost'] as const);
export type CartKind = (typeof CART_KINDS)[number];

/** Damage stages a cart body is modelled in: intact, then one per surviving hit of a 2-4 band. */
export const CART_DAMAGE_STAGES = 4;

/** Where the lid's hinge sits on the body. The lid's own geometry has its origin here. */
export const CART_HINGE = Object.freeze({ y: 0.965, z: -0.35 });

/** Half extents of the footprint a cart rocks on, sideways and front to back. */
export const CART_BASE_HALF_WIDTH_M = 0.25;
export const CART_BASE_HALF_DEPTH_M = 0.28;

type Point = readonly [number, number, number];
type Warp = (point: Point) => { readonly point: Point; readonly shade: number };

interface CartPalette {
  readonly body: number;
  readonly lid: number;
  readonly rim: number;
  readonly mark: number;
}

const CART_PALETTE: Readonly<Record<CartKind, CartPalette>> = Object.freeze({
  // Lighter than the plastic really is. A true black cart in this lighting is a hole in the
  // picture, and at night it is nothing at all.
  landfill: Object.freeze({ body: 0x3d424a, lid: 0x4d535c, rim: 0x5a616b, mark: 0xc6c5bf }),
  recycling: Object.freeze({ body: 0x1f66c1, lid: 0x2d79d8, rim: 0x3f8ae6, mark: 0xc8d2de }),
  compost: Object.freeze({ body: 0x2f8f3d, lid: 0x3ea64c, rim: 0x55b862, mark: 0xc9d6c4 }),
});

const INTERIOR = 0x17191c;
const TYRE = 0x1b1d20;
const HUB = 0x9aa0a6;
const HANDLE = 0x2a2d32;

/** Accumulates flat, vertex-coloured triangles. Winding is worked out, never hand-ordered. */
class ShapeBuilder {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];
  private readonly colour = new Color();
  private readonly warp: Warp | null;

  constructor(warp: Warp | null = null) {
    this.warp = warp;
  }

  triangle(a: Point, b: Point, c: Point, hex: number, shade = 1): void {
    this.colour.setHex(hex, SRGBColorSpace);
    for (const corner of [a, b, c]) {
      const warped = this.warp?.(corner) ?? { point: corner, shade: 1 };
      this.positions.push(...warped.point);
      const level = shade * warped.shade;
      this.colours.push(this.colour.r * level, this.colour.g * level, this.colour.b * level);
    }
  }

  /** A convex polygon whose visible side is the one facing away from `inside`. */
  face(points: readonly Point[], inside: Point, hex: number, shade = 1): void {
    const [a, b, c] = points;
    if (a === undefined || b === undefined || c === undefined) {
      return;
    }
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const facing =
      (uy * vz - uz * vy) * (a[0] - inside[0]) +
      (uz * vx - ux * vz) * (a[1] - inside[1]) +
      (ux * vy - uy * vx) * (a[2] - inside[2]);
    for (let index = 1; index < points.length - 1; index += 1) {
      const second = points[index];
      const third = points[index + 1];
      if (second === undefined || third === undefined) {
        continue;
      }
      if (facing >= 0) {
        this.triangle(a, second, third, hex, shade);
      } else {
        this.triangle(a, third, second, hex, shade);
      }
    }
  }

  /** Walls between two rings of equal length. `inward` shows the inside of the tube instead. */
  band(lower: readonly Point[], upper: readonly Point[], hex: number, inward = false): void {
    const middle = centreOf([...lower, ...upper]);
    for (let index = 0; index < lower.length; index += 1) {
      const next = (index + 1) % lower.length;
      const a = lower[index];
      const b = lower[next];
      const c = upper[next];
      const d = upper[index];
      if (a === undefined || b === undefined || c === undefined || d === undefined) {
        continue;
      }
      const wall = centreOf([a, b, c, d]);
      // For the inside of a tube, "away from" is measured from beyond the wall.
      const inside: Point = inward
        ? [2 * wall[0] - middle[0], wall[1], 2 * wall[2] - middle[2]]
        : [middle[0], wall[1], middle[2]];
      this.face([a, b, c, d], inside, hex);
    }
  }

  box(centre: Point, size: Point, hex: number): void {
    const [cx, cy, cz] = centre;
    const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
    const at = (sx: number, sy: number, sz: number): Point => [
      cx + sx * hx,
      cy + sy * hy,
      cz + sz * hz,
    ];
    for (const side of [-1, 1]) {
      this.face([at(side, -1, -1), at(side, 1, -1), at(side, 1, 1), at(side, -1, 1)], centre, hex);
      this.face([at(-1, side, -1), at(1, side, -1), at(1, side, 1), at(-1, side, 1)], centre, hex);
      this.face([at(-1, -1, side), at(1, -1, side), at(1, 1, side), at(-1, 1, side)], centre, hex);
    }
  }

  /** A closed stack of rings around the y axis, one colour per band, capped at both ends. */
  lathe(
    profile: readonly (readonly [radius: number, y: number])[],
    sides: number,
    colours: readonly number[],
  ): void {
    const rings = profile.map(([radius, y]) => circle(radius, y, sides));
    for (let index = 0; index < rings.length - 1; index += 1) {
      const lower = rings[index];
      const upper = rings[index + 1];
      if (lower !== undefined && upper !== undefined) {
        this.band(lower, upper, colours[index % colours.length] ?? 0xffffff);
      }
    }
    const bottom = rings[0];
    const top = rings.at(-1);
    if (bottom !== undefined && top !== undefined) {
      const middle = centreOf([...bottom, ...top]);
      this.face(bottom, middle, colours[0] ?? 0xffffff);
      this.face(top, middle, colours.at(-1) ?? 0xffffff);
    }
  }

  /**
   * @param bakeLight Paint a fixed key light into the colours, for the shapes drawn unlit.
   *   Without it an unlit crate is a hexagon of one flat brown.
   */
  build(bakeLight = false): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.computeVertexNormals();
    if (bakeLight) {
      const normal = geometry.getAttribute('normal');
      for (let index = 0; index < normal.count; index += 1) {
        const level =
          0.62 +
          0.3 * Math.max(0, normal.getY(index)) +
          0.16 * normal.getZ(index) +
          0.1 * normal.getX(index);
        for (let channel = 0; channel < 3; channel += 1) {
          const at = index * 3 + channel;
          this.colours[at] = (this.colours[at] ?? 0) * level;
        }
      }
    }
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function centreOf(points: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const point of points) {
    x += point[0];
    y += point[1];
    z += point[2];
  }
  const count = Math.max(1, points.length);
  return [x / count, y / count, z / count];
}

function circle(radius: number, y: number, sides: number): Point[] {
  return Array.from({ length: sides }, (_, index): Point => {
    const angle = (index / sides) * Math.PI * 2;
    return [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
  });
}

/**
 * A rounded rectangle at height `y`, as twelve points: chamfered corners plus the middle of
 * each side. The middles are what a dent pushes in; without them a flat panel cannot buckle.
 */
function cartRing(halfWidth: number, halfDepth: number, y: number): Point[] {
  const cut = 0.06;
  const w = halfWidth;
  const d = halfDepth;
  return [
    [0, y, d],
    [w - cut, y, d],
    [w, y, d - cut],
    [w, y, 0],
    [w, y, -d + cut],
    [w - cut, y, -d],
    [0, y, -d],
    [-w + cut, y, -d],
    [-w, y, -d + cut],
    [-w, y, 0],
    [-w, y, d - cut],
    [-w + cut, y, d],
  ];
}

const BODY_BOTTOM_Y = 0.09;
const BODY_TOP_Y = 0.9;

/** The tapered wall: narrow at the pavement, wide at the rim, as carts are so that they nest. */
function bodyHalfExtents(y: number): readonly [number, number] {
  const t = (y - BODY_BOTTOM_Y) / (BODY_TOP_Y - BODY_BOTTOM_Y);
  return [0.215 + 0.075 * t, 0.24 + 0.085 * t];
}

interface Dent {
  readonly at: Point;
  readonly radiusM: number;
  readonly depthM: number;
}

/**
 * Where a cart buckles, by the hit that puts the dent there.
 *
 * All the way round rather than on the side that was hit: a cart is seen from every side and
 * the punch comes from any of them, so a dent on one panel would be invisible half the time.
 */
const DENTS: readonly (readonly Dent[])[] = Object.freeze([
  [
    { at: [0, 0.62, 0.3], radiusM: 0.34, depthM: 0.11 },
    { at: [0.28, 0.5, 0.02], radiusM: 0.3, depthM: 0.09 },
    { at: [-0.05, 0.6, -0.3], radiusM: 0.3, depthM: 0.09 },
  ],
  [
    { at: [-0.28, 0.66, 0.05], radiusM: 0.36, depthM: 0.13 },
    { at: [0.24, 0.9, 0.28], radiusM: 0.26, depthM: 0.1 },
    { at: [0.05, 0.3, 0.25], radiusM: 0.26, depthM: 0.08 },
  ],
  [
    { at: [0.29, 0.75, -0.05], radiusM: 0.38, depthM: 0.14 },
    { at: [-0.25, 0.88, 0.3], radiusM: 0.32, depthM: 0.14 },
    { at: [0, 0.75, 0.32], radiusM: 0.36, depthM: 0.09 },
  ],
]);

function dentWarp(stage: number): Warp | null {
  const dents = DENTS.slice(0, stage).flat();
  if (dents.length === 0) {
    return null;
  }
  return (point) => {
    let [x, y, z] = point;
    let shade = 1;
    for (const dent of dents) {
      const distance = Math.hypot(
        point[0] - dent.at[0],
        point[1] - dent.at[1],
        point[2] - dent.at[2],
      );
      if (distance >= dent.radiusM) {
        continue;
      }
      const amount = 1 - (distance / dent.radiusM) ** 2;
      const outward = Math.max(0.01, Math.hypot(dent.at[0], dent.at[2]));
      x -= (dent.at[0] / outward) * dent.depthM * amount;
      z -= (dent.at[2] / outward) * dent.depthM * amount;
      y -= dent.depthM * 0.35 * amount;
      // Flat shading alone barely shows a dent on the sunless side, so the crease is painted.
      shade *= 1 - 0.38 * amount;
    }
    return { point: [x, y, z], shade };
  };
}

/** A white shape on the cart's front panel, as (across, up) pairs from the panel's middle. */
function mark(
  shape: ShapeBuilder,
  outline: readonly (readonly [number, number])[],
  hex: number,
  liftM = 0.012,
): void {
  const points = outline.map(([across, up]): Point => {
    const y = 0.56 + up;
    return [across, y, bodyHalfExtents(y)[1] + liftM];
  });
  shape.face(points, [0, 0.5, 0], hex);
}

function drawMark(shape: ShapeBuilder, kind: CartKind, palette: CartPalette): void {
  if (kind === 'recycling') {
    // The chasing arrows, reduced to three bars with a head each.
    for (let arrow = 0; arrow < 3; arrow += 1) {
      const turn = (arrow / 3) * Math.PI * 2;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const place = (across: number, up: number): readonly [number, number] => [
        across * cos - up * sin,
        across * sin + up * cos,
      ];
      mark(
        shape,
        [place(-0.11, -0.095), place(0.02, -0.095), place(0.02, -0.045), place(-0.08, -0.045)],
        palette.mark,
      );
      mark(shape, [place(0.02, -0.125), place(0.1, -0.07), place(0.02, -0.015)], palette.mark);
    }
    return;
  }
  if (kind === 'compost') {
    mark(
      shape,
      [
        [-0.1, -0.1],
        [0.03, -0.09],
        [0.11, 0.0],
        [0.13, 0.14],
        [-0.02, 0.11],
        [-0.1, 0.03],
      ],
      palette.mark,
    );
    mark(
      shape,
      [
        [-0.15, -0.16],
        [-0.125, -0.17],
        [0.08, 0.085],
        [0.065, 0.1],
      ],
      INTERIOR,
      0.018,
    );
    mark(
      shape,
      [
        [-0.16, -0.16],
        [-0.13, -0.18],
        [-0.085, -0.115],
        [-0.105, -0.095],
      ],
      palette.mark,
    );
    return;
  }
  // Landfill: a little bin, which is the pictogram on the real sticker.
  mark(
    shape,
    [
      [-0.085, 0.045],
      [0.085, 0.045],
      [0.065, -0.14],
      [-0.065, -0.14],
    ],
    palette.mark,
  );
  mark(
    shape,
    [
      [-0.11, 0.065],
      [0.11, 0.065],
      [0.11, 0.095],
      [-0.11, 0.095],
    ],
    palette.mark,
  );
  mark(
    shape,
    [
      [-0.035, 0.105],
      [0.035, 0.105],
      [0.035, 0.13],
      [-0.035, 0.13],
    ],
    palette.mark,
  );
  for (const across of [-0.028, 0.028]) {
    mark(
      shape,
      [
        [across - 0.007, 0.02],
        [across + 0.007, 0.02],
        [across + 0.007, -0.11],
        [across - 0.007, -0.11],
      ],
      INTERIOR,
      0.018,
    );
  }
}

function wheel(shape: ShapeBuilder, x: number): void {
  const radius = 0.12;
  const half = 0.035;
  const sides = 10;
  const disc = (at: number, r: number): Point[] =>
    circle(r, 0, sides).map(([a, , b]): Point => [at, radius + a, -0.27 + b]);
  const outer = Math.sign(x);
  const near = disc(x - half, radius);
  const far = disc(x + half, radius);
  for (let index = 0; index < sides; index += 1) {
    const next = (index + 1) % sides;
    const tread = [near[index], near[next], far[next], far[index]].filter(
      (point): point is Point => point !== undefined,
    );
    shape.face(tread, [x, radius, -0.27], TYRE);
  }
  shape.face(disc(x + outer * half, radius), [x, radius, -0.27], TYRE);
  shape.face(disc(x + outer * (half + 0.008), radius * 0.5), [x, radius, -0.27], HUB);
}

/**
 * A cart without its lid.
 *
 * @param stage 0 intact, up to `CART_DAMAGE_STAGES - 1`.
 * @param empty The burst cart: you can see to the bottom of it. A full one is topped with
 *   rubbish just under the rim, so a flapping lid shows something other than a void.
 */
export function cartBodyGeometry(kind: CartKind, stage: number, empty: boolean): BufferGeometry {
  const palette = CART_PALETTE[kind];
  const shape = new ShapeBuilder(dentWarp(stage));

  const levels = [BODY_BOTTOM_Y, 0.3, 0.5, 0.7, BODY_TOP_Y];
  const walls = levels.map((y) => cartRing(...bodyHalfExtents(y), y));
  for (let index = 0; index < walls.length - 1; index += 1) {
    const lower = walls[index];
    const upper = walls[index + 1];
    if (lower !== undefined && upper !== undefined) {
      shape.band(lower, upper, palette.body);
    }
  }
  const floor = walls[0];
  if (floor !== undefined) {
    shape.face(floor, [0, 0.5, 0], TYRE);
  }

  // The rolled rim: the lip a collection truck grabs, and the line the lid closes on.
  const rimLow = cartRing(0.315, 0.35, 0.89);
  const rimHigh = cartRing(0.315, 0.35, 0.95);
  const mouth = cartRing(0.27, 0.305, 0.95);
  shape.band(cartRing(0.285, 0.32, 0.87), rimLow, palette.rim);
  shape.band(rimLow, rimHigh, palette.rim);
  for (let index = 0; index < rimHigh.length; index += 1) {
    const next = (index + 1) % rimHigh.length;
    const a = rimHigh[index];
    const b = rimHigh[next];
    const c = mouth[next];
    const d = mouth[index];
    if (a !== undefined && b !== undefined && c !== undefined && d !== undefined) {
      shape.face([a, b, c, d], [0, 0.5, 0], palette.rim);
    }
  }
  const depth = empty ? 0.14 : 0.8;
  const well = cartRing(empty ? 0.2 : 0.25, empty ? 0.22 : 0.29, depth);
  shape.band(well, mouth, INTERIOR, true);
  shape.face(well, [0, 0, 0], INTERIOR);
  if (!empty) {
    const lumps: readonly (readonly [Point, Point, number])[] = [
      [[-0.1, 0.84, 0.08], [0.24, 0.14, 0.26], 0xe8e1d0],
      [[0.12, 0.83, 0.12], [0.2, 0.12, 0.2], 0xb5713f],
      [[0.05, 0.85, -0.12], [0.26, 0.12, 0.2], 0x33363c],
      [[-0.14, 0.83, -0.14], [0.16, 0.14, 0.18], 0xd2483c],
    ];
    for (const [centre, size, hex] of lumps) {
      shape.box(centre, size, hex);
    }
  }

  for (const side of [-1, 1]) {
    wheel(shape, side * 0.235);
    // Handle brackets, reaching back from the rim to the bar.
    shape.box([side * 0.2, 0.945, -0.4], [0.045, 0.05, 0.12], palette.rim);
  }
  shape.box([0, 0.955, -0.455], [0.46, 0.045, 0.045], HANDLE);
  shape.box([0, 0.12, -0.27], [0.42, 0.03, 0.03], HUB);
  return shape.build();
}

/** The lid, with its origin on the hinge and lying closed. Rotate about x to open it. */
export function cartLidGeometry(kind: CartKind): BufferGeometry {
  const palette = CART_PALETTE[kind];
  const shape = new ShapeBuilder();
  const forward = 0.36;
  const shift = (ring: readonly Point[]): Point[] => ring.map(([x, y, z]) => [x, y, z + forward]);
  const skirt = shift(cartRing(0.335, 0.375, -0.035));
  const edge = shift(cartRing(0.335, 0.375, 0.02));
  const crown = shift(cartRing(0.25, 0.28, 0.075));
  const middle: Point = [0, 0, forward];
  shape.band(skirt, edge, palette.rim);
  shape.band(edge, crown, palette.lid);
  shape.face(crown, middle, palette.lid);
  // The underside, seen whenever the lid is up or lying on its back in the gutter.
  shape.face(shift(cartRing(0.335, 0.375, -0.02)), [0, 1, forward], INTERIOR);
  // Two moulded ribs and the lip fingers go under.
  shape.box([-0.11, 0.08, forward], [0.05, 0.025, 0.46], palette.rim);
  shape.box([0.11, 0.08, forward], [0.05, 0.025, 0.46], palette.rim);
  shape.box([0, -0.005, forward + 0.395], [0.24, 0.035, 0.05], palette.rim);
  return shape.build();
}

/**
 * The sticker on the front, creased with the panel it is stuck to.
 *
 * A shape of its own because it is drawn unlit, like the {@link cartTapeGeometry tape}: it is
 * retroreflective on the real cart, and it is the half of a cart that can be read at night.
 */
export function cartMarkGeometry(kind: CartKind, stage: number): BufferGeometry {
  const shape = new ShapeBuilder(dentWarp(stage));
  drawMark(shape, kind, CART_PALETTE[kind]);
  return shape.build();
}

/** Reflective tape, per kind. Drawn unlit, so these are the colours a cart has at midnight. */
const TAPE: Readonly<Record<CartKind, number>> = Object.freeze({
  landfill: 0x8d949e,
  recycling: 0x3b84de,
  compost: 0x45b354,
});

/**
 * The tape round the lid's lip, in the lid's own frame.
 *
 * The city has no street lights to speak of and a cart is dark plastic, so at night it was
 * a thing the player walked into. By day this is a trim the colour of the lid; after dark it
 * is the outline of a cart, still in the colour that says which one.
 */
export function cartTapeGeometry(kind: CartKind): BufferGeometry {
  const shape = new ShapeBuilder();
  const hex = TAPE[kind];
  shape.box([0, -0.008, 0.36 + 0.377], [0.55, 0.06, 0.012], hex);
  shape.box([0, -0.008, 0.36 - 0.377], [0.55, 0.06, 0.012], hex);
  for (const side of [-1, 1]) {
    shape.box([side * 0.337, -0.008, 0.36], [0.012, 0.06, 0.63], hex);
  }
  return shape.build();
}

/** A tied bag, for beside a cart that would not take any more. Origin on the ground. */
export function tiedBagGeometry(): BufferGeometry {
  // Lumpy on purpose: a smooth bag is a bowling ball, which is what this replaces.
  const shape = new ShapeBuilder(([x, y, z]) => {
    const angle = Math.atan2(x, z);
    const swell = 1 + 0.09 * Math.sin(angle * 3 + y * 9) + 0.05 * Math.cos(angle * 5);
    const fold = 0.86 + 0.14 * Math.cos(angle * 4 + y * 5);
    return { point: [x * swell, y, z * swell], shade: fold };
  });
  shape.lathe(
    [
      [0.17, 0],
      [0.27, 0.08],
      [0.29, 0.2],
      [0.22, 0.34],
      [0.09, 0.44],
      [0.035, 0.48],
      [0.05, 0.52],
      [0.1, 0.6],
    ],
    9,
    [0x363b42, 0x3f454d, 0x484e57, 0x525963, 0x5b626d, 0xd8b13a, 0x5b626d],
  );
  return shape.build();
}

/** What scatters out of a burst cart. Small, few triangles each, recognisable by colour. */
export function scrapGeometries(): readonly BufferGeometry[] {
  const can = new ShapeBuilder();
  can.lathe(
    [
      [0.036, -0.06],
      [0.042, -0.05],
      [0.042, 0.05],
      [0.034, 0.06],
    ],
    7,
    [0xc9ced3, 0xd63a34, 0xc9ced3],
  );

  const paper = new ShapeBuilder();
  const sheet: readonly Point[] = [
    [-0.1, 0, -0.07],
    [0, 0.045, -0.08],
    [0.1, 0.01, -0.07],
    [0.1, 0.015, 0.07],
    [0, 0.04, 0.08],
    [-0.1, 0.005, 0.07],
  ];
  for (const inside of [-1, 1]) {
    for (const [a, b, c, d] of [
      [0, 1, 4, 5],
      [1, 2, 3, 4],
    ] as const) {
      const corners = [sheet[a], sheet[b], sheet[c], sheet[d]].filter(
        (point): point is Point => point !== undefined,
      );
      paper.face(corners, [0, inside, 0], 0xf1ecdd, inside < 0 ? 1 : 0.8);
    }
  }

  const peel = new ShapeBuilder();
  for (let strip = 0; strip < 3; strip += 1) {
    const angle = (strip / 3) * Math.PI * 2;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const reach = (r: number, side: number, y: number): Point => [
      sin * r + cos * side,
      y,
      cos * r - sin * side,
    ];
    for (const inside of [-1, 1]) {
      const hex = inside < 0 ? 0xf2c832 : 0xf7ebb4;
      const below: Point = [0, inside * 2, 0];
      peel.face(
        [reach(0, -0.022, 0.06), reach(0, 0.022, 0.06), reach(0.07, 0.026, 0.045)],
        below,
        hex,
      );
      peel.face([reach(0, -0.022, 0.06), reach(0.07, 0.026, 0.045), reach(0.14, 0, 0)], below, hex);
    }
  }

  const carton = new ShapeBuilder();
  carton.box([0, 0, 0], [0.13, 0.09, 0.1], 0xb98552);
  carton.box([0, 0.046, 0], [0.135, 0.006, 0.025], 0xe0c08c);

  const bottle = new ShapeBuilder();
  bottle.lathe(
    [
      [0.034, -0.1],
      [0.036, 0.02],
      [0.014, 0.06],
      [0.014, 0.1],
    ],
    6,
    [0x3f9d62, 0x3f9d62, 0xe9e4d2],
  );

  return [can, paper, peel, carton, bottle].map((shape) => shape.build());
}

/** A Mission burrito, half out of its foil. Lies along y, so the caller tips it over. */
function burritoGeometry(): BufferGeometry {
  const shape = new ShapeBuilder(([x, y, z]) => {
    // Crumpled foil below, smooth tortilla above.
    const angle = Math.atan2(x, z);
    const crumple = y < 0.02 ? 1 + 0.07 * Math.sin(angle * 4 + y * 40) : 1;
    return { point: [x * crumple, y, z * crumple], shade: 1 };
  });
  const foil = 0xd5dce3;
  shape.lathe(
    [
      [0.045, -0.27],
      [0.1, -0.23],
      [0.118, -0.12],
      [0.12, 0.0],
      [0.135, 0.035],
    ],
    10,
    [0xaeb8c2, foil, 0xeef2f5, 0xbfc8d1],
  );
  shape.lathe(
    [
      [0.108, 0.0],
      [0.112, 0.12],
      [0.1, 0.21],
      [0.085, 0.225],
    ],
    10,
    [0xf0cf94, 0xe5b973, 0xc98d49],
  );
  // The bitten end: beans, tomato, lettuce, cheese.
  shape.box([0.02, 0.232, 0.03], [0.075, 0.035, 0.06], 0xd8412f);
  shape.box([-0.035, 0.236, 0.005], [0.06, 0.04, 0.06], 0x6fbf3d);
  shape.box([0.02, 0.23, -0.035], [0.07, 0.035, 0.05], 0x6b3a22);
  shape.box([-0.02, 0.232, -0.045], [0.04, 0.03, 0.035], 0xf6c843);
  return shape.build(true);
}

function sodaGeometry(): BufferGeometry {
  const shape = new ShapeBuilder();
  const red = 0xe2362f;
  shape.lathe(
    [
      [0.1, -0.21],
      [0.125, -0.185],
      [0.125, -0.07],
      [0.127, 0.06],
      [0.125, 0.16],
      [0.098, 0.205],
      [0.1, 0.215],
    ],
    12,
    [0xc4cbd2, red, 0xfbf6ec, red, 0xc4cbd2, 0xe8edf1],
  );
  // Ring pull, which is what says "can" when it is seen from above.
  shape.box([0, 0.222, 0.025], [0.045, 0.01, 0.08], 0x8d969f);
  return shape.build(true);
}

/** Open, because a closed laptop turning in the street is a roof tile. */
function laptopGeometry(): BufferGeometry {
  const shape = new ShapeBuilder();
  const shell = 0xc9d0d8;
  shape.box([0, -0.13, 0.03], [0.46, 0.03, 0.32], shell);
  shape.face(
    [
      [-0.19, -0.113, -0.07],
      [0.19, -0.113, -0.07],
      [0.19, -0.113, 0.08],
      [-0.19, -0.113, 0.08],
    ],
    [0, -1, 0],
    0x2a3140,
  );
  shape.box([0, -0.113, 0.135], [0.13, 0.004, 0.075], 0xaab3bd);
  // The lid leans back from its hinge, a slab between two parallel planes.
  const lean = 0.09;
  const lid = (x: number, up: number, out: number): Point => [
    x,
    -0.115 + up,
    -0.13 - (up / 0.3) * lean + out,
  ];
  const slab = (w: number, low: number, high: number, out: number, hex: number): void => {
    shape.face(
      [lid(-w, low, out), lid(w, low, out), lid(w, high, out), lid(-w, high, out)],
      lid(0, (low + high) / 2, 0),
      hex,
    );
  };
  slab(0.23, 0, 0.3, 0.012, shell);
  slab(0.23, 0, 0.3, -0.012, shell);
  const middle = lid(0, 0.15, 0);
  for (const side of [-1, 1]) {
    const x = side * 0.23;
    shape.face(
      [lid(x, 0, 0.012), lid(x, 0.3, 0.012), lid(x, 0.3, -0.012), lid(x, 0, -0.012)],
      middle,
      shell,
    );
  }
  shape.face(
    [
      lid(-0.23, 0.3, 0.012),
      lid(0.23, 0.3, 0.012),
      lid(0.23, 0.3, -0.012),
      lid(-0.23, 0.3, -0.012),
    ],
    middle,
    shell,
  );
  slab(0.21, 0.022, 0.28, 0.0145, 0x17202e);
  // Lines of somebody's code, long and short, with one that is failing.
  const code = [
    [-0.18, 0.02, 0x5ec27a],
    [-0.15, 0.11, 0xdfe6ee],
    [-0.15, 0.05, 0x5ec27a],
    [-0.12, 0.15, 0xf0a24b],
    [-0.18, -0.06, 0xe2574c],
  ] as const;
  code.forEach(([from, to, hex], row) => {
    const y = 0.245 - row * 0.045;
    shape.face(
      [
        lid(from, y - 0.02, 0.017),
        lid(to, y - 0.02, 0.017),
        lid(to, y, 0.017),
        lid(from, y, 0.017),
      ],
      lid(0, y, 0),
      hex,
    );
  });
  return shape.build(true);
}

function coffeeGeometry(): BufferGeometry {
  const shape = new ShapeBuilder();
  const paper = 0xfbf4e4;
  const sleeve = 0xb0743f;
  const lid = 0x4a3428;
  shape.lathe(
    [
      [0.078, -0.2],
      [0.09, -0.1],
      [0.097, -0.095],
      [0.108, 0.05],
      [0.103, 0.055],
      [0.112, 0.13],
      [0.124, 0.135],
      [0.122, 0.16],
      [0.104, 0.165],
      [0.098, 0.2],
    ],
    12,
    [paper, sleeve, sleeve, sleeve, paper, lid, lid, lid, lid],
  );
  // The hole you drink from and then wear.
  shape.box([0, 0.201, 0.06], [0.036, 0.006, 0.016], 0x1b1512);
  return shape.build(true);
}

function boardingPassGeometry(): BufferGeometry {
  const shape = new ShapeBuilder();
  const [w, h, t] = [0.26, 0.13, 0.008];
  shape.box([0, 0, 0], [w * 2, h * 2, t * 2], 0xfbf4e4);
  // The same on both sides: it turns, and its back is as likely to be what somebody sees.
  for (const side of [-1, 1]) {
    const rect = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      hex: number,
      out = 0.002,
    ): void => {
      const z = side * (t + out);
      shape.face(
        [
          [x0 * side, y0, z],
          [x1 * side, y0, z],
          [x1 * side, y1, z],
          [x0 * side, y1, z],
        ],
        [0, 0, 0],
        hex,
      );
    };
    rect(-w, 0.075, w, h, 0x2f66b4);
    rect(-0.23, 0.09, -0.05, 0.115, 0xf4f8ff, 0.004);
    for (let dash = 0; dash < 5; dash += 1) {
      rect(0.112, -0.12 + dash * 0.04, 0.118, -0.1 + dash * 0.04, 0x8a93a0);
    }
    for (let bar = 0; bar < 6; bar += 1) {
      const x = 0.14 + bar * 0.017;
      rect(x, -0.1, x + (bar % 3 === 0 ? 0.011 : 0.006), 0.045, 0x20242c);
    }
    rect(-0.23, -0.105, -0.13, -0.085, 0x8a93a0);
    rect(-0.09, -0.105, 0.05, -0.085, 0x8a93a0);
    // An aeroplane climbing to the right: body, wing and tail.
    const plane = (points: readonly (readonly [number, number])[]): void => {
      shape.face(
        points.map(([x, y]): Point => [x * side, y, side * (t + 0.003)]),
        [0, 0, 0],
        0xe2574c,
      );
    };
    plane([
      [-0.21, -0.03],
      [-0.2, -0.05],
      [0.05, 0.03],
      [0.06, 0.05],
      [0.035, 0.055],
    ]);
    plane([
      [-0.1, 0.0],
      [-0.04, 0.02],
      [-0.03, -0.065],
      [-0.055, -0.07],
    ]);
    plane([
      [-0.21, -0.03],
      [-0.175, -0.022],
      [-0.2, 0.03],
      [-0.22, 0.025],
    ]);
  }
  return shape.build(true);
}

function crateGeometry(): BufferGeometry {
  const shape = new ShapeBuilder();
  const half = 0.19;
  shape.box([0, 0, 0], [half * 1.84, half * 1.84, half * 1.84], 0x9a6a38);
  const plank = 0xd19a57;
  const post = 0xe6b674;
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      shape.box([x * half, 0, z * half], [0.06, half * 2 + 0.06, 0.06], post);
    }
  }
  for (const y of [-1, 1]) {
    for (const side of [-1, 1]) {
      shape.box([0, y * half, side * half], [half * 2, 0.06, 0.05], plank);
      shape.box([side * half, y * half, 0], [0.05, 0.06, half * 2], plank);
    }
  }
  // A house on every side: the one crate in the game holds a building.
  for (let side = 0; side < 4; side += 1) {
    const angle = (side / 4) * Math.PI * 2;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const at = (across: number, up: number): Point => [
      sin * 0.182 + cos * across,
      up,
      cos * 0.182 - sin * across,
    ];
    shape.face(
      [at(-0.07, -0.1), at(0.07, -0.1), at(0.07, 0.01), at(-0.07, 0.01)],
      [0, 0, 0],
      0xf6f1e4,
    );
    shape.face([at(-0.105, 0.01), at(0.105, 0.01), at(0, 0.11)], [0, 0, 0], 0x2f7fd0);
  }
  return shape.build(true);
}

/** Two of them on a plank. Only the street-side version: the shop's own are in `places/sushi/`. */
function nigiriGeometry(): BufferGeometry {
  const shape = new ShapeBuilder();
  const slab = (y: number, z: number, w: number, h: number, d: number, hex: number): void => {
    const at = (x: number, up: number, out: number): Point => [x * w, y + up * h, z + out * d];
    const low = [at(-0.5, 0, -0.5), at(0.5, 0, -0.5), at(0.5, 0, 0.5), at(-0.5, 0, 0.5)];
    const high = [at(-0.46, 1, -0.4), at(0.46, 1, -0.4), at(0.46, 1, 0.4), at(-0.46, 1, 0.4)];
    shape.band(low, high, hex);
    shape.face(high, [0, y, z], hex);
  };
  slab(-0.12, 0, 0.42, 0.04, 0.36, 0xe8bf86);
  for (const z of [-0.085, 0.085]) {
    slab(-0.08, z, 0.24, 0.07, 0.11, 0xfbf6e9);
    slab(-0.01, z, 0.3, 0.04, 0.13, 0xff8a4c);
  }
  return shape.build(true);
}

export function pickupGeometry(kind: ItemKind): BufferGeometry {
  switch (kind) {
    case 'food':
      return burritoGeometry();
    case 'drink':
      return sodaGeometry();
    case 'building':
      return crateGeometry();
    case 'laptop':
      return laptopGeometry();
    case 'coffee':
      return coffeeGeometry();
    case 'boardingPass':
      return boardingPassGeometry();
    case 'sushi':
      return nigiriGeometry();
  }
}

/** The ring on the ground under a pickup. White, so the instance colour is the colour. */
export function pickupRingGeometry(): BufferGeometry {
  const shape = new ShapeBuilder();
  const outer = circle(0.42, 0, 20);
  const inner = circle(0.34, 0, 20);
  for (let index = 0; index < outer.length; index += 1) {
    const next = (index + 1) % outer.length;
    const a = outer[index];
    const b = outer[next];
    const c = inner[next];
    const d = inner[index];
    if (a !== undefined && b !== undefined && c !== undefined && d !== undefined) {
      shape.face([a, b, c, d], [0, -1, 0], 0xffffff);
    }
  }
  return shape.build();
}
