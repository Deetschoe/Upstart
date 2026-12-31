/**
 * The green signs over the lanes and at the feet of the ramps, with what they say there. Where each
 * hangs is measured from the ramp it is about, so it stays right when a line is laid again.
 */

import type { Point, Steel } from '../bridge/steel.js';
import { pointOn, type Span } from './deck.js';
import { PAINT } from './paint.js';
import { EDGE, PARAPET, ceilingAt, decksAt, placeOn, roadOf, type Station } from './plan.js';
import {
  PANEL_PX,
  PX_A_METRE,
  TAB_PX,
  TAB_WIDE_PX,
  entranceCut,
  guideCut,
  hasTab,
  tabCut,
  type Entrance,
  type GuideName,
  type Paper,
} from './sheet.js';

const PANEL = Object.freeze({ wideM: PANEL_PX.wide / PX_A_METRE, highM: PANEL_PX.high / PX_A_METRE }); // prettier-ignore
const TAB = Object.freeze({ wideM: TAB_WIDE_PX / PX_A_METRE, highM: TAB_PX / PX_A_METRE });
/** From the lanes to the lower edge of a sign. */
export const FREE_M = 5.4;
const TOP_M = FREE_M + PANEL.highM;
/** Two signs side by side need so much. */
const APART_M = 0.35;
const TRUSS_M = 0.85;

/** Signs over a road, so many metres before another one leaves it, or along it. */
interface Wanted {
  readonly road: string;
  readonly before?: string;
  readonly s: number;
  /** From the left to the right. */
  readonly signs: readonly GuideName[];
}

const WANTED: readonly Wanted[] = [
  { road: 'E80', before: 'N101', s: 95, signs: ['golden', 'bridge'] },
  { road: 'E80', before: 'off7', s: 95, signs: ['bridge', 'seventh'] },
  { road: 'E80', before: 'off4', s: 110, signs: ['bridge', 'fourth'] },
  { road: 'E80', s: 2340, signs: ['island', 'bridge'] },
  { road: 'island', s: 70, signs: ['island', 'oaklandShut'] },
  { road: 'island', s: 330, signs: ['vista'] },
  { road: 'from-oakland', s: 90, signs: ['city'] },
  { road: 'W80', before: 'off5', s: 105, signs: ['sanJose', 'fifth'] },
  { road: 'W80', before: 'off8w', s: 110, signs: ['sanJose', 'ninth'] },
  { road: 'W80', before: 'W2N', s: 100, signs: ['sanJose', 'golden'] },
  { road: 'N280', before: 'off6', s: 110, signs: ['sixth', 'king'] },
  { road: 'N280', s: 960, signs: ['ends'] },
  { road: 'S280', s: 1010, signs: ['daly'] },
  { road: 'S101', before: 'C2E', s: 90, signs: ['bridge', 'sanJose'] },
  { road: 'N101', before: 'off9', s: 95, signs: ['golden', 'ninth'] },
  { road: 'N101', before: 'off13', s: 90, signs: ['octavia', 'duboce'] },
];

export interface Gantry {
  readonly road: string;
  readonly at: Station;
  readonly signs: readonly { readonly name: GuideName; readonly u: number }[];
  /** Where it stands on the parapets, metres to the right: one post, or one on either side. */
  readonly posts: readonly number[];
}

function gantryOf({ road: name, before, s: givenS, signs }: Wanted): Gantry | null {
  const road = roadOf(name);
  if (road === null) return null;
  let s = givenS;
  if (before !== undefined) {
    const start = roadOf(before)?.stations[0];
    if (start === undefined) return null;
    const away = (at: Station): number => Math.hypot(at.x - start.x, at.z - start.z);
    s = road.stations.reduce((best, at) => (away(at) < away(best) ? at : best)).s - givenS;
  }
  // A few steps to and fro, where a post finds a parapet and nothing hangs over it.
  for (let step = 0; step < 22; step += 1) {
    const at = placeOn(road, Math.max(4, s + (step % 2 === 0 ? -1 : 1) * Math.ceil(step / 2) * 5));
    const wide = signs.length * PANEL.wideM + (signs.length - 1) * APART_M;
    const [l, r] = [-at.left + PARAPET.wideM / 2, at.right - PARAPET.wideM / 2];
    const posts = [
      ...(at.leftEdge === EDGE.wall ? [l] : []),
      ...(at.rightEdge === EDGE.wall ? [r] : []),
    ];
    if (posts.length === 0) continue;
    const isShut = [l, 0, r].some((u) => {
      const [x, y, z] = pointOn(at, u);
      return ceilingAt(x, z, y + 1) < y + TOP_M + 1.2;
    });
    if (isShut) continue;
    // One alone hangs over the right lanes, which are the ones it is about.
    const middle = signs.length > 1 ? (l + r) / 2 : r - wide / 2 - 0.9;
    const first = Math.min(middle - wide / 2, r - wide - 0.3);
    return {
      road: name,
      at,
      signs: signs.map((sign, n) => ({ name: sign, u: first + PANEL.wideM / 2 + n * (PANEL.wideM + APART_M) })), // prettier-ignore
      posts,
    };
  }
  return null;
}

export const GANTRIES: readonly Gantry[] = Object.freeze(
  WANTED.flatMap((wanted) => gantryOf(wanted) ?? []),
);
export const WANTED_SIGNS = WANTED.length;

