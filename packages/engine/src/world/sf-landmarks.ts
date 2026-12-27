/**
 * The buildings San Francisco is recognised by, built for the purpose.
 *
 * The model has every building as an upright extrusion with a level top, which suits a block of
 * flats and nothing else on the skyline: the Salesforce Tower was a tan box, the Pyramid was a
 * second one, and the Ferry Building was a slab 85 m tall, because the map gives a whole footprint
 * the height of its clock. `raiseLandmarks` takes those boxes out and stands these in their places.
 *
 * Only what makes the outline is geometry. Glass, fins, windows and clock faces are drawn by
 * `render/sf-shader.ts`, which reads the same `surface` and `facade` numbers here as it does on
 * every other wall of the city, under kinds of its own ({@link SF_LANDMARK_SURFACE}).
 *
 * Two of them the model does not have at all, because the map draws them as more than one line:
 * the ballpark was a field in the middle of bare tar, and St Mary's an empty block. Those stand on
 * the ground that is there, see `footing`.
 *
 * Offline only, like the rest of `sf-source.ts`. Sutro Tower is missing because the hill it stands
 * on is: the model stops short of it.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  Mesh,
  ShapeUtils,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';

import { SF_LANDMARK_SURFACE, SF_SURFACE } from '../render/sf-shader.js';

/**
 * What every landmark's mesh is called, in front of its number. Not its name: the Ferry Building's
 * would sort it into the layer of houses, and those are painted and simplified.
 */
export const SF_LANDMARK_PREFIX = 'Landmark:';

/** A stretch of upright, flat ground-floor wall that a door may be put in. */
export interface SfLandmarkDoor {
  /** The middle of it, on the wall, engine metres. */
  readonly x: number;
  readonly z: number;
  /** Which way somebody coming out walks. 0 is +z and a quarter turn is +x. */
  readonly headingRad: number;
  /** How much of the wall is flat, metres. */
  readonly widthM: number;
}

export interface SfLandmark {
  readonly name: string;
  /** The middle of its footprint, engine metres. */
  readonly x: number;
  readonly z: number;
  /** Highest point above the pavement at the higher end of its foot. */
  readonly heightM: number;
  /** Roof lines of the boxes it replaces, engine metres, which no neighbour shares. Maybe none. */
  readonly oldTopsM: readonly number[];
  /** No part of those boxes is farther than this from the middle. */
  readonly reachM: number;
  readonly doors: readonly SfLandmarkDoor[];
}

/** Where a landmark went, and what it cost. */
export interface RaisedLandmark {
  readonly name: string;
  /** Triangles of the model that were taken out. */
  readonly removed: number;
  readonly footM: number;
  readonly near: number;
  readonly far: number;
}

/** Metres in the landmark's own plan: along it, across it, and up from the pavement. */
type Corner = readonly [along: number, across: number, up: number];
/** Counterclockwise as seen from above, which turns the walls between two of them outwards. */
type Ring = readonly Corner[];

interface Skin {
  readonly kind: number;
  readonly paint: Color;
  /** What the shader takes for the height of the wall. The whole landmark's, unless it says. */
  readonly topM?: number;
  /** The distance between openings, for the kinds that ask. */
  readonly pitchM?: number;
}

interface Design extends Omit<SfLandmark, 'doors'> {
  /** Degrees counterclockwise from east to the plan's first axis. */
  readonly turnDeg: number;
  /** Middle of the wall in plan, which way out is, and the flat width. */
  readonly doorways: readonly {
    readonly at: readonly [number, number];
    readonly out: readonly [number, number];
    readonly widthM: number;
  }[];
  /**
   * Points of the plan where the land is asked how high it is, for one without a box to tell where
   * its pavement was. The highest answer counts, so that no hill comes up through the floor.
   */
  readonly footing?: readonly (readonly [number, number])[];
  readonly build: (model: Model, far: boolean) => void;
}

const paint = (hex: number): Color => new Color(hex);
/** How far walls go on below the pavement, because the streets downtown are not level. */
const SINK_M = 6;
/** Room for {@link SINK_M} and the tallest tower in 16 bits of centimetres. */
const CM = 100;
/** Roof lines are matched to this. Every wall of one box shares its own to the millimetre. */
const SAME_TOP_M = 0.06;

/** Triangles in the vertex format `paintLayer` gives the rest of the city. */
class Model {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly surface: number[] = [];
  private readonly facade: number[] = [];
  private readonly cos: number;
  private readonly sin: number;

  constructor(
    private readonly heightM: number,
    turnDeg: number,
    private readonly seed: number,
  ) {
    this.cos = Math.cos((turnDeg * Math.PI) / 180);
    this.sin = Math.sin((turnDeg * Math.PI) / 180);
  }

  /** From the plan to engine axes, still from the landmark's own middle. */
  private turned([along, across, up]: Corner): Vector3 {
    return new Vector3(
      along * this.cos - across * this.sin,
      up,
      -(along * this.sin + across * this.cos),
    );
  }

