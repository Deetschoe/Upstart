/**
 * Cuts the painted San Francisco model into squares that can be drawn, or not, on their own.
 *
 * The model is split by map layer, so every mesh in it spans the city and none of them is ever
 * off screen: 1.28 million triangles a frame, whichever way the player looks. Cut by place, what
 * is behind the camera costs nothing, and what is far away can be drawn from a simpler copy.
 *
 * Offline only. `scripts/optimise-sf.mjs` runs it and writes what comes out; `sf-preview.ts`
 * loads that. Nothing the player downloads imports this file.
 */
import { BufferAttribute, BufferGeometry, Mesh, Vector3, type Object3D } from 'three';

import { simplifyHouses } from './sf-houses.js';
import { SF_LANDMARK_PREFIX } from './sf-landmarks.js';
import { landOf, seatWalls, type SquareLand } from './sf-seat.js';
import { paintLayer } from './sf-surface.js';

/** The side of a square. Two or three blocks, so a street view holds a few dozen of them. */
export const SF_CHUNK_M = 500;
/**
 * What positions are rounded to. One grid for the whole city, so that two squares that meet
 * along an edge agree about where it is and no sky shows between them, and a power of two, so
 * that they still agree after the graphics card has done the sum in single precision. Three
 * centimetres is under half the least the streets stand clear of the ground, and lets 16 bits
 * reach a kilometre, where one long sliver of the shore needs 530 m.
 */
export const SF_GRID_M = 1 / 32;

/**
 * What each copy for the distance leaves out, nearest first.
 *
 * `errorM` is how far a house's outline may move: bay windows and light wells go, and most of
 * what is left is boxes. San Francisco's houses also stand shoulder to shoulder, and from down
 * the street nobody sees into the gap between two of them, so a wall is dropped when another
 * faces it across less than `gapM` and reaches to within `shortM` of its top. The streets lose
 * the stations that lay on a line with the rest, and are lifted by what that may bury. The land
 * loses points in the same way, except along the edge of a square, where the next one may be at
 * another level and would show the sky through the seam. `stepM` is
 * what a corner is rounded to, and `facadeCm` what the measurements along its walls are: windows
 * have blurred into the paint long before the copy is used.
 */
export const SF_LODS: readonly SfLod[] = Object.freeze([
  {
    errorM: 2,
    leastAreaM2: 25,
    gapM: 3,
    shortM: 1.2,
    roadErrorM: 0.4,
    landErrorM: 0.4,
    liftM: 0.8,
    stepM: 0.25,
    facadeCm: 50,
  },
  // Every house of the city on the horizon is in view from a hill, and is a few pixels there.
  {
    errorM: 5,
    leastAreaM2: 90,
    gapM: 9,
    shortM: 3,
    roadErrorM: 1.2,
    landErrorM: 1.2,
    liftM: 2.4,
    stepM: 0.5,
    facadeCm: 100,
  },
]);

export interface SfLod extends SfGap {
  readonly errorM: number;
  /** A shed with less roof than this is left out altogether. */
  readonly leastAreaM2: number;
  readonly roadErrorM: number;
  readonly landErrorM: number;
  readonly liftM: number;
  readonly stepM: number;
  readonly facadeCm: number;
}
/** Two walls this close are touching, and neither can be seen by anybody. */
const TOUCHING = Object.freeze({ gapM: 0.05, shortM: 0.02 });

/** What even the copy for close by leaves out. */
export interface SfClose {
  /** How near two walls that face each other are when neither is worth drawing. */
  readonly touching: SfGap;
  /** What the corners of houses are rounded to: whole steps of {@link SF_GRID_M}. */
  readonly houseStepM: number;
}
const CLOSE: SfClose = Object.freeze({ touching: TOUCHING, houseStepM: SF_GRID_M });

/** Two points closer than this are the same point. */
const SAME_M = 0.02;
/** The side of the squares walls are looked up by. Longer than most walls and any gap. */
const LOOKUP_M = 12;
/** Where along a wall it is asked whether something stands in front. */
const SAMPLES: readonly number[] = Object.freeze([0.04, 0.27, 0.5, 0.73, 0.96]);

