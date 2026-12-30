/**
 * Where the trees, the lamps and the rest of the street furniture of San Francisco go.
 *
 * Run once, offline, by `scripts/sf-furniture.mjs`, over the triangles that are drawn. A pavement
 * carries how far it is from the middle of its road and from the last junction in its own corners
 * (`sf-roads.ts`), and that is all a row of trees needs. What must be kept clear of, which is
 * roads, walls, shopfronts and doors, is painted into a grid of half metres first and looked up.
 *
 * Nothing here is drawn from a random number: `chanceAt` belongs to the place.
 */

import { isBeforeGarage } from '../alamo/plots.js';
import { Stoops } from '../alamo/stoops.js';
import { inPark as inAlamoSquare, isMapped, PLANTED } from '../alamo/trees.js';
import { lawnAt } from '../missionbay/planting.js';
import { woodsAt } from '../park/park-plan.js';
import { SF_SURFACE } from '../render/sf-shader.js';
import { chanceAt, SF_FURNITURE, type FurnitureItem } from './sf-furniture.js';
import { isOpenLawn } from './open-lawns.js';
import { FORECOURT } from './sf-land-map.js';
import { FLAG_CM, MOUTH_ZERO_M, ROAD_FLAG } from './sf-roads.js';

/** Triangles as the city stores them, one after another. */
export interface DrawnCity {
  readonly count: number;
  /** Nine numbers each: `x, y, z` of its three corners. */
  readonly corners: Float32Array;
  /** Twelve each: the `facade` of its three corners. */
  readonly marks: Uint16Array;
  /** One each, a number out of `SF_SURFACE` or `SF_LANDMARK_SURFACE`. */
  readonly kinds: Uint8Array;
}

/** The foot of a wall in the middle of a doorway. Forward, `(sin θ, cos θ)`, is out of it. */
export interface Doorway {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly widthM?: number;
}

/** A grid of what is where. */
interface Site {
  /** Whether any square of these sorts is within `radiusM` of a point. */
  has(x: number, z: number, radiusM: number, sorts: number): boolean;
  /** What the map says the land is, a number out of `SF_SURFACE`, or 0. */
  landAt(x: number, z: number): number;
}

interface Spot {
  readonly x: number;
  readonly z: number;
}

const ROAD = 1;
/** Pavement, or a path through a park. */
const PATH = 2;
const BUILT = 4;
const SHOP = 8;
const CELL_M = 0.5;
/** Below this from above, a triangle is a wall. Square metres. */
const UPRIGHT_M2 = 1e-4;

/** Nothing solid closer to a shop than this: any of them may turn out to have a door. */
const SHOP_CLEAR_M = 3;
/** Out from a door, and past its jambs to either side. */
const DOOR_OUT_M = 6;
const DOOR_SIDE_M = 1.6;
/** The mask of the roads is in cells of two metres, and a kerb goes through some of them. */
const ON_TAR_M = 1;
const START_CLEAR_M = 9;

/** The shader lights the kerbs in pools this far apart, first one side and then the other. */
const POOL_EVERY_M = 60;
const POOL_LEFT_M = 15;
const POOL_RIGHT_M = 45;
const TREE_EVERY_M = 12;
const TREE_JITTER_M = 0.9;
/** From a junction, so nobody waiting to cross stands in a trunk, nor a signal post in a tree. */
const CORNER_CLEAR_M = 9;
const SHELTER_FROM_CORNER_M = 17;
const SHELTERS_APART_M = 230;
const PARK_EVERY_M = 7;
/** So far over the ground something stands in the air. */
const FLOATS_M = 0.6;

const DOWNTOWN = Object.freeze({ x: 1650, z: -1200, radiusM: 1300 });