  private vertex(at: Vector3, normal: Vector3, skin: Skin, along: number, run: number): void {
    const top = skin.topM ?? this.heightM;
    this.positions.push(at.x, at.y, at.z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.colors.push(...skin.paint.toArray().map((part) => Math.round(part * 255)));
    this.surface.push(skin.kind, this.seed, Math.round((skin.pitchM ?? 0) * 10), 0);
    this.facade.push(
      ...[along, run, top - at.y, top].map((metres) => Math.max(0, Math.round(metres * CM))),
    );
  }

  /** Counterclockwise from outside. `along` is where on its wall each corner is. */
  private triangle(
    corners: readonly [Vector3, Vector3, Vector3],
    along: readonly [number, number, number],
    run: number,
    skin: Skin,
    normals?: readonly [Vector3, Vector3, Vector3],
  ): void {
    const [a, b, c] = corners;
    const flat = b.clone().sub(a).cross(c.clone().sub(a));
    if (flat.length() < 1e-4) {
      return;
    }
    flat.normalize();
    corners.forEach((corner, i) => {
      this.vertex(corner, normals?.[i] ?? flat, skin, along[i] ?? 0, run);
    });
  }

  /**
   * Walls from each ring to the one above it. Every ring has as many corners as the first.
   *
   * On a `round` one the distance along the wall is counted once, round the first ring, so the
   * lines of the facade close in on each other as the building narrows, and it is lit as a curve.
   * On any other each side is measured flat, from its own left end, and lines stay upright.
   */
  walls(rings: readonly Ring[], skin: Skin, round = false): void {
    const [base = []] = rings;
    const placed = rings.map((ring) => ring.map((corner) => this.turned(corner)));
    const sides = base.length;
    const point = (ring: number, side: number): Vector3 =>
      placed[Math.min(rings.length - 1, Math.max(0, ring))]?.[(side + sides) % sides] ??
      new Vector3();
    const curve = (ring: number, side: number): Vector3 =>
      point(ring, side + 1)
        .clone()
        .sub(point(ring, side - 1))
        .cross(
          point(ring + 1, side)
            .clone()
            .sub(point(ring - 1, side)),
        )
        .normalize();
    const lengths = base.map((_, side) => point(0, side).distanceTo(point(0, side + 1)));
    const around = lengths.reduce((sum, length) => sum + length, 0);
    let start = 0;
    for (let side = 0; side < sides; side++) {
      const length = lengths[side] ?? 0;
      const from = point(0, side);
      const along = point(0, side + 1)
        .clone()
        .sub(from)
        .normalize();
      const measure = (at: Vector3, end: number): number =>
        round ? start + end * length : at.clone().sub(from).dot(along);
      const run = round ? around : length;
      for (let ring = 0; ring + 1 < rings.length; ring++) {
        const low = point(ring, side);
        const right = point(ring, side + 1);
        const high = point(ring + 1, side + 1);
        const left = point(ring + 1, side);
        const [u0, u1, u2, u3] = [
          measure(low, 0),
          measure(right, 1),
          measure(high, 1),
          measure(left, 0),
        ];
        const lit = round
          ? ([
              curve(ring, side),
              curve(ring, side + 1),
              curve(ring + 1, side + 1),
              curve(ring + 1, side),
            ] as const)
          : null;
        this.triangle(
          [low, right, high],
          [u0, u1, u2],
          run,
          skin,
          lit ? [lit[0], lit[1], lit[2]] : undefined,
        );
        this.triangle(
          [low, high, left],
          [u0, u2, u3],
          run,
          skin,
          lit ? [lit[0], lit[2], lit[3]] : undefined,
        );
      }
      start += length;
    }
  }

  /** A roof over a ring of any shape, or with `under` the ceiling below one. */
  lid(ring: Ring, skin: Skin, under = false): void {
    const outline = ring.map(([along, across]) => new Vector2(along, across));
    for (const [i = 0, j = 0, k = 0] of ShapeUtils.triangulateShape(outline, [])) {
      const [a, b, c] = [ring[i], ring[j], ring[k]].map((corner) =>
        this.turned(corner ?? [0, 0, 0]),
      ) as [Vector3, Vector3, Vector3];
      const up = b.clone().sub(a).cross(c.clone().sub(a)).y > 0;
      this.triangle(up === under ? [a, c, b] : [a, b, c], [0, 0, 0], 0, skin);
    }
  }

  /** A square bar from one point to another, open at both ends. */
  bar(from: Corner, to: Corner, wideM: number, skin: Skin, endM = wideM): void {
    const [a, b] = [this.turned(from), this.turned(to)];
    const run = b.clone().sub(a).normalize();
    const side =
      Math.abs(run.y) > 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0).cross(run).normalize();
    const over = run.clone().cross(side);
    const corner = (end: Vector3, wide: number, i: number): Vector3 =>
      end
        .clone()
        .addScaledVector(side, (i === 0 || i === 3 ? 0.5 : -0.5) * wide)
        .addScaledVector(over, (i < 2 ? 0.5 : -0.5) * wide);
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      const [p, q, r, s] = [
        corner(a, wideM, i),
        corner(a, wideM, next),
        corner(b, endM, next),
        corner(b, endM, i),
      ] as const;
      this.triangle([p, q, r], [0, 0, 0], 0, skin);
      this.triangle([p, r, s], [0, 0, 0], 0, skin);
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(this.normals), 3));
    geometry.setAttribute('facade', new BufferAttribute(Uint16Array.from(this.facade), 4));
    geometry.setAttribute('color', new BufferAttribute(Uint8Array.from(this.colors), 3, true));
    geometry.setAttribute('surface', new BufferAttribute(Uint8Array.from(this.surface), 4));
    return geometry;
  }
}

/** Half as long and half as wide as it says, starting at the corner before the first axis. */
function rectangle(
  along: number,
  across: number,
  up: number,
  at: readonly [number, number] = [0, 0],
): Ring {
  return [
    [at[0] + along, at[1] - across, up],
    [at[0] + along, at[1] + across, up],
    [at[0] - along, at[1] + across, up],
    [at[0] - along, at[1] - across, up],
  ];
}

/** A square with round corners. The first corner is the middle of the side the plan faces. */
function roundedSquare(half: number, radius: number, steps: number, up: number): Ring {
  const ring: Corner[] = [];
  for (let quarter = 0; quarter < 4; quarter++) {
    const [cos, sin] = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ][quarter] as [number, number];
    const add = (along: number, across: number): void => {
      ring.push([along * cos - across * sin, along * sin + across * cos, up]);
    };
    add(half, 0);
    for (let step = 0; step <= steps; step++) {
      const turn = ((step / steps) * Math.PI) / 2;
      add(half - radius + radius * Math.cos(turn), half - radius + radius * Math.sin(turn));
    }
  }
  return ring;
}