type Numbers = Int8Array | Uint8Array | Int16Array | Uint16Array | Uint32Array | Float32Array;

export interface SfAttribute {
  readonly size: number;
  readonly normalized: boolean;
  readonly array: Numbers;
}

/** One mesh ready to be written: `position` counts {@link SF_GRID_M} steps from the centre. */
export interface SfPart {
  readonly indices: Uint32Array;
  readonly attributes: ReadonlyMap<string, SfAttribute>;
}

export interface SfChunk {
  readonly name: string;
  /** Engine metres, on the grid. */
  readonly centre: readonly [number, number, number];
  /** The true one, then a simpler one for each of the levels asked for. */
  readonly levels: readonly SfPart[];
}

/** `meshoptimizer`'s, narrowed to what is asked of it, so that this file does not import it. */
export type Simplify = (
  indices: Uint32Array,
  positions: Float32Array,
  errorM: number,
  /** Leaves the points on the edge of the mesh where they are. */
  keepEdge: boolean,
) => Uint32Array;

/** One layer of the model in engine metres, with whatever attributes the painting gave it. */
interface Layer {
  readonly name: string;
  readonly building: boolean;
  readonly positions: Float64Array;
  /** Up is the model's `z`, as `paintLayer` expects, but already in metres. */
  readonly local: Float32Array;
  readonly attributes: ReadonlyMap<string, SfAttribute>;
  readonly indices: Uint32Array;
  /** Where the engine puts the model's own zero. */
  readonly origin: Vector3;
  /** The land and every landmark come twice: as they are, and as they look from far away. */
  readonly only: 'near' | 'far' | null;
  /** Where these houses belong, for a bake that has shared them out itself. See `scripts/outer/`. */
  readonly square: string | null;
}

function squareOf(x: number, z: number): string {
  return `${String(Math.floor(x / SF_CHUNK_M))}_${String(Math.floor(z / SF_CHUNK_M))}`;
}

function layersOf(root: Object3D): Layer[] {
  const layers: Layer[] = [];
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    const far: unknown = node.userData['far'];
    const hasFar = far instanceof BufferGeometry;
    layers.push(layerOf(node, node.geometry as BufferGeometry, hasFar ? 'near' : null));
    if (hasFar) {
      layers.push(layerOf(node, far, 'far'));
    }
  });
  return layers;
}

function layerOf(node: Mesh, geometry: BufferGeometry, only: Layer['only']): Layer {
  const at = new Vector3();
  const position = geometry.getAttribute('position');
  const scale = new Vector3().setFromMatrixScale(node.matrixWorld);
  const positions = new Float64Array(position.count * 3);
  const local = new Float32Array(position.count * 3);
  for (let vertex = 0; vertex < position.count; vertex++) {
    at.fromBufferAttribute(position, vertex);
    local.set([at.x * scale.x, at.y * scale.x, at.z], vertex * 3);
    at.applyMatrix4(node.matrixWorld).toArray(positions, vertex * 3);
  }
  const attributes = new Map<string, SfAttribute>();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (name === 'position' || !(attribute instanceof BufferAttribute)) {
      continue;
    }
    attributes.set(
      name,
      name === 'normal'
        ? packNormals(attribute, node)
        : {
            size: attribute.itemSize,
            normalized: attribute.normalized,
            array: attribute.array as Numbers,
          },
    );
  }
  const index = geometry.getIndex();
  return {
    origin: new Vector3().setFromMatrixPosition(node.matrixWorld),
    name: node.name,
    building: /building/i.test(node.name),
    positions,
    local,
    attributes,
    indices:
      index === null
        ? Uint32Array.from({ length: position.count }, (_, corner) => corner)
        : Uint32Array.from(index.array),
    only,
    square: typeof node.userData['square'] === 'string' ? node.userData['square'] : null,
  };
}

