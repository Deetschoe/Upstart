/**
 * The south Mission, from 18th to 24th and from Mission Street to Church: which streets run where,
 * where the park is, and who has a house on what. Numbers only, so a test can walk round it.
 *
 * The quarter is laid out squarely in a frame of its own, `u` along 18th Street and `v` along
 * Valencia, because the real one is four and a half degrees off north. Metres in the world are the
 * city model's. The baked blocks measure from another corner, so there it is all moved by
 * {@link BAKE_SHIFT}.
 */

import { hash2 } from '../airport/hash.js';
import { DIVISION } from '../render/bikeway.js';

/** Where Valencia crosses the model's southern edge. */
export const ORIGIN = Object.freeze({ x: -217, z: 1867 });
const COS = 0.99701;
const SIN = 0.07727;

export const toWorld = (u: number, v: number): readonly [number, number] => [
  ORIGIN.x + u * COS + v * SIN,
  ORIGIN.z - u * SIN + v * COS,
];
export const toPlan = (x: number, z: number): readonly [number, number] => [
  (x - ORIGIN.x) * COS - (z - ORIGIN.z) * SIN,
  (x - ORIGIN.x) * SIN + (z - ORIGIN.z) * COS,
];
/** Heading of the plan's own south, for whatever has to be turned with the streets. */
export const TURN_RAD = Math.atan2(SIN, COS);

/** What has to be added to a place in the city to find it beside the baked blocks. */
export const BAKE_SHIFT = Object.freeze({ x: 11, z: 42 });

/** The ground that is ours. Its corners lie on nodes of the grid round it: `airport/land.ts`. */
export const REGION = Object.freeze({ minX: -960, maxX: -40, minZ: 1872, maxZ: 2952 });
/** How far our streets run: a hand over the kerb of the lattice round us. */
export const STREETS = Object.freeze({ minX: -967.5, maxX: -33.5, minZ: 1872, maxZ: 2974.5 });

export interface Street {
  readonly name: string;
  readonly axis: 'ns' | 'ew';
  /** Its middle: `u` for one that runs north to south, `v` for the others. */
  readonly at: number;
  /** Middle to kerb. */
  readonly half: number;
  readonly pave: number;
  /** Along the other axis. */
  readonly from: number;
  readonly to: number;
  /** Half the width of the grass down the middle. */
  readonly median?: number;
  /** Too narrow or too quiet for traffic. */
  readonly lane?: true;
}

const FAR = 1400;
const ns = (
  name: string,
  at: number,
  half: number,
  pave: number,
  from = -FAR,
  to = FAR,
): Street => ({ name, axis: 'ns', at, half, pave, from, to });
const ew = (name: string, at: number, from = -FAR, to = FAR): Street => ({
  name,
  axis: 'ew',
  at,
  half: 6,
  pave: 3.6,
  from,
  to,
});

export const CHURCH_U = -600;
export const DOLORES_U = -397;
export const VALENCIA_U = 0;
/** 18th to 24th. The last is the lattice's own street, which our cross streets run out on. */
export const CROSS_V = Object.freeze([44, 222, 404, 585, 757, 936] as const);
const [V18, , V20, V21, V22] = CROSS_V;
/** The hill west of Church: its blocks are cut again, by streets that come down from the Castro. */
const SANCHEZ_U = -795;
const VICKSBURG_U = -693.5;
const CUMBERLAND_V = 133;
const LIBERTY_V = 490.5;
const HILL_V = 668.5;

const CHURCH = ns('Church', CHURCH_U, 6.2, 3.6);
const DOLORES: Street = { ...ns('Dolores', DOLORES_U, 10.6, 4), median: 2.4 };
export const VALENCIA = ns('Valencia', VALENCIA_U, DIVISION.kerbM, 4.4);