function circle(radius: number, sides: number, up: number): Ring {
  return Array.from({ length: sides }, (_, side): Corner => {
    const turn = (side / sides) * Math.PI * 2;
    return [radius * Math.cos(turn), radius * Math.sin(turn), up];
  });
}

const GRAVEL = paint(0x8c8f92);

/**
 * 1,070 ft of glass behind white aluminium sunshades. Upright to its twenty-sixth floor and then
 * closing in, faster and faster, on a crown that is a screen with the sky behind it.
 */
function salesforce(model: Model, far: boolean): void {
  const height = 332.6;
  const lobby = 13;
  const skin: Skin = { kind: SF_LANDMARK_SURFACE.finned, paint: paint(0xe2ebf4) };
  const steps = far ? 2 : 6;
  const ring = (up: number, inset = 0): Ring => {
    const rise = Math.max(0, (up / height - 0.36) / 0.64);
    const half = 27.4 * (1 - 0.41 * rise ** 2.1) - inset;
    return roundedSquare(half, half * (0.33 + 0.12 * rise), steps, up);
  };
  if (far) {
    model.walls(
      [-SINK_M, 125, 195, 250, 295, 330, height].map((up) => ring(up)),
      skin,
      true,
    );
    model.lid(ring(height), { kind: SF_SURFACE.roof, paint: GRAVEL });
    return;
  }
  const glazed = (up: number): Ring => roundedSquare(27, 8.9, steps, up);
  model.walls([glazed(-SINK_M), glazed(lobby)], {
    kind: SF_LANDMARK_SURFACE.lobby,
    paint: skin.paint,
    topM: lobby,
  });
  const white: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xdde5ec) };
  model.lid(ring(lobby), white, true);
  const rises = Array.from({ length: 15 }, (_, i) => 122 + ((height - 5 - 122) * i) / 14);
  const outside = [lobby, 70, ...rises].map((up) => ring(up));
  // The very top turns over, as the edge of a bullet does.
  outside.push(ring(height - 2.6, 0.3), ring(height - 0.9, 1.1), ring(height, 2.4));
  model.walls(outside, skin, true);
  // Nobody is up there but the birds and whoever flies past: the screen's back, and a deck.
  const inside = (up: number): Ring => [...ring(up, 2.4)].reverse();
  model.walls([inside(height - 11), inside(height)], skin, true);
  model.lid(ring(height - 11, 2.4), { kind: SF_SURFACE.roof, paint: GRAVEL });
}

/** The Pyramid: four sides of white precast on a row of crossed legs, two wings and a cap. */
function transamerica(model: Model, far: boolean): void {
  const height = 270.6;
  const base = 27.25;
  const foot = 10;
  const half = (up: number): number => 0.35 + (base - 0.35) * (1 - up / height);
  const ring = (up: number): Ring => rectangle(half(up), half(up), up);
  const white: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xf1f5f8) };
  const skin: Skin = { kind: SF_LANDMARK_SURFACE.precast, paint: white.paint };
  model.walls([ring(far ? 0 : foot), ring(height)], skin);
  model.lid(ring(height), white);

  // The lifts run out of room half-way up, and go on in a shaft of their own on either side.
  const [from, to] = [118, 206];
  const wide = 4.6;
  const face = half(from);
  for (const side of [1, -1]) {
    const at = (out: number, across: number, up: number): Corner => [side * out, side * across, up];
    const top = half(to);
    model.walls(
      [
        [
          at(face, -wide, from),
          at(face, wide, from),
          at(face - 0.5, wide, from),
          at(face - 0.5, -wide, from),
        ],
        [
          at(face, -wide, to),
          at(face, wide, to),
          at(top - 0.5, wide, to),
          at(top - 0.5, -wide, to),
        ],
      ],
      white,
    );
    model.lid(
      [at(face, -wide, to), at(face, wide, to), at(top - 0.5, wide, to), at(top - 0.5, -wide, to)],
      white,
    );
  }
  if (far) {
    model.walls([rectangle(base, base, -SINK_M), rectangle(base, base, 0)], white);
    return;
  }

  model.lid(ring(foot), white, true);
  const glass: Skin = { kind: SF_LANDMARK_SURFACE.lobby, paint: paint(0xd8d4ca), topM: foot };
  model.walls([rectangle(22.5, 22.5, -SINK_M), rectangle(22.5, 22.5, foot)], glass);
  // Set square to the street, and out to where the legs stand, so that a door can go in it.
  const porch = (up: number): Ring => rectangle(3.4, 8, up, [-(base - 3.4), 0]);
  const porchM = 5;
  model.walls([porch(-SINK_M), porch(porchM)], { ...glass, topM: porchM });
  model.lid(porch(porchM), white);
  const legs = 6;
  const [low, high] = [base - 0.7, half(foot) - 0.6];
  for (let side = 0; side < 4; side++) {
    const place = (reach: number, across: number, up: number): Corner =>
      side === 0
        ? [reach, across, up]
        : side === 1
          ? [-across, reach, up]
          : side === 2
            ? [-reach, -across, up]
            : [across, -reach, up];
    for (let leg = 0; leg < legs; leg++) {
      const middle = ((leg + 0.5) / legs) * 2 - 1;
      const inPorch = side === 2 && Math.abs(middle * low) < 8;
      for (const lean of [-1, 1]) {
        const head = middle + lean / legs;
        // The two that would stand in the doorway start from the roof of the porch.
        const cut = inPorch ? (porchM - 0.6) / (foot + 0.3) : 0;
        const from = place(
          low + (high - low) * cut,
          middle * low + (head * high - middle * low) * cut,
          (foot + 0.3) * cut,
        );
        model.bar(from, place(high, head * high, foot + 0.3), 1.5, white);
      }
      if (inPorch) {
        continue;
      }
      const root = place(low, middle * low, 0);
      model.bar([root[0], root[1], -SINK_M], root, 1.7, white);
    }
  }
}

