/**
 * Puts the ground floor of every house on the pavement.
 *
 * The model stands its houses on one flat foot each, as deep as the lowest ground beside them, and
 * the painter counts storeys from there. On a slope that sank whole shopfronts: at 22nd and
 * Bartlett the awnings were at chest height. Here the ground round every house is looked up in the
 * lawns, pavements and streets of the same square, and the painter is told to begin from that. What
 * is then left of the wall below is painted as a stone base, as on any hill in this city.
 *
 * No corner moves. Only the last number of `facade`, a wall's height over its foot, is written.
 */
import { SF_SURFACE } from '../render/sf-shader.js';

/** One mesh of a square, in steps of its own that are {@link stepM} long. */
export interface SeatMesh {
  readonly indices: ArrayLike<number>;
  /** Three to a vertex, up is the second. */
  readonly positions: ArrayLike<number>;
  readonly stepM: number;
  /** Four to a vertex, and the kind is the first. */
  readonly surface: ArrayLike<number>;
}

/** The bare ground of a square, as high as its lawns, pavements and streets lie. */
export interface SquareLand {
  /** In the square's own metres, or NaN where there is a house or nothing. */
  heightAt(x: number, z: number): number;
}

const CELL_M = 2;
/** How far before a wall the ground is asked for, nearest first. */
const BEFORE_M = [1.2, 2.6, 4.2] as const;
/** Along a wall it is asked for this often. */
const EVERY_M = 4;
/** Ground this far below a house's foot, or this near its roof, is not the ground it stands on. */
const BELOW_M = 3;
const ROOM_M = 2.4;
/** On more of a slope than this a house is built in steps, each this high. */
const STEP_M = 1.6;
/** No more of a shop window than this is ever below the pavement, however steep the street. */
const SUNK_M = 0.6;
/** A threshold, so that the pavement does not cut into the door. */
const SILL_M = 0.05;

/** From here on `SF_LANDMARK_SURFACE` counts. */
const FIRST_LANDMARK = 10;

const isWall = (kind: number | undefined): boolean =>
  kind === SF_SURFACE.home || kind === SF_SURFACE.shop;

export function landOf({ indices, positions, stepM, surface }: SeatMesh): SquareLand {
  let [minX, minZ, maxX, maxZ] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let at = 0; at < positions.length; at += 3) {
    minX = Math.min(minX, positions[at]! * stepM);
    maxX = Math.max(maxX, positions[at]! * stepM);
    minZ = Math.min(minZ, positions[at + 2]! * stepM);
    maxZ = Math.max(maxZ, positions[at + 2]! * stepM);
  }
  const cols = Math.max(1, Math.ceil((maxX - minX) / CELL_M) + 1);
  const rows = Math.max(1, Math.ceil((maxZ - minZ) / CELL_M) + 1);
  const heights = new Float32Array(positions.length === 0 ? 1 : cols * rows).fill(NaN);
  const scale = stepM / CELL_M;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]! * 3;
    const kind = surface[(a / 3) * 4]!;
    if (isWall(kind) || kind === SF_SURFACE.roof || kind >= FIRST_LANDMARK) continue;
    const b = indices[i + 1]! * 3;
    const c = indices[i + 2]! * 3;
    const ax = positions[a]! * scale - minX / CELL_M;
    const az = positions[a + 2]! * scale - minZ / CELL_M;
    const bx = positions[b]! * scale - minX / CELL_M;
    const bz = positions[b + 2]! * scale - minZ / CELL_M;
    const cx = positions[c]! * scale - minX / CELL_M;
    const cz = positions[c + 2]! * scale - minZ / CELL_M;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    // Kerbs and the sides of steps stand upright and cover nothing.
    if (Math.abs(area) < 1e-6) continue;
    const toCol = Math.floor(Math.max(ax, bx, cx));
    const toRow = Math.floor(Math.max(az, bz, cz));
    for (let row = Math.max(0, Math.ceil(Math.min(az, bz, cz))); row <= toRow; row += 1) {
      for (let col = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); col <= toCol; col += 1) {
        const u = ((col - ax) * (cz - az) - (cx - ax) * (row - az)) / area;
        const v = ((bx - ax) * (row - az) - (col - ax) * (bz - az)) / area;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const y = positions[a + 1]! * (1 - u - v) + positions[b + 1]! * u + positions[c + 1]! * v;
        const at = row * cols + col;
        const before = heights[at]!;
        if (!(before >= y * stepM)) heights[at] = y * stepM;
      }
    }
  }
  return {
    heightAt(x, z) {
      const col = Math.round((x - minX) / CELL_M);
      const row = Math.round((z - minZ) / CELL_M);
      if (col < 0 || row < 0 || col >= cols || row >= rows) return NaN;
      return heights[row * cols + col]!;
    },
  };
}