function paintSite(city: DrawnCity): Site {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < city.count * 9; i += 3) {
    minX = Math.min(minX, city.corners[i]!);
    maxX = Math.max(maxX, city.corners[i]!);
    minZ = Math.min(minZ, city.corners[i + 2]!);
    maxZ = Math.max(maxZ, city.corners[i + 2]!);
  }
  const cols = Math.ceil((maxX - minX) / CELL_M) + 1;
  const rows = Math.ceil((maxZ - minZ) / CELL_M) + 1;
  /** The sorts in the low four bits, and the land above them. */
  const cells = new Uint8Array(cols * rows);

  const mark = (x: number, z: number, sort: number): void => {
    cells[Math.floor((z - minZ) / CELL_M) * cols + Math.floor((x - minX) / CELL_M)]! |= sort;
  };

  for (let t = 0; t < city.count; t += 1) {
    const kind = city.kinds[t]!;
    const [ax, , az, bx, , bz, cx, , cz] = city.corners.subarray(t * 9, t * 9 + 9) as unknown as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const isLand = kind === SF_SURFACE.road || kind === SF_SURFACE.ground || kind >= LAND_FROM;
    let sort: number;
    if (kind === SF_SURFACE.road) sort = ROAD;
    else if (kind === SF_SURFACE.ground) sort = isRibbon(city, t) ? PATH : 0;
    else if (kind >= LAND_FROM) sort = isForecourt(city, t) ? 0 : (kind - LAND_FROM + 1) << 4;
    else sort = kind === SF_SURFACE.shop ? BUILT | SHOP : BUILT;
    if (sort === 0) continue;

    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (!isLand) {
      // A wall covers nothing from above, so what it stands on is walked along instead.
      for (const [px, pz, qx, qz] of [
        [ax, az, bx, bz],
        [bx, bz, cx, cz],
        [cx, cz, ax, az],
      ] as const) {
        const steps = Math.ceil(Math.hypot(qx - px, qz - pz) / (CELL_M / 2)) + 1;
        for (let step = 0; step <= steps; step += 1) {
          mark(px + ((qx - px) * step) / steps, pz + ((qz - pz) * step) / steps, sort);
        }
      }
    }
    if (Math.abs(area) < UPRIGHT_M2) continue;
    const toCol = Math.floor((Math.max(ax, bx, cx) - minX) / CELL_M);
    const toRow = Math.floor((Math.max(az, bz, cz) - minZ) / CELL_M);
    for (let row = Math.floor((Math.min(az, bz, cz) - minZ) / CELL_M); row <= toRow; row += 1) {
      const z = minZ + (row + 0.5) * CELL_M;
      for (let col = Math.floor((Math.min(ax, bx, cx) - minX) / CELL_M); col <= toCol; col += 1) {
        const x = minX + (col + 0.5) * CELL_M;
        const s = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
        const u = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
        if (s < 0 || u < 0 || s + u > 1) continue;
        const cell = row * cols + col;
        cells[cell] = sort > 15 ? (cells[cell]! & 15) | sort : cells[cell]! | sort;
      }
    }
  }

  const at = (col: number, row: number): number =>
    col < 0 || row < 0 || col >= cols || row >= rows ? BUILT : cells[row * cols + col]!;
  return {
    has(x, z, radiusM, sorts): boolean {
      const col = (x - minX) / CELL_M;
      const row = (z - minZ) / CELL_M;
      const reach = radiusM / CELL_M;
      for (let r = Math.floor(row - reach); r <= row + reach; r += 1) {
        for (let c = Math.floor(col - reach); c <= col + reach; c += 1) {
          if ((at(c, r) & sorts) === 0) continue;
          // The nearest corner of the square, and not its middle: a wall may be anywhere in it.
          const dx = Math.max(c - col, col - c - 1, 0);
          const dz = Math.max(r - row, row - r - 1, 0);
          if (dx * dx + dz * dz <= reach * reach) return true;
        }
      }
      return false;
    },
    landAt(x, z): number {
      const land = at(Math.floor((x - minX) / CELL_M), Math.floor((z - minZ) / CELL_M)) >> 4;
      return land === 0 ? 0 : land + LAND_FROM - 1;
    },
  };
}

const LAND_FROM = SF_SURFACE.grass;

/** Whether a piece of ground is a pavement or a path, which carry numbers the bare land does not. */
function isRibbon(city: DrawnCity, t: number): boolean {
  return city.marks[t * 12 + 3]! > 5;
}

/** Pavement that hangs down over the edge of a quay, steeper than any street. */
function isCliff({ corners }: DrawnCity, t: number): boolean {
  const from = (corner: number, axis: number): number =>
    corners[t * 9 + corner * 3 + axis]! - corners[t * 9 + axis]!;
  const [bx, by, bz] = [from(1, 0), from(1, 1), from(1, 2)];
  const [cx, cy, cz] = [from(2, 0), from(2, 1), from(2, 2)];
  return Math.hypot(by * cz - bz * cy, bx * cy - by * cx) > Math.abs(bz * cx - bx * cz);
}

