/**
 * What each triangle of a baked tile *is*, worked out once so the shader can draw detail on it.
 *
 * The bake ships a city as coloured triangles: a wall is two of them, a street is a ribbon of
 * them, and neither says so. Painting windows or lane lines needs a coordinate system on the
 * surface: how far along this wall, how high above its pavement, how far from the middle of
 * this road. Everything needed to recover that is in the vertex order the pipeline guarantees
 * (`pipeline/src/mesh/extrude.ts` and `ribbon.ts`), so it is recovered here, on load, rather
 * than by widening the baked format and re-baking every tile.
 *
 * The result is two extra vertex attributes and no extra vertices, draw calls or textures.
 * `render/city-shader.ts` reads them; the layout is:
 *
 * | kind                 | `surfaceA`                                    | `surfaceB`             |
 * | -------------------- | --------------------------------------------- | ---------------------- |
 * | plain (0)            | unused                                        | 0, 0, 0, 0             |
 * | walls (1, 2, 3)      | along, above pavement, run length, wall top   | kind, seed, trade, -   |
 * | roof (4)             | unused                                        | kind, seed, -, -       |
 * | street, lane (5, 6)  | across, along, half width, -                  | kind, seed, cross, half |
 * | pavement (7)         | from the road's edge, along, width, -         | kind, seed, cross, half |
 * | footpath (8)         | across, along, half width, -                  | kind, seed, cross, half |
 * | open ground (9)      | unused                                        | kind, 0, 0, 0          |
 * | sign board (10)      | unused (`stream/facade-models.ts`)            | kind, 0, 0, 0          |
 *
 * `trade` is what a modelled shop sells (`TRADE` in `stream/facade-models.ts`); the bake leaves 0.
 * `cross` is the signed distance to the centreline of the nearest street that crosses this one
 * and `half` is that street's half width. It is a distance to a straight line, so it is linear
 * over a triangle and interpolates exactly: a junction needs no geometry of its own.
 *
 * **Anything unrecognised is plain.** A tile from another bake that breaks an assumption here
 * renders exactly as it did before this file existed; it never renders wrongly.
 */

import { Color, SRGBColorSpace } from 'three';

export const SURFACE = Object.freeze({
  plain: 0,
  wallSide: 1,
  wallHome: 2,
  wallShop: 3,
  roof: 4,
  street: 5,
  lane: 6,
  pavement: 7,
  footpath: 8,
  ground: 9,
  sign: 10,
});

/** Triangles as the decoder hands them over. `colour` is any scale; only ratios are read. */
export interface SurfaceSource {
  readonly position: Float32Array;
  readonly index: Uint16Array | Uint32Array;
  /** One colour component, 0..1. */
  readonly colourAt: (vertex: number, component: number) => number;
}

export interface SurfaceAttributes {
  readonly surfaceA: Float32Array;
  readonly surfaceB: Float32Array;
  /**
   * A replacement colour per vertex, linear RGB, or `null` where the baked one stands.
   * Three floats a vertex; negative red means "keep".
   */
  readonly colour: Float32Array;
}

interface StreetSegment {
  readonly ax: number;
  readonly az: number;
  readonly dx: number;
  readonly dz: number;
  readonly length: number;
  readonly half: number;
  /** Whether nothing continues past this end, so a crossing just short of it still counts. */
  startsRun: boolean;
  endsRun: boolean;
}

/** The streets of a tile, for the buildings beside them to ask about. */
export interface StreetPlan {
  /** 0 when no street lies out from here, otherwise the half width of the one that does. */
  facing(x: number, z: number, nx: number, nz: number): number;
  /** Ground height in the tile's frame, or `null` off the terrain grid. */
  groundAt(x: number, z: number): number | null;
}

/** Ways at least this wide are streets with traffic; the 1.8 to 2.2 m ones are footpaths. */
const STREET_MIN_WIDTH_M = 5;
const FOOTPATH_MAX_WIDTH_M = 2.6;
/** Half width past which a street is an arterial, and its ground floors are mostly shops. */
const ARTERIAL_HALF_WIDTH_M = 6;
/** Below this angle two ribbons are the same street carrying on, not a crossing. */
const CROSSING_MIN_SINE = 0.42;
/** How far past its last point a street still reaches the one it runs into. */
const JUNCTION_REACH_M = 2;
/** Room either side of a junction for the crosswalk and the gap in the lane line. */
const JUNCTION_MARGIN_M = 14;
/** Two wall edges within this cosine of straight are one wall that a mapper added a node to. */
const STRAIGHT_COSINE = 0.965;
const CELL_M = 4;
/** Pavement, footpath and verge together put a kerb about this far from a front door. */
const FRONTAGE_REACH_M = 15;
/** The terrain grid is 16 cells across a 250 m tile. */
const TERRAIN_CELL_M = 250 / 16;