export const STREETS_NS: readonly Street[] = Object.freeze([
  { ...ns('Sanchez', SANCHEZ_U, 5, 3), lane: true },
  { ...ns('Vicksburg', VICKSBURG_U, 4, 2.4, V22), lane: true },
  CHURCH,
  { ...ns('Chattanooga', -500, 4, 2.4, V20), lane: true },
  DOLORES,
  { ...ns('Fair Oaks', -300, 4, 2.4, V18), lane: true },
  ns('Guerrero', -195, 7, 3.6),
  { ...ns('San Jose', -98, 4, 2.4, V18), lane: true },
  VALENCIA,
  { ...ns('Lexington', 69, 4, 2.4, V18, V21), lane: true },
]);
export const STREETS_EW: readonly Street[] = Object.freeze([
  ew('18th', CROSS_V[0]),
  { ...ew('Cumberland', CUMBERLAND_V, -FAR, CHURCH_U), lane: true },
  ew('19th', CROSS_V[1], DOLORES_U),
  ew('19th', CROSS_V[1], -FAR, CHURCH_U),
  ew('20th', CROSS_V[2]),
  { ...ew('Liberty', LIBERTY_V, -FAR, CHURCH_U), lane: true },
  ew('21st', CROSS_V[3]),
  { ...ew('Hill', HILL_V, -FAR, CHURCH_U), lane: true },
  ew('22nd', CROSS_V[4]),
  ew('23rd', CROSS_V[5]),
]);

/** Between the pavements, in the plan's own metres. */
export const PARK = Object.freeze({
  minU: CHURCH_U + CHURCH.half + CHURCH.pave,
  maxU: DOLORES_U - DOLORES.half - DOLORES.pave,
  minV: V18 + 9.6,
  maxV: V20 - 9.6,
});
export const inPark = (u: number, v: number): boolean =>
  u > PARK.minU && u < PARK.maxU && v > PARK.minV && v < PARK.maxV;

/** Mission High School has the whole block on 18th across from the park: `./mission-high.ts`. */
export const SCHOOL = Object.freeze({ minU: -590.2, maxU: -411.4, minV: -27, maxV: 34.4 });

export const onSchool = (u: number, v: number): boolean =>
  u > SCHOOL.minU - 0.1 && u < SCHOOL.maxU + 0.1 && v > SCHOOL.minV - 0.1 && v < SCHOOL.maxV + 0.1;

/** A lane off Valencia whose walls are painted from end to end. */
export const ALLEY = Object.freeze({ v: 133, half: 3.1, minU: 11.8, maxU: 62.6 });

/** Where a street and a cross street meet, and which of the four ways out there are. */
export interface Crossing {
  readonly ns: Street;
  readonly ew: Street;
  readonly north: boolean;
  readonly south: boolean;
  readonly west: boolean;
  readonly east: boolean;
}

function allCrossings(): readonly Crossing[] {
  const found: Crossing[] = [];
  for (const street of STREETS_NS) {
    for (const cross of STREETS_EW) {
      if (street.at < cross.from || street.at > cross.to) continue;
      if (cross.at < street.from || cross.at > street.to) continue;
      found.push({
        ns: street,
        ew: cross,
        north: street.from < cross.at,
        south: street.to > cross.at,
        west: cross.from < street.at,
        east: cross.to > street.at,
      });
    }
  }
  return Object.freeze(found);
}
export const CROSSINGS = allCrossings();

/** One length of street from the edge of a junction to the edge of the next. */
export interface Stretch {
  readonly street: Street;
  readonly from: number;
  readonly to: number;
  /** The crossing streets at either end, as a shader wants to know them. `null` for none. */
  readonly first: Street | null;
  readonly last: Street | null;
}

function allStretches(): readonly Stretch[] {
  const found: Stretch[] = [];
  for (const street of [...STREETS_NS, ...STREETS_EW]) {
    const ends = CROSSINGS.filter((each) => each[street.axis] === street)
      .map((each) => (street.axis === 'ns' ? each.ew : each.ns))
      .sort((a, b) => a.at - b.at);
    let first: Street | null = null;
    let from = street.from;
    for (const last of [...ends, null]) {
      const to = last === null ? street.to : last.at - last.half;
      if (to - from > 1) found.push({ street, from, to, first, last });
      if (last === null) break;
      first = last;
      from = last.at + last.half;
    }
  }
  return Object.freeze(found);
}
export const STRETCHES = allStretches();

export type Front = 'n' | 'e' | 's' | 'w';

