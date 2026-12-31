/**
 * The freeways on columns, in numbers: the skyway from US-101 to the Bay Bridge, I-280 to its end
 * at King Street, the Central Freeway to Octavia Boulevard, and their ramps.
 *
 * Everything that is seen, driven on, stood under or run into comes from here, so that no two of
 * them can disagree. Lines and heights are laid by `scripts/freeway/lay.mjs`.
 */

import type { Street, StreetMap } from '../traffic/streets.js';
import { layOverBay } from './bay-line.js';
import { GONE, LINES } from './lines.js';

export const LANE_M = 3.5;
/** From here down a wall of concrete stands under the deck instead of columns, metres. */
export const WALLED_M = 3.6;
export const PARAPET = Object.freeze({ highM: 0.92, wideM: 0.36 });
/** Of a column, half of how thick it is. */
export const columnHalfM = (at: Pick<Station, 'half'>): number => (at.half > 4 ? 0.82 : 0.62);
/** Up here one is on it, from further below it is overhead. */
export const STEP_UP_M = 1.3;

/** What a deck has at its edge: a wall, one for both directions, or the deck beside it. */
export const EDGE = Object.freeze({ wall: 0, median: 1, open: 2 });

export interface Station {
  readonly x: number;
  readonly z: number;
  /** Top of the deck, in the middle. */
  readonly y: number;
  /** Metres along the road. */
  readonly s: number;
  /** The way it is driven, as a unit vector. To the right of it is `(-hz, hx)`. */
  readonly hx: number;
  readonly hz: number;
  readonly ground: number;
  /** Metres up for each metre to the right, at the foot of a ramp on a hill. */
  readonly bank: number;
  /** Half of its width, and what is left of that on either side where decks meet. */
  readonly half: number;
  readonly left: number;
  readonly right: number;
  readonly leftEdge: number;
  readonly rightEdge: number;
  readonly lanes: number;
}

export interface Column {
  /** Metres to the right of the middle. */
  readonly u: number;
  readonly x: number;
  readonly z: number;
  /** Its ground. */
  readonly footY: number;
  readonly isInStreet: boolean;
}

/** A beam across under the deck, and the columns it lies on. */
export interface Bent {
  readonly s: number;
  readonly columns: readonly Column[];
}

export interface Road {
  readonly name: string;
  readonly stations: readonly Station[];
  readonly bents: readonly Bent[];
  /** What comes before it on the ground, and what comes after. */
  readonly lead: readonly { readonly x: number; readonly z: number }[];
  readonly longM: number;
  /** One of the freeways, not a ramp. */
  readonly isMain: boolean;
}

/** From here down a girder is thinner, so that a lorry still gets through below. Metres. */
const LOW_M = 7.5;
/** From the top of a deck to the bottom of its girder. */
export const depthOf = ({ half, y, ground }: Pick<Station, 'half' | 'y' | 'ground'>): number =>
  half <= 3.6
    ? 1.15
    : (half > 5.4 ? 1.7 : 1.35) - 0.45 * Math.min(1, Math.max(0, (LOW_M - (y - ground)) / 1.2));

function read(rows: string): number[][] {
  const last: number[] = [];
  if (rows === '') return [];
  return rows.split(';').map((row) =>
    row.split(' ').map((step, i) => {
      last[i] = (last[i] ?? 0) + Number(step);
      return last[i];
    }),
  );
}

const MAIN = /80|280|101/;

function layOut({ name, stations: rows, bents, lead }: (typeof LINES)[number]): Road {
  const at = read(rows);
  let s = 0;
  const stations = at.map((row, i): Station => {
    const [x = 0, z = 0, y = 0, ground = 0, bank = 0, half = 0, left = 0, right = 0, leftEdge = 0, rightEdge = 0, lanes = 1] = row; // prettier-ignore
    const [a = row, b = row] = [at[Math.max(0, i - 1)], at[Math.min(at.length - 1, i + 1)]];
    const [dx, dz] = [(b[0] ?? 0) - (a[0] ?? 0), (b[1] ?? 0) - (a[1] ?? 0)];
    const run = Math.hypot(dx, dz) || 1;
    if (i > 0) s += Math.hypot(x - (a[0] ?? 0), z - (a[1] ?? 0)) / 100;
    return {
      x: x / 100, z: z / 100, y: y / 100, s, hx: dx / run, hz: dz / run,
      ground: ground / 10, bank: bank / 1000, half: half / 100, left: left / 100,
      right: right / 100, leftEdge, rightEdge, lanes,
    }; // prettier-ignore
  });
  const road = { name, stations, longM: s, isMain: MAIN.test(name) };
  const columnsOf = (row: string): Bent => {
    const [along = 0, ...rest] = row.split(' ').map(Number);
    const here = placeOn(road, along);
    const columns: Column[] = [];
    for (let i = 0; i + 2 < rest.length + 0.5; i += 3) {
      const u = (rest[i] ?? 0) / 10;
      columns.push({
        u,
        x: here.x - here.hz * u,
        z: here.z + here.hx * u,
        footY: here.y + (rest[i + 1] ?? 0) / 10,
        isInStreet: rest[i + 2] === 1,
      });
    }
    return { s: along, columns };
  };
  return {
    ...road,
    bents: bents === '' ? [] : bents.split(';').map(columnsOf),
    lead: read(lead).map(([x = 0, z = 0]) => ({ x: x / 100, z: z / 100 })),
  };
}

