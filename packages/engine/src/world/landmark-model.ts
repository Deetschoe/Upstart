/**
 * What the landmarks are built with: walls between rings, lids, bars, and the vertex format that
 * `paintLayer` gives the rest of the city. Offline only, like the landmarks themselves.
 */
import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2, Vector3 } from 'three';

/** Metres in the landmark's own plan: along it, across it, and up from the pavement. */
export type Corner = readonly [along: number, across: number, up: number];
/** Counterclockwise as seen from above, which turns the walls between two of them outwards. */
export type Ring = readonly Corner[];

export interface Skin {
  readonly kind: number;
  readonly paint: Color;
  /** What the shader takes for the height of the wall. The whole landmark's, unless it says. */
  readonly topM?: number;
  /** The distance between openings, for the kinds that ask. */
  readonly pitchM?: number;
  /** How plain stone is dressed, see `render/sf-stone-shader.ts`. */
  readonly dress?: number;
}

export const paint = (hex: number): Color => new Color(hex);
/** How far walls go on below the pavement, because the streets downtown are not level. */
export const SINK_M = 6;
/** Room for {@link SINK_M} and the tallest tower in 16 bits of centimetres. */
const CM = 100;
/** Triangles in the vertex format `paintLayer` gives the rest of the city. */
export class Model {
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
    this.surface.push(skin.kind, this.seed, Math.round((skin.pitchM ?? 0) * 10), skin.dress ?? 0);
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

  /** One flat face of four corners, counterclockwise from the side it is seen from. */
  plate(corners: readonly [Corner, Corner, Corner, Corner], skin: Skin): void {
    const [a, b, c, d] = corners.map((corner) => this.turned(corner)) as [
      Vector3,
      Vector3,
      Vector3,
      Vector3,
    ];
    const along = b.clone().sub(a);
    const run = along.length();
    along.normalize();
    const measure = (at: Vector3): number => at.clone().sub(a).dot(along);
    this.triangle([a, b, c], [0, run, measure(c)], run, skin);
    this.triangle([a, c, d], [0, measure(c), measure(d)], run, skin);
  }

  /** A roof over a ring of any shape, less the yards in it, or with `under` the ceiling below one. */
  lid(ring: Ring, skin: Skin, under = false, yards: readonly Ring[] = []): void {
    const flat = (corners: Ring): Vector2[] =>
      corners.map(([along, across]) => new Vector2(along, across));
    const levelM = ring[0]?.[2] ?? 0;
    const all = [...ring, ...yards.flatMap((yard) => yard.map(([a, b]): Corner => [a, b, levelM]))];
    for (const [i = 0, j = 0, k = 0] of ShapeUtils.triangulateShape(flat(ring), yards.map(flat))) {
      const [a, b, c] = [all[i], all[j], all[k]].map((corner) =>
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
export function rectangle(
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
export function roundedSquare(half: number, radius: number, steps: number, up: number): Ring {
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

export function circle(radius: number, sides: number, up: number): Ring {
  return Array.from({ length: sides }, (_, side): Corner => {
    const turn = (side / sides) * Math.PI * 2;
    return [radius * Math.cos(turn), radius * Math.sin(turn), up];
  });
}
