/**
 * Reads `content/osm/san-francisco-ways.txt`: what OpenStreetMap calls each line of the model.
 *
 * The model has the shape of every street and nothing else about it. `scripts/sf-ways.mjs` fetches
 * the rest and explains why the two fit. Offline only, like `sf-source.ts`: what a player downloads
 * has the streets drawn already.
 */
import type { MapPoint } from './sf-streets.js';

export type WayKind =
  /** A motorway, which here runs along the ground like everything else. */
  | 'freeway'
  /** A trunk, primary or secondary road. */
  | 'avenue'
  | 'street'
  /** A ramp, or the slip lane past a junction. */
  | 'link'
  /** An alley, or a way round the back. Drawn, but only for whoever finds it. */
  | 'service'
  /** A street given over to walking. */
  | 'mall'
  | 'path'
  /** Stairs, often all there is of a street where the hill is too steep for one. */
  | 'steps';

export interface Way {
  readonly kind: WayKind;
  /** Traffic only goes from the first point to the last. */
  readonly oneWay: boolean;
  /** Both directions together, or 0 where nobody has counted. */
  readonly lanes: number;
  /** -1 in a tunnel, 1 on a bridge. */
  readonly level: number;
  readonly points: readonly MapPoint[];
}

const KINDS: Readonly<Record<string, WayKind>> = Object.freeze({
  F: 'freeway',
  A: 'avenue',
  S: 'street',
  L: 'link',
  V: 'service',
  Q: 'mall',
  P: 'path',
  T: 'steps',
});
const HEAD = 4;

/** @param horizontalScale What the model's `x` and `y` are multiplied by to be metres. */
export function readWays(text: string, horizontalScale: number): readonly Way[] {
  const ways: Way[] = [];
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const [letter = '', ...rest] = line.split(' ');
    const kind = KINDS[letter];
    const numbers = rest.map(Number);
    if (kind === undefined || numbers.length < HEAD + 3 || !numbers.every(Number.isInteger)) {
      throw new Error(`Not a line of the street file: ${line.slice(0, 60)}`);
    }
    const [oneWay, lanes = 0, level = 0] = numbers;
    const points: MapPoint[] = [];
    let x = 0;
    let y = 0;
    for (let at = HEAD - 1; at + 1 < numbers.length; at += 2) {
      x += numbers[at]!;
      y += numbers[at + 1]!;
      points.push({ x: (x / 10) * horizontalScale, y: (y / 10) * horizontalScale });
    }
    ways.push({ kind, oneWay: oneWay === 1, lanes, level, points });
  }
  return ways;
}