type Writable<T> = { -readonly [Key in keyof T]: T[Key] };
/** A station that is written over again and again, for those who ask hundreds of times a frame. */
export interface Spot extends Writable<Station> {
  /** Metres up for each metre along. */
  climb: number;
}
export const askSpot = (): Spot => ({
  x: 0, z: 0, y: 0, s: 0, hx: 0, hz: 1, ground: 0, bank: 0, half: 0, left: 0, right: 0,
  leftEdge: 0, rightEdge: 0, lanes: 1, climb: 0,
}); // prettier-ignore

/** Whether it stands on a wall of concrete there, solid down to the ground. */
export const isWalled = (at: Station): boolean => at.y - at.ground < WALLED_M;

/** A place on a road, everything of a station but its lanes in between two of them. */
export function placeOnto(road: Pick<Road, 'stations'>, s: number, out: Spot): Spot {
  const { stations } = road;
  let [low, high] = [0, Math.max(0, stations.length - 2)];
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if ((stations[mid]?.s ?? Infinity) <= s) low = mid;
    else high = mid - 1;
  }
  const a = stations[low];
  const b = stations[low + 1] ?? a;
  if (a === undefined || b === undefined) throw new Error('a road without stations');
  const long = b.s - a.s || 1;
  const t = Math.min(1, Math.max(0, (s - a.s) / long));
  const hx = a.hx + (b.hx - a.hx) * t;
  const hz = a.hz + (b.hz - a.hz) * t;
  const run = Math.sqrt(hx * hx + hz * hz) || 1;
  const near = t < 0.5 ? a : b;
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.s = a.s + (b.s - a.s) * t;
  out.hx = hx / run;
  out.hz = hz / run;
  out.ground = a.ground + (b.ground - a.ground) * t;
  out.bank = a.bank + (b.bank - a.bank) * t;
  out.half = a.half + (b.half - a.half) * t;
  out.left = a.left + (b.left - a.left) * t;
  out.right = a.right + (b.right - a.right) * t;
  out.leftEdge = near.leftEdge;
  out.rightEdge = near.rightEdge;
  out.lanes = near.lanes;
  out.climb = (b.y - a.y) / long;
  return out;
}
export const placeOn = (road: Pick<Road, 'stations'>, s: number): Station =>
  placeOnto(road, s, askSpot());

export const ROADS: readonly Road[] = Object.freeze(LINES.map(layOut));

const [east, west] = ['E80', 'W80'].map((name) => ROADS.find((road) => road.name === name));
if (east === undefined || west === undefined) throw new Error('no way over the bay');
/** What the skyway goes on to over the water, laid by `./bay-line.ts` and not with the others. */
export const BAY = Object.freeze({
  leaves: east,
  ...layOverBay(placeOn(east, east.longM), placeOn(west, 0)),
  arrives: west,
});
/** Out, round and home, as it is driven. */
const BAY_WAYS: readonly Road[] = [BAY.out, BAY.loop, BAY.back];
/** The ones with lanes, and with the lookout everything that is ground up here. */
export const WAYS: readonly Road[] = Object.freeze([...ROADS, ...BAY_WAYS]);
export const DECKS: readonly Road[] = Object.freeze([...WAYS, BAY.vista]);
export const roadOf = (name: string): Road | null => DECKS.find((road) => road.name === name) ?? null; // prettier-ignore