/** Turned the way the node turns them, in eighths of a degree or so, which flat colour hides. */
function packNormals(attribute: BufferAttribute, node: Object3D): SfAttribute {
  const array = new Int8Array(attribute.count * 3);
  const normal = new Vector3();
  for (let vertex = 0; vertex < attribute.count; vertex++) {
    normal.fromBufferAttribute(attribute, vertex).transformDirection(node.matrixWorld);
    array.set(
      [Math.round(normal.x * 127), Math.round(normal.y * 127), Math.round(normal.z * 127)],
      vertex * 3,
    );
  }
  return { size: 3, normalized: true, array };
}

/** A number for every distinct point, so that vertices split for their shading meet again. */
function weld(positions: ArrayLike<number>, stepM: number): Uint32Array {
  const seen = new Map<string, number>();
  const ids = new Uint32Array(positions.length / 3);
  for (let vertex = 0; vertex < ids.length; vertex++) {
    const key = `${String(Math.round((positions[vertex * 3] ?? 0) / stepM))},${String(
      Math.round((positions[vertex * 3 + 1] ?? 0) / stepM),
    )},${String(Math.round((positions[vertex * 3 + 2] ?? 0) / stepM))}`;
    let id = seen.get(key);
    if (id === undefined) {
      id = vertex;
      seen.set(key, id);
    }
    ids[vertex] = id;
  }
  return ids;
}

/** Which island of joined-up triangles each vertex is on. Houses in a row are one island. */
function islandsOf(indices: Uint32Array, welded: Uint32Array): (vertex: number) => number {
  const parent = Uint32Array.from(welded, (_, vertex) => vertex);
  const find = (vertex: number): number => {
    let root = vertex;
    while (parent[root] !== root) {
      parent[root] = parent[parent[root]!]!;
      root = parent[root]!;
    }
    return root;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = find(welded[indices[i]!]!);
    parent[find(welded[indices[i + 1]!]!)] = a;
    parent[find(welded[indices[i + 2]!]!)] = find(a);
  }
  return (vertex) => find(welded[vertex]!);
}

interface Wall {
  /** Where it stands and how it runs, in model axes, where up is `z`. */
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  /** Which way it looks. */
  readonly nx: number;
  readonly ny: number;
  readonly top: number;
}

export interface SfGap {
  readonly gapM: number;
  readonly shortM: number;
}

