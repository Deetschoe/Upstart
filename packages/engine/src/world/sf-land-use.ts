/**
 * Reads `content/osm/san-francisco-land.txt`: what OpenStreetMap says the ground is.
 *
 * `scripts/sf-land-use.mjs` writes it and explains why it is needed. Offline only, like
 * `sf-ways.ts`: what a player downloads has been cut along these lines already.
 */
import type { MapPoint } from './sf-streets.js';

export type LandKind =
  | 'grass'
  | 'wood'
  | 'sand'
  /** A building site, or the bed of a railway. */
  | 'dirt'
  /** A square, or a street that is all pavement. */
  | 'paving'
  | 'parking'
  /** A playground, and a running track. */
  | 'play'
  | 'pitch'
  /** The Bay and Mission Creek. */
  | 'water'
  /** Water with a hill under it, so not at the height of the sea. */
  | 'pond'
  | 'pier';

/** What a pitch says in `detail`. The shader draws the lines of each. */
export const SF_SPORT = Object.freeze({
  other: 0,
  tennis: 1,
  basketball: 2,
  baseball: 3,
  field: 4,
});

export interface LandShape {
  readonly kind: LandKind;
  readonly detail: number;
  /** In metres. A point is inside when it is inside an odd number of them. */
  readonly rings: readonly (readonly MapPoint[])[];
}

const KINDS: Readonly<Record<string, LandKind>> = Object.freeze({
  G: 'grass',
  T: 'wood',
  B: 'sand',
  D: 'dirt',
  S: 'paving',
  C: 'parking',
  Y: 'play',
  F: 'pitch',
  W: 'water',
  L: 'pond',
  P: 'pier',
});

/**
 * In the order they are to be painted, later ones over earlier ones.
 *
 * @param horizontalScale What the model's `x` and `y` are multiplied by to be metres.
 */
export function readLandUse(text: string, horizontalScale: number): readonly LandShape[] {
  const shapes: LandShape[] = [];
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const kind = KINDS[line.slice(0, 1)];
    const [, detail = '', rest = ''] = /^. (\d+) (.*)$/.exec(line) ?? [];
    const rings = rest.split(' / ').map((ring) => ring.split(' ').map(Number));
    if (
      kind === undefined ||
      rings.some(
        (ring) => ring.length < 6 || ring.length % 2 === 1 || !ring.every(Number.isInteger),
      )
    ) {
      throw new Error(`Not a line of the land use file: ${line.slice(0, 60)}`);
    }
    shapes.push({
      kind,
      detail: Number(detail),
      rings: rings.map((ring) => {
        let x = 0;
        let y = 0;
        const points: MapPoint[] = [];
        for (let at = 0; at + 1 < ring.length; at += 2) {
          x += ring[at]!;
          y += ring[at + 1]!;
          points.push({ x: (x / 10) * horizontalScale, y: (y / 10) * horizontalScale });
        }
        return points;
      }),
    });
  }
  return shapes;
}
