/**
 * The streets traffic uses: junctions, and the lines between them.
 *
 * Both worlds come from one baked file each (`scripts/traffic/bake-lanes.mjs`). Roads that
 * another layer lays at run time, like the freeway to the airport, are joined on afterwards, so
 * a car can leave the city by one and come back by the other.
 */

import type { RoadLine } from '../runtime/world-layer.js';

export interface StreetPoint {
  readonly x: number;
  readonly z: number;
  /** Height of the road surface. */
  readonly y: number;
}

export interface Junction {
  readonly x: number;
  readonly z: number;
  /** The road goes on from here, and only the map stops. */
  readonly isOpen?: boolean;
}

export interface Street {
  /** Junctions at its two ends, as places in {@link StreetMap.junctions}. */
  readonly from: number;
  readonly to: number;
  /** Kerb to kerb. */
  readonly widthM: number;
  /** Only from `from` to `to`. */
  readonly oneWay: boolean;
  readonly points: readonly StreetPoint[];
  /** Set for a road some layer declared, which says these for itself. */
  readonly lanes?: StreetLanes;
}

export interface StreetLanes {
  readonly each: number;
  readonly widthM: number;
  readonly speedMps: number;
  /** Nobody on it stops at a junction, and whoever crosses it waits. See `highway-map.ts`. */
  readonly isHighway?: boolean;
  /** Where the lanes lie at one end of it, and over how much road they come back to their own. */
  readonly taper?: {
    readonly at: 'start' | 'end';
    readonly offsets: readonly number[];
    readonly overM: number;
  };
}

export interface StreetMap {
  readonly junctions: readonly Junction[];
  readonly streets: readonly Street[];
}

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Slower than out on the way to the airport: it has bends, and streets that come in from the side. */
const FREEWAY_MPS = 20;

/** As many as `render/sf-shader.ts` paints on one that wide, and nobody on them stops. */
function freewayLanes(widthM: number): StreetLanes {
  const each = Math.max(1, Math.floor(widthM / 3.4 + 0.05));
  return { each, widthM: widthM / each, speedMps: FREEWAY_MPS, isHighway: true };
}

/** Unpacks what `scripts/traffic/bake-lanes.mjs` wrote. See `encode` there for the format. */
export function decodeStreets(text: string): StreetMap {
  let at = 0;
  const number = (): number => {
    let value = 0;
    let scale = 1;
    let digit: number;
    do {
      digit = at < text.length ? DIGITS.indexOf(text.charAt(at)) : -1;
      if (digit < 0) throw new Error('The street file is cut short.');
      at += 1;
      value += (digit % 32) * scale;
      scale *= 32;
    } while (digit >= 32);
    return value % 2 === 1 ? -(value - 1) / 2 : value / 2;
  };
  const list = <T>(make: () => T): T[] => Array.from({ length: number() }, make);

  let x = 0;
  let z = 0;
  let y = 0;
  const move = (): void => {
    x += number();
    z += number();
  };
  const junctions = list((): Junction => {
    move();
    return { x: x / 10, z: z / 10 };
  });
  const streets = list((): Street => {
    const from = number();
    const to = number();
    const widthM = number() / 10;
    const flags = number();
    const points = list((): StreetPoint => {
      move();
      y += number();
      return { x: x / 10, z: z / 10, y: y / 20 };
    });
    const street = { from, to, widthM, oneWay: flags % 2 === 1, points };
    return flags < 2 ? street : { ...street, lanes: freewayLanes(widthM) };
  });
  return { junctions, streets };
}

/** A declared road that ends this near a junction runs into it. */
const JOIN_M = 28;
/** And this near the middle of a street, it makes a junction there. */
const MEET_M = 8;
/** Cut any nearer its end than this, a street leaves a stump nobody could stop on. */
const STUMP_M = 25;

/**
 * Tarmac of the model beside the freeway, which `world/sf-source.ts` lays again as a street: the bake
 * leaves out the rest of what is there.
 */