/** 555 California: brown granite and bronze glass, folded into bays that stop at odd heights. */
function california(model: Model, far: boolean): void {
  const height = 266;
  const roof = 251;
  const plinth = 9;
  const [along, across] = [34.7, 19.7];
  const deep = 2.35;
  const granite = paint(0x6b4a41);
  const skin: Skin = { kind: SF_LANDMARK_SURFACE.granite, paint: granite, topM: roof };
  const stone: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x7a564b) };
  const deck: Skin = { kind: SF_SURFACE.roof, paint: paint(0x6d6560) };
  const core = (up: number): Ring => rectangle(along, across, up);
  const house = (up: number): Ring => rectangle(along - 10, across - 6, up);
  model.walls([house(roof), house(height)], { ...stone, pitchM: 2.6 });
  model.lid(house(height), deck);
  if (far) {
    const whole = (up: number): Ring => rectangle(along + 1.6, across + 1.6, up);
    model.walls([whole(-SINK_M), whole(roof)], skin);
    model.lid(whole(roof), deck);
    return;
  }
  const outer = (up: number): Ring => rectangle(along + deep, across + deep, up);
  model.walls([outer(-SINK_M), outer(plinth)], {
    kind: SF_LANDMARK_SURFACE.lobby,
    paint: granite,
    topM: plinth,
  });
  model.lid(outer(plinth), stone);
  model.walls([core(plinth), core(roof)], skin);
  model.lid(core(roof), deck);

  // Storeys short of the roof, bay by bay. The ones at the corners always go all the way.
  const long = [0, 0, 5, 5, 11, 11, 7, 7, 3, 0, 0];
  const short = [0, 4, 9, 9, 4, 0];
  for (let side = 0; side < 4; side++) {
    const steps = side % 2 === 0 ? short : long;
    const [reach, span] = side % 2 === 0 ? [along, across] : [across, along];
    const place = (out: number, at: number, up: number): Corner =>
      side === 0
        ? [out, at, up]
        : side === 1
          ? [-at, out, up]
          : side === 2
            ? [-out, -at, up]
            : [at, -out, up];
    const pitch = (2 * span) / steps.length;
    steps.forEach((storeys, bay) => {
      const middle = -span + (bay + 0.5) * pitch;
      const top = roof - 0.6 - storeys * 3.95;
      const ring = (up: number): Ring => [
        place(reach - 0.1, middle - pitch / 2, up),
        place(reach + deep, middle, up),
        place(reach - 0.1, middle + pitch / 2, up),
      ];
      model.walls([ring(plinth), ring(top)], skin);
      model.lid(ring(top), stone);
    });
  }
}

/** 181 Fremont: glass folded along its own braces, a slanted roof, and a needle at the high end. */
function fremont(model: Model, far: boolean): void {
  const height = 247.6;
  const lobby = 11;
  const [along, across] = [18.9, 16.4];
  const tiers = [lobby, 82, 152, 200];
  const glass: Skin = { kind: SF_LANDMARK_SURFACE.folded, paint: paint(0x3f6470), topM: 200 };
  const white: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xe4e6e4) };
  /** Every corner is cut off by a triangle, point up on one tier and point down on the next. */
  const ring = (tier: number): Ring => {
    const up = tiers[tier] ?? lobby;
    const scale = 1 - 0.24 * ((up - lobby) / 189) ** 1.25;
    return rectangle(along * scale, across * scale, up).flatMap(([a, b], corner): Corner[] => {
      const cut = far ? 0.1 : (corner + tier) % 2 === 0 ? 5.2 : 0.4;
      // Which of the two sides comes first turns with the corner.
      const one: Corner = [a, b - Math.sign(b) * cut, up];
      const other: Corner = [a - Math.sign(a) * cut, b, up];
      return (corner % 2 === 0 ? [other, one] : [one, other]).map(([x, y]): Corner => {
        const rise = tier === tiers.length - 1 ? 16 * ((x / along + y / across) / 1.52) : 0;
        return [x, y, up + rise];
      });
    });
  };
  const rings = tiers.map((_, tier) => ring(tier));
  const [first = [], , , last = []] = rings;
  if (far) {
    model.walls([first.map(([x, y]): Corner => [x, y, -SINK_M]), ...rings], glass);
  } else {
    model.walls(rings, glass);
    const foot = (up: number): Ring => rectangle(along, across, up);
    model.walls([foot(-SINK_M), foot(lobby)], {
      kind: SF_LANDMARK_SURFACE.lobby,
      paint: white.paint,
      topM: lobby,
    });
    model.lid(foot(lobby), white);
    // The frame that holds it up stands outside the glass, and is what people know it by.
    for (let tier = 0; tier + 1 < rings.length; tier++) {
      const [low = [], high = []] = [rings[tier], rings[tier + 1]];
      for (let side = 0; side < 4; side++) {
        const at = (ends: Ring, corner: number): Corner => ends[(corner + 8) % 8] ?? [0, 0, 0];
        const [left, right] = [side * 2 + 1, side * 2 + 2];
        const up = (side + tier) % 2 === 0;
        model.bar(at(low, up ? left : right), at(high, up ? right : left), 1.25, white);
        model.bar(at(low, left), at(high, left), 0.8, white);
        model.bar(at(low, right), at(high, right), 0.8, white);
        model.bar(at(high, left), at(high, right), tier === 2 ? 0.9 : 1.6, white);
      }
    }
  }
  model.lid(last, { kind: SF_SURFACE.roof, paint: GRAVEL });
  const peak = last.reduce<Corner>(
    (best, corner) => (corner[2] > best[2] ? corner : best),
    [0, 0, 0],
  );
  model.bar(
    [peak[0] - 0.8, peak[1] - 0.8, peak[2] - 24],
    [peak[0] - 0.8, peak[1] - 0.8, height],
    1.7,
    white,
    0.25,
  );
}

