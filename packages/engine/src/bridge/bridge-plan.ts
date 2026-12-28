/**
 * The Golden Gate Bridge as numbers: where it stands, how high, how wide, and what is solid.
 *
 * Everything on it is said in two numbers. `s` is metres along the middle of the road, nought at
 * the south tower and growing northwards, and `off` is metres to the east of that line. The long
 * part over the water is straight. South of the arch over the fort the road bends round to the
 * toll plaza, and there the line is a curve through surveyed points.
 *
 * The places come from OpenStreetMap, the sizes from what the bridge district publishes: a main
 * span of 1,280 m, side spans of 343 m, towers 227 m over the water and 152 over the road.
 * One metre of the game is one metre here to within a thousandth.
 *
 * No three in here, so that the map, the traffic and the tests can read it for nothing.
 */

import type { Blocker } from '../world/blockers.js';

export type Flat = readonly [x: number, z: number];

/** Middle of the south tower, and which way north is along the bridge. */
const SOUTH = Object.freeze({ x: -5165.5, z: -3911 });
const NORTHWARD = Object.freeze({ x: -0.092096, z: -0.99575 });

export const SPAN = Object.freeze({
  south: 0,
  north: 1284,
  /** Where the cables come down to the road, in the pylons on either shore. */
  southEnd: -343,
  northEnd: 1627,
});
/** The arch over the fort stands between two pairs of concrete pylons. */
export const ARCH = Object.freeze({ from: -449, to: -347 });
/** The straight part ends here, and the bend to the toll plaza begins. */
const BEND_S = -460;

export const DECK = Object.freeze({
  /** Half of the carriageway: six lanes. */
  road: 9.5,
  /** The walks lie between the rail along the road and the railing over the water. */
  walkFrom: 10.05,
  walkTo: 13,
  /** The walk is a step higher than the road. */
  curb: 0.16,
  railing: 13.12,
  /** The truss, the ropes and the big cables all stand in this plane. */
  side: 13.7,
  trussDeep: 7.6,
});

export const TOWER = Object.freeze({ top: 227, cable: 223.4, foot: 13 });
/** How the walk goes round a leg of a tower: `s` from the tower's middle, and `off`. */
export const BULGE: readonly Flat[] = Object.freeze([
  Object.freeze([-10.6, DECK.railing] as const),
  Object.freeze([-9.2, 16.4] as const),
  Object.freeze([-6.4, 19.3] as const),
  Object.freeze([6.4, 19.3] as const),
  Object.freeze([9.2, 16.4] as const),
  Object.freeze([10.6, DECK.railing] as const),
]);
/** One leg at the height of the road. */
export const LEG = Object.freeze({ halfAlong: 5.7, from: 10.45, to: 17 });

/** Two ropes hang here, and again every so often. */
export const ROPE_M = 15.24;
export const LAMP_M = ROPE_M * 3;

/** The middle of the road from the end of the straight part to beyond the toll booths. */
const BEND: readonly Flat[] = Object.freeze([
  [-5123.1, -3452.9], [-5120.7, -3425.5], [-5117.4, -3401.6], [-5112.2, -3378.2],
  [-5104.4, -3353.9], [-5093.2, -3327.2], [-5079.9, -3302.5], [-5063.6, -3276.7],
  [-5045.5, -3249.5], [-5025.5, -3217], [-5000.5, -3181], [-4971, -3146],
  [-4948, -3121], [-4925, -3098],
] as const); // prettier-ignore
const BEND_STEP_M = 4;

interface Knot {
  readonly s: number;
  readonly x: number;
  readonly z: number;
  /** Eastwards across the road. */
  readonly ex: number;
  readonly ez: number;
}