export const SLIP_ROAD: RoadLine = Object.freeze({
  points: Object.freeze([
    { x: 1209, z: 1814 },
    { x: 1209, z: 1795 },
    { x: 1213, z: 1775 },
    { x: 1218, z: 1757 },
    { x: 1219, z: 1746 },
    { x: 1214, z: 1736 },
    { x: 1206, z: 1730 },
    { x: 1198, z: 1728 },
  ]),
  lanesEachWay: 1,
  laneWidthM: 3.6,
  speedMps: 10,
});

const SAMPLE_M = 10;

function lengthOf(points: readonly StreetPoint[]): number {
  let sum = 0;
  points.forEach((point, i) => {
    const before = points[i - 1] ?? point;
    sum += Math.hypot(point.x - before.x, point.z - before.z);
  });
  return sum;
}

/** The map with every declared road added, joined on wherever it ends beside a junction. */
export function withRoadLines(
  map: StreetMap,
  roads: readonly RoadLine[],
  heightAt: (x: number, z: number) => number,
): StreetMap {
  if (roads.length === 0) return map;
  const junctions = [...map.junctions];
  const streets = [...map.streets];
  const junctionAt = (point: Junction): number => {
    let best = -1;
    let bestM = JOIN_M;
    junctions.forEach((junction, index) => {
      // Nearly all of the city is too far off one way alone, and `hypot` is slow in Safari.
      if (Math.abs(junction.x - point.x) >= bestM) return;
      const away = Math.hypot(junction.x - point.x, junction.z - point.z);
      if (away < bestM) {
        best = index;
        bestM = away;
      }
    });
    if (best >= 0) return best;
    const isMet = split(point);
    junctions.push({ x: point.x, z: point.z, isOpen: !isMet });
    return junctions.length - 1;
  };
  /** Cuts a street in two at the junction about to be added, if one passes through it. */
  function split({ x, z }: Junction): boolean {
    for (const [index, street] of streets.entries()) {
      const { points } = street;
      if (street.lanes !== undefined) continue;
      const near = points.findIndex(
        (point) => Math.abs(point.x - x) < MEET_M && Math.hypot(point.x - x, point.z - z) < MEET_M,
      );
      if (near < 0) continue;
      const before = points.slice(0, near + 1);
      const after = points.slice(near);
      if (lengthOf(before) < STUMP_M || lengthOf(after) < STUMP_M) continue;
      streets[index] = { ...street, to: junctions.length, points: before };
      streets.push({ ...street, from: junctions.length, points: after });
      return true;
    }
    return false;
  }

  for (const road of roads) {
    const first = road.points[0];
    const last = road.points[road.points.length - 1];
    if (first === undefined || last === undefined || road.points.length < 2) continue;
    const points: StreetPoint[] = [];
    const add = (x: number, z: number): void => {
      points.push({ x, z, y: heightAt(x, z) });
    };
    add(first.x, first.z);
    for (let i = 1; i < road.points.length; i += 1) {
      const a = road.points[i - 1];
      const b = road.points[i];
      if (a === undefined || b === undefined) continue;
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / SAMPLE_M));
      for (let step = 1; step <= steps; step += 1) {
        add(a.x + ((b.x - a.x) * step) / steps, a.z + ((b.z - a.z) * step) / steps);
      }
    }
    const from = junctionAt(first);
    const to = junctionAt(last);
    // A loop back to its own start is a road like any other, but it needs two ends to be one.
    if (from === to && points.length < 4) continue;
    streets.push({
      from,
      to,
      widthM: road.lanesEachWay * road.laneWidthM * (road.oneWay === true ? 1 : 2),
      oneWay: road.oneWay === true,
      points,
      lanes: {
        each: road.lanesEachWay,
        widthM: road.laneWidthM,
        speedMps: road.speedMps,
        ...(road.startsAt === undefined ? {} : { taper: { at: 'start', ...road.startsAt } }),
      },
    });
  }
  return { junctions, streets };
}