export interface Foot {
  readonly road: string;
  readonly at: Station;
  readonly u: number;
  readonly name: Entrance;
}
const FEET: readonly (readonly [road: string, name: Entrance])[] = [
  ['on4', '80 WEST'],
  ['on5', '80 EAST'],
  ['on6', '280 SOUTH'],
  ['S280', '280 SOUTH'],
  ['on8e', '80 EAST'],
  ['on8w', '101 SOUTH'],
  ['on10', '101 SOUTH'],
  ['on13', '101 SOUTH'],
];
/** Small ones on a post, beside where a ramp goes up. */
export const ENTRIES: readonly Foot[] = Object.freeze(
  FEET.flatMap(([name, sign]) => {
    const road = roadOf(name);
    if (road === null) return [];
    for (let s = 3; s < 40; s += 3) {
      const at = placeOn(road, s);
      for (const side of [1, -1]) {
        const u = side * (at.half + 0.7);
        const [x, , z] = pointOn(at, u);
        let isTaken = false;
        decksAt(x, z, (other) => (isTaken ||= other.road !== road), 0.4);
        if (!isTaken) return [{ road: name, at, u, name: sign }];
      }
    }
    return [];
  }),
);

/** A panel over the road, seen by whoever drives along it, and grey from behind. */
function panel(
  steel: Steel,
  paper: Paper,
  at: Station,
  [u0, u1]: readonly [number, number],
  [low, high]: readonly [number, number],
  cut: Parameters<Paper['put']>[4],
): void {
  const spot = (u: number, up: number, ahead: number): Point => {
    const [x, y, z] = pointOn({ ...at, bank: 0 }, u, up);
    return [x + at.hx * ahead, y, z + at.hz * ahead];
  };
  paper.put(spot(u0, low, 0), spot(u1, low, 0), spot(u1, high, 0), spot(u0, high, 0), cut);
  steel.quad(spot(u1, low, 0.05), spot(u0, low, 0.05), spot(u0, high, 0.05), spot(u1, high, 0.05), PAINT.signBack); // prettier-ignore
}

function gantry(steel: Steel, paper: Paper, { at, signs, posts }: Gantry): void {
  const flat = { ...at, bank: 0 };
  const spot = (u: number, up: number, ahead = 0): Point => {
    const [x, y, z] = pointOn(flat, u, up);
    return [x + at.hx * ahead, y, z + at.hz * ahead];
  };
  const least = Math.min(...posts, ...signs.map(({ u }) => u - PANEL.wideM / 2 + 0.6));
  const most = Math.max(...posts, ...signs.map(({ u }) => u + PANEL.wideM / 2 - 0.6));
  const [low, high] = [FREE_M + 0.75, FREE_M + 0.75 + TRUSS_M];
  for (const u of posts) steel.bar(spot(u, 0.4, 0.45), spot(u, high + 0.1, 0.45), 0.42, PAINT.steel, 6); // prettier-ignore
  for (const [up, ahead] of [[low, 0.2], [high, 0.2], [low, 0.8], [high, 0.8]] as const) steel.bar(spot(least, up, ahead), spot(most, up, ahead), 0.13, PAINT.steel, 4); // prettier-ignore
  const bays = Math.max(2, Math.round((most - least) / 1.5));
  for (let n = 0; n < bays; n += 1) {
    const [a, b] = [least + ((most - least) * n) / bays, least + ((most - least) * (n + 1)) / bays];
    for (const ahead of [0.2, 0.8]) steel.bar(spot(a, n % 2 === 0 ? low : high, ahead), spot(b, n % 2 === 0 ? high : low, ahead), 0.07, PAINT.steel, 3); // prettier-ignore
    steel.bar(spot(a, high, 0.2), spot(b, high, 0.8), 0.06, PAINT.steel, 3);
  }
  for (const { name, u } of signs) {
    const half = PANEL.wideM / 2;
    panel(steel, paper, at, [u - half, u + half], [FREE_M, TOP_M], guideCut(name));
    if (!hasTab(name)) continue;
    panel(steel, paper, at, [u + half - TAB.wideM, u + half], [TOP_M, TOP_M + TAB.highM], tabCut(name)); // prettier-ignore
  }
}

function entry(steel: Steel, paper: Paper, { at, u, name }: Foot): void {
  const down = at.ground - at.y;
  const foot = pointOn(at, u, down - 0.3);
  const head = pointOn({ ...at, bank: 0 }, u, down + 3.6);
  steel.bar([foot[0] + at.hx * 0.07, foot[1], foot[2] + at.hz * 0.07], [foot[0] + at.hx * 0.07, head[1], foot[2] + at.hz * 0.07], 0.09, PAINT.steel, 4); // prettier-ignore
  panel(steel, paper, at, [u - 0.5, u + 0.5], [down + 2.3, down + 3.55], entranceCut(name));
}

/** All signs of one stretch. */
export function signsOf(steel: Steel, paper: Paper, { road, from, to }: Span): void {
  const [first, last] = [road.stations[from]?.s ?? 0, road.stations[to]?.s ?? 0];
  const isMine = (one: { readonly road: string; readonly at: Station }): boolean =>
    one.road === road.name && one.at.s >= first && one.at.s < last;
  for (const one of GANTRIES) if (isMine(one)) gantry(steel, paper, one);
  for (const one of ENTRIES) if (isMine(one)) entry(steel, paper, one);
}