/** A smooth line through the points of the bend, every few metres, going south. */
function bendKnots(): readonly Knot[] {
  const line: Flat[] = [];
  const at = (i: number): Flat => {
    const point = BEND[i];
    if (point !== undefined) return point;
    const [a, b] = i < 0 ? [BEND[0], BEND[1]] : [BEND[BEND.length - 1], BEND[BEND.length - 2]];
    return [2 * (a?.[0] ?? 0) - (b?.[0] ?? 0), 2 * (a?.[1] ?? 0) - (b?.[1] ?? 0)];
  };
  for (let i = 0; i + 1 < BEND.length; i += 1) {
    const [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / BEND_STEP_M);
    for (let n = i === 0 ? 0 : 1; n <= steps; n += 1) {
      const t = n / steps;
      const mix = (k: 0 | 1): number =>
        0.5 *
        (2 * a[k] +
          (b[k] - p[k]) * t +
          (2 * p[k] - 5 * a[k] + 4 * b[k] - q[k]) * t * t +
          (3 * a[k] - p[k] - 3 * b[k] + q[k]) * t * t * t);
      line.push([mix(0), mix(1)]);
    }
  }
  let s = BEND_S;
  return line.map(([x, z], i) => {
    const before = line[Math.max(0, i - 1)] ?? [x, z];
    const after = line[Math.min(line.length - 1, i + 1)] ?? [x, z];
    if (i > 0) s -= Math.hypot(x - before[0], z - before[1]);
    // The line runs south, and north along it is the other way.
    const [nx, nz] = [before[0] - after[0], before[1] - after[1]];
    const long = Math.hypot(nx, nz) || 1;
    return Object.freeze({ s, x, z, ex: -nz / long, ez: nx / long });
  });
}
const KNOTS = Object.freeze(bendKnots());

/** Where the road of the bridge begins in the south, and where it is lost in the fog. */
export const ROAD_S = Object.freeze({ from: KNOTS[KNOTS.length - 1]?.s ?? BEND_S, to: 1796 });
/** The walk on the east side is open from here. */
export const WALK_S = Object.freeze({ from: -672, to: 1700 });
/** From here on both sides are earth, and the rails end. */
export const NORTH_LAND_S = 1700;
/** From here on, going south, the road lies on the hill. */
export const SOUTH_LAND_S = -640;
export const TOLL_S = -800;

const smooth = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const PLAZA_Y = 54.9;
const MID_S = SPAN.north / 2;
const TOWER_Y = 75;
const MID_Y = 79.5;
const CREST = (MID_Y - TOWER_Y) / (MID_S * MID_S);
const BANK_SLOPE = 0.0346;
const BANK_Y = 66.7;

/** How high the road is. It rises to the middle of the span and falls away on both sides. */
export function deckY(s: number): number {
  const fromMid = Math.abs(s - MID_S);
  if (fromMid <= MID_S) return MID_Y - CREST * fromMid * fromMid;
  const beyond = fromMid - MID_S;
  const slope = 2 * CREST * MID_S;
  const shore = -SPAN.southEnd;
  if (beyond <= shore) {
    const bend = (TOWER_Y - slope * shore - BANK_Y) / (shore * shore);
    return TOWER_Y - slope * beyond - bend * beyond * beyond;
  }
  const down = BANK_Y - BANK_SLOPE * (beyond - shore);
  if (s > MID_S) return Math.max(down, 63.9 - 0.004 * (beyond - shore - 80));
  // Rounded off where it meets the level of the plaza.
  const over = down - PLAZA_Y;
  const soft = 1.1;
  return PLAZA_Y + (over + Math.sqrt(over * over + 4 * soft * soft)) / 2;
}

/** Metres of the world for a place on the bridge. */
export function placeAt(s: number, off: number): Flat {
  if (s >= BEND_S) {
    return [
      SOUTH.x + NORTHWARD.x * s - NORTHWARD.z * off,
      SOUTH.z + NORTHWARD.z * s + NORTHWARD.x * off,
    ];
  }
  let low = 0;
  let high = KNOTS.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if ((KNOTS[mid]?.s ?? 0) >= s) low = mid;
    else high = mid;
  }
  const [a, b] = [KNOTS[low], KNOTS[high]];
  if (a === undefined || b === undefined) return [SOUTH.x, SOUTH.z];
  // Beyond the last of them it goes straight on.
  const t = (a.s - s) / (a.s - b.s);
  const ex = a.ex + (b.ex - a.ex) * Math.min(1, t);
  const ez = a.ez + (b.ez - a.ez) * Math.min(1, t);
  return [a.x + (b.x - a.x) * t + ex * off, a.z + (b.z - a.z) * t + ez * off];
}