/**
 * San Francisco's stucco and painted-lady colours.
 *
 * The bake picks one of eight beiges per building and multiplies a fixed afternoon sun into
 * it. The engine has a real sun, so both the double shading and the beiges are replaced here.
 * Ordered so that neighbours in the list differ: the seed walks it, and two similar houses in a
 * row is the one thing a real street of these never has.
 */
const WALL_COLOURS: readonly number[] = Object.freeze([
  0xe9dcc0, 0x8fb3bd, 0xd9a58c, 0xf1ece0, 0x9cb08f, 0xe3c176, 0xb9a3bd, 0xd8d3c8, 0xc77f68,
  0x7f9db8, 0xeccdb8, 0xb7c7b4, 0xa98f7a, 0xf0dfa8, 0x6f8f8b, 0xdfb3ab, 0xc9d6da, 0xb86f55,
  0xe8e2d2, 0x93a0a8,
]);
const ROOF_COLOURS: readonly number[] = Object.freeze([
  0x77746d, 0x8f8b82, 0x625f5b, 0xa39c8f, 0x6d7378, 0x857a6d,
]);
const PAVEMENT_COLOUR = 0xb4b1a8;
const ASPHALT_COLOUR = 0x57585d;
const GROUND_COLOUR = 0x8b9470;

type Rgb = readonly [number, number, number];

function linear(hex: number): Rgb {
  const colour = new Color().setHex(hex, SRGBColorSpace);
  return [colour.r, colour.g, colour.b];
}

const WALLS_LINEAR = Object.freeze(WALL_COLOURS.map(linear));
const ROOFS_LINEAR = Object.freeze(ROOF_COLOURS.map(linear));
const PAVEMENT_LINEAR = linear(PAVEMENT_COLOUR);
const ASPHALT_LINEAR = linear(ASPHALT_COLOUR);
const GROUND_LINEAR = linear(GROUND_COLOUR);

/** A value in 0..1 from a position, the same on every visit and in every LOD. */
export function surfaceSeed(x: number, z: number): number {
  // Half-metre steps: float32 noise in the bake is micrometres, so this never straddles.
  let hash =
    Math.imul(Math.round(x * 2) | 0, 0x27d4eb2d) ^ Math.imul(Math.round(z * 2) | 0, 0x165667b1);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39);
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

/** Reads and writes one source's attributes by triangle corner. */
class SurfaceWriter {
  readonly surfaceA: Float32Array;
  readonly surfaceB: Float32Array;
  readonly colour: Float32Array;
  readonly triangles: number;

  constructor(readonly source: SurfaceSource) {
    const vertices = source.position.length / 3;
    this.surfaceA = new Float32Array(vertices * 4);
    this.surfaceB = new Float32Array(vertices * 4);
    this.colour = new Float32Array(vertices * 3).fill(-1);
    this.triangles = Math.floor(source.index.length / 3);
  }

  vertex(corner: number): number {
    return this.source.index[corner] ?? 0;
  }

  x(corner: number): number {
    return this.source.position[this.vertex(corner) * 3] ?? 0;
  }

  y(corner: number): number {
    return this.source.position[this.vertex(corner) * 3 + 1] ?? 0;
  }

  z(corner: number): number {
    return this.source.position[this.vertex(corner) * 3 + 2] ?? 0;
  }

  same(left: number, right: number): boolean {
    return (
      Math.abs(this.x(left) - this.x(right)) < 1e-3 &&
      Math.abs(this.y(left) - this.y(right)) < 1e-3 &&
      Math.abs(this.z(left) - this.z(right)) < 1e-3
    );
  }