/** The stone between a pavement and the houses, which is no square to set trees out on. */
function isForecourt(city: DrawnCity, t: number): boolean {
  return city.kinds[t] === SF_SURFACE.paving && city.marks[t * 12 + 2] === FORECOURT;
}

/** Everything standing so far, for keeping it apart. */
class Standing {
  readonly items: FurnitureItem[] = [];
  private readonly squares = new Map<number, FurnitureItem[]>();

  add(item: FurnitureItem): void {
    this.items.push(item);
    const key = this.keyOf(Math.floor(item.x / 16), Math.floor(item.z / 16));
    const square = this.squares.get(key);
    if (square === undefined) this.squares.set(key, [item]);
    else square.push(item);
  }

  /** Whether anything `counts` for stands within `radiusM`. */
  near(x: number, z: number, radiusM: number, counts?: (kind: number) => boolean): boolean {
    for (let i = Math.floor((x - radiusM) / 16); i <= (x + radiusM) / 16; i += 1) {
      for (let j = Math.floor((z - radiusM) / 16); j <= (z + radiusM) / 16; j += 1) {
        for (const item of this.squares.get(this.keyOf(i, j)) ?? []) {
          if (counts !== undefined && !counts(item.kind)) continue;
          if (Math.hypot(item.x - x, item.z - z) < radiusM) return true;
        }
      }
    }
    return false;
  }

  private keyOf(i: number, j: number): number {
    return (i + 32_768) * 65_536 + j + 32_768;
  }
}

/** A place beside a street, with the way to the road from it. */
interface KerbSpot extends Spot {
  readonly y: number;
  readonly toRoadRad: number;
  /** Metres from the junctions the street runs between. Large where there is none. */
  readonly behindM: number;
  readonly aheadM: number;
  /** Half the width of the road, or of the path. */
  readonly halfM: number;
}

/** What to look for along a ribbon: a distance from its edge, every so often along it. */
interface Rhythm {
  /** Counted from the junction behind, or from the one ahead. */
  readonly from: 'behind' | 'ahead';
  readonly everyM: number;
  /** Where the first one is, on the left of the street and on its right. `null` for none. */
  readonly leftM: number | null;
  readonly rightM: number | null;
  /** Out from the kerb. Below 0 on a path, which has nothing beyond its edge. */
  readonly outM: number;
}

/**
 * Finds the places of a rhythm that are on one triangle of a ribbon, by the numbers in its corners.
 *
 * Those are as good as coordinates, since they are flat across it: across the street, and along.
 */
function onTriangle(
  city: DrawnCity,
  t: number,
  { from, everyM, leftM, rightM, outM }: Rhythm,
  use: (spot: KerbSpot) => void,
): void {
  const m = t * 12;
  const p = t * 9;
  const marks = city.marks;
  const halfM = (marks[m + 3]! % FLAG_CM) / 100;
  const column = from === 'behind' ? 1 : 2;
  const across = [0, 4, 8].map((i) => marks[m + i]! / 100 - 100);
  const along = [0, 4, 8].map((i) => marks[m + i + column]! / 100 - MOUTH_ZERO_M);
  const other = [0, 4, 8].map((i) => marks[m + i + 3 - column]! / 100 - MOUTH_ZERO_M);
  const [a0, a1, a2] = across as [number, number, number];
  const [b0, b1, b2] = along as [number, number, number];
  const area = (a1 - a0) * (b2 - b0) - (a2 - a0) * (b1 - b0);
  if (Math.abs(area) < 1e-3) return;
  const c = city.corners;
  const on = (values: readonly [number, number, number], s: number, u: number): number =>
    values[0] + (values[1] - values[0]) * s + (values[2] - values[0]) * u;
  const xs = [c[p]!, c[p + 3]!, c[p + 6]!] as const;
  const ys = [c[p + 1]!, c[p + 4]!, c[p + 7]!] as const;
  const zs = [c[p + 2]!, c[p + 5]!, c[p + 8]!] as const;
  for (const [side, firstM] of [
    [1, leftM],
    [-1, rightM],
  ] as const) {
    if (firstM === null) continue;
    const a = side * (halfM + outM);
    if (a < Math.min(a0, a1, a2) || a > Math.max(a0, a1, a2)) continue;
    const last = Math.max(b0, b1, b2);
    let k = Math.max(0, Math.ceil((Math.min(b0, b1, b2) - firstM) / everyM));
    for (; firstM + k * everyM <= last; k += 1) {
      const b = firstM + k * everyM;
      const s = ((a - a0) * (b2 - b0) - (a2 - a0) * (b - b0)) / area;
      const u = ((a1 - a0) * (b - b0) - (a - a0) * (b1 - b0)) / area;
      if (s < 0 || u < 0 || s + u > 1) continue;
      // One metre further out, at the same distance along.
      const ds = (side * (b2 - b0)) / area;
      const du = (-side * (b1 - b0)) / area;
      const ox = on(xs, ds, du) - xs[0];
      const oz = on(zs, ds, du) - zs[0];
      const rest = on(other as [number, number, number], s, u);
      use({
        x: on(xs, s, u),
        y: on(ys, s, u),
        z: on(zs, s, u),
        toRoadRad: Math.atan2(-ox, -oz),
        behindM: from === 'behind' ? b : rest,
        aheadM: from === 'behind' ? rest : b,
        halfM,
      });
    }
  }
}