export type At = readonly [x: number, y: number, z: number];

/** A place on the bridge, `up` over the road there. */
export const on = (s: number, off: number, up = 0): At => {
  const [x, z] = placeAt(s, off);
  return [x, deckY(s) + up, z];
};
/** The same at a height over the water. */
export const over = (s: number, off: number, y: number): At => {
  const [x, z] = placeAt(s, off);
  return [x, y, z];
};

/** Which way north along the bridge is, as a heading: 0 is south and a quarter turn is east. */
export function headingAt(s: number): number {
  const [ax, az] = placeAt(s - 1, 0);
  const [bx, bz] = placeAt(s + 1, 0);
  return Math.atan2(bx - ax, bz - az);
}

export interface OnBridge {
  s: number;
  off: number;
}
const found: OnBridge = { s: 0, off: 0 };

/** Nothing of the bridge is outside of this. */
export const BRIDGE_BOX = Object.freeze({ minX: -5420, maxX: -4880, minZ: -5740, maxZ: -3070 });

/** Where a place of the world is on the bridge, or `null` far from it. One object, rewritten. */
export function onBridge(x: number, z: number): Readonly<OnBridge> | null {
  if (x < BRIDGE_BOX.minX || x > BRIDGE_BOX.maxX || z < BRIDGE_BOX.minZ || z > BRIDGE_BOX.maxZ) {
    return null;
  }
  const [dx, dz] = [x - SOUTH.x, z - SOUTH.z];
  const s = dx * NORTHWARD.x + dz * NORTHWARD.z;
  if (s >= BEND_S) {
    found.s = s;
    found.off = -dx * NORTHWARD.z + dz * NORTHWARD.x;
    return found;
  }
  let best = Infinity;
  for (let i = 0; i + 1 < KNOTS.length; i += 1) {
    const [a, b] = [KNOTS[i], KNOTS[i + 1]];
    if (a === undefined || b === undefined) break;
    const [lx, lz] = [b.x - a.x, b.z - a.z];
    const t = Math.min(1, Math.max(0, ((x - a.x) * lx + (z - a.z) * lz) / (lx * lx + lz * lz)));
    const [px, pz] = [x - a.x - lx * t, z - a.z - lz * t];
    const away = px * px + pz * pz;
    if (away >= best) continue;
    best = away;
    found.s = a.s + (b.s - a.s) * t;
    found.off = px * (a.ex + (b.ex - a.ex) * t) + pz * (a.ez + (b.ez - a.ez) * t);
  }
  return found;
}

/** How far out the railing is on either side, round the legs of the towers too. */
export function railingAt(s: number): number {
  const fromTower = Math.min(Math.abs(s - SPAN.south), Math.abs(s - SPAN.north));
  for (let i = BULGE.length / 2; i + 1 < BULGE.length; i += 1) {
    const [a, b] = [BULGE[i], BULGE[i + 1]];
    if (a === undefined || b === undefined || fromTower > b[0]) continue;
    if (fromTower <= a[0]) return a[1];
    return a[1] + ((b[1] - a[1]) * (fromTower - a[0])) / (b[0] - a[0]);
  }
  return DECK.railing;
}

/** Beyond the bridge itself the road widens for the booths, and there is no walk along it. */
export function roadHalfAt(s: number): number {
  return DECK.road + 13 * smooth(-715, -770, s);
}

export type BridgePart = 'road' | 'pavement';

/** What of the bridge is at a place, `null` beside it. */
export function partAt({ s, off }: Readonly<OnBridge>): BridgePart | null {
  if (s < ROAD_S.from || s > ROAD_S.to) return null;
  const out = Math.abs(off);
  if (out <= roadHalfAt(s)) return 'road';
  return s >= WALK_S.from && s <= WALK_S.to && out <= railingAt(s) ? 'pavement' : null;
}

/** The height of what one stands on there. */
export const floorY = (s: number, part: BridgePart): number =>
  deckY(s) + (part === 'pavement' ? DECK.curb : 0);