/** The Ferry Building: a long hall of arches with a clock tower over the middle of its front. */
function ferry(model: Model, far: boolean): void {
  const sandstone = paint(0xcdc6b6);
  const eaves = 14;
  const plan: readonly (readonly [number, number])[] = [
    [101, -21.7],
    [101, 28.6],
    [-101, 28.6],
    [-101, -21.7],
    [-19.3, -21.7],
    [-19.3, -28.7],
    [22.5, -28.7],
    [22.5, -21.7],
  ];
  const outline = (up: number): Ring => plan.map(([a, b]): Corner => [a, b, up]);
  const arches: Skin = {
    kind: SF_LANDMARK_SURFACE.arcade,
    paint: sandstone,
    topM: eaves,
    pitchM: 5.2,
  };
  const stone: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: sandstone };
  model.walls([outline(-SINK_M), outline(eaves)], arches);
  model.lid(outline(eaves), { kind: SF_SURFACE.roof, paint: paint(0x8a8d8c) });
  // The nave, lit from the ridge from one end to the other.
  const nave = (half: number, up: number): Ring => rectangle(96, half, up, [0, 3.5]);
  model.walls([nave(9, eaves), nave(9, eaves + 4)], { ...stone, pitchM: 3 });
  model.walls([nave(9.6, eaves + 4), nave(0.2, eaves + 8)], {
    kind: SF_SURFACE.roof,
    paint: paint(0x6f7f86),
  });

  // The tower, stage on stage, each narrower than the one it stands on.
  const middle: readonly [number, number] = [1.6, -22.6];
  const square = (half: number, up: number): Ring => rectangle(half, half, up, middle);
  model.walls([square(5.4, eaves), square(5.4, 35)], { ...stone, pitchM: 3.6 });
  model.walls([square(5.4, 35), square(5.4, 45.8)], {
    kind: SF_LANDMARK_SURFACE.clock,
    paint: sandstone,
    topM: 45.8,
  });
  const ledge = (half: number, up: number): void => {
    model.walls([square(half, up), square(half, up + 0.9)], stone);
    model.lid(square(half, up + 0.9), stone);
    model.lid(square(half, up), stone, true);
  };
  if (!far) {
    ledge(6, 34.6);
    ledge(6.1, 45.8);
    ledge(4.9, 55);
    ledge(3.6, 63.2);
  }
  const loggia = (topM: number): Skin => ({ ...arches, topM, pitchM: 2.6 });
  model.walls([square(4.3, 45.8), square(4.3, 55)], loggia(55));
  model.walls([square(3.1, 55), square(3.1, 63.2)], loggia(63.2));
  model.lid(square(4.3, 55.9), stone);
  const drum = (radius: number, up: number): Ring =>
    circle(radius, far ? 6 : 12, up).map(([a, b]): Corner => [a + middle[0], b + middle[1], up]);
  model.walls([drum(2.2, 63.2), drum(2.2, 67.4), drum(1.9, 69.2), drum(0.7, 70.8)], stone);
  model.lid(drum(0.7, 70.8), stone);
  model.bar([...middle, 70.5], [...middle, 79], 0.4, stone, 0.15);
}

/** Coit Tower: a fluted column of bare concrete, with arches round the platform at its head. */
function coit(model: Model, far: boolean): void {
  const concrete = paint(0xe3dccb);
  const plain: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: concrete };
  const sides = far ? 10 : 24;
  const base = (up: number): Ring => rectangle(9.6, 9.6, up);
  model.walls([base(-SINK_M), base(7.4)], { ...plain, pitchM: 4.8 });
  model.lid(base(7.4), { kind: SF_SURFACE.roof, paint: paint(0xa9a596) });
  const column = (radius: number, up: number): Ring => circle(radius, sides, up);
  model.walls(
    [column(5.5, 7.4), column(5.3, 60.4)],
    { kind: SF_LANDMARK_SURFACE.fluted, paint: concrete, topM: 60.4 },
    true,
  );
  model.lid(column(5.3, 60.4), plain);
  model.walls([column(4.3, 60.4), column(4.3, 64)], plain, true);
  model.lid(column(4.3, 64), { kind: SF_SURFACE.roof, paint: paint(0xa9a596) });
}

/**
 * St Mary's Cathedral: a roof of white travertine that is a square where it meets the hall and a
 * cross where it meets the sky, on a terrace that makes up for the slope.
 */
function cathedral(model: Model, far: boolean): void {
  const eaves = 10;
  const top = 58;
  const down = -16;
  const travertine: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xf2efe8) };
  const paving: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xb9b2a6) };
  // The court, and the wider one over the school rooms on the low side, whose windows look out.
  const court = (up: number): Ring => [
    [38.8, -50, up],
    [38.8, 38, up],
    [-37.8, 38, up],
    [-37.8, -50, up],
    [-52.9, -50, up],
    [-52.9, -87, up],
    [53.4, -87, up],
    [53.4, -50, up],
  ];
  model.walls([court(down), court(0)], { ...paving, paint: paint(0xcfc9bd), topM: 0, pitchM: 4 });
  model.lid(court(0), paving);

  const hall = (up: number): Ring => rectangle(31.4, 31.4, up);
  model.walls([hall(-1), hall(eaves - 1.6)], {
    kind: SF_LANDMARK_SURFACE.lobby,
    paint: paint(0x8d8a83),
    topM: eaves - 1.6,
  });
  const slab = (up: number): Ring => rectangle(33, 33, up);
  model.lid(slab(eaves - 1.6), travertine, true);
  model.walls([slab(eaves - 1.6), slab(eaves)], travertine);
  model.lid(slab(eaves), travertine);

  // Each quarter of the roof is a saddle: straight lines from a corner of the square to the middle.
  const [reach, waist, wide] = [20.5, 18.6, 1.3];
  const ring = (up: number): Ring => {
    const rise = (up - eaves) / (top - eaves);
    const arm = reach + (waist - reach) * rise;
    const corner = reach + (wide - reach) * rise;
    return [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ].flatMap(([cos = 0, sin = 0]) =>
      [
        [arm, -wide],
        [arm, wide],
        [corner, corner],
      ].map(([a = 0, b = 0]): Corner => [a * cos - b * sin, a * sin + b * cos, up]),
    );
  };
  const steps = far ? 3 : 8;
  const rings = Array.from({ length: steps + 1 }, (_, i) =>
    ring(eaves + ((top - eaves) * i) / steps),
  );
  model.walls(rings, travertine);
  model.lid(ring(top), travertine);
  // A strip of stained glass runs up the end of every arm and over the top to the one across.
  const glass: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x2b3a52) };
  for (const [a, b] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ] as const) {
    model.bar(
      [a * reach, b * reach, eaves],
      [a * (waist - 0.1), b * (waist - 0.1), top + 0.1],
      1.5,
      glass,
    );
  }
  const gold: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xb99a55) };
  model.bar([0, 0, top - 0.5], [0, 0, 74.5], 0.9, gold, 0.5);
  model.bar([-2.8, 0, 70], [2.8, 0, 70], 0.6, gold);
}