/** A house. Its four corners go round with the street front first: `corners[0]` to `corners[1]`. */
export interface Lot {
  readonly corners: readonly (readonly [number, number])[];
  readonly front: Front;
  readonly street: string;
  /** Along its row, for whoever wants to know the neighbour. */
  readonly row: number;
  readonly slot: number;
  readonly wide: number;
  readonly deep: number;
  readonly use: 'home' | 'shop';
  readonly storeys: number;
  readonly colour: number;
  readonly seed: number;
  /** What the shop shader puts behind the glass. */
  readonly trade: number;
  /** The end walls, front to back on the `[0]` side and on the `[1]` side, are painted. */
  readonly murals: readonly [boolean, boolean];
  /** Drawn by hand, and by whom: `home/facade.ts`. */
  readonly landmark?: 'home';
}

/** The player's own house stands here on the east side of Valencia, half way down the block. */
const HOME_AT_V = 671;

const PAINTS: readonly number[] = Object.freeze([
  0xe8d9b5, 0xd7e3dc, 0xe9c7b0, 0xc9d6e6, 0xefe6d3, 0xd9c3d6, 0xc6d9b8, 0xf0d9a0, 0xdcb7a6, 0xbfd3d6,
  0xd98f6c, 0x7fa9a3, 0xe3b04b, 0xb9675c, 0x8fa8c8, 0xf3efe4,
]); // prettier-ignore
const NORMAL: Readonly<Record<Front, readonly [number, number]>> = Object.freeze({
  n: [0, -1],
  e: [1, 0],
  s: [0, 1],
  w: [-1, 0],
});

/**
 * Frontages the city model left bare, in its last blocks above us: read off its own map, clear of
 * every house, street and pitch it has. Each with its height at the north end and at the south one.
 */
const BARE: readonly (readonly [number, number, number, number, number, number])[] = Object.freeze([
  // minU, maxU, minV, maxV, north, south
  [-635, -608, -126, -54, 27.7, 23.5],
  [-435, -411, -32, 12, 22, 21.9],
  [-383, -359, -83, -50, 22.5, 22.2],
  [-383, -359, -31, 12, 22.1, 21.9],
  [-229, -205, -87, -52, 19.3, 18.1],
  [-229, -205, -35, 12, 17.7, 17],
  [-185, -161, -83, 12, 19, 17.2],
  [-35, -11, -125, -66, 13.4, 13.4],
  [-35, -11, -34, 12, 13.9, 13.2],
  [11, 35, -70, -56, 13.5, 13.8],
  [11, 35, -45, 12, 13.9, 12.4],
]);

/** The model's ground on one of its bare frontages, or `null` off them. */
export function bareHeightAt(u: number, v: number): number | null {
  for (const [minU, maxU, minV, maxV, north, south] of BARE) {
    if (u < minU || u > maxU || v < minV || v > maxV) continue;
    return north + ((south - north) * (v - minV)) / (maxV - minV);
  }
  return null;
}

/** How far west of our ground a house of ours may stand. */
export const OVER_WEST_M = 12;

/** Off the edges that our streets do not reach, so nothing stands across the lattice round us. */
function fits(corner: readonly [number, number]): boolean {
  const [x, z] = toWorld(corner[0], corner[1]);
  // From 20th on the row on Sanchez is ours, though its fronts are over the edge at first.
  const west = corner[0] > SANCHEZ_U && corner[1] > V20 ? -OVER_WEST_M : 20;
  if (x <= REGION.minX + west || x >= REGION.maxX - 18 || z >= STREETS.maxZ - 13) return false;
  return z > REGION.minZ + 5 || bareHeightAt(corner[0], corner[1]) !== null;
}

/** Shops all the way down Valencia, some along 18th, and one on the odd corner elsewhere. */
function shopShare(street: string, isEnd: boolean): number {
  if (street === 'Valencia') return 0.84;
  if (street === '18th') return 0.45;
  if (street === '24th') return 0.6;
  return isEnd && street !== 'Church' ? 0.3 : 0.04;
}

/**
 * Fills one frontage with houses, each a little different in width.
 *
 * `start` is its right-hand end for somebody standing in the street, and it runs left from there.
 */