/** Tells which of a layer's upright triangles look straight at another wall. */
export function wallsFacing(
  indices: Uint32Array,
  local: Float32Array,
): (triangle: number, gap: SfGap) => boolean {
  const walls: (Wall | null)[] = [];
  const nearby = new Map<string, Wall[]>();
  const at = (vertex: number, axis: number): number => local[vertex * 3 + axis] ?? 0;
  const squareOf = (x: number, y: number): string =>
    `${String(Math.floor(x / LOOKUP_M))},${String(Math.floor(y / LOOKUP_M))}`;

  for (let i = 0; i < indices.length; i += 3) {
    const corners = [indices[i]!, indices[i + 1]!, indices[i + 2]!] as const;
    const [a, b, c] = corners;
    const u = [0, 1, 2].map((axis) => at(b, axis) - at(a, axis)) as [number, number, number];
    const v = [0, 1, 2].map((axis) => at(c, axis) - at(a, axis)) as [number, number, number];
    const nx = u[1] * v[2] - u[2] * v[1];
    const ny = u[2] * v[0] - u[0] * v[2];
    const nz = u[0] * v[1] - u[1] * v[0];
    const size = Math.hypot(nx, ny);
    // Only a true upright is compared; a roof, or a sliver of nothing, is left alone.
    if (size === 0 || Math.abs(nz) > 0.01 * size) {
      walls.push(null);
      continue;
    }
    const [ax, ay] = [-ny / size, nx / size];
    let from = Infinity;
    let to = -Infinity;
    let top = -Infinity;
    for (const vertex of corners) {
      const along = at(vertex, 0) * ax + at(vertex, 1) * ay;
      from = Math.min(from, along);
      to = Math.max(to, along);
      top = Math.max(top, at(vertex, 2));
    }
    const start = at(a, 0) * ax + at(a, 1) * ay;
    const wall: Wall = {
      x: at(a, 0) + ax * (from - start),
      y: at(a, 1) + ay * (from - start),
      dx: ax * (to - from),
      dy: ay * (to - from),
      nx: nx / size,
      ny: ny / size,
      top,
    };
    walls.push(wall);
    // Entered wherever it passes, so that looking around one point finds it.
    const steps = Math.ceil((to - from) / (LOOKUP_M / 2));
    const entered = new Set<string>();
    for (let step = 0; step <= steps; step++) {
      const key = squareOf(wall.x + (wall.dx * step) / steps, wall.y + (wall.dy * step) / steps);
      if (!entered.has(key)) {
        entered.add(key);
        const list = nearby.get(key);
        if (list === undefined) {
          nearby.set(key, [wall]);
        } else {
          list.push(wall);
        }
      }
    }
  }

  const covers = (wall: Wall, other: Wall, x: number, y: number, gap: SfGap): boolean => {
    if (other.top < wall.top - gap.shortM || other.nx * wall.nx + other.ny * wall.ny > -0.95) {
      return false;
    }
    const [ox, oy] = [x - other.x, y - other.y];
    const ahead = -(ox * wall.nx + oy * wall.ny);
    if (ahead < -TOUCHING.gapM || ahead > gap.gapM) {
      return false;
    }
    const length = Math.hypot(other.dx, other.dy);
    const along = (ox * other.dx + oy * other.dy) / length;
    return along >= -SAME_M && along <= length + SAME_M;
  };

  return (triangle, gap) => {
    const wall = walls[triangle];
    if (wall === null || wall === undefined) {
      return false;
    }
    return SAMPLES.every((share) => {
      const x = wall.x + wall.dx * share;
      const y = wall.y + wall.dy * share;
      // Its own square and the ones a gap away: a wall just over the line is still in front.
      for (const reach of [0, gap.gapM]) {
        const key = squareOf(x + wall.nx * reach, y + wall.ny * reach);
        if ((nearby.get(key) ?? []).some((other) => covers(wall, other, x, y, gap))) {
          return true;
        }
      }
      return false;
    });
  };
}

/**
 * The land with no triangle across the edge of a square. The copy for far off is cut into other
 * triangles than the true one, so one that lay across would belong here near by and next door from
 * afar, and wherever two squares were at different distances there would be a hole of its shape.
 */
function cutAtSquares(layer: Layer): Layer {
  const positions = [...layer.positions];
  const local = [...layer.local];
  const columns = [...layer.attributes].map(([name, attribute]) => ({
    name,
    ...attribute,
    values: [...attribute.array],
  }));
  /** A new point where the edge from one to another meets the line, the same from either end. */
  const between = (one: number, other: number, axis: 0 | 2, line: number): number => {
    const isSwapped = positions[one * 3 + axis]! > positions[other * 3 + axis]!;
    const [from, to] = isSwapped ? [other, one] : [one, other];
    const start = positions[from * 3 + axis]!;
    const share = (line - start) / (positions[to * 3 + axis]! - start);
    for (const [values, size] of [
      [positions, 3],
      [local, 3],
    ] as const) {
      for (let part = 0; part < size; part++) {
        const at = values[from * size + part]!;
        values.push(at + (values[to * size + part]! - at) * share);
      }
    }
    const vertex = positions.length / 3 - 1;
    positions[vertex * 3 + axis] = line;
    for (const { name, size, values } of columns) {
      for (let part = 0; part < size; part++) {
        const at = values[from * size + part]!;
        // What a surface is made of has no half way.
        const step = (values[to * size + part]! - at) * share;
        values.push(name === 'surface' ? values[one * size + part]! : at + step);
      }
    }
    return vertex;
  };
  /** Both sides of a triangle that lies across a line, as a fan each, or the triangle as it is. */
  const parted = (corners: readonly number[], axis: 0 | 2): number[][] => {
    const at = corners.map((vertex) => positions[vertex * 3 + axis]!);
    const line = (Math.floor(Math.min(...at) / SF_CHUNK_M) + 1) * SF_CHUNK_M;
    if (Math.max(...at) <= line) {
      return [[...corners]];
    }
    const sides: [number[], number[]] = [[], []];
    corners.forEach((vertex, corner) => {
      const next = (corner + 1) % 3;
      const [here, there] = [at[corner]! - line, at[next]! - line];
      if (here <= 0) sides[0].push(vertex);
      if (here >= 0) sides[1].push(vertex);
      if (here * there < 0) {
        const cut = between(vertex, corners[next]!, axis, line);
        sides[0].push(cut);
        sides[1].push(cut);
      }
    });
    // One side may still reach over the next line.
    return sides.flatMap((ring) =>
      ring.slice(2).flatMap((vertex, step) => parted([ring[0]!, ring[step + 1]!, vertex], axis)),
    );
  };
  const indices: number[] = [];
  for (let i = 0; i < layer.indices.length; i += 3) {
    for (const piece of parted([...layer.indices.subarray(i, i + 3)], 0)) {
      indices.push(...parted(piece, 2).flat());
    }
  }
  return {
    ...layer,
    positions: Float64Array.from(positions),
    local: Float32Array.from(local),
    indices: Uint32Array.from(indices),
    attributes: new Map(
      columns.map(({ name, size, normalized, array, values }) => [
        name,
        { size, normalized, array: likeOf(array, values) },
      ]),
    ),
  };
}

