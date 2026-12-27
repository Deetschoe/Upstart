/**
 * What the register's other addresses say about one: where a number is that nobody is registered
 * at, and which way its street runs. The second is how the placing tool tells the front of a
 * corner building from its side.
 */

import { toLocal, type LocalPoint } from './place.js';
import { pointOf, type AddressPoint, type RegistrationIndex } from './registrations.js';

/** House numbers this far apart on one side of a street are a door or two away. */
const NEXT_DOOR = 20;
/** Streets here bend, but not within two blocks. */
const AROUND_M = 250;
const FEWEST_POINTS = 3;
/** Points in a heap instead of a line do not say which way a street runs. */
const LEAST_SPREAD_M = 15;
const LINE_RATIO = 2.5;

const partsOf = (key: string): { readonly number: number; readonly street: string } => {
  const space = key.indexOf(' ');
  return { number: Number(key.slice(0, space)), street: key.slice(space + 1) };
};

/** The address itself, or the nearest number on the same side of the street. */
export function locate(index: RegistrationIndex, key: string): AddressPoint | null {
  const exact = pointOf(index, key);
  if (exact !== null) return exact;
  const { number, street } = partsOf(key);
  let best: { readonly key: string; readonly apart: number } | null = null;
  for (const other of index.byStreet.get(street) ?? []) {
    const apart = Math.abs(partsOf(other).number - number);
    if (apart % 2 === 0 && apart <= NEXT_DOOR && (best === null || apart < best.apart)) {
      best = { key: other, apart };
    }
  }
  return best === null ? null : pointOf(index, best.key);
}

export interface StreetLine {
  /** A point on the street, near the address. */
  readonly x: number;
  readonly z: number;
  /** Which way it runs, as a heading. Half a turn either way is the same street. */
  readonly headingRad: number;
}

/** The line through the addresses of the same street round about, or `null` with too few. */
export function streetLine(
  index: RegistrationIndex,
  key: string,
  at: LocalPoint,
): StreetLine | null {
  const points = new Map<string, LocalPoint>();
  for (const other of index.byStreet.get(partsOf(key).street) ?? []) {
    const found = pointOf(index, other);
    if (found === null) continue;
    const point = toLocal(found.eastDeg, found.northDeg);
    if (Math.hypot(point.x - at.x, point.z - at.z) > AROUND_M) continue;
    points.set(`${String(Math.round(point.x))} ${String(Math.round(point.z))}`, point);
  }
  const all = [...points.values()];
  if (all.length < FEWEST_POINTS) return null;
  const mean = (of: (point: LocalPoint) => number): number =>
    all.reduce((sum, point) => sum + of(point), 0) / all.length;
  const [x, z] = [mean((point) => point.x), mean((point) => point.z)];
  const xx = mean((point) => (point.x - x) ** 2);
  const zz = mean((point) => (point.z - z) ** 2);
  const xz = mean((point) => (point.x - x) * (point.z - z));
  const half = Math.hypot((xx - zz) / 2, xz);
  const [long, short] = [
    Math.sqrt((xx + zz) / 2 + half),
    Math.sqrt(Math.max(0, (xx + zz) / 2 - half)),
  ];
  if (long < LEAST_SPREAD_M || long < short * LINE_RATIO) return null;
  // The axis is measured from +x towards +z; a heading is measured from +z towards +x.
  return { x, z, headingRad: Math.PI / 2 - Math.atan2(2 * xz, xx - zz) / 2 };
}