const CELL_M = 32;
/** The pieces of the roads by the square they lie in. */
const cells = new Map<number, number[]>();
const pieces: Piece[] = [];
interface Piece {
  readonly road: Road;
  readonly a: Station;
  readonly b: Station;
  /** So far beyond its ends it still carries somebody. */
  readonly beforeM: number;
  readonly afterM: number;
}
/** One bridge deck ends where the next begins, over the water: no wheel may find a gap there. */
const SEAM_M = 0.6;
const cellOf = (cx: number, cz: number): number => (cx + 512) * 4096 + cz + 512;
/** Of a piece on either side that still finds it, for whoever asks how near one is. */
const ROUND_M = 12;
for (const road of DECKS) {
  const seamM = BAY_WAYS.includes(road) ? SEAM_M : 0;
  road.stations.forEach((a, i) => {
    const b = road.stations[i + 1];
    if (b === undefined) return;
    const reach = Math.max(a.half, b.half) + ROUND_M;
    const [beforeM, afterM] = [i === 0 ? seamM : 0, i + 2 === road.stations.length ? seamM : 0];
    const n = pieces.push({ road, a, b, beforeM, afterM }) - 1;
    const span = (from: number, to: number): [number, number] => [
      Math.floor((Math.min(from, to) - reach) / CELL_M),
      Math.floor((Math.max(from, to) + reach) / CELL_M),
    ];
    const [x0, x1] = span(a.x, b.x);
    const [z0, z1] = span(a.z, b.z);
    for (let cx = x0; cx <= x1; cx += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        const key = cellOf(cx, cz);
        const there = cells.get(key);
        if (there === undefined) cells.set(key, [n]);
        else there.push(n);
      }
    }
  });
}

/** What stands along the edge between two stations. Only where both are open is there no wall. */
export const edgeOf = (a: Station, b: Station, side: number): number =>
  side < 0 ? Math.min(a.leftEdge, b.leftEdge) : Math.min(a.rightEdge, b.rightEdge);

/** A place on a deck. */
export interface OnDeck {
  road: Road;
  s: number;
  /** Metres to the right of its middle. */
  u: number;
  y: number;
  ground: number;
}

/** Decks that touch have their edges cut to each other. No gap between them may be fallen through. */
const LAP_M = 0.6;

/** Calls `found` with every deck over or under a place, `aroundM` beyond its edges as well. */
export function decksAt(
  x: number,
  z: number,
  found: (at: Readonly<OnDeck>) => void,
  aroundM = 0,
): void {
  const near = cells.get(cellOf(Math.floor(x / CELL_M), Math.floor(z / CELL_M)));
  if (near === undefined) return;
  for (const n of near) {
    const piece = pieces[n];
    if (piece === undefined) continue;
    const { road, a, b, beforeM, afterM } = piece;
    const past = (x - a.x) * a.hx + (z - a.z) * a.hz;
    const left = (x - b.x) * b.hx + (z - b.z) * b.hz;
    if (past < -beforeM || left > afterM || past - left < 1e-6) continue;
    const t = past / (past - left);
    const mx = a.x + (b.x - a.x) * t;
    const mz = a.z + (b.z - a.z) * t;
    const hx = a.hx + (b.hx - a.hx) * t;
    const hz = a.hz + (b.hz - a.hz) * t;
    const u = ((z - mz) * hx - (x - mx) * hz) / Math.hypot(hx, hz);
    const edge = u < 0 ? a.left + (b.left - a.left) * t : a.right + (b.right - a.right) * t;
    const isOpen = edgeOf(a, b, u) === EDGE.open;
    if (Math.abs(u) > edge + aroundM + (isOpen ? LAP_M : 0)) continue;
    // Between two carriageways the outer one is all of it: what was cut off belongs to the other.
    if (edge <= 0 && !isOpen) continue;
    here.road = road;
    here.s = a.s + (b.s - a.s) * t;
    here.u = u;
    here.y = a.y + (b.y - a.y) * t + (a.bank + (b.bank - a.bank) * t) * u;
    here.ground = a.ground + (b.ground - a.ground) * t;
    found(here);
  }
}
const here: OnDeck = { road: ROADS[0] as Road, s: 0, u: 0, y: 0, ground: 0 };

/**
 * The highest deck at a place that somebody with their feet at `y` can be on: the one they are on,
 * or a step above. `null` beside the freeways, and for whoever is under them.
 */
export function floorAt(x: number, z: number, y: number, out: OnDeck): OnDeck | null {
  let isFound = false;
  decksAt(x, z, (at) => {
    if (at.y > y + STEP_UP_M || (isFound && at.y <= out.y)) return;
    isFound = true;
    Object.assign(out, at);
  });
  return isFound ? out : null;
}

/** The lowest underside over somebody's head, or `Infinity`. */
export function ceilingAt(x: number, z: number, headY: number): number {
  let least = Infinity;
  decksAt(x, z, ({ road, s, y }) => {
    const under = y - depthOf(placeOn(road, s));
    if (under > headY && under < least) least = under;
  });
  return least;
}

/** A new, empty answer to ask {@link floorAt} with. */
export const askDeck = (): OnDeck => ({ ...here });