/** Home plate, and the way to second base, engine metres east and north of the ballpark's middle. */
const HOME: readonly [number, number] = [-59, -7];
/**
 * Round the ballpark from centre field by way of left field, home and right field: the outside
 * wall, the wall round the field, and how high the stand between them goes.
 */
const STANDS: readonly (readonly [
  outAlong: number,
  outAcross: number,
  inAlong: number,
  inAcross: number,
  high: number,
])[] = [
  [132, 13, 91, 10, 9],
  [108, 39, 75, 19, 12],
  [83, 64, 65, 23, 13],
  [61, 86, 44, 43, 13],
  [40, 107, 24, 64, 14],
  [25, 121, 17, 67, 27],
  [3, 141, 10, 65, 33],
  [-25, 112, 3, 55, 36],
  [-55, 82, -13, 44, 36],
  [-83, 54, -29, 32, 36],
  [-111, 26, -45, 15, 36],
  [-137, -1, -58, 1, 36],
  [-143, -25, -64, -9, 36],
  [-141, -47, -63, -19, 36],
  [-125, -65, -57, -26, 36],
  [-103, -87, -43, -37, 36],
  [-75, -103, -27, -49, 36],
  [-45, -109, -10, -61, 34],
  [-19, -101, 5, -63, 24],
  [8, -88, 19, -73, 9],
  [35, -74, 36, -65, 8],
  [65, -60, 61, -49, 8],
  [95, -45, 73, -41, 8],
  [119, -33, 80, -33, 9],
  [123, -11, 91, -13, 9],
];

/** The ballpark: brick arches to the street, two decks of green seats, and the Bay behind right. */
function ballpark(model: Model, far: boolean): void {
  const brick: Skin = {
    kind: SF_LANDMARK_SURFACE.arcade,
    paint: paint(0x96705e),
    topM: 13,
    pitchM: 5.4,
  };
  const upstairs: Skin = {
    kind: SF_LANDMARK_SURFACE.plain,
    paint: paint(0x96705e),
    topM: 36,
    pitchM: 5.4,
  };
  const seats: Skin = { kind: SF_LANDMARK_SURFACE.seats, paint: paint(0x35604a) };
  const concrete: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0xb4aca0) };
  const wall: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x274a37) };
  const down = -13;
  const railM = 1.4;
  type Stand = (typeof STANDS)[number];
  /** A ring a share of the way from the outside wall to the field. */
  const ring = (share: number, up: (high: number) => number): Ring =>
    STANDS.map(([a, b, c, d, high]: Stand): Corner => [
      a + (c - a) * share,
      b + (d - b) * share,
      up(high),
    ]);
  // One slope where the stand is low. Where it is high the front of the upper deck hangs over the
  // back of the lower one.
  const two = (high: number): number => Math.min(1, Math.max(0, (high - 14) / 18));
  const slope = (high: number): number => railM + (high - railM) * 0.5;
  const front = (high: number): number => slope(high) + (0.58 * high - slope(high)) * two(high);
  const back = (high: number): number => slope(high) + (0.32 * high - slope(high)) * two(high);
  /** Seen from the field, so the other way round. */
  const inwards = (rings: readonly Ring[], skin: Skin): void => {
    model.walls(
      rings.map((one) => [...one].reverse()),
      skin,
    );
  };
  // Arches for whoever walks past, and behind the upper deck a storey or two of narrow windows.
  const arches = (high: number): number => Math.min(high, 13);
  model.walls([ring(0, () => down), ring(0, arches)], brick);
  model.walls([ring(0, arches), ring(0, (high) => high)], upstairs);
  inwards([ring(0.5, front), ring(0.07, (high) => high)], seats);
  inwards([ring(0.07, (high) => high), ring(0, (high) => high)], concrete);
  inwards([ring(0.5, back), ring(0.5, front)], concrete);
  inwards([ring(1, () => railM), ring(0.5, back)], seats);
  inwards([ring(1, () => -1), ring(1, () => railM)], wall);

  // The field is level, which the survey under it is not: a track of earth, the grass on that, and
  // the infield. Laid on each other with room between for the depth buffer.
  const plain = (hex: number): Skin => ({ kind: SF_LANDMARK_SURFACE.plain, paint: paint(hex) });
  const turf = plain(0x5d8a3c);
  const earth = plain(0xa87350);
  model.lid(
    ring(1, () => 0.1),
    earth,
  );
  const middle: readonly [number, number] = [15, -5];
  model.lid(
    STANDS.map(([, , a, b]): Corner => [
      middle[0] + (a - middle[0]) * 0.92,
      middle[1] + (b - middle[1]) * 0.92,
      0.3,
    ]),
    turf,
  );
  const infield = (points: readonly (readonly [number, number])[], up: number): Ring =>
    points.map(([to1st, to3rd]): Corner => {
      // Home looks east by a hair to the north, out over the Bay.
      const [cos, sin] = [Math.cos(-0.72), Math.sin(-0.72)];
      return [HOME[0] + to1st * cos - to3rd * sin, HOME[1] + to1st * sin + to3rd * cos, up];
    });
  const bends = far ? 4 : 10;
  const arc = Array.from({ length: bends + 1 }, (_, i): readonly [number, number] => {
    const turn = (i / bends) * 1.24 - 0.62 + Math.PI / 4;
    return [Math.cos(turn) * 42, Math.sin(turn) * 42];
  });
  model.lid(infield([[-3, -3], [30, -3], ...arc, [-3, 30]], 0.5), earth);
  model.lid(
    infield(
      [
        [3, 3],
        [25, 3],
        [25, 25],
        [3, 25],
      ],
      0.7,
    ),
    turf,
  );

  // Scoreboard over centre field, and the lamps.
  const board = (up: number): Ring => [
    [90, 47, up],
    [65, 72, up],
    [63, 70, up],
    [88, 45, up],
  ];
  model.walls([board(12), board(27)], plain(0x2b2f33));
  model.lid(board(27), concrete);
  for (const at of [6, 8, 10, 13, 15, 17]) {
    const [a, b] = STANDS[at] ?? [0, 0];
    const [x, y] = [a * 0.96, b * 0.96];
    const length = Math.hypot(x, y);
    const [u, v] = [(-y / length) * 7, (x / length) * 7];
    model.bar([x, y, 30], [x, y, 40], 1.2, concrete);
    const lamps = (up: number): Ring => [
      [x + u + x / length, y + v + y / length, up],
      [x - u + x / length, y - v + y / length, up],
      [x - u, y - v, up],
      [x + u, y + v, up],
    ];
    model.walls([lamps(39), lamps(45)], plain(0xe9ecec));
    if (!far) {
      model.lid(lamps(45), concrete);
    }
  }
}