/** A layer's triangles, sorted into squares. A block of houses goes whole to one of them. */
function sortIntoSquares(
  layer: Layer,
  into: Map<string, Map<Layer, number[]>>,
  nameAt: typeof squareOf,
): void {
  const { positions, indices, square: given } = layer;

  let place: (triangle: number) => string;
  if (given !== null) {
    place = () => given;
  } else if (layer.building) {
    const island = islandsOf(indices, weld(layer.local, SAME_M));
    const sums = new Map<number, [number, number, number]>();
    for (const vertex of indices) {
      const id = island(vertex);
      const sum = sums.get(id) ?? [0, 0, 0];
      sum[0] += positions[vertex * 3]!;
      sum[1] += positions[vertex * 3 + 2]!;
      sum[2] += 1;
      sums.set(id, sum);
    }
    place = (triangle) => {
      const [x, z, count] = sums.get(island(indices[triangle]!)) ?? [0, 0, 1];
      return nameAt(x / count, z / count);
    };
  } else if (layer.name.startsWith(SF_LANDMARK_PREFIX)) {
    // Whole, or half a tower would turn into its copy before the other half.
    const home = nameAt(layer.origin.x, layer.origin.z);
    place = () => home;
  } else {
    place = (triangle) => {
      let x = 0;
      let z = 0;
      for (let corner = 0; corner < 3; corner++) {
        x += positions[indices[triangle + corner]! * 3]! / 3;
        z += positions[indices[triangle + corner]! * 3 + 2]! / 3;
      }
      return nameAt(x, z);
    };
  }

  for (let triangle = 0; triangle < indices.length; triangle += 3) {
    const key = place(triangle);
    const square = into.get(key) ?? new Map<Layer, number[]>();
    into.set(key, square);
    const list = square.get(layer) ?? [];
    square.set(layer, list);
    list.push(indices[triangle]!, indices[triangle + 1]!, indices[triangle + 2]!);
  }
}

/** Collects several layers into one mesh, sharing the vertices that are identical. */
class PartBuilder {
  private readonly indices: number[] = [];
  private readonly seen = new Map<string, number>();
  private readonly placed: number[] = [];
  private readonly columns = new Map<
    string,
    { size: number; normalized: boolean; like: Numbers; values: number[] }
  >();
  private count = 0;

  constructor(
    private readonly centre: readonly [number, number, number],
    layers: Iterable<Layer>,
    private readonly stepM: number = SF_GRID_M,
  ) {
    for (const layer of layers) {
      for (const [name, { size, normalized, array }] of layer.attributes) {
        this.columns.set(name, { size, normalized, like: array, values: [] });
      }
    }
  }