  /** Whether this triangle and the next are the `(a, b, c), (a, c, d)` of one quad. */
  isQuad(triangle: number): boolean {
    const corner = triangle * 3;
    return (
      triangle + 1 < this.triangles &&
      this.same(corner, corner + 3) &&
      this.same(corner + 2, corner + 4)
    );
  }

  isVertical(triangle: number): boolean {
    const c = triangle * 3;
    const ux = this.x(c + 1) - this.x(c);
    const uz = this.z(c + 1) - this.z(c);
    const vx = this.x(c + 2) - this.x(c);
    const vz = this.z(c + 2) - this.z(c);
    // Twice the footprint of the triangle seen from above. A wall has none.
    return Math.abs(ux * vz - uz * vx) < 1e-2;
  }

  ratio(corner: number, component: number): number {
    const vertex = this.vertex(corner);
    return (
      this.source.colourAt(vertex, component) / Math.max(1e-4, this.source.colourAt(vertex, 1))
    );
  }

  a(corner: number, x: number, y: number, z: number, w: number): void {
    const at = this.vertex(corner) * 4;
    this.surfaceA[at] = x;
    this.surfaceA[at + 1] = y;
    this.surfaceA[at + 2] = z;
    this.surfaceA[at + 3] = w;
  }

  b(corner: number, kind: number, seed: number, z: number, w: number): void {
    const at = this.vertex(corner) * 4;
    this.surfaceB[at] = kind;
    this.surfaceB[at + 1] = seed;
    this.surfaceB[at + 2] = z;
    this.surfaceB[at + 3] = w;
  }

  paint(corner: number, colour: Rgb): void {
    this.colour.set(colour, this.vertex(corner) * 3);
  }

  result(): SurfaceAttributes {
    return { surfaceA: this.surfaceA, surfaceB: this.surfaceB, colour: this.colour };
  }
}

// ---------------------------------------------------------------------------
// Walls
// ---------------------------------------------------------------------------

interface WallEdge {
  /** First corner of each quad on this edge: one, or two where the bake split the wall. */
  readonly quads: number[];
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
  readonly length: number;
}

