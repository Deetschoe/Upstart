import { localToGeodetic } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import { SourceDataError } from '../core/errors.js';
import { buildNeighborhoodIndex } from './neighborhoods.js';
import type { GeoPosition, PolygonFeature } from '../geo/geojson.js';
import type { Point2 } from '../geo/polygon.js';

function geo(x: number, z: number): GeoPosition {
  const position = localToGeodetic({ x, y: 0, z });
  return [position.longitudeDeg, position.latitudeDeg];
}

/** An axis-aligned box, given as the local-metre corners it spans. */
function box(minX: number, minZ: number, maxX: number, maxZ: number): Point2[] {
  return [
    { x: minX, z: minZ },
    { x: maxX, z: minZ },
    { x: maxX, z: maxZ },
    { x: minX, z: maxZ },
  ];
}

let nextIndex = -1;

function feature(
  properties: Readonly<Record<string, unknown>>,
  parts: readonly (readonly Point2[])[],
): PolygonFeature {
  nextIndex += 1;
  return {
    index: nextIndex,
    properties,
    rings: parts.map((part) => part.map((point) => geo(point.x, point.z))),
    droppedHoles: 0,
  };
}

/** Two boundaries that meet along x = 0, which is roughly what Mission/Castro do. */
const MISSION = feature({ nhood: 'Mission' }, [box(0, 1_000, 500, 2_000)]);
const CASTRO = feature({ nhood: 'Castro/Upper Market' }, [box(-500, 1_000, 0, 2_000)]);

describe('buildNeighborhoodIndex', () => {
  it('answers with the neighbourhood a point stands in', () => {
    const index = buildNeighborhoodIndex([MISSION, CASTRO], 'datasf-neighborhoods');
    expect(index.nameAt(100, 1_300)).toBe('Mission');
    expect(index.nameAt(-100, 1_300)).toBe('Castro/Upper Market');
  });

  it('answers null rather than inventing a neighbourhood for open water', () => {
    // `TileManifest.neighborhood` is nullable for exactly this case. "Mission" for a tile in
    // the Bay would be a fabrication in a field the runtime makes decisions from.
    const index = buildNeighborhoodIndex([MISSION], 'datasf-neighborhoods');
    expect(index.nameAt(-4_000, -4_000)).toBeNull();
    expect(index.nameAt(100, 5_000)).toBeNull();
  });

  it('keeps a neighbourhood that arrives in several pieces', () => {
    // Analysis Neighborhoods are MultiPolygons wherever a boundary jumps a waterway or an
    // interchange. Both parts have to answer with the same name.
    const split = feature({ nhood: 'Potrero Hill' }, [
      box(0, 1_000, 200, 1_200),
      box(400, 1_000, 600, 1_200),
    ]);
    const index = buildNeighborhoodIndex([split], 'datasf-neighborhoods');
    expect(index.nameAt(100, 1_100)).toBe('Potrero Hill');
    expect(index.nameAt(500, 1_100)).toBe('Potrero Hill');
    expect(index.nameAt(300, 1_100)).toBeNull();
    expect(index.names).toEqual(['Potrero Hill']);
  });

  it('lists every distinct name once, in sorted order', () => {
    // The bake report prints this so a human can see at a glance that the AOI landed where
    // it was meant to.
    const index = buildNeighborhoodIndex(
      [MISSION, CASTRO, feature({ nhood: 'Mission' }, [box(0, 2_000, 500, 2_400)])],
      'datasf-neighborhoods',
    );
    expect(index.names).toEqual(['Castro/Upper Market', 'Mission']);
  });

  it('trims a name rather than carrying its whitespace into every manifest', () => {
    const index = buildNeighborhoodIndex(
      [feature({ nhood: '  Mission  ' }, [box(0, 1_000, 500, 2_000)])],
      'datasf-neighborhoods',
    );
    expect(index.names).toEqual(['Mission']);
    expect(index.nameAt(100, 1_300)).toBe('Mission');
  });

  it('refuses a boundary with no name, and says which one', () => {
    // An unnamed boundary is a schema change upstream. Silently skipping it would produce
    // tiles with a null neighbourhood and no explanation anywhere.
    const nameless = feature({ nhood: '   ' }, [box(0, 1_000, 500, 2_000)]);
    expect(() => buildNeighborhoodIndex([nameless], 'datasf-neighborhoods')).toThrow(
      SourceDataError,
    );
    expect(() => buildNeighborhoodIndex([nameless], 'datasf-neighborhoods')).toThrow(
      `datasf-neighborhoods: $.features[${String(nameless.index)}].properties.nhood — ` +
        'neighbourhood boundary has no name',
    );
    expect(() =>
      buildNeighborhoodIndex(
        [feature({ neighborhood: 'Mission' }, [box(0, 1_000, 500, 2_000)])],
        'datasf-neighborhoods',
      ),
    ).toThrow('properties.nhood');
    expect(() =>
      buildNeighborhoodIndex(
        [feature({ nhood: 42 }, [box(0, 1_000, 500, 2_000)])],
        'datasf-neighborhoods',
      ),
    ).toThrow('has no name');
  });

  it('refuses a payload with no usable boundary at all', () => {
    // The empty-array case is what a SODA query with a mistyped column returns, and it must
    // fail visibly rather than produce nine tiles with a null neighbourhood.
    expect(() => buildNeighborhoodIndex([], 'datasf-neighborhoods')).toThrow(
      'datasf-neighborhoods: $.features — no usable neighbourhood boundaries',
    );
    const collapsed = feature({ nhood: 'Mission' }, [
      [
        { x: 0, z: 1_000 },
        { x: 1, z: 1_000 },
      ],
    ]);
    expect(() => buildNeighborhoodIndex([collapsed], 'datasf-neighborhoods')).toThrow(
      'no usable neighbourhood boundaries',
    );
  });

  it('steps over a collapsed ring without losing the boundaries around it', () => {
    const collapsed = feature({ nhood: 'Lone Mountain' }, [
      [
        { x: 0, z: 0 },
        { x: 1, z: 0 },
      ],
    ]);
    const index = buildNeighborhoodIndex([collapsed, MISSION], 'datasf-neighborhoods');
    expect(index.nameAt(100, 1_300)).toBe('Mission');
  });

  it('gives one answer along a shared edge, not two', () => {
    // The boundaries tile the city, so every point has exactly one owner. An even-odd test
    // puts the shared edge on one side of it, and which side does not matter — only that
    // the answer is a name and is the same one every time.
    const index = buildNeighborhoodIndex([MISSION, CASTRO], 'datasf-neighborhoods');
    const onTheLine = index.nameAt(0, 1_500);
    expect(onTheLine).not.toBeNull();
    expect(index.nameAt(0, 1_500)).toBe(onTheLine);
    expect(['Mission', 'Castro/Upper Market']).toContain(onTheLine);
  });

  it('does not depend on the order the features arrive in', () => {
    const forward = buildNeighborhoodIndex([MISSION, CASTRO], 'datasf-neighborhoods');
    const backward = buildNeighborhoodIndex([CASTRO, MISSION], 'datasf-neighborhoods');
    expect(backward.names).toEqual(forward.names);
    for (const [x, z] of [
      [100, 1_300],
      [-100, 1_300],
      [400, 1_900],
      [-4_000, 0],
    ] as const) {
      expect(backward.nameAt(x, z)).toBe(forward.nameAt(x, z));
    }
  });
});