const DESIGNS: readonly Design[] = Object.freeze([
  {
    name: 'Salesforce Tower',
    x: 1955.1,
    z: -1213.1,
    turnDeg: 45,
    heightM: 332.6,
    oldTopsM: [343.36],
    reachM: 48,
    doorways: [
      { at: [0, 27], out: [0, 1], widthM: 34 },
      { at: [27, 0], out: [1, 0], widthM: 34 },
      { at: [-27, 0], out: [-1, 0], widthM: 34 },
    ],
    build: salesforce,
  },
  {
    name: 'Transamerica Pyramid',
    x: 1440.05,
    z: -1812.9,
    turnDeg: 9.1,
    heightM: 270.6,
    oldTopsM: [292.33, 292.03],
    reachM: 48,
    doorways: [{ at: [-27.25, 0], out: [-1, 0], widthM: 15 }],
    build: transamerica,
  },
  {
    name: '555 California Street',
    x: 1355.7,
    z: -1471.8,
    turnDeg: 9,
    heightM: 266,
    oldTopsM: [301.49],
    reachM: 52,
    doorways: [
      { at: [0, 22.05], out: [0, 1], widthM: 70 },
      { at: [0, -22.05], out: [0, -1], widthM: 70 },
      { at: [-37.05, 0], out: [-1, 0], widthM: 42 },
    ],
    build: california,
  },
  {
    name: '181 Fremont',
    x: 2099.7,
    z: -1210.2,
    turnDeg: 45,
    heightM: 247.6,
    oldTopsM: [257.65],
    reachM: 32,
    doorways: [{ at: [-18.9, 0], out: [-1, 0], widthM: 30 }],
    build: fremont,
  },
  {
    name: 'Ferry Building',
    x: 2261.5,
    z: -1853.1,
    turnDeg: -54,
    heightM: 79,
    oldTopsM: [90.07],
    reachM: 108,
    doorways: [{ at: [1.6, -28.7], out: [0, -1], widthM: 40 }],
    build: ferry,
  },
  {
    name: 'Coit Tower',
    x: 1172,
    z: -2615.6,
    turnDeg: 14,
    heightM: 64,
    oldTopsM: [141.33],
    reachM: 14,
    doorways: [{ at: [9.6, 0], out: [1, 0], widthM: 18 }],
    build: coit,
  },
  {
    name: "St Mary's Cathedral",
    x: -547,
    z: -596,
    turnDeg: 9.16,
    heightM: 74.5,
    oldTopsM: [],
    reachM: 104,
    doorways: [
      { at: [0, 31.4], out: [0, 1], widthM: 40 },
      { at: [0, -31.4], out: [0, -1], widthM: 40 },
    ],
    footing: [-38, 0, 38].flatMap((along) =>
      [-50, 0, 38].map((across): [number, number] => [along, across]),
    ),
    build: cathedral,
  },
  {
    name: 'Oracle Park',
    x: 2625,
    z: 45,
    turnDeg: 0,
    heightM: 45,
    oldTopsM: [],
    reachM: 152,
    doorways: [{ at: [-97, 40], out: [-Math.SQRT1_2, Math.SQRT1_2], widthM: 36 }],
    // The land under the outfield is a mound higher than anything round it.
    footing: STANDS.flatMap(([, , along, across]) =>
      [1, 0.75, 0.5, 0.25].map((share): [number, number] => [along * share, across * share]),
    ),
    build: ballpark,
  },
] satisfies Design[]);