/** Labels the building whose triangles run from `first` up to `end`. */
function labelBuilding(
  writer: SurfaceWriter,
  first: number,
  end: number,
  streets: StreetPlan | null,
): void {
  const edges: WallEdge[] = [];
  let top = -Infinity;
  let base = Infinity;
  const roof: number[] = [];
  for (let triangle = first; triangle < end; triangle += 1) {
    const corner = triangle * 3;
    if (!writer.isVertical(triangle)) {
      roof.push(corner);
      continue;
    }
    if (!writer.isQuad(triangle)) {
      continue;
    }
    const ax = writer.x(corner);
    const az = writer.z(corner);
    const bx = writer.x(corner + 2);
    const bz = writer.z(corner + 2);
    top = Math.max(top, writer.y(corner));
    base = Math.min(base, writer.y(corner + 1));
    const last = edges[edges.length - 1];
    if (
      last !== undefined &&
      last.ax === ax &&
      last.az === az &&
      last.bx === bx &&
      last.bz === bz
    ) {
      last.quads.push(corner);
    } else {
      edges.push({ quads: [corner], ax, az, bx, bz, length: Math.hypot(bx - ax, bz - az) });
    }
    triangle += 1;
  }
  const start = edges[0];
  if (start === undefined) {
    return;
  }

  const seed = surfaceSeed(start.ax, start.az);
  // A second draw from the same seed, so the wall and roof colours do not move together.
  const wallColour = WALLS_LINEAR[Math.floor(seed * WALLS_LINEAR.length)] ?? GROUND_LINEAR;
  const roofColour =
    ROOFS_LINEAR[Math.floor(((seed * 97) % 1) * ROOFS_LINEAR.length)] ?? GROUND_LINEAR;
  for (const corner of roof) {
    for (let k = 0; k < 3; k += 1) {
      writer.b(corner + k, SURFACE.roof, seed, 0, 0);
      writer.paint(corner + k, roofColour);
    }
  }

  // Nearly straight edges join into one wall, so windows are spaced over the wall a player sees.
  const runs: WallEdge[][] = [];
  for (const edge of edges) {
    const run = runs[runs.length - 1];
    const previous = run?.[run.length - 1];
    const cosine =
      previous === undefined || edge.length < 1e-3 || previous.length < 1e-3
        ? -1
        : ((edge.bx - edge.ax) * (previous.bx - previous.ax) +
            (edge.bz - edge.az) * (previous.bz - previous.az)) /
          (edge.length * previous.length);
    if (run !== undefined && cosine > STRAIGHT_COSINE) {
      run.push(edge);
    } else {
      runs.push([edge]);
    }
  }

  // The street each wall looks onto, and the pavement level the whole building is measured
  // from. One level for all sides, or the storeys would step at every corner.
  let streetGround = -Infinity;
  let anyGround = Infinity;
  const facing: number[] = [];
  for (const run of runs) {
    let widest = 0;
    let half = 0;
    for (const edge of run) {
      const mx = (edge.ax + edge.bx) / 2;
      const mz = (edge.az + edge.bz) / 2;
      const ground = streets?.groundAt(mx, mz) ?? null;
      // Walls run anticlockwise seen from above, so outward is the right of travel here.
      const nx = -(edge.bz - edge.az) / Math.max(1e-3, edge.length);
      const nz = (edge.bx - edge.ax) / Math.max(1e-3, edge.length);
      if (ground !== null) {
        anyGround = Math.min(anyGround, ground);
      }
      if (edge.length >= widest) {
        widest = edge.length;
        half = streets?.facing(mx, mz, nx, nz) ?? 0;
        if (half > 0 && ground !== null) {
          streetGround = Math.max(streetGround, ground);
        }
      }
    }
    facing.push(half);
  }
  const pavement = Math.max(
    base,
    streetGround > -Infinity ? streetGround : anyGround < Infinity ? anyGround : base,
  );
  const height = top - pavement;

  runs.forEach((run, order) => {
    const length = run.reduce((total, edge) => total + edge.length, 0);
    const half = facing[order] ?? 0;
    const shop = half >= ARTERIAL_HALF_WIDTH_M ? (seed * 7.3) % 1 < 0.72 : (seed * 7.3) % 1 < 0.1;
    const kind =
      half === 0 ? SURFACE.wallSide : shop && length > 4 ? SURFACE.wallShop : SURFACE.wallHome;
    let along = 0;
    for (const edge of run) {
      for (const corner of edge.quads) {
        for (let k = 0; k < 6; k += 1) {
          const atA =
            Math.hypot(writer.x(corner + k) - edge.ax, writer.z(corner + k) - edge.az) < 1e-3;
          writer.a(
            corner + k,
            along + (atA ? 0 : edge.length),
            writer.y(corner + k) - pavement,
            length,
            height,
          );
          writer.b(corner + k, kind, seed, 0, 0);
          writer.paint(corner + k, wallColour);
        }
      }
      along += edge.length;
    }
  });
}

/** Attributes for one building on its own, as it arrives in the pickable batch. */
export function buildingSurface(
  source: SurfaceSource,
  streets: StreetPlan | null,
): SurfaceAttributes {
  const writer = new SurfaceWriter(source);
  labelBuilding(writer, 0, writer.triangles, streets);
  return writer.result();
}

// ---------------------------------------------------------------------------
// Ground, streets, and the distant tile where buildings are merged in as well
// ---------------------------------------------------------------------------

interface RibbonQuad {
  /** First corner: inner at the start, then inner at the end, outer at the end. */
  readonly corner: number;
  readonly kind: number;
  readonly along: number;
  readonly length: number;
  readonly width: number;
  /** For a pavement: whether the inner edge is the one against the road. */
  readonly innerAtRoad: boolean;
  readonly seed: number;
}

function crossingOf(
  writer: SurfaceWriter,
  quad: RibbonQuad,
  streets: readonly StreetSegment[],
): StreetSegment | null {
  const c = quad.corner;
  const ax = (writer.x(c) + writer.x(c + 5)) / 2;
  const az = (writer.z(c) + writer.z(c + 5)) / 2;
  const dx = (writer.x(c + 1) + writer.x(c + 2)) / 2 - ax;
  const dz = (writer.z(c + 1) + writer.z(c + 2)) / 2 - az;
  const length = Math.hypot(dx, dz);
  if (length < 1e-3) {
    return null;
  }
  const ux = dx / length;
  const uz = dz / length;
  let best: StreetSegment | null = null;
  let bestDistance = Infinity;
  for (const street of streets) {
    const sine = ux * street.dz - uz * street.dx;
    if (Math.abs(sine) < CROSSING_MIN_SINE) {
      continue;
    }
    const ox = street.ax - ax;
    const oz = street.az - az;
    const mine = (ox * street.dz - oz * street.dx) / sine;
    const beyond = mine < 0 ? -mine : Math.max(0, mine - length);
    if (beyond > street.half / Math.abs(sine) + JUNCTION_MARGIN_M || beyond >= bestDistance) {
      continue;
    }
    const theirs = (ox * uz - oz * ux) / sine;
    if (
      theirs < (street.startsRun ? -JUNCTION_REACH_M : -0.2) ||
      theirs > street.length + (street.endsRun ? JUNCTION_REACH_M : 0.2)
    ) {
      continue;
    }
    best = street;
    bestDistance = beyond;
  }
  return best;
}