  add(layer: Layer, triangles: ArrayLike<number>, liftM = 0, stepM = this.stepM): void {
    const known = new Map<number, number>();
    for (let i = 0; i < triangles.length; i += 3) {
      const ids = [0, 1, 2].map((corner) => {
        const vertex = triangles[i + corner]!;
        const id = known.get(vertex) ?? this.place(layer, vertex, liftM, stepM);
        known.set(vertex, id);
        return id;
      }) as [number, number, number];
      const [p, q, r] = ids.map((id) => this.placed.slice(id * 3, id * 3 + 3).join());
      // Rounding can close a sliver up completely, and what is left of it draws nothing.
      if (p !== q && q !== r && p !== r) {
        this.indices.push(...ids);
      }
    }
  }

  private place(layer: Layer, vertex: number, liftM: number, stepM: number): number {
    const steps = Math.round(stepM / SF_GRID_M);
    const row = [0, 1, 2].map((axis) => {
      const at = layer.positions[vertex * 3 + axis]! + (axis === 1 ? liftM : 0);
      return Math.round((at - this.centre[axis]!) / stepM) * steps;
    });
    if (row.some((value) => Math.abs(value) > 32_767)) {
      throw new Error('A square of the city is too big for its grid.');
    }
    for (const [name, { size }] of this.columns) {
      // A layer that was never given an attribute reads as zeros, as it would have on its own.
      const from = layer.attributes.get(name)?.array;
      for (let part = 0; part < size; part++) {
        row.push(from?.[vertex * size + part] ?? 0);
      }
    }
    const key = row.join();
    const before = this.seen.get(key);
    if (before !== undefined) {
      return before;
    }
    this.seen.set(key, this.count);
    this.placed.push(row[0]!, row[1]!, row[2]!);
    let slot = 3;
    for (const { size, values } of this.columns.values()) {
      for (let part = 0; part < size; part++) {
        values.push(row[slot++]!);
      }
    }
    return this.count++;
  }

  build(): SfPart {
    const attributes = new Map<string, SfAttribute>([
      ['position', { size: 3, normalized: false, array: Int16Array.from(this.placed) }],
    ]);
    for (const [name, { size, normalized, like, values }] of this.columns) {
      attributes.set(name, { size, normalized, array: likeOf(like, values) });
    }
    return { indices: Uint32Array.from(this.indices), attributes };
  }
}

function likeOf(sample: Numbers, values: readonly number[]): Numbers {
  const array = new (sample.constructor as new (length: number) => Numbers)(values.length);
  array.set(values);
  return array;
}

/** The houses again with fewer corners, painted by the same hand. See `simplifyHouses`. */
function simplerHouses(layer: Layer, indices: readonly number[], lod: SfLod): Layer {
  const prisms = simplifyHouses(indices, layer.local, lod.errorM, lod.leastAreaM2);
  const geometry = new BufferGeometry();
  const local = Float32Array.from(prisms.positions);
  geometry.setAttribute('position', new BufferAttribute(local, 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(prisms.normals), 3));
  geometry.setIndex(new BufferAttribute(Uint32Array.from(prisms.indices), 1));
  paintLayer(layer.name, geometry);

  // Back to engine axes: the model's north is `y` and the engine's is `-z`.
  const positions = new Float64Array(local.length);
  const normals = new Int8Array(local.length);
  for (let i = 0; i < local.length; i += 3) {
    positions[i] = local[i]! + layer.origin.x;
    positions[i + 1] = local[i + 2]! + layer.origin.y;
    positions[i + 2] = layer.origin.z - local[i + 1]!;
    normals[i] = Math.round(prisms.normals[i]! * 127);
    normals[i + 1] = Math.round(prisms.normals[i + 2]! * 127);
    normals[i + 2] = Math.round(-prisms.normals[i + 1]! * 127);
  }
  const attributes = new Map<string, SfAttribute>([
    ['normal', { size: 3, normalized: true, array: normals }],
  ]);
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (name !== 'position' && name !== 'normal' && attribute instanceof BufferAttribute) {
      attributes.set(name, {
        size: attribute.itemSize,
        normalized: attribute.normalized,
        array:
          name === 'facade'
            ? (attribute.array as Numbers).map(
                (value) => Math.round(value / lod.facadeCm) * lod.facadeCm,
              )
            : (attribute.array as Numbers),
      });
    }
  }
  return { ...layer, positions, local, attributes, indices: Uint32Array.from(prisms.indices) };
}

