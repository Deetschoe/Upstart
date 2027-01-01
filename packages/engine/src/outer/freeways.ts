/**
 * Which streets of the city round the model are freeways.
 *
 * The bake lays them like any other street, with pavements, crossings and street trees. The map the
 * traffic drives by knows better, so what is drawn of them is marked here as its square lands, and
 * whatever stands along a street asks here before it stands beside one.
 */
import { loadStreetMap } from '../traffic/street-maps.js';
import type { Street } from '../traffic/streets.js';
import { FLAG_CM, ROAD_FLAG } from '../world/sf-roads.js';
import { FOOT_Z } from './ground.js';

/** The ones north of here stand on columns and are `freeway/`'s. */
export const FREEWAYS_FROM_Z = 1800;
/** How far from the middle of the widest one anybody asks. */
const REACH_M = 15;
const CELL_M = 32;
/** What the plan gives a one-way street beside its lanes, half on each side: see the bake. */
const SHOULDER_M = 2.3;
const SAME_M = 0.35;

const ROAD = 5;
const PAVEMENT = 9;

export interface Freeways {
  /** Whether one of them passes as `test` wants it: how far off its middle is, and half its lanes. */
  some(x: number, z: number, test: (awayM: number, halfM: number) => boolean): boolean;
}

const cellOf = (x: number, z: number): number =>
  (Math.floor(x / CELL_M) + 1024) * 4096 + Math.floor(z / CELL_M) + 1024;

export function createFreeways(streets: readonly Street[]): Freeways {
  const cells = new Map<number, number[]>();
  const pieces: number[] = [];
  for (const { lanes, points, widthM } of streets) {
    if (lanes?.isHighway !== true) continue;
    points.forEach((b, i) => {
      const a = points[i - 1];
      if (a === undefined || Math.min(a.z, b.z) < FREEWAYS_FROM_Z) return;
      const piece = pieces.push(a.x, a.z, b.x - a.x, b.z - a.z, widthM / 2) - 5;
      for (let x = Math.min(a.x, b.x) - REACH_M; x < Math.max(a.x, b.x) + REACH_M + CELL_M; x += CELL_M) {
        for (let z = Math.min(a.z, b.z) - REACH_M; z < Math.max(a.z, b.z) + REACH_M + CELL_M; z += CELL_M) {
          const cell = cellOf(x, z);
          const list = cells.get(cell);
          if (list === undefined) cells.set(cell, [piece]);
          else list.push(piece);
        }
      }
    }); // prettier-ignore
  }
  return {
    some(x, z, test) {
      return (cells.get(cellOf(x, z)) ?? []).some((piece) => {
        const [ax = 0, az = 0, dx = 0, dz = 0, halfM = 0] = pieces.slice(piece, piece + 5);
        const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
        const on = Math.min(1, Math.max(0, t));
        return test(Math.hypot(ax + dx * on - x, az + dz * on - z), halfM);
      });
    },
  };
}

let here: Freeways | null = null;
let asked: Promise<Freeways | null> | null = null;

/** Asks for them, and never fails: without the map they are streets like all the others. */
export function askFreeways(): Promise<Freeways | null> {
  asked ??= loadStreetMap('city').then(
    ({ streets }) => (here = createFreeways(streets)),
    () => (asked = null),
  );
  return asked;
}

/** On one or right beside it, as far as is known by now. */
export function isByFreeway(x: number, z: number, besideM = 3.5): boolean {
  if (here === null || z < FREEWAYS_FROM_Z) return false;
  return here.some(x, z, (awayM, halfM) => awayM < halfM + SHOULDER_M + besideM);
}

/** Where nobody puts a bin out: along a freeway, and on the open land south of the city. */
export function isOffTheRound(x: number, z: number): boolean {
  return z > FOOT_Z || isByFreeway(x, z);
}

/**
 * Marks the tar and the edges of the freeways among the corners of a square. A street that crosses
 * one or runs along it lies as near, but not as far from that middle as it is from its own.
 *
 * @param placeOf Where a corner lies, east and south.
 */
export function markFreeways(
  freeways: Freeways,
  kinds: ArrayLike<number>,
  facade: Uint16Array,
  placeOf: (corner: number) => readonly [x: number, z: number],
): void {
  for (let corner = 0; corner * 4 < facade.length; corner += 1) {
    const kind = kinds[corner * 4];
    if (kind !== ROAD && kind !== PAVEMENT) continue;
    const packed = facade[corner * 4 + 3] ?? 0;
    const flags = Math.floor(packed / FLAG_CM);
    const isTar = kind === ROAD;
    if (packed <= 5 || (flags & (isTar ? ROAD_FLAG.divided : ROAD_FLAG.kerbside)) === 0) continue;
    const kerbM = (packed % FLAG_CM) / 100;
    const acrossM = Math.abs((facade[corner * 4] ?? 0) / 100 - 100);
    const [x, z] = placeOf(corner);
    const isOne = freeways.some(x, z, (awayM, halfM) => {
      const shoulderM = kerbM - halfM;
      return shoulderM > -0.1 && shoulderM < SHOULDER_M + 0.1 && Math.abs(awayM - acrossM) < SAME_M;
    });
    const mark = isTar ? ROAD_FLAG.freeway : ROAD_FLAG.freewaySide;
    if (isOne && (flags & mark) === 0) facade[corner * 4 + 3] = packed + mark * FLAG_CM;
  }
}