/** No part of any road is outside of this. */
export const BOX = Object.freeze(
  DECKS.flatMap(({ stations }) => stations).reduce(
    (box, { x, z }) => ({
      minX: Math.min(box.minX, x - 20),
      maxX: Math.max(box.maxX, x + 20),
      minZ: Math.min(box.minZ, z - 20),
      maxZ: Math.max(box.maxZ, z + 20),
    }),
    { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity },
  ),
);

/** Metres to the middle of the nearest road, as far as 60. */
export function awayFrom(x: number, z: number, mostM: number): number {
  if (x < BOX.minX - mostM || x > BOX.maxX + mostM || z < BOX.minZ - mostM || z > BOX.maxZ + mostM) return Infinity; // prettier-ignore
  let least = Infinity;
  for (const { stations } of WAYS) {
    // Two stations are never more than 18 m apart, so every other one is near enough.
    for (let i = 0; i < stations.length; i += 2) {
      const at = stations[i];
      if (at !== undefined) least = Math.min(least, Math.hypot(at.x - x, at.z - z));
    }
  }
  return least;
}

type Place = { readonly x: number; readonly z: number };

const gone: readonly (readonly Place[])[] = GONE.map((line) =>
  read(line).map(([x = 0, z = 0]) => ({ x: x / 100, z: z / 100 })),
);

function awayFromLine(points: readonly Place[], { x, z }: Place): number {
  let least = Infinity;
  points.forEach((a, i) => {
    const b = points[i + 1];
    if (b === undefined) return;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.min(
      1,
      Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
    );
    least = Math.min(least, Math.hypot(a.x + dx * t - x, a.z + dz * t - z));
  });
  return least;
}

/** The map draws a road where it is within this, metres. */
const SAME_M = 5;
/** Both run the same way, or one only passes under the other. */
const ALONG = 0.8;
/** So high above the street the foot of a ramp takes over from it, metres. */
const HIDDEN_M = 0.4;

/** From where to where a road has left the streets it begins and ends on. */
const upOn = new Map<Road, readonly [number, number]>(
  ROADS.map((road) => {
    const up = road.stations.filter(({ y, ground }) => y - ground > HIDDEN_M);
    return [road, [up[0]?.s ?? Infinity, up.at(-1)?.s ?? 0]];
  }),
);

/**
 * Whether tarmac that the map lays on the ground here, going by `(hx, hz)`, is up on columns or gone
 * altogether. The city's streets are drawn over whatever lies just above them, so from high up one
 * would come through the foot of a ramp if it went on under it.
 */
export function isLifted(at: Place, hx: number, hz: number): boolean {
  let is = false;
  const mark = ({ road, s, u }: Readonly<OnDeck>): void => {
    const [from, to] = upOn.get(road) ?? [0, 0];
    if (is || Math.abs(u) > SAME_M || s < from || s > to) return;
    const along = placeOn(road, s);
    is = Math.abs(along.hx * hx + along.hz * hz) > ALONG;
  };
  decksAt(at.x, at.z, mark, SAME_M);
  return is || gone.some((line) => awayFromLine(line, at) < SAME_M);
}

/** Between the ends of the two decks at the Bay Bridge, one of which begins over the other. */
export const BRIDGE = Object.freeze({ x: 2731, z: -1081 });

/** Whether a street of the map runs on a deck, and not below it. */
export function isDeck({ points }: Pick<Street, 'points'>): boolean {
  const [a, b] = [points[(points.length - 1) >> 1], points[points.length >> 1]];
  if (a === undefined || b === undefined) return false;
  let is = false;
  const [x, y, z] = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
  decksAt(x, z, (at) => (is ||= Math.abs(at.y - y) < 1.2 && at.y - at.ground > 0.4), SAME_M);
  // From one of the two over to the other, for whoever has only the baked streets.
  return is || (y > 25 && Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < 30);
}

/**
 * The map for whoever sends cars over it: without the decks, which have a flow of their own, and
 * without the streets that only led to one. Those that come from one stay: there the flow lets its
 * cars out into the town.
 */
export function withoutDecks(map: StreetMap): StreetMap {
  let streets = map.streets.filter((street) => !isDeck(street));
  if (streets.length === map.streets.length) return map;
  const goesOn = (from: readonly Street[]): Set<number> =>
    new Set(from.flatMap(({ from: a, to: b, oneWay }) => (oneWay ? [a] : [a, b])));
  const had = goesOn(map.streets);
  for (;;) {
    const has = goesOn(streets);
    const kept = streets.filter(({ to, oneWay }) => !oneWay || !had.has(to) || has.has(to));
    if (kept.length === streets.length) return { ...map, streets };
    streets = kept;
  }
}