interface Wall {
  /** Its corners in the list, all of them: four, or six where its triangles share none. */
  readonly vertices: number[];
  readonly top: number;
  readonly foot: number;
  readonly metres: number;
  /** The mean of the ground before it, or NaN where none is known. */
  readonly ground: number;
  /** The highest of it. */
  readonly crest: number;
}

/** Which of a mesh's walls belong together, joined corner by corner. */
class Houses {
  private readonly parent: number[] = [];
  private readonly corners = new Map<number, number>();

  /** The corner at a place on the map under a roof this high, all three in whole steps. */
  corner(x: number, z: number, top: number): number {
    // Sixteen bits each, which is what a square of the city is stored in.
    const key = ((x + 32_768) * 65_536 + z + 32_768) * 65_536 + top + 32_768;
    let id = this.corners.get(key);
    if (id === undefined) {
      id = this.parent.length;
      this.parent.push(id);
      this.corners.set(key, id);
    }
    return id;
  }

  of(corner: number): number {
    const { parent } = this;
    let at = corner;
    while (parent[at] !== at) {
      parent[at] = parent[parent[at]!]!;
      at = parent[at]!;
    }
    return at;
  }

  join(one: number, other: number): void {
    this.parent[this.of(one)] = this.of(other);
  }
}

/**
 * Rewrites how high the walls of `mesh` stand over their foot.
 *
 * @param facade Four to a vertex, in centimetres, already measured.
 * @param stepCm What the heights are rounded to, as the simple copies of a square have theirs.
 */
export function seatWalls(
  mesh: SeatMesh,
  facade: Uint16Array,
  land: SquareLand = landOf(mesh),
  stepCm = 1,
): void {
  const { indices, positions, stepM, surface } = mesh;
  const houses = new Houses();
  const walls: { readonly wall: Wall; readonly corner: number }[] = [];
  const known = new Map<number, Wall>();

  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!;
    if (!isWall(surface[a * 4])) continue;
    const b = indices[i + 1]!;
    const c = indices[i + 2]!;
    const topStep = Math.max(positions[a * 3 + 1]!, positions[b * 3 + 1]!, positions[c * 3 + 1]!);
    const [p, q] = apart(positions, a, b, c);
    const from = houses.corner(positions[p * 3]!, positions[p * 3 + 2]!, topStep);
    const to = houses.corner(positions[q * 3]!, positions[q * 3 + 2]!, topStep);
    if (from === to) continue;
    houses.join(from, to);
    const key = Math.min(from, to) * 2 ** 26 + Math.max(from, to);
    const before = known.get(key);
    if (before !== undefined) {
      before.vertices.push(a, b, c);
      continue;
    }
    const x0 = positions[p * 3]! * stepM;
    const z0 = positions[p * 3 + 2]! * stepM;
    const dx = positions[q * 3]! * stepM - x0;
    const dz = positions[q * 3 + 2]! * stepM - z0;
    const metres = Math.hypot(dx, dz);
    const top = topStep * stepM;
    const foot = top - facade[a * 4 + 3]! / 100;
    const [ground, crest] = groundBefore(land, x0, z0, dx, dz, metres, foot, top);
    const wall = { vertices: [a, b, c], top, foot, metres, ground, crest };
    known.set(key, wall);
    walls.push({ wall, corner: from });
  }

  const byHouse = new Map<number, Wall[]>();
  for (const { wall, corner } of walls) {
    const house = houses.of(corner);
    const list = byHouse.get(house);
    if (list === undefined) byHouse.set(house, [wall]);
    else list.push(wall);
  }
  for (const house of byHouse.values()) seat(house, facade, stepCm);
}