/** The points that lay on a line or a plane with the rest, left out. */
function fewerPoints(
  layer: Layer,
  indices: readonly number[],
  errorM: number,
  simplify: Simplify,
  keepEdge: boolean,
): Uint32Array {
  const slots = new Map<string, number>();
  const used: number[] = [];
  // A point that every triangle has for itself, for its shading, belongs to no edge that could be
  // folded up. What must stay apart is the grass and the pavement on either side of a kerb.
  const painted = ['surface', 'color'].flatMap((name) => layer.attributes.get(name) ?? []);
  const compact = Uint32Array.from(indices, (vertex) => {
    const key = [
      ...layer.positions.subarray(vertex * 3, vertex * 3 + 3),
      ...painted.flatMap(({ array, size }) => [
        ...array.subarray(vertex * size, (vertex + 1) * size),
      ]),
    ].join();
    let slot = slots.get(key);
    if (slot === undefined) {
      slot = used.length;
      slots.set(key, slot);
      used.push(vertex);
    }
    return slot;
  });
  const points = new Float32Array(used.length * 3);
  used.forEach((vertex, slot) => {
    points.set(layer.local.subarray(vertex * 3, vertex * 3 + 3), slot * 3);
  });
  return simplify(compact, points, errorM, keepEdge).map((slot) => used[slot]!);
}

function withoutFacing(layer: Layer, gap: SfGap): Uint32Array {
  const facing = wallsFacing(layer.indices, layer.local);
  return layer.indices.filter((_, corner) => !facing(Math.floor(corner / 3), gap));
}

/** The ground of the whole city, for the houses whose pavement lies in the square beside theirs. */
function landOfAll(layers: readonly Layer[]): SquareLand {
  const lands = layers.flatMap(({ building, only, indices, positions, attributes }) => {
    const surface = attributes.get('surface')?.array;
    return building || only === 'far' || surface === undefined
      ? []
      : [landOf({ indices, positions, stepM: 1, surface })];
  });
  return {
    heightAt: (x, z) =>
      lands.reduce((highest, land) => {
        const y = land.heightAt(x, z);
        return highest >= y || y !== y ? highest : y;
      }, NaN),
  };
}

/** With the ground floors of its houses on the pavement, that of the next square at the seams. */
function seated(
  part: SfPart,
  stepCm: number,
  [offX, offY, offZ]: SfChunk['centre'],
  city: SquareLand,
): SfPart {
  const [positions, surface, facade] = ['position', 'surface', 'facade'].map(
    (name) => part.attributes.get(name)?.array,
  );
  if (positions !== undefined && surface !== undefined && facade instanceof Uint16Array) {
    const mesh = { indices: part.indices, positions, stepM: SF_GRID_M, surface };
    const own = landOf(mesh);
    const land: SquareLand = {
      heightAt(x, z) {
        const y = own.heightAt(x, z);
        return y === y ? y : city.heightAt(x + offX, z + offZ) - offY;
      },
    };
    seatWalls(mesh, facade, land, stepCm);
  }
  return part;
}