/** The big cable over a place on the bridge, `null` where there is none. */
export function cableY(s: number): number | null {
  if (s < SPAN.southEnd || s > SPAN.northEnd) return null;
  if (s >= SPAN.south && s <= SPAN.north) {
    const t = (s - MID_S) / MID_S;
    const low = MID_Y + 3.4;
    return low + (TOWER.cable - low) * t * t;
  }
  const u = (s < 0 ? -s : s - SPAN.north) / -SPAN.southEnd;
  const end = BANK_Y + 3.6;
  return TOWER.cable - (TOWER.cable - end) * u - 44 * u * (1 - u);
}

/** Every rope but those the towers and the pylons stand in the place of. */
export const ROPES: readonly number[] = Object.freeze(
  [
    ...spaced(SPAN.southEnd, SPAN.south),
    ...spaced(SPAN.south, SPAN.north),
    ...spaced(SPAN.north, SPAN.northEnd),
  ].flat(),
);
function spaced(from: number, to: number): number[] {
  const count = Math.round((to - from) / ROPE_M);
  return Array.from({ length: count - 1 }, (_, n) => from + ((to - from) * (n + 1)) / count);
}

/** The lamps stand in pairs, one on either side of the road. */
export const LAMPS: readonly number[] = Object.freeze(
  Array.from({ length: Math.floor((1690 + 690) / LAMP_M) }, (_, n) => -690 + LAMP_M * n).filter(
    (s) => [SPAN.south, SPAN.north].every((tower) => Math.abs(s - tower) > 9),
  ),
);

/** The middle of the road, for the traffic. */
export const BRIDGE_ROAD = Object.freeze({
  points: Object.freeze(
    [
      ...Array.from(
        { length: Math.floor((BEND_S - ROAD_S.from) / 12) },
        (_, n) => ROAD_S.from + n * 12,
      ),
      ...Array.from(
        { length: Math.floor((ROAD_S.to - BEND_S) / 60) + 1 },
        (_, n) => BEND_S + n * 60,
      ),
    ].map((s) => {
      const [x, z] = placeAt(s, 0);
      return Object.freeze({ x, z });
    }),
  ),
  lanesEachWay: 3,
  laneWidthM: 3.05,
  /** Forty-five miles an hour. */
  speedMps: 20,
});

/** Where the map puts somebody down: at the head of the walk, looking along it. */
export const WALK_START = Object.freeze(
  ((): { x: number; z: number; headingRad: number } => {
    const [x, z] = placeAt(-628, 11.6);
    return { x, z, headingRad: headingAt(-622) };
  })(),
);

/** A coin telescope, at the railing of the walk: where it stands and what it is left aimed at. */
export interface Glass {
  readonly s: number;
  readonly off: number;
  readonly aimX: number;
  readonly aimY: number;
  readonly aimZ: number;
}
export const GLASSES: readonly Glass[] = Object.freeze([
  // The island with the lighthouse.
  Object.freeze({ s: 3.4, off: 18.7, aimX: -330, aimY: 34, aimZ: -5330 }),
  // The city.
  Object.freeze({ s: -3.4, off: 18.7, aimX: 1390, aimY: 120, aimZ: -1500 }),
  Object.freeze({ s: 640, off: 12.55, aimX: 1390, aimY: 120, aimZ: -1500 }),
]);

// -- What is solid --------------------------------------------------------------------------------

/** How high a rail stops somebody. The outer one more than a jump, or people would be lost. */
const RAILING_STOPS_M = 1.5;
/** Over the rail along the road one can jump. */
const GUARD_STOPS_M = 0.8;
const PIECE_M = 24;

/** A thin wall along a line of the bridge. The open side of an outline is on the right of its way. */
export function wall(
  points: readonly (readonly [s: number, off: number])[],
  maxY: number,
): Blocker {
  const flat = points.map(([s, off]) => placeAt(s, off));
  const area = flat.reduce((sum, [x, z], i) => {
    const [nx, nz] = flat[(i + 1) % flat.length] ?? [x, z];
    return sum + x * nz - nx * z;
  }, 0);
  const ring = area < 0 ? flat : [...flat].reverse();
  const outline = new Float64Array(ring.length * 4);
  ring.forEach(([x, z], i) => {
    const [toX, toZ] = ring[(i + 1) % ring.length] ?? [x, z];
    outline.set([x, z, toX, toZ], i * 4);
  });
  const xs = ring.map(([x]) => x);
  const zs = ring.map(([, z]) => z);
  return Object.freeze({
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
    maxY,
    outline,
  });
}