function streetPlan(
  writer: SurfaceWriter,
  streets: readonly StreetSegment[],
  terrain: readonly number[],
): StreetPlan {
  const cells = new Map<number, number>();
  const key = (x: number, z: number): number =>
    (Math.floor(x / CELL_M) + 4096) * 16384 + Math.floor(z / CELL_M) + 4096;
  for (const street of streets) {
    for (let s = 0; s <= street.length; s += CELL_M / 2) {
      for (let o = -street.half; o <= street.half; o += CELL_M / 2) {
        const cell = key(
          street.ax + street.dx * s + street.dz * o,
          street.az + street.dz * s - street.dx * o,
        );
        cells.set(cell, Math.max(cells.get(cell) ?? 0, street.half));
      }
    }
  }

  const heights = new Map<number, number>();
  const node = (ix: number, iz: number): number => (ix + 64) * 1024 + iz + 64;
  for (const corner of terrain) {
    for (let k = 0; k < 3; k += 1) {
      heights.set(
        node(
          Math.round(writer.x(corner + k) / TERRAIN_CELL_M),
          Math.round(writer.z(corner + k) / TERRAIN_CELL_M),
        ),
        writer.y(corner + k),
      );
    }
  }

  return {
    facing(x, z, nx, nz): number {
      for (let reach = 2; reach <= FRONTAGE_REACH_M; reach += 2) {
        const half = cells.get(key(x + nx * reach, z + nz * reach));
        if (half !== undefined) {
          return half;
        }
      }
      return 0;
    },
    groundAt(x, z): number | null {
      const gx = x / TERRAIN_CELL_M;
      const gz = z / TERRAIN_CELL_M;
      const ix = Math.floor(gx);
      const iz = Math.floor(gz);
      const h00 = heights.get(node(ix, iz));
      const h10 = heights.get(node(ix + 1, iz));
      const h01 = heights.get(node(ix, iz + 1));
      const h11 = heights.get(node(ix + 1, iz + 1));
      if (h00 === undefined || h10 === undefined || h01 === undefined || h11 === undefined) {
        return null;
      }
      const fx = gx - ix;
      const fz = gz - iz;
      return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
    },
  };
}

