/**
 * Which neighbourhood a tile is in.
 *
 * `TileManifest.neighborhood` is a small field with a specific job: it is how the runtime
 * picks a facade atlas family, a radio station, a police response time — anything that is
 * "the Mission is not the Financial District" without being per-building. It is nullable
 * because a tile can be open water, and answering "Mission" for a tile in the Bay would be
 * a fabrication.
 *
 * The boundaries come from DataSF rather than a hard-coded string. Writing `'Mission'` into
 * nine manifests would be correct today and wrong the moment the tile block moves one
 * street east, and nothing would notice.
 *
 * Holes are already discarded by `readPolygonFeatures`. Analysis Neighborhoods are simple
 * polygons that tile the city without interior rings, so this costs nothing here — but it
 * is why the lookup is a plain even-odd test rather than a winding-rule one.
 */

import { SourceDataError } from '../core/errors.js';
import { projectPositions } from '../geo/project.js';
import { pointInRing, rectsOverlap, ringBounds } from '../geo/polygon.js';
import type { PolygonFeature } from '../geo/geojson.js';
import type { Point2, Rect } from '../geo/polygon.js';

interface NeighborhoodPart {
  readonly name: string;
  readonly ring: readonly Point2[];
  readonly bounds: Rect;
}

export interface NeighborhoodIndex {
  /** The neighbourhood containing a local-frame point, or `null` if none does. */
  nameAt(x: number, z: number): string | null;
  /** Every distinct name in the index, sorted. Reported so the bake can be sanity-read. */
  readonly names: readonly string[];
}

/**
 * Builds the lookup from the pinned Analysis Neighborhoods payload.
 *
 * Parts are sorted by name then by descending area is *not* done deliberately: the
 * boundaries do not overlap, so the first containing ring is the only containing ring, and
 * imposing an order would imply a tie-break that has nothing to resolve.
 */
export function buildNeighborhoodIndex(
  features: readonly PolygonFeature[],
  sourceId: string,
): NeighborhoodIndex {
  const parts: NeighborhoodPart[] = [];
  const names = new Set<string>();

  for (const feature of features) {
    const raw = feature.properties['nhood'];
    if (typeof raw !== 'string' || raw.trim() === '') {
      throw new SourceDataError(
        sourceId,
        `$.features[${String(feature.index)}].properties.nhood`,
        'neighbourhood boundary has no name',
      );
    }
    const name = raw.trim();
    names.add(name);
    for (const ring of feature.rings) {
      const projected = projectPositions(ring);
      if (projected.length < 3) continue;
      parts.push({ name, ring: projected, bounds: ringBounds(projected) });
    }
  }

  if (parts.length === 0) {
    throw new SourceDataError(sourceId, '$.features', 'no usable neighbourhood boundaries');
  }

  return {
    names: [...names].sort(),
    nameAt(x, z) {
      const probe: Point2 = { x, z };
      const dot: Rect = { minX: x, maxX: x, minZ: z, maxZ: z };
      for (const part of parts) {
        // Bounds first: a point-in-ring test on a 4,000-vertex city boundary is not free,
        // and nine tiles times a dozen boundaries is enough for it to be worth the branch.
        if (!rectsOverlap(part.bounds, dot)) continue;
        if (pointInRing(probe, part.ring)) return part.name;
      }
      return null;
    },
  };
}