const along = (
  from: readonly [number, number],
  to: readonly [number, number],
  thick: number,
  up: number,
): Blocker => {
  const [s0, o0] = from;
  const [s1, o1] = to;
  const outwards = o0 + o1 > 0 ? thick : -thick;
  // A little longer than it is, so that two of them leave no gap between them.
  const over = Math.sign(s1 - s0) * 0.12;
  const top = Math.max(deckY(s0), deckY(s1)) + up;
  return wall([[s0 - over, o0], [s1 + over, o1], [s1 + over, o1 + outwards], [s0 - over, o0 + outwards]], top); // prettier-ignore
};

function solids(): readonly Blocker[] {
  const all: Blocker[] = [];
  const towers = [SPAN.south, SPAN.north];
  for (const side of [-1, 1]) {
    for (let s = WALK_S.from; s < WALK_S.to; s += PIECE_M) {
      const to = Math.min(WALK_S.to, s + PIECE_M);
      // The straight railing stops where it goes out round a tower.
      let pieces: readonly (readonly [number, number])[] = [[s, to]];
      for (const tower of towers) {
        const [gapFrom, gapTo] = [tower - 10.6, tower + 10.6];
        pieces = pieces.flatMap(([a, b]): (readonly [number, number])[] =>
          b <= gapFrom || a >= gapTo
            ? [[a, b]]
            : [
                ...(a < gapFrom ? [[a, gapFrom] as const] : []),
                ...(b > gapTo ? [[gapTo, b] as const] : []),
              ],
        );
      }
      for (const [a, b] of pieces) {
        all.push(along([a, side * DECK.railing], [b, side * DECK.railing], 0.5, RAILING_STOPS_M));
      }
      all.push(along([s, side * (DECK.road + 0.1)], [to, side * (DECK.road + 0.1)], 0.42, GUARD_STOPS_M)); // prettier-ignore
    }
    for (const tower of towers) {
      for (let i = 0; i + 1 < BULGE.length; i += 1) {
        const [a, b] = [BULGE[i], BULGE[i + 1]];
        if (a === undefined || b === undefined) continue;
        const [from, to] = [
          [tower + a[0], side * a[1]],
          [tower + b[0], side * b[1]],
        ] as const;
        const isAlong = Math.abs(a[1] - b[1]) < 0.01;
        // Those that lean in are given their thickness along the bridge.
        if (isAlong) all.push(along(from, to, 0.5, RAILING_STOPS_M));
        else {
          const push = a[0] < 0 ? -0.5 : 0.5;
          const top = deckY(tower) + RAILING_STOPS_M;
          all.push(wall([from, to, [to[0] + push, to[1] + side * 0.35], [from[0] + push, from[1] + side * 0.35]], top)); // prettier-ignore
        }
      }
      const { halfAlong, from, to } = LEG;
      all.push(
        wall(
          [
            [tower - halfAlong, side * from],
            [tower + halfAlong, side * from],
            [tower + halfAlong, side * to],
            [tower - halfAlong, side * to],
          ],
          TOWER.top,
        ),
      );
    }
  }
  for (const { s, off } of GLASSES) {
    all.push(
      wall(
        [
          [s - 0.2, off - 0.2],
          [s + 0.2, off - 0.2],
          [s + 0.2, off + 0.2],
          [s - 0.2, off + 0.2],
        ],
        deckY(s) + 1.5,
      ),
    );
  }
  return all;
}

let made: readonly Blocker[] | null = null;
/** Every rail and every leg. Made the first time somebody is near enough to walk into one. */
export function bridgeSolids(): readonly Blocker[] {
  made ??= Object.freeze(solids());
  return made;
}

/** Along the bridge, for somebody over the water beside it. */
export const nearestS = (z: number): number => (z - SOUTH.z) / NORTHWARD.z;