/** Smooth noise from 0 to 1 over the city, `scaleM` from one hill of it to the next. */
export function driftAt(x: number, z: number, scaleM: number, salt: number): number {
  const i = Math.floor(x / scaleM);
  const j = Math.floor(z / scaleM);
  const ease = (t: number): number => t * t * (3 - 2 * t);
  const s = ease(x / scaleM - i);
  const t = ease(z / scaleM - j);
  const low = chanceAt(i, j, salt) * (1 - s) + chanceAt(i + 1, j, salt) * s;
  const high = chanceAt(i, j + 1, salt) * (1 - s) + chanceAt(i + 1, j + 1, salt) * s;
  return low * (1 - t) + high * t;
}

/** Moves along the kerb: a street planted with a ruler looks it. */
function strolled(spot: KerbSpot, alongM: number): KerbSpot {
  const [sin, cos] = [Math.sin(spot.toRoadRad), Math.cos(spot.toRoadRad)];
  return { ...spot, x: spot.x + cos * alongM, z: spot.z - sin * alongM };
}

const isTree = (kind: number): boolean => kind <= SF_FURNITURE.cypress;

/** The nearest place that will do, no further off than `reachM`. */
function besides(
  { x, z }: { readonly x: number; readonly z: number },
  reachM: number,
  willDo: (x: number, z: number) => boolean,
): { x: number; z: number } | null {
  if (willDo(x, z)) return { x, z };
  for (let away = 0.25; away <= reachM; away += 0.25) {
    for (let turn = 0; turn < 24; turn += 1) {
      const a = (turn * Math.PI) / 12;
      const [px, pz] = [x + Math.sin(a) * away, z + Math.cos(a) * away];
      if (willDo(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

/** Somewhere planted from a list, where nothing is made up. */
export interface PlantedPlace {
  readonly items: readonly Omit<FurnitureItem, 'y'>[];
  has(x: number, z: number): boolean;
}

/**
 * Everything that stands in the city.
 *
 * @param starts Where players arrive, with room to arrive in.
 * @param places What is known to stand where. Handed in, so that a made-up town has none of it.
 */
export function planFurniture(
  city: DrawnCity,
  doors: readonly Doorway[],
  starts: readonly Spot[],
  places: readonly PlantedPlace[] = [],
): readonly FurnitureItem[] {
  const site = paintSite(city);
  const standing = new Standing();
  const stoops = new Stoops();
  const doorsBySquare = new Map<string, Doorway[]>();
  for (const door of doors) {
    const [i, j] = [Math.floor(door.x / 32), Math.floor(door.z / 32)];
    for (let di = -1; di <= 1; di += 1) {
      for (let dj = -1; dj <= 1; dj += 1) {
        const key = `${String(i + di)} ${String(j + dj)}`;
        const known = doorsBySquare.get(key);
        if (known === undefined) doorsBySquare.set(key, [door]);
        else known.push(door);
      }
    }
  }

  /** In a doorway, on the way out of one, or where somebody is about to be put down. */
  function isWanted(x: number, z: number, radiusM: number): boolean {
    if (starts.some((start) => Math.hypot(start.x - x, start.z - z) < START_CLEAR_M)) return true;
    const key = `${String(Math.floor(x / 32))} ${String(Math.floor(z / 32))}`;
    return (doorsBySquare.get(key) ?? []).some((door) => {
      const [sin, cos] = [Math.sin(door.headingRad), Math.cos(door.headingRad)];
      const [dx, dz] = [x - door.x, z - door.z];
      const out = dx * sin + dz * cos;
      const side = Math.abs(dx * cos - dz * sin);
      const halfM = (door.widthM ?? 2) / 2 + DOOR_SIDE_M;
      return out > -1 - radiusM && out < DOOR_OUT_M + radiusM && side < halfM + radiusM;
    });
  }

  /** Whether something `radiusM` round may stand there, `wallM` from the nearest building. */
  function isFree(x: number, z: number, radiusM: number, wallM: number): boolean {
    return (
      !site.has(x, z, radiusM + 0.05, ROAD) &&
      !site.has(x, z, radiusM + wallM, BUILT) &&
      !site.has(x, z, radiusM + SHOP_CLEAR_M, SHOP) &&
      !isWanted(x, z, radiusM) &&
      !stoops.has(x, z, radiusM) &&
      !places.some((place) => place.has(x, z))
    );
  }

  /** Goes along every pavement, or every path, of the city. */
  function along(ribbon: 'pavement' | 'path', rhythm: Rhythm, use: (spot: KerbSpot) => void): void {
    for (let t = 0; t < city.count; t += 1) {
      if (city.kinds[t] !== SF_SURFACE.ground || !isRibbon(city, t) || isCliff(city, t)) continue;
      const flags = Math.floor(city.marks[t * 12 + 3]! / FLAG_CM);
      const isPavement = (flags & ROAD_FLAG.kerbside) !== 0;
      if (isPavement === (ribbon === 'pavement')) onTriangle(city, t, rhythm, use);
    }
  }

  const put = (kind: number, spot: Spot & { readonly y: number }, headingRad = 0): void => {
    standing.add({ kind, x: spot.x, y: spot.y, z: spot.z, headingRad });
  };
  const clearOfCorners = ({ behindM, aheadM }: KerbSpot): boolean =>
    behindM > CORNER_CLEAR_M && aheadM > CORNER_CLEAR_M;

  // One park is planted as it really is, and nothing there is made up.
  const isGround = (x: number, z: number): boolean =>
    !stoops.has(x, z, 0.4) &&
    !site.has(x, z, 0.45, ROAD) &&
    !site.has(x, z, 0.3, PATH) &&
    !site.has(x, z, 0.4, BUILT);
  // Those of the pavement stand at the kerb, between the ways out of the garages.
  const isKerb = (x: number, z: number): boolean =>
    isFree(x, z, 0.14, 1.6) && site.has(x, z, 1.1, ROAD) && !isBeforeGarage(x, z);
  const known = PLANTED.flatMap((plant) => {
    const spot = besides(plant, 2.6, plant.sort === 'streetTree' ? isKerb : isGround);
    return spot === null ? [] : [{ ...plant, ...spot }];
  });
  for (const { kind, x, y, z } of settle(
    city,
    known.map(({ sort, x, z }) => ({ kind: SF_FURNITURE[sort], x, z, headingRad: 0 })),
  )) {
    standing.add({
      kind,
      x,
      y,
      z,
      headingRad: isTree(kind) ? chanceAt(x, z, 23) * 6 : toPath(x, z),
    });
  }

  /** The way to the nearest path, which is where a bench looks. */
  function toPath(x: number, z: number): number {
    const path = besides({ x, z }, 12, (px, pz) => site.has(px, pz, 0.2, PATH));
    return path === null ? 0 : Math.atan2(path.x - x, path.z - z);
  }

  const listed = places.flatMap((place) => place.items);
  for (const item of settle(city, listed)) {
    if (!site.has(item.x, item.z, 0.3, ROAD | BUILT)) standing.add(item);
  }

  // Where a bus would stop: on the side it drives, before the junction, on the wide streets.
  for (const [from, sides] of [
    ['ahead', { leftM: null, rightM: SHELTER_FROM_CORNER_M }],
    ['behind', { leftM: SHELTER_FROM_CORNER_M, rightM: null }],
  ] as const) {
    along('pavement', { from, everyM: 1e4, outM: 1.3, ...sides }, (spot) => {
      if (spot.halfM < 6.5 || !clearOfCorners(spot)) return;
      const ends = [-1.6, 0, 1.6].map((alongM) => strolled(spot, alongM));
      if (!ends.every(({ x, z }) => isFree(x, z, 0.75, 1.2))) return;
      if (standing.near(spot.x, spot.z, SHELTERS_APART_M)) return;
      put(SF_FURNITURE.shelter, spot, spot.toRoadRad);
    });
  }

  along(
    'pavement',
    {
      from: 'behind',
      everyM: POOL_EVERY_M,
      leftM: POOL_LEFT_M,
      rightM: POOL_RIGHT_M,
      outM: 0.5,
    },
    (spot) => {
      if (spot.aheadM < 4 || !isFree(spot.x, spot.z, 0.15, 1)) return;
      if (standing.near(spot.x, spot.z, 3) || standing.near(spot.x, spot.z, 14, isLamp)) return;
      put(SF_FURNITURE.lamp, spot, spot.toRoadRad);
    },
  );
  // Beside a path the lawn has its own slope, so what stands there is set down on it at the end.
  const onLawn = new Set<FurnitureItem>();
  const putOnLawn = (kind: number, { x, y, z, toRoadRad }: KerbSpot): void => {
    const item = { kind, x, y, z, headingRad: toRoadRad };
    standing.add(item);
    onLawn.add(item);
  };
  // Paths have no pools painted along them, but a park with no lamp in it is no place to walk.
  along('path', { from: 'behind', everyM: 36, leftM: 12, rightM: null, outM: -0.05 }, (edge) => {
    const spot = steppedOff(edge, 0.55);
    if (inAlamoSquare(spot.x, spot.z)) return;
    if (!isFree(spot.x, spot.z, 0.15, 1.5) || site.has(spot.x, spot.z, 0.2, PATH)) return;
    if (isInUse(site.landAt(spot.x, spot.z))) return;
    if (standing.near(spot.x, spot.z, 22, isLamp)) return;
    putOnLawn(SF_FURNITURE.lamp, spot);
  });
  along('path', { from: 'behind', everyM: 28, leftM: 8, rightM: 22, outM: -0.05 }, (edge) => {
    const spot = steppedOff(edge, 0.9);
    if (inAlamoSquare(spot.x, spot.z)) return;
    if (!isFree(spot.x, spot.z, 0.7, 1.5) || site.has(spot.x, spot.z, 0.45, PATH)) return;
    if (isInUse(site.landAt(spot.x, spot.z))) return;
    if (standing.near(spot.x, spot.z, 9)) return;
    if (chanceAt(spot.x, spot.z, 11) < 0.75) putOnLawn(SF_FURNITURE.bench, spot);
    else putOnLawn(SF_FURNITURE.bin, spot);
  });

  // The rest of a pavement. Bins stand by the shops, benches and planters where it is wide.
  along(
    'pavement',
    { from: 'behind', everyM: POOL_EVERY_M, leftM: 18, rightM: 48, outM: 0.7 },
    (spot) => {
      if (!isFree(spot.x, spot.z, 0.35, 1.5) || standing.near(spot.x, spot.z, 1.8)) return;
      const busy = site.has(spot.x, spot.z, 9, SHOP) ? 0.75 : 0.12;
      if (chanceAt(spot.x, spot.z, 12) < busy) put(SF_FURNITURE.bin, spot, spot.toRoadRad);
    },
  );
  along('pavement', { from: 'behind', everyM: 30, leftM: 24, rightM: 9.5, outM: 1.1 }, (spot) => {
    if (!clearOfCorners(spot) || !isFree(spot.x, spot.z, 0.95, 2.4)) return;
    if (standing.near(spot.x, spot.z, 4)) return;
    const isDowntown =
      Math.hypot(spot.x - DOWNTOWN.x, spot.z - DOWNTOWN.z) < DOWNTOWN.radiusM ||
      site.has(spot.x, spot.z, 9, SHOP);
    const chance = chanceAt(spot.x, spot.z, 13);
    // Its back to the traffic.
    if (chance < (isDowntown ? 0.3 : 0.04)) put(SF_FURNITURE.bench, spot, spot.toRoadRad + Math.PI);
    else if (isDowntown && chance > 0.55) put(SF_FURNITURE.planter, spot, spot.toRoadRad);
  });

  along(
    'pavement',
    { from: 'behind', everyM: TREE_EVERY_M, leftM: 9, rightM: 15, outM: 0.7 },
    (spot) => {
      if (!clearOfCorners(spot) || isMapped(spot.x, spot.z)) return;
      // Some blocks have hardly a tree and on others none is missing.
      const care = driftAt(spot.x, spot.z, 170, 14);
      if (chanceAt(spot.x, spot.z, 15) > 0.45 + care) return;
      const jitter = (chanceAt(spot.x, spot.z, 16) - 0.5) * 2 * TREE_JITTER_M;
      const tree = strolled(spot, jitter);
      if (!isFree(tree.x, tree.z, 0.14, 2.2) || standing.near(tree.x, tree.z, 2.4)) return;
      if (standing.near(tree.x, tree.z, 9.9, isTree)) return;
      put(SF_FURNITURE.streetTree, tree);
    },
  );

  for (const { kind, x, y, z, headingRad } of settle(city, plantLand(city, site))) {
    const inPark = isTree(kind);
    if (inPark ? standing.near(x, z, 2.6) : standing.near(x, z, 4)) continue;
    if (inPark && standing.near(x, z, 4.6, isTree)) continue;
    if (!isFree(x, z, inPark ? 0.4 : 0.9, inPark ? 3.2 : 2) || isMapped(x, z)) continue;
    standing.add({ kind, x, y, z, headingRad });
  }
  const laid = new Map(
    settle(city, [...onLawn]).map((item) => [`${String(item.x)} ${String(item.z)}`, item]),
  );
  const items = standing.items.map((item) =>
    onLawn.has(item) ? (laid.get(`${String(item.x)} ${String(item.z)}`) ?? item) : item,
  );
  // A pavement that hangs down over the edge of a quay is high up in its own corners.
  const land = landUnder(city, items);
  return items.filter(({ y }, i) => y < land[i]! + FLOATS_M);
}

const isLamp = (kind: number): boolean => kind === SF_FURNITURE.lamp;

/** Further from the road or the path, on the same line. */
function steppedOff(spot: KerbSpot, outM: number): KerbSpot {
  return {
    ...spot,
    x: spot.x - Math.sin(spot.toRoadRad) * outM,
    z: spot.z - Math.cos(spot.toRoadRad) * outM,
  };
}

interface Planted extends Spot {
  readonly kind: number;
  readonly headingRad: number;
}

/** What grows on the land itself, and what is set out on the squares, before any height is known. */
function plantLand(city: DrawnCity, site: Site): readonly Planted[] {
  const plants: Planted[] = [];
  let [minX, minZ, maxX, maxZ] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let t = 0; t < city.count; t += 1) {
    if (city.kinds[t]! < LAND_FROM) continue;
    for (let i = t * 9; i < t * 9 + 9; i += 3) {
      minX = Math.min(minX, city.corners[i]!);
      maxX = Math.max(maxX, city.corners[i]!);
      minZ = Math.min(minZ, city.corners[i + 2]!);
      maxZ = Math.max(maxZ, city.corners[i + 2]!);
    }
  }
  for (let i = Math.floor(minX / PARK_EVERY_M); i * PARK_EVERY_M < maxX; i += 1) {
    for (let j = Math.floor(minZ / PARK_EVERY_M); j * PARK_EVERY_M < maxZ; j += 1) {
      const x = (i + 0.1 + 0.8 * chanceAt(i, j, 20)) * PARK_EVERY_M;
      const z = (j + 0.1 + 0.8 * chanceAt(i, j, 21)) * PARK_EVERY_M;
      const land = site.landAt(x, z);
      const chance = chanceAt(x, z, 22);
      const headingRad = Math.floor(chanceAt(x, z, 23) * 4) * (Math.PI / 2);
      if (land === SF_SURFACE.paving) {
        if (chance < 0.13) plants.push({ kind: SF_FURNITURE.parkTree, x, z, headingRad });
        else if (chance < 0.18) plants.push({ kind: SF_FURNITURE.planter, x, z, headingRad });
        else if (chance < 0.23) plants.push({ kind: SF_FURNITURE.bench, x, z, headingRad });
        continue;
      }
      if (!isGreen(land) || site.has(x, z, 1.2, PATH) || isOpenLawn(x, z)) continue;
      const ring = [0, 1, 2, 3, 4, 5, 6, 7].map((turn) => (turn * Math.PI) / 4);
      const beside = (radiusM: number): number =>
        ring.filter(
          (a) => !isGreen(site.landAt(x + Math.sin(a) * radiusM, z + Math.cos(a) * radiusM)),
        ).length;
      if (beside(1) > 0) continue;
      // Groves with lawns between them, and more along the edge, which is what is seen from the
      // street and what tells a park from an empty lot from a hill.
      const grove = Math.min(1, Math.max(0, (driftAt(x, z, 34, 24) - 0.44) / 0.2));
      let share = 0.05 + 0.8 * grove + (beside(9) > 0 ? 0.32 : 0);
      if (land === SF_SURFACE.wood) share = 0.86;
      else if (land === SF_SURFACE.dirt) share *= 0.3;
      // One park has woods and meadows of its own. The least, for what the map calls a wood is one.
      const woods = woodsAt(x, z) ?? lawnAt(x, z);
      if (woods !== null)
        share = land === SF_SURFACE.wood ? Math.max(0.6, woods.share) : woods.share;
      if (chance > share) continue;
      const dark = driftAt(x, z, 90, 25) + (land === SF_SURFACE.wood ? 0.14 : 0);
      const isDark = woods?.isDark ?? dark > 0.56;
      const kind = isDark ? SF_FURNITURE.cypress : SF_FURNITURE.parkTree;
      plants.push({ kind, x, z, headingRad });
    }
  }
  return plants;
}

/**
 * Whether a spot is out in the road, by the ground people walk on. A plan sees the streets of its
 * own squares alone, and at the edge of the model it would plant the ones beyond.
 */
export function isOnTar(isRoad: (x: number, z: number) => boolean, x: number, z: number): boolean {
  return (
    isRoad(x, z) &&
    isRoad(x - ON_TAR_M, z) &&
    isRoad(x + ON_TAR_M, z) &&
    isRoad(x, z - ON_TAR_M) &&
    isRoad(x, z + ON_TAR_M)
  );
}

/** A court, a car park, a playground or a pond: a path goes by it, and its lamps stand elsewhere. */
function isInUse(land: number): boolean {
  return (
    land === SF_SURFACE.pitch ||
    land === SF_SURFACE.parking ||
    land === SF_SURFACE.play ||
    land === SF_SURFACE.pond
  );
}

function isGreen(land: number): boolean {
  return land === SF_SURFACE.grass || land === SF_SURFACE.wood || land === SF_SURFACE.dirt;
}

/** Puts things down on the highest land that is drawn under them. */
function settle(city: DrawnCity, plants: readonly Planted[]): readonly FurnitureItem[] {
  const heights = landUnder(city, plants);
  return plants.flatMap((plant, i) =>
    Number.isFinite(heights[i]) ? [{ ...plant, y: heights[i]! }] : [],
  );
}

/** How high the highest land is at each of them, or `-Infinity` where none is drawn. */
function landUnder(city: DrawnCity, plants: readonly Spot[]): Float64Array {
  const squareM = 8;
  const waiting = new Map<number, number[]>();
  const keyOf = (i: number, j: number): number => (i + 32_768) * 65_536 + j + 32_768;
  plants.forEach(({ x, z }, plant) => {
    const key = keyOf(Math.floor(x / squareM), Math.floor(z / squareM));
    const square = waiting.get(key);
    if (square === undefined) waiting.set(key, [plant]);
    else square.push(plant);
  });
  const heights = new Float64Array(plants.length).fill(-Infinity);
  const c = city.corners;
  for (let t = 0; t < city.count; t += 1) {
    const kind = city.kinds[t]!;
    if (kind !== SF_SURFACE.ground && kind < LAND_FROM) continue;
    const p = t * 9;
    const [ax, ay, az] = [c[p]!, c[p + 1]!, c[p + 2]!];
    const [bx, by, bz] = [c[p + 3]!, c[p + 4]!, c[p + 5]!];
    const [cx, cy, cz] = [c[p + 6]!, c[p + 7]!, c[p + 8]!];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < UPRIGHT_M2) continue;
    const toI = Math.floor(Math.max(ax, bx, cx) / squareM);
    const toJ = Math.floor(Math.max(az, bz, cz) / squareM);
    for (let i = Math.floor(Math.min(ax, bx, cx) / squareM); i <= toI; i += 1) {
      for (let j = Math.floor(Math.min(az, bz, cz) / squareM); j <= toJ; j += 1) {
        for (const plant of waiting.get(keyOf(i, j)) ?? []) {
          const { x, z } = plants[plant]!;
          const s = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
          const u = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
          if (s < -1e-4 || u < -1e-4 || s + u > 1.0001) continue;
          heights[plant] = Math.max(heights[plant]!, ay + (by - ay) * s + (cy - ay) * u);
        }
      }
    }
  }
  return heights;
}