function fillRow(
  lots: Lot[],
  row: number,
  front: Front,
  street: string,
  start: readonly [number, number],
  long: number,
  deep: number,
): void {
  const [nu, nv] = NORMAL[front];
  const beside = front === 'e' || front === 'w';
  // The painted lane goes between two houses, wall to wall.
  const deepU = start[0] - (nu * deep) / 2;
  if (beside && deepU > ALLEY.minU && deepU < ALLEY.maxU) {
    const reach = (v: number): number => Math.abs(v - start[1]);
    const [near, away] = [ALLEY.v - nu * ALLEY.half, ALLEY.v + nu * ALLEY.half];
    const crosses = nu * (near - start[1]) > 1 && reach(away) < long - 1;
    if (crosses) {
      fillRow(lots, row, front, street, start, reach(near), deep);
      fillRow(lots, row + 700, front, street, [start[0], away], long - reach(away), deep);
      return;
    }
  }
  const count = Math.max(1, Math.round(long / 8.6));
  const cuts = [0];
  for (let n = 1; n < count; n += 1) {
    cuts.push(((n + (hash2(row * 53 + n, 11) - 0.5) * 0.34) * long) / count);
  }
  cuts.push(long);
  const at = (along: number, back: number): readonly [number, number] => [
    start[0] - nv * along - nu * back,
    start[1] + nu * along - nv * back,
  ];
  for (let slot = 0; slot < count; slot += 1) {
    const from = cuts[slot] ?? 0;
    const to = cuts[slot + 1] ?? long;
    const corners = [at(from, 0), at(to, 0), at(to, deep), at(from, deep)] as const;
    if (!corners.every(fits)) continue;
    const [, southwards] = corners[0];
    const pick = hash2(row * 31 + slot, 17);
    const other = hash2(slot + 5, row * 13 + 7);
    const isEnd = slot === 0 || slot === count - 1;
    const shop = other < shopShare(street, isEnd);
    // Nearest the alley on either side of it: those two walls are what people come to see.
    const byAlley =
      beside &&
      Math.abs(southwards - ALLEY.v) < 16 &&
      corners.some(([u]) => u > ALLEY.minU - 1 && u < ALLEY.maxU + 1);
    const wide = to - from;
    if (front === 'w' && street === 'Valencia') {
      const [, northwards] = corners[1];
      if (northwards <= HOME_AT_V && southwards > HOME_AT_V) {
        lots.push(homeLot(corners, row, slot, wide, deep));
        continue;
      }
    }
    lots.push(
      Object.freeze({
        corners: Object.freeze(corners),
        front,
        street,
        row,
        slot,
        wide,
        deep,
        use: shop ? 'shop' : 'home',
        storeys: shop ? (pick > 0.72 ? 3 : 2) : pick > 0.6 ? 3 : pick < 0.08 ? 1 : 2,
        colour: PAINTS[Math.floor(other * 971) % PAINTS.length] ?? 0xe8d9b5,
        seed: pick,
        trade: Math.floor(hash2(slot, row + 400) * 3.99),
        murals: Object.freeze([
          byAlley || hash2(row, slot + 31) < 0.34,
          byAlley || hash2(row, slot + 77) < 0.34,
        ] as const),
      }),
    );
  }
}

/**
 * Three floors over a shop, in a colour nobody else on the street has. The seed is one the wall
 * shader makes three bays of, with cream round the windows and no fire escape before them.
 */
const homeLot = (
  corners: Lot['corners'],
  row: number,
  slot: number,
  wide: number,
  deep: number,
): Lot =>
  Object.freeze({
    corners: Object.freeze(corners),
    front: 'w',
    street: 'Valencia',
    row,
    slot,
    wide,
    deep,
    use: 'shop',
    storeys: 3,
    colour: 0x3f7f86,
    seed: 0.36,
    trade: 0,
    murals: Object.freeze([false, false] as const),
    landmark: 'home',
  });

const DEEP_M = 22;
const SHORT_M = 15;
/** Less than this between two rows of houses is a yard and not another row. */
const GAP_M = 13;

/** What is left behind the houses of a block, as one household has it. */
export interface Yard {
  readonly minU: number;
  readonly maxU: number;
  readonly minV: number;
  readonly maxV: number;
  readonly seed: number;
}

/** About as wide as the house in front of it, and as deep as somebody would look after. */
const YARD_WIDE_M = 8.6;
const YARD_DEEP_M = 24;

