import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { isInRing } from '../ui/map-view.js';
import { readLandUse } from './sf-land-use.js';
import { isSfPond, SF_PONDS } from './sf-ponds.js';

const content = (path: string): URL => new URL(`../../../../content/${path}`, import.meta.url);
const { transform } = JSON.parse(
  readFileSync(content('georef/san_francisco_california_usa.json'), 'utf8'),
) as {
  readonly transform: {
    readonly horizontalScale: number;
    readonly offsetX: number;
    readonly offsetZ: number;
  };
};
/** The shore of every pond the ground was painted with. An island in it is another ring. */
const shores = readLandUse(
  readFileSync(content('osm/san-francisco-land.txt'), 'utf8'),
  transform.horizontalScale,
)
  .filter(({ kind }) => kind === 'pond')
  .flatMap(({ rings }) =>
    rings.map((ring) => ring.flatMap(({ x, y }) => [x + transform.offsetX, transform.offsetZ - y])),
  );

/** How much of the first a test says yes to, in square metres and in part. */
function covered(
  ring: readonly number[],
  isIn: (x: number, z: number) => boolean,
): { readonly areaM2: number; readonly part: number } {
  const xs = ring.filter((_, n) => n % 2 === 0);
  const zs = ring.filter((_, n) => n % 2 === 1);
  let all = 0;
  let hits = 0;
  for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs); x += 1) {
    for (let z = Math.min(...zs) + 0.5; z < Math.max(...zs); z += 1) {
      if (!isInRing(ring, x, z)) continue;
      all += 1;
      if (isIn(x, z)) hits += 1;
    }
  }
  return { areaM2: all, part: hits / all };
}

describe('the ponds', () => {
  it('are all known that anybody could be put down in', () => {
    for (const shore of shores) {
      const { areaM2, part } = covered(shore, isSfPond);
      if (areaM2 > 150) expect(part).toBeGreaterThan(0.85);
    }
  });

  it('are nothing but water', () => {
    for (const pond of SF_PONDS) {
      const { part } = covered(pond, (x, z) => shores.some((shore) => isInRing(shore, x, z)));
      expect(part).toBeGreaterThan(0.85);
    }
  });
});
