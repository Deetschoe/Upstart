/**
 * GeoJSON reading, with the emphasis on *reading* rather than parsing.
 *
 * `JSON.parse` succeeds on plenty of documents that are not usable geometry: a feature
 * with a null shape, a ring with two positions, a coordinate array holding strings because
 * Socrata exported a column as text. Each of those becomes a located `SourceDataError`
 * naming the feature index and the path within it, because the acceptance criterion is
 * that the pipeline "fails visibly on malformed source data" and a stack trace out of a
 * triangulator is not visible in any useful sense.
 *
 * Interior rings are read and then deliberately discarded — see {@link PolygonFeature}.
 */

import { SourceDataError } from '../core/errors.js';
import { decodeSourceJson } from '../core/json.js';

/** A `[longitude, latitude]` pair, in the order GeoJSON mandates (RFC 7946 §3.1.1). */
export type GeoPosition = readonly [number, number];

export interface PolygonFeature {
  /** Position in the source document. Used only in error messages, never as an id. */
  readonly index: number;
  readonly properties: Readonly<Record<string, unknown>>;
  /**
   * One closed outer ring per polygon part; a MultiPolygon contributes several.
   *
   * Holes are dropped. San Francisco's light wells and courtyards are two to four metres
   * across, invisible from the street at GTA III's art direction, and supporting them
   * would mean a triangulator with hole bridging plus wall geometry for the inner faces.
   * That is deferred; the limitation is stated in the bake report rather than hidden.
   */
  readonly rings: readonly (readonly GeoPosition[])[];
  /** How many interior rings were discarded, so the report can quantify the compromise. */
  readonly droppedHoles: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readRing(raw: unknown, sourceId: string, locator: string): readonly GeoPosition[] {
  if (!Array.isArray(raw)) {
    throw new SourceDataError(sourceId, locator, 'ring is not an array');
  }
  if (raw.length < 4) {
    // RFC 7946 §3.1.6: a linear ring has at least four positions, the last repeating the
    // first. Fewer cannot enclose an area, so this is bad data, not a degenerate case.
    throw new SourceDataError(
      sourceId,
      locator,
      `ring has ${String(raw.length)} positions; a closed ring needs at least 4`,
    );
  }
  const ring: GeoPosition[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const position = raw[index];
    if (!Array.isArray(position) || position.length < 2) {
      throw new SourceDataError(
        sourceId,
        `${locator}[${String(index)}]`,
        'position is not a [longitude, latitude] pair',
      );
    }
    const longitude = position[0];
    const latitude = position[1];
    if (typeof longitude !== 'number' || typeof latitude !== 'number') {
      throw new SourceDataError(
        sourceId,
        `${locator}[${String(index)}]`,
        'position components are not numbers',
      );
    }
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
      throw new SourceDataError(
        sourceId,
        `${locator}[${String(index)}]`,
        `position is (${String(longitude)}, ${String(latitude)})`,
      );
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new SourceDataError(
        sourceId,
        `${locator}[${String(index)}]`,
        `position (${String(longitude)}, ${String(latitude)}) is outside the WGS84 domain; ` +
          'the coordinates are probably projected, not geographic',
      );
    }
    ring.push([longitude, latitude]);
  }
  return ring;
}

/**
 * Reads a FeatureCollection of Polygons and MultiPolygons.
 *
 * Features whose geometry is `null` are skipped rather than fatal: DataSF genuinely
 * publishes rows with no shape, and dropping the row is the correct handling. The count is
 * returned so it can be reported instead of vanishing.
 */
export function readPolygonFeatures(
  bytes: Uint8Array,
  sourceId: string,
): { readonly features: readonly PolygonFeature[]; readonly skippedNullGeometry: number } {
  const root = asRecord(decodeSourceJson(bytes, sourceId));
  if (root === null) {
    throw new SourceDataError(sourceId, '$', 'payload is not a JSON object');
  }
  if (root['type'] !== 'FeatureCollection') {
    throw new SourceDataError(
      sourceId,
      '$.type',
      `expected "FeatureCollection", found ${JSON.stringify(root['type'])}`,
    );
  }
  const rawFeatures = root['features'];
  if (!Array.isArray(rawFeatures)) {
    throw new SourceDataError(sourceId, '$.features', 'missing or not an array');
  }

  const features: PolygonFeature[] = [];
  let skippedNullGeometry = 0;

  for (let index = 0; index < rawFeatures.length; index += 1) {
    const base = `$.features[${String(index)}]`;
    const feature = asRecord(rawFeatures[index]);
    if (feature === null) {
      throw new SourceDataError(sourceId, base, 'feature is not an object');
    }
    const geometry = asRecord(feature['geometry']);
    if (geometry === null) {
      skippedNullGeometry += 1;
      continue;
    }
    const properties = asRecord(feature['properties']) ?? {};
    const coordinates = geometry['coordinates'];
    const rings: (readonly GeoPosition[])[] = [];
    let droppedHoles = 0;

    if (geometry['type'] === 'Polygon') {
      if (!Array.isArray(coordinates) || coordinates.length === 0) {
        throw new SourceDataError(sourceId, `${base}.geometry.coordinates`, 'Polygon has no rings');
      }
      rings.push(readRing(coordinates[0], sourceId, `${base}.geometry.coordinates[0]`));
      droppedHoles += coordinates.length - 1;
    } else if (geometry['type'] === 'MultiPolygon') {
      if (!Array.isArray(coordinates) || coordinates.length === 0) {
        throw new SourceDataError(
          sourceId,
          `${base}.geometry.coordinates`,
          'MultiPolygon has no parts',
        );
      }
      for (let part = 0; part < coordinates.length; part += 1) {
        const polygon = coordinates[part];
        if (!Array.isArray(polygon) || polygon.length === 0) {
          throw new SourceDataError(
            sourceId,
            `${base}.geometry.coordinates[${String(part)}]`,
            'MultiPolygon part has no rings',
          );
        }
        rings.push(
          readRing(polygon[0], sourceId, `${base}.geometry.coordinates[${String(part)}][0]`),
        );
        droppedHoles += polygon.length - 1;
      }
    } else {
      throw new SourceDataError(
        sourceId,
        `${base}.geometry.type`,
        `expected Polygon or MultiPolygon, found ${JSON.stringify(geometry['type'])}`,
      );
    }

    features.push({ index, properties, rings, droppedHoles });
  }

  return { features, skippedNullGeometry };
}