/** Attributes for a tile's merged buffer, and the plan its separate buildings then ask. */
export function groundSurface(source: SurfaceSource): {
  readonly attributes: SurfaceAttributes;
  readonly streets: StreetPlan;
} {
  const writer = new SurfaceWriter(source);
  const quads: RibbonQuad[] = [];
  const streets: StreetSegment[] = [];
  const terrain: number[] = [];
  const buildings: (readonly [number, number])[] = [];

  let roofFrom = -1;
  let along = 0;
  let previous = -1;
  let kerbStrips = 0;
  let lastStreet: StreetSegment | null = null;

  for (let triangle = 0; triangle < writer.triangles; triangle += 1) {
    const corner = triangle * 3;
    if (writer.isVertical(triangle)) {
      // Walls in a merged buffer are the distant LOD: a building is a roof, then its walls.
      const from = roofFrom >= 0 ? roofFrom : triangle;
      let end = triangle;
      while (end < writer.triangles && writer.isVertical(end)) {
        end += 1;
      }
      buildings.push([from, end]);
      roofFrom = -1;
      triangle = end - 1;
      continue;
    }
    const red = writer.ratio(corner, 0);
    const blue = writer.ratio(corner, 2);
    if (red > 0.93 && red < 0.99 && blue > 0.82 && blue < 0.9) {
      roofFrom = -1;
      terrain.push(corner);
      for (let k = 0; k < 3; k += 1) {
        writer.b(corner + k, SURFACE.ground, 0, 0, 0);
        writer.paint(corner + k, GROUND_LINEAR);
      }
      continue;
    }
    const roadway = blue > 1.03 && blue < 1.1 && red > 0.97 && red < 1.03;
    if (!roadway && !(blue > 0.92 && blue < 0.963 && red > 1 && red < 1.04)) {
      if (roofFrom < 0) {
        roofFrom = triangle;
      }
      continue;
    }
    roofFrom = -1;
    if (!writer.isQuad(triangle)) {
      continue;
    }

    // Corners p0 p3 p2, p0 p2 p1: inner start, inner end, outer end, outer start.
    const continues =
      previous >= 0 && writer.same(previous + 1, corner) && writer.same(previous + 2, corner + 5);
    const sx = (writer.x(corner) + writer.x(corner + 5)) / 2;
    const sz = (writer.z(corner) + writer.z(corner + 5)) / 2;
    const ex = (writer.x(corner + 1) + writer.x(corner + 2)) / 2;
    const ez = (writer.z(corner + 1) + writer.z(corner + 2)) / 2;
    const length = Math.hypot(ex - sx, ez - sz);
    // Square to the way rather than corner to corner: a mitred end is longer than the road is wide.
    const width =
      length < 1e-3
        ? 0
        : Math.abs(
            (writer.x(corner + 5) - writer.x(corner)) * (ez - sz) -
              (writer.z(corner + 5) - writer.z(corner)) * (ex - sx),
          ) / length;
    if (!continues) {
      along = 0;
      kerbStrips = roadway ? 0 : kerbStrips + 1;
      if (lastStreet !== null) {
        lastStreet.endsRun = true;
      }
      lastStreet = null;
    }
    const kind = !roadway
      ? SURFACE.pavement
      : width <= FOOTPATH_MAX_WIDTH_M
        ? SURFACE.footpath
        : width < STREET_MIN_WIDTH_M
          ? SURFACE.lane
          : SURFACE.street;
    quads.push({
      corner,
      kind,
      along,
      length,
      width,
      innerAtRoad: kerbStrips === 1,
      seed: surfaceSeed(sx, sz),
    });
    if (kind === SURFACE.street && length > 1e-3) {
      const segment: StreetSegment = {
        ax: sx,
        az: sz,
        dx: (ex - sx) / length,
        dz: (ez - sz) / length,
        length,
        half: width / 2,
        startsRun: !continues,
        endsRun: false,
      };
      streets.push(segment);
      lastStreet = segment;
    }
    along += length;
    previous = corner;
    triangle += 1;
  }
  if (lastStreet !== null) {
    lastStreet.endsRun = true;
  }

  for (const quad of quads) {
    const crossing = crossingOf(writer, quad, streets);
    const colour =
      quad.kind === SURFACE.street || quad.kind === SURFACE.lane ? ASPHALT_LINEAR : PAVEMENT_LINEAR;
    for (let k = 0; k < 6; k += 1) {
      const corner = quad.corner + k;
      // Of p0 p3 p2, p0 p2 p1, the outer edge is p2 and p1 and the far end is p3 and p2.
      const outer = k === 2 || k === 4 || k === 5;
      const far = k === 1 || k === 2 || k === 4;
      const across =
        quad.kind === SURFACE.pavement
          ? outer === quad.innerAtRoad
            ? quad.width
            : 0
          : (outer ? 0.5 : -0.5) * quad.width;
      writer.a(
        corner,
        across,
        quad.along + (far ? quad.length : 0),
        quad.kind === SURFACE.pavement ? quad.width : quad.width / 2,
        0,
      );
      const cross =
        crossing === null
          ? 0
          : (writer.x(corner) - crossing.ax) * crossing.dz -
            (writer.z(corner) - crossing.az) * crossing.dx;
      writer.b(corner, quad.kind, quad.seed, cross, crossing?.half ?? 0);
      writer.paint(corner, colour);
    }
  }

  const plan = streetPlan(writer, streets, terrain);
  for (const [from, end] of buildings) {
    labelBuilding(writer, from, end, plan);
  }
  return { attributes: writer.result(), streets: plan };
}