/** Every landmark the city has, for a map, a door or a mission to find. */
export const SF_LANDMARKS: readonly SfLandmark[] = Object.freeze(
  DESIGNS.map(({ name, x, z, heightM, oldTopsM, reachM, turnDeg, doorways }) => {
    const turn = (turnDeg * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return Object.freeze({
      name,
      x,
      z,
      heightM,
      oldTopsM,
      reachM,
      doors: doorways.map(({ at, out, widthM }) => ({
        x: x + at[0] * cos - at[1] * sin,
        z: z - at[0] * sin - at[1] * cos,
        headingRad: Math.atan2(out[0] * cos - out[1] * sin, -(out[0] * sin + out[1] * cos)),
        widthM,
      })),
    });
  }),
);

/**
 * One landmark in engine metres round its own middle, with its pavement at zero, painted.
 *
 * @param far The copy for the distance, which keeps the outline and little else.
 */
export function landmarkGeometry(name: string, far = false): BufferGeometry {
  const at = DESIGNS.findIndex((design) => design.name === name);
  const design = DESIGNS[at];
  if (design === undefined) {
    throw new Error(`There is no landmark called ${name}.`);
  }
  const model = new Model(design.heightM, design.turnDeg, (40 + at * 31) % 256);
  design.build(model, far);
  return model.geometry();
}

/** Takes a box out of one layer. Returns how many triangles went and the highest end of its foot. */
function clearBox(
  mesh: Mesh<BufferGeometry>,
  { x, z, oldTopsM, reachM }: SfLandmark,
): { readonly removed: number; readonly footM: number } {
  const { geometry, matrixWorld } = mesh;
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const count = index === null ? position.count : index.count;
  const kept: number[] = [];
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  let footM = -Infinity;
  for (let i = 0; i + 2 < count; i += 3) {
    const vertices = [0, 1, 2].map((corner) =>
      index === null ? i + corner : index.getX(i + corner),
    );
    corners.forEach((corner, at) => {
      corner.fromBufferAttribute(position, vertices[at] ?? 0).applyMatrix4(matrixWorld);
    });
    const top = Math.max(...corners.map((corner) => corner.y));
    if (
      oldTopsM.some((old) => Math.abs(top - old) < SAME_TOP_M) &&
      corners.every((corner) => Math.hypot(corner.x - x, corner.z - z) < reachM)
    ) {
      for (const { y } of corners) {
        if (y < top - SAME_TOP_M) {
          footM = Math.max(footM, y);
        }
      }
    } else {
      kept.push(...vertices);
    }
  }
  const removed = (count - kept.length) / 3;
  if (removed > 0) {
    geometry.setIndex(new BufferAttribute(Uint32Array.from(kept), 1));
  }
  return { removed, footM };
}

/** The land over a point, or nothing where there is none. */
function groundAt(land: readonly Mesh<BufferGeometry>[], x: number, z: number): number {
  let highest = -Infinity;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (const { geometry, matrixWorld } of land) {
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const count = index === null ? position.count : index.count;
    for (let i = 0; i + 2 < count; i += 3) {
      [a, b, c].forEach((corner, at) => {
        corner
          .fromBufferAttribute(position, index === null ? i + at : index.getX(i + at))
          .applyMatrix4(matrixWorld);
      });
      const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      if (area === 0) {
        continue;
      }
      const toB = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area;
      const toC = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
      if (toB >= 0 && toC >= 0 && toB + toC <= 1) {
        highest = Math.max(highest, a.y + (b.y - a.y) * toB + (c.y - a.y) * toC);
      }
    }
  }
  return highest;
}

/** Where the pavement of a landmark is that the model has no box for. */
function footOf(
  { x, z, turnDeg, footing = [] }: Design,
  land: readonly Mesh<BufferGeometry>[],
): number {
  const turn = (turnDeg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return Math.max(
    -Infinity,
    ...footing.map(([along, across]) =>
      groundAt(land, x + along * cos - across * sin, z - along * sin - across * cos),
    ),
  );
}

/**
 * Takes the boxes the model has for landmarks out of it and stands the real shapes in their place.
 *
 * To be called once the layers are painted, which this does for itself and must not be done over,
 * and before the ground is measured, so that a character walks into the walls he can see. Each
 * landmark is a mesh of its own under `root`, unscaled in the world, with its copy for the
 * distance in `userData.far`, where `sf-chunks.ts` looks for it. One whose box is not there is left
 * out, because a model without the box has no place cleared for the tower either, and so is one
 * that would stand on the land where there is none.
 *
 * @param root With its world matrix up to date.
 */
export function raiseLandmarks(root: Object3D): RaisedLandmark[] {
  const layers: Mesh<BufferGeometry>[] = [];
  const land: Mesh<BufferGeometry>[] = [];
  root.traverse((node) => {
    if (node instanceof Mesh && /building/i.test(node.name)) {
      layers.push(node);
    } else if (node instanceof Mesh && /topo/i.test(node.name)) {
      land.push(node);
    }
  });
  const raised: RaisedLandmark[] = [];
  for (const [at, landmark] of SF_LANDMARKS.entries()) {
    const design = DESIGNS[at];
    let removed = 0;
    let footM = design?.footing === undefined ? -Infinity : footOf(design, land);
    for (const layer of landmark.oldTopsM.length === 0 ? [] : layers) {
      const box = clearBox(layer, landmark);
      removed += box.removed;
      footM = Math.max(footM, box.footM);
    }
    if (!Number.isFinite(footM)) {
      continue;
    }
    const near = landmarkGeometry(landmark.name);
    const far = landmarkGeometry(landmark.name, true);
    const mesh = new Mesh(near);
    mesh.name = `${SF_LANDMARK_PREFIX}${String(at)}`;
    mesh.userData['far'] = far;
    new Matrix4()
      .copy(root.matrixWorld)
      .invert()
      .multiply(new Matrix4().makeTranslation(landmark.x, footM, landmark.z))
      .decompose(mesh.position, mesh.quaternion, mesh.scale);
    root.add(mesh);
    mesh.updateMatrixWorld(true);
    raised.push({
      name: landmark.name,
      removed,
      footM,
      near: near.getAttribute('position').count / 3,
      far: far.getAttribute('position').count / 3,
    });
  }
  return raised;
}