/** The two corners of an upright triangle that are apart on the map. */
function apart(positions: ArrayLike<number>, a: number, b: number, c: number): [number, number] {
  const far = (one: number, other: number): number =>
    Math.abs(positions[one * 3]! - positions[other * 3]!) +
    Math.abs(positions[one * 3 + 2]! - positions[other * 3 + 2]!);
  const [ab, bc] = [far(a, b), far(b, c)];
  return ab >= bc && ab > 0 ? [a, b] : bc > 0 ? [b, c] : [a, c];
}

/** On whichever side of the wall there is any: a square does not say which way is out. */
function groundBefore(
  land: SquareLand,
  x0: number,
  z0: number,
  dx: number,
  dz: number,
  metres: number,
  foot: number,
  top: number,
): readonly [mean: number, crest: number] {
  const looks = Math.max(1, Math.round(metres / EVERY_M));
  let sum = 0;
  let count = 0;
  let crest = -Infinity;
  for (let look = 0; look < looks; look += 1) {
    const share = (look + 0.5) / looks;
    let found = NaN;
    for (const off of BEFORE_M) {
      for (const side of [1, -1]) {
        const y = land.heightAt(
          x0 + dx * share + (dz / metres) * off * side,
          z0 + dz * share - (dx / metres) * off * side,
        );
        if (y > foot - BELOW_M && y < top - ROOM_M) found = y;
        if (found === found) break;
      }
      if (found === found) break;
    }
    if (found !== found) continue;
    sum += found;
    count += 1;
    crest = Math.max(crest, found);
  }
  return count === 0 ? [NaN, NaN] : [sum / count, crest];
}

function seat(house: readonly Wall[], facade: Uint16Array, stepCm: number): void {
  let lowest = Infinity;
  let highest = -Infinity;
  for (const { ground } of house) {
    if (ground < lowest) lowest = ground;
    if (ground > highest) highest = ground;
  }
  if (lowest > highest) return;
  const isStepped = highest - lowest > STEP_M;
  const steps = isStepped ? Math.ceil((highest - lowest) / STEP_M) : 1;
  const riseM = (highest - lowest) / steps;
  const level = isStepped ? 0 : levelFor(house, highest);
  for (const { vertices, top, ground, crest, foot } of house) {
    const own = ground === ground ? ground : Math.max(lowest, Math.min(highest, foot));
    const seated = isStepped ? lowest + riseM * Math.round((own - lowest) / riseM) : level;
    // Up a steep street a wall is as much above its middle as below: it is the base that shows at
    // the lower end, not the awning that goes into the pavement at the upper one.
    const floor = (crest === crest ? Math.max(seated, crest - SUNK_M) : seated) + SILL_M;
    const height = Math.round((Math.max(ROOM_M, top - floor) * 100) / stepCm) * stepCm;
    for (const vertex of vertices) facade[vertex * 4 + 3] = height;
  }
}

/** One floor for a house on nearly level ground: as high as three quarters of its walls want it. */
function levelFor(house: readonly Wall[], highest: number): number {
  const known = house
    .filter(({ ground }) => ground === ground)
    .sort((one, other) => one.ground - other.ground);
  const all = known.reduce((sum, { metres }) => sum + metres, 0);
  let sum = 0;
  for (const { ground, metres } of known) {
    sum += metres;
    if (sum >= all * 0.75) return ground;
  }
  return highest;
}