/** The whole city, in squares, each at every level of detail. */
export function cutSfChunks(
  root: Object3D,
  simplify: Simplify,
  nameAt: (x: number, z: number) => string = squareOf,
  lods: readonly SfLod[] = SF_LODS,
  close: SfClose = CLOSE,
): SfChunk[] {
  const squares = new Map<string, Map<Layer, number[]>>();
  // The export cuts its biggest layer wherever a buffer filled up, which can be mid-house.
  const layers = joinBuildings(layersOf(root)).map((whole) =>
    whole.only !== null && !whole.name.startsWith(SF_LANDMARK_PREFIX) ? cutAtSquares(whole) : whole,
  );
  const city = landOfAll(layers);
  for (const layer of layers) {
    sortIntoSquares(
      layer.building ? { ...layer, indices: withoutFacing(layer, close.touching) } : layer,
      squares,
      nameAt,
    );
  }

  const chunks: SfChunk[] = [];
  for (const [name, square] of [...squares].sort(([a], [b]) => a.localeCompare(b))) {
    const [col = 0, row = 0] = name.split('_').map(Number);
    let low = Infinity;
    let high = -Infinity;
    for (const [layer, indices] of square) {
      for (const vertex of indices) {
        low = Math.min(low, layer.positions[vertex * 3 + 1]!);
        high = Math.max(high, layer.positions[vertex * 3 + 1]!);
      }
    }
    const centre = [
      (col + 0.5) * SF_CHUNK_M,
      Math.round((low + high) / 2),
      (row + 0.5) * SF_CHUNK_M,
    ] as const;

    const exact = new PartBuilder(centre, square.keys());
    for (const [layer, indices] of square) {
      if (layer.only !== 'far') {
        exact.add(layer, indices, 0, layer.building ? close.houseStepM : SF_GRID_M);
      }
    }
    const levels = [seated(exact.build(), 1, centre, city)];
    for (const lod of lods) {
      const part = new PartBuilder(centre, square.keys(), lod.stepM);
      for (const [layer, indices] of square) {
        if (layer.building) {
          const copy = simplerHouses(layer, indices, lod);
          part.add(copy, withoutFacing(copy, lod));
        } else if (/^ways.*(highway|footway)/i.test(layer.name)) {
          part.add(layer, fewerPoints(layer, indices, lod.roadErrorM, simplify, false), lod.liftM);
        } else if (/topo/i.test(layer.name) && layer.only !== 'near') {
          // To the same grid as the true one, or the sky shows between a near square and a far one.
          const land = fewerPoints(layer, indices, lod.landErrorM, simplify, true);
          part.add(layer, land, 0, SF_GRID_M);
        } else if (layer.only !== 'near') {
          part.add(layer, indices, 0, SF_GRID_M);
        }
      }
      levels.push(seated(part.build(), lod.facadeCm, centre, city));
    }
    chunks.push({ name, centre, levels });
  }
  return chunks;
}

/** One layer out of the thirty the houses arrive in, or one for every square they are sorted by. */
function joinBuildings(layers: readonly Layer[]): Layer[] {
  const houses = new Map<string | null, Layer[]>();
  for (const layer of layers) {
    if (layer.building) {
      houses.set(layer.square, [...(houses.get(layer.square) ?? []), layer]);
    }
  }
  return [...layers.filter((layer) => !layer.building), ...[...houses.values()].map(joined)];
}

function joined(houses: readonly Layer[]): Layer {
  const first = houses[0]!;
  const vertices = houses.reduce((sum, layer) => sum + layer.local.length / 3, 0);
  const positions = new Float64Array(vertices * 3);
  const local = new Float32Array(vertices * 3);
  const indices = new Uint32Array(houses.reduce((sum, layer) => sum + layer.indices.length, 0));
  const attributes = new Map<string, SfAttribute>();
  for (const [name, { size, normalized, array }] of first.attributes) {
    const all = likeOf(array, new Array<number>(vertices * size).fill(0));
    attributes.set(name, { size, normalized, array: all });
  }
  let vertex = 0;
  let corner = 0;
  for (const layer of houses) {
    positions.set(layer.positions, vertex * 3);
    local.set(layer.local, vertex * 3);
    for (const [name, { size, array }] of attributes) {
      const own = layer.attributes.get(name);
      if (own !== undefined) {
        array.set(own.array, vertex * size);
      }
    }
    for (const index of layer.indices) {
      indices[corner++] = index + vertex;
    }
    vertex += layer.local.length / 3;
  }
  return { ...first, positions, local, attributes, indices };
}