/** What the alley leaves of a yard: the side of it that has more, or `null` for a strip of no use. */
function besideAlley(yard: Yard): Yard | null {
  const [minV, maxV] = [ALLEY.v - ALLEY.half, ALLEY.v + ALLEY.half];
  const isClear =
    yard.maxU <= ALLEY.minU - 1 ||
    yard.minU >= ALLEY.maxU + 1 ||
    yard.maxV <= minV ||
    yard.minV >= maxV;
  if (isClear) return yard;
  const isNorth = minV - yard.minV > yard.maxV - maxV;
  const left = isNorth ? { ...yard, maxV: minV } : { ...yard, minV: maxV };
  return left.maxV - left.minV < 3 ? null : left;
}

/** Shares the middle of a block out, from the two long sides of it inwards. */
function shareOut(yards: Yard[], minU: number, maxU: number, minV: number, maxV: number): void {
  const [wide, high] = [maxU - minU, maxV - minV];
  if (wide < 3 || high < 3) return;
  const isTall = high >= wide;
  const [long, short] = isTall ? [high, wide] : [wide, high];
  const count = Math.max(1, Math.round(long / YARD_WIDE_M));
  const rows = short < 12 ? 1 : 2 * Math.max(1, Math.round(short / YARD_DEEP_M / 2));
  const deep = short / rows;
  for (let n = 0; n < count; n += 1) {
    const [from, to] = [(n * long) / count, ((n + 1) * long) / count];
    for (let start = 0; start < short - 1; start += deep) {
      const seed = hash2(Math.round(minU + start) + n * 17, Math.round(minV) + n);
      const yard: Yard = isTall
        ? {
            minU: minU + start,
            maxU: minU + start + deep,
            minV: minV + from,
            maxV: minV + to,
            seed,
          }
        : {
            minU: minU + from,
            maxU: minU + to,
            minV: minV + start,
            maxV: minV + start + deep,
            seed,
          };
      const left = besideAlley(yard);
      if (left !== null) yards.push(Object.freeze(left));
    }
  }
}

function allLots(): { readonly lots: readonly Lot[]; readonly yards: readonly Yard[] } {
  const lots: Lot[] = [];
  const yards: Yard[] = [];
  let row = 0;
  const rows = [-140, ...CROSS_V, 1160];
  for (let k = 0; k + 1 < rows.length; k += 1) {
    const north = rows[k] ?? 0;
    const south = rows[k + 1] ?? 0;
    const minV = north + 9.6;
    const maxV = k === rows.length - 2 ? south : south - 9.6;
    const alive = STREETS_NS.filter((each) => each.from <= north + 1 && each.to >= south - 1);
    const edges = (k === 0 ? STREETS_NS.filter((each) => each.lane === undefined) : alive).filter(
      (each) => each.at >= CHURCH_U,
    );
    if (k > 0) onTheHill(lots, yards, k, north, south);
    // The rows it had before the hill was built keep their numbers, and so their houses.
    if (k > 0) row += k + 2 === rows.length ? 2 : 3;
    for (let n = k === 0 ? 0 : 1; n <= edges.length; n += 1) {
      const west = edges[n - 1];
      const east = edges[n];
      const minU = west === undefined ? -780 : west.at + west.half + west.pave;
      const maxU = east === undefined ? 200 : east.at - east.half - east.pave;
      if (inPark((minU + maxU) / 2, (minV + maxV) / 2)) continue;
      const room = maxU - minU;
      const deep = Math.min(DEEP_M, room / 2 - 3);
      if (west !== undefined) {
        fillRow(lots, row, 'w', west.name, [minU, maxV], maxV - minV, deep);
        row += 1;
      }
      if (east !== undefined) {
        fillRow(lots, row, 'e', east.name, [maxU, minV], maxV - minV, deep);
        row += 1;
      }
      const from = west === undefined ? minU : minU + deep;
      const to = east === undefined ? maxU : maxU - deep;
      const isWide = to - from >= GAP_M;
      const northOf = STREETS_EW.find((each) => each.at === north);
      const southOf = STREETS_EW.find((each) => each.at === south);
      const [head, foot] = [northOf, southOf].map((each) => (isWide && each ? SHORT_M : 0));
      if (k > 0) shareOut(yards, from, to, minV + (head ?? 0), maxV - (foot ?? 0));
      if (!isWide) continue;
      if (northOf !== undefined) {
        fillRow(lots, row, 'n', northOf.name, [from, minV], to - from, SHORT_M);
        row += 1;
      }
      if (southOf !== undefined) {
        fillRow(lots, row, 's', southOf.name, [to, maxV], to - from, SHORT_M);
        row += 1;
      }
    }
  }
  // Taken out at the end, so that the houses round it are the ones they were.
  const kept = lots.filter(({ corners }) => !corners.some(([u, v]) => onSchool(u, v)));
  return Object.freeze({ lots: Object.freeze(kept), yards: Object.freeze(yards) });
}

