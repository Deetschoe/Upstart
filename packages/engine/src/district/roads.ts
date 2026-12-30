/** The district's streets as lines for traffic, and its pavements as lines for people. */

import { ALLEY as ALLEY_WALK, PAVEMENT, STREET } from '../people/walk-kinds.js';
import type { RoadLine } from '../runtime/world-layer.js';

import { ALLEY, BAKE_SHIFT, CROSSINGS, STRETCHES, toWorld, type Street } from './plan.js';
import { PATHS } from './park-plan.js';

export const LANE_M = 3.5;
/** A carriageway of Dolores is one wide lane, and the grass is between the two. */
const DOLORES_LANE_M = 13;
const SPEED_MPS = 10;
/** Where the city's own lines come to an end above us, by the street that goes on from there. */
const NORTH_ENDS: Readonly<Record<string, readonly [number, number]>> = Object.freeze({
  Church: [-816.5, 1870.8],
  Dolores: [-608.9, 1856.4],
  Guerrero: [-417.6, 1839],
  Valencia: [-217, 1867.1],
});
/** Beside the bake they end at its south edge, in its own metres, and 18th at its west one. */
const BAKE_ENDS: Readonly<Record<string, readonly [number, number]>> = Object.freeze({
  Guerrero: [-393.5, 1998],
  Valencia: [-198.9, 1998],
  '18th': [-498, 1976.1],
});
/** How far down a street that runs on out of the district its cars still go. */
const RUN_ON_M = 30;

let lines: readonly RoadLine[] | null = null;
let besideLines: readonly RoadLine[] | null = null;

function build(beside: boolean): readonly RoadLine[] {
  const found: RoadLine[] = [];
  const at = (street: Street, along: number): { x: number; z: number } => {
    const [x, z] = street.axis === 'ns' ? toWorld(street.at, along) : toWorld(along, street.at);
    return beside ? { x: x + BAKE_SHIFT.x, z: z + BAKE_SHIFT.z } : { x, z };
  };
  for (const { street, from, to, first, last } of STRETCHES) {
    if (street.lane === true) continue;
    const ends = beside ? BAKE_ENDS : NORTH_ENDS;
    const met = ends[street.name];
    const b = last === null ? at(street, to - RUN_ON_M) : at(street, last.at);
    let a = first === null ? at(street, from + RUN_ON_M) : at(street, first.at);
    let end = b;
    if (beside) {
      // What the bake has already is the bake's: only what lies wholly outside it is added.
      const inBake = (p: { x: number; z: number }): boolean => p.x > -497 && p.z < 1997;
      if (inBake(a) && inBake(b)) continue;
      if (inBake(a)) {
        if (met === undefined) continue;
        a = { x: met[0], z: met[1] };
      } else if (inBake(b)) {
        if (met === undefined) continue;
        end = { x: met[0], z: met[1] };
      }
    } else if (first === null && street.axis === 'ns') {
      if (met === undefined) continue;
      a = { x: met[0], z: met[1] };
    }
    found.push(
      Object.freeze({
        points: Object.freeze([a, end]),
        lanesEachWay: 1,
        laneWidthM: street.median === undefined ? LANE_M : DOLORES_LANE_M,
        speedMps: SPEED_MPS,
      }),
    );
  }
  return Object.freeze(found);
}

/** In the city, joined to the ends of the streets the model has. */
export function districtRoads(): readonly RoadLine[] {
  return (lines ??= build(false));
}
/** Beside the baked blocks, in their metres. */
export function besideRoads(): readonly RoadLine[] {
  return (besideLines ??= build(true));
}

export interface Pavements {
  /** `x, z, x, z`, as `people/walks.ts` has them. */
  readonly points: readonly number[];
  readonly links: readonly number[];
}

/** Where people walk beside the baked blocks: both pavements of every street, and the park. */
export function besidePavements(isHere: (x: number, z: number) => boolean): Pavements {
  const points: number[] = [];
  const links: number[] = [];
  const known = new Map<string, number>();
  const point = (u: number, v: number): number | null => {
    const key = `${u.toFixed(1)} ${v.toFixed(1)}`;
    const there = known.get(key);
    if (there !== undefined) return there;
    const [x, z] = toWorld(u, v);
    if (!isHere(x, z)) return null;
    const index = points.length / 2;
    points.push(x + BAKE_SHIFT.x, z + BAKE_SHIFT.z);
    known.set(key, index);
    return index;
  };
  /** In steps, so that somebody can come out of any door along it. */
  const walk = (a: readonly [number, number], b: readonly [number, number], kind: number): void => {
    const steps = kind === STREET ? 1 : Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 24)); // prettier-ignore
    let from = point(...a);
    for (let n = 1; n <= steps; n += 1) {
      const to = point(a[0] + ((b[0] - a[0]) * n) / steps, a[1] + ((b[1] - a[1]) * n) / steps);
      if (from !== null && to !== null && from !== to) links.push(from, to, kind);
      from = to;
    }
  };
  /** The middle of a pavement, from the middle of the road. */
  const off = (street: Street): number => street.half + street.pave * 0.58;
  for (const { street, from, to, first, last } of STRETCHES) {
    const start = first === null ? from + 40 : first.at + off(first);
    const end = last === null ? to - 40 : last.at - off(last);
    for (const side of [-1, 1]) {
      const at = street.at + side * off(street);
      if (street.axis === 'ns') walk([at, start], [at, end], PAVEMENT);
      else walk([start, at], [end, at], PAVEMENT);
    }
  }
  for (const { ns, ew } of CROSSINGS) {
    const [du, dv] = [off(ns), off(ew)];
    const corner = (a: number, b: number): readonly [number, number] => [
      ns.at + a * du,
      ew.at + b * dv,
    ];
    walk(corner(-1, -1), corner(1, -1), STREET);
    walk(corner(1, -1), corner(1, 1), STREET);
    walk(corner(1, 1), corner(-1, 1), STREET);
    walk(corner(-1, 1), corner(-1, -1), STREET);
  }
  walk([ALLEY.minU - 0.5, ALLEY.v], [ALLEY.maxU - 1, ALLEY.v], ALLEY_WALK);
  for (const { points: path } of PATHS) {
    for (let n = 0; n + 1 < path.length; n += 1) {
      const a = path[n];
      const b = path[n + 1];
      if (a !== undefined && b !== undefined) walk(a, b, ALLEY_WALK);
    }
  }
  return { points, links };
}
