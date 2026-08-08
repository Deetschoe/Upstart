import { describe, expect, it } from 'vitest';
import { readOsmExtract } from './osm.js';

const SOURCE = 'osm-overpass';

const encode = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

function way(id: number, tags: Record<string, string>, geometry: unknown): unknown {
  return { type: 'way', id, tags, geometry };
}

const TWO_POINTS = [
  { lat: 37.7651, lon: -122.4212 },
  { lat: 37.7654, lon: -122.4212 },
];

describe('readOsmExtract', () => {
  it('preserves element ids as stable feature ids', () => {
    // `osm:way/24601` is what a human editor's delta will target years from now. An array
    // position would be a different building the first time upstream reorders.
    const { ways } = readOsmExtract(
      encode({ elements: [way(24_601, { highway: 'residential' }, TWO_POINTS)] }),
      SOURCE,
    );
    expect(ways[0]?.id).toBe(24_601);
    expect(ways[0]?.featureId).toBe('osm:way/24601');
    expect(ways[0]?.tags['highway']).toBe('residential');
  });

  it('converts positions to GeoJSON longitude-first order', () => {
    const { ways } = readOsmExtract(encode({ elements: [way(1, {}, TWO_POINTS)] }), SOURCE);
    expect(ways[0]?.geometry[0]).toEqual([-122.4212, 37.7651]);
  });

  it('sorts by id rather than trusting the server order', () => {
    // Overpass `qt` ordering is stable for a given database state, but betting
    // byte-reproducible output on a server's iteration order has no upside.
    const { ways, nodes } = readOsmExtract(
      encode({
        elements: [
          way(30, {}, TWO_POINTS),
          way(10, {}, TWO_POINTS),
          way(20, {}, TWO_POINTS),
          { type: 'node', id: 9, tags: { natural: 'tree' }, lat: 37.765, lon: -122.421 },
          { type: 'node', id: 3, tags: {}, lat: 37.765, lon: -122.421 },
        ],
      }),
      SOURCE,
    );
    expect(ways.map((entry) => entry.id)).toEqual([10, 20, 30]);
    expect(nodes.map((entry) => entry.id)).toEqual([3, 9]);
    expect(nodes[1]?.featureId).toBe('osm:node/9');
  });

  it('detects a closed way', () => {
    const ring = [
      { lat: 37.7651, lon: -122.4212 },
      { lat: 37.7651, lon: -122.4209 },
      { lat: 37.7654, lon: -122.4209 },
      { lat: 37.7651, lon: -122.4212 },
    ];
    const { ways } = readOsmExtract(
      encode({ elements: [way(1, { building: 'yes' }, ring), way(2, {}, TWO_POINTS)] }),
      SOURCE,
    );
    expect(ways[0]?.closed).toBe(true);
    expect(ways[1]?.closed).toBe(false);
  });

  it('counts a way with no geometry instead of failing', () => {
    // A way whose nodes all fall outside the query box comes back bare. The query asked for
    // a box and Overpass answered honestly; that is not malformed data.
    const { ways, waysWithoutGeometry } = readOsmExtract(
      encode({ elements: [{ type: 'way', id: 5, tags: {} }, way(6, {}, TWO_POINTS)] }),
      SOURCE,
    );
    expect(waysWithoutGeometry).toBe(1);
    expect(ways).toHaveLength(1);
  });

  it('counts a way clipped down to a single node', () => {
    const { ways, waysWithoutGeometry } = readOsmExtract(
      encode({ elements: [way(5, {}, [TWO_POINTS[0], null])] }),
      SOURCE,
    );
    expect(ways).toHaveLength(0);
    expect(waysWithoutGeometry).toBe(1);
  });

  it('ignores relations', () => {
    const { ways, nodes, waysWithoutGeometry } = readOsmExtract(
      encode({ elements: [{ type: 'relation', id: 77, tags: { type: 'multipolygon' } }] }),
      SOURCE,
    );
    expect(ways).toEqual([]);
    expect(nodes).toEqual([]);
    expect(waysWithoutGeometry).toBe(0);
  });

  it('treats a missing tags object as no tags', () => {
    const { ways } = readOsmExtract(
      encode({ elements: [{ type: 'way', id: 1, geometry: TWO_POINTS }] }),
      SOURCE,
    );
    expect(ways[0]?.tags).toEqual({});
  });

  it('refuses an element with no usable id', () => {
    // Losing identity is the one failure that must never be papered over, because the
    // fallback everyone reaches for is the array index.
    expect(() =>
      readOsmExtract(encode({ elements: [{ type: 'way', id: 0, geometry: TWO_POINTS }] }), SOURCE),
    ).toThrow('$.elements[0].id — expected a positive integer element id, found 0');
    expect(() =>
      readOsmExtract(
        encode({ elements: [{ type: 'way', id: '24601', geometry: TWO_POINTS }] }),
        SOURCE,
      ),
    ).toThrow('found "24601"');
  });

  it('refuses a non-string tag value', () => {
    expect(() =>
      readOsmExtract(encode({ elements: [way(1, { levels: 4 } as never, TWO_POINTS)] }), SOURCE),
    ).toThrow('$.elements[0].tags.levels — tag value is not a string');
  });

  it('refuses a node with no position', () => {
    expect(() =>
      readOsmExtract(encode({ elements: [{ type: 'node', id: 1, tags: {} }] }), SOURCE),
    ).toThrow('$.elements[0] — element has no numeric lat/lon');
  });

  it('refuses a payload with no elements array', () => {
    expect(() => readOsmExtract(encode({}), SOURCE)).toThrow(
      '$.elements — missing or not an array',
    );
    expect(() => readOsmExtract(encode([]), SOURCE)).toThrow('payload is not a JSON object');
  });
});
