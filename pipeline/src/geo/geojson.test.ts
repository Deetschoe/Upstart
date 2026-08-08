import { describe, expect, it } from 'vitest';
import { SourceDataError } from '../core/errors.js';
import { readPolygonFeatures } from './geojson.js';

const SOURCE = 'datasf-buildings';

const encode = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

/** A closed square around 16th and Valencia, in GeoJSON's longitude-first order. */
const SQUARE = [
  [-122.4212, 37.7651],
  [-122.4209, 37.7651],
  [-122.4209, 37.7654],
  [-122.4212, 37.7654],
  [-122.4212, 37.7651],
];

function collection(...features: unknown[]): Uint8Array {
  return encode({ type: 'FeatureCollection', features });
}

function polygon(rings: unknown, properties: Record<string, unknown> = {}): unknown {
  return { type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: rings } };
}

describe('readPolygonFeatures', () => {
  it('reads a Polygon and keeps its properties', () => {
    const { features, skippedNullGeometry } = readPolygonFeatures(
      collection(polygon([SQUARE], { sf16_bldgid: 'SF16-000042' })),
      SOURCE,
    );
    expect(skippedNullGeometry).toBe(0);
    expect(features).toHaveLength(1);
    expect(features[0]?.index).toBe(0);
    expect(features[0]?.properties['sf16_bldgid']).toBe('SF16-000042');
    expect(features[0]?.rings).toHaveLength(1);
    expect(features[0]?.rings[0]).toHaveLength(5);
    expect(features[0]?.droppedHoles).toBe(0);
  });

  it('reads each part of a MultiPolygon as its own ring', () => {
    const shifted = SQUARE.map(([x, z]) => [(x as number) + 0.001, z]);
    const { features } = readPolygonFeatures(
      collection({
        type: 'Feature',
        properties: {},
        geometry: { type: 'MultiPolygon', coordinates: [[SQUARE], [shifted]] },
      }),
      SOURCE,
    );
    expect(features[0]?.rings).toHaveLength(2);
  });

  it('drops interior rings but counts them', () => {
    // Light wells are two to four metres across and invisible at this art direction. The
    // compromise is stated in the bake report rather than hidden, so the count has to survive.
    const hole = SQUARE.map(([x, z]) => [(x as number) + 0.0001, (z as number) + 0.0001]);
    const { features } = readPolygonFeatures(collection(polygon([SQUARE, hole])), SOURCE);
    expect(features[0]?.rings).toHaveLength(1);
    expect(features[0]?.droppedHoles).toBe(1);
  });

  it('skips a null geometry instead of failing', () => {
    // DataSF genuinely publishes rows with no shape. Dropping the row is correct; dropping
    // it silently is not, so the count comes back.
    const { features, skippedNullGeometry } = readPolygonFeatures(
      collection(
        { type: 'Feature', properties: { sf16_bldgid: 'X' }, geometry: null },
        polygon([SQUARE]),
      ),
      SOURCE,
    );
    expect(skippedNullGeometry).toBe(1);
    expect(features).toHaveLength(1);
    // Index is the position in the *source*, so it still points at the right record.
    expect(features[0]?.index).toBe(1);
  });

  it('names the exact record when a ring is too short', () => {
    expect(() => readPolygonFeatures(collection(polygon([SQUARE.slice(0, 3)])), SOURCE)).toThrow(
      SourceDataError,
    );
    expect(() => readPolygonFeatures(collection(polygon([SQUARE.slice(0, 3)])), SOURCE)).toThrow(
      '$.features[0].geometry.coordinates[0] — ring has 3 positions',
    );
  });

  it('rejects a position whose components are strings', () => {
    // Socrata exports a numeric column as text often enough that this is a real failure and
    // not a hypothetical one.
    const stringy = [['-122.4212', '37.7651'], ...SQUARE.slice(1)];
    expect(() => readPolygonFeatures(collection(polygon([stringy])), SOURCE)).toThrow(
      '$.features[0].geometry.coordinates[0][0] — position components are not numbers',
    );
  });

  it('rejects projected coordinates', () => {
    // State Plane feet look like perfectly good numbers right up until the Mission lands
    // several thousand kilometres east of itself.
    const projected = SQUARE.map(() => [6_000_000, 2_100_000]);
    expect(() => readPolygonFeatures(collection(polygon([projected])), SOURCE)).toThrow(
      'outside the WGS84 domain',
    );
  });

  it('rejects a non-finite position', () => {
    const nan = [[null, 37.7651], ...SQUARE.slice(1)];
    expect(() => readPolygonFeatures(collection(polygon([nan])), SOURCE)).toThrow(
      'position components are not numbers',
    );
  });

  it('rejects an unsupported geometry type', () => {
    expect(() =>
      readPolygonFeatures(
        collection({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: SQUARE },
        }),
        SOURCE,
      ),
    ).toThrow('expected Polygon or MultiPolygon, found "LineString"');
  });

  it('rejects a document that is not a FeatureCollection', () => {
    expect(() => readPolygonFeatures(encode({ type: 'Feature' }), SOURCE)).toThrow('$.type');
    expect(() => readPolygonFeatures(encode([]), SOURCE)).toThrow('payload is not a JSON object');
    expect(() => readPolygonFeatures(encode({ type: 'FeatureCollection' }), SOURCE)).toThrow(
      '$.features — missing or not an array',
    );
  });

  it('rejects a Polygon with no rings at all', () => {
    expect(() => readPolygonFeatures(collection(polygon([])), SOURCE)).toThrow(
      'Polygon has no rings',
    );
  });

  it('attributes the failure to the source that produced it', () => {
    try {
      readPolygonFeatures(collection(polygon([])), SOURCE);
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(SourceDataError);
      expect((error as SourceDataError).sourceId).toBe(SOURCE);
      expect((error as SourceDataError).locator).toBe('$.features[0].geometry.coordinates');
    }
  });
});