/** The blocks between Sanchez and Church, which has streets the flat below it does not. */
function onTheHill(lots: Lot[], yards: Yard[], k: number, north: number, south: number): void {
  const down = STREETS_NS.filter((each) => each.at <= CHURCH_U && each.from <= north + 1);
  const across = [
    north,
    ...STREETS_EW.filter((each) => each.at > north && each.at < south).map((each) => each.at),
    south,
  ];
  // Far from the rows of the flat, whose numbers say what every house there looks like.
  let row = 1000 + k * 40;
  for (let j = 0; j + 1 < across.length; j += 1) {
    const [head, foot] = [across[j] ?? 0, across[j + 1] ?? 0];
    const minV = head + 9.6;
    const maxV = STREETS_EW.some((each) => each.at === foot) ? foot - 9.6 : foot;
    for (let i = 0; i + 1 < down.length; i += 1) {
      const [west, east] = [down[i], down[i + 1]];
      if (west === undefined || east === undefined) continue;
      const minU = west.at + west.half + west.pave;
      const maxU = east.at - east.half - east.pave;
      const [from, to] = [minU + DEEP_M, maxU - DEEP_M];
      fillRow(lots, row, 'w', west.name, [minU, maxV], maxV - minV, DEEP_M);
      fillRow(lots, row + 1, 'e', east.name, [maxU, minV], maxV - minV, DEEP_M);
      const name = (at: number): string => STREETS_EW.find((each) => each.at === at)?.name ?? '';
      fillRow(lots, row + 2, 'n', name(head), [from, minV], to - from, SHORT_M);
      const ends = name(foot) !== '';
      if (ends) fillRow(lots, row + 3, 's', name(foot), [to, maxV], to - from, SHORT_M);
      shareOut(yards, from, to, minV + SHORT_M, maxV - (ends ? SHORT_M : 0));
      row += 4;
    }
  }
}

let made: ReturnType<typeof allLots> | null = null;
/** Every house of the quarter. Worked out once, for whoever asks first. */
export const lotsOf = (): readonly Lot[] => (made ??= allLots()).lots;
/** And what is behind them. */
export const yardsOf = (): readonly Yard[] => (made ??= allLots()).yards;

export type GroundKind = 'road' | 'pavement' | 'median' | 'alley' | 'park' | 'yard';

/** What is under a place in the plan's own metres. */
export function kindAt(u: number, v: number): GroundKind {
  let pavement = false;
  let median = false;
  for (const list of [STREETS_NS, STREETS_EW]) {
    for (const street of list) {
      const off = Math.abs((street.axis === 'ns' ? u : v) - street.at);
      const along = street.axis === 'ns' ? v : u;
      if (off > street.half + street.pave) continue;
      // A street that ends at a junction ends at the far kerb of the other one.
      if (along < street.from - 6 || along > street.to + 6) continue;
      if (off <= street.half) {
        if (street.median === undefined || off > street.median) return 'road';
        median = true;
      } else {
        pavement = true;
      }
    }
  }
  if (median) return 'median';
  if (pavement) return 'pavement';
  if (Math.abs(v - ALLEY.v) <= ALLEY.half && u >= ALLEY.minU - 1 && u <= ALLEY.maxU + 1) {
    return 'alley';
  }
  return inPark(u, v) ? 'park' : 'yard';
}

export const inRegion = (x: number, z: number): boolean =>
  x >= REGION.minX && x <= REGION.maxX && z >= REGION.minZ && z <= REGION.maxZ;
