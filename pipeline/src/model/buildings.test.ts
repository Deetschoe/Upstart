import { localToGeodetic, osmFeatureId } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import { BUILDING_HEIGHT, FOOTPRINT_SIMPLIFY } from '../config/budgets.js';
import { buildBuildingSet } from './buildings.js';
import type { GeoPosition, PolygonFeature } from '../geo/geojson.js';
import type { OsmWay } from '../geo/osm.js';
import type { Point2 } from '../geo/polygon.js';

/**
 * Fixtures are authored in local metres and un-projected on the way in, because every
 * assertion below is about metres and nobody can read a building out of a list of degrees.
 * The round trip costs a tenth of a millimetre — the pipeline quantises there — so the
 * geometry assertions are made to three decimal places.
 */
function geo(x: number, z: number): GeoPosition {
  const position = localToGeodetic({ x, y: 0, z });
  return [position.longitudeDeg, position.latitudeDeg];
}

function geoRing(ring: readonly Point2[]): GeoPosition[] {
  return ring.map((point) => geo(point.x, point.z));
}

/** An axis-aligned square, counter-clockwise in the (x, z) plane. */
function square(cx: number, cz: number, size: number): Point2[] {
  const half = size / 2;
  return [
    { x: cx - half, z: cz - half },
    { x: cx + half, z: cz - half },
    { x: cx + half, z: cz + half },
    { x: cx - half, z: cz + half },
  ];
}

function circle(cx: number, cz: number, radius: number, sides: number): Point2[] {
  return Array.from({ length: sides }, (_unused, index) => {
    const angle = (index / sides) * 2 * Math.PI;
    return { x: cx + radius * Math.cos(angle), z: cz + radius * Math.sin(angle) };
  });
}

let nextIndex = 0;

function feature(
  parts: readonly (readonly Point2[])[],
  properties: Readonly<Record<string, unknown>>,
  droppedHoles = 0,
): PolygonFeature {
  nextIndex += 1;
  return { index: nextIndex, properties, rings: parts.map(geoRing), droppedHoles };
}

/** A DataSF row carrying a persistent id and a surveyed height. */
function dataSfRow(
  parts: readonly (readonly Point2[])[],
  id: string,
  heightM = 18.5,
): PolygonFeature {
  return feature(parts, { sf16_bldgid: id, hgt_median_m: heightM });
}

function way(id: number, ring: readonly Point2[], tags: Record<string, string> = {}): OsmWay {
  const geometry = geoRing(ring);
  return {
    id,
    featureId: osmFeatureId('way', id),
    tags: { building: 'yes', ...tags },
    geometry: [...geometry, geometry[0] as GeoPosition],
    closed: true,
  };
}

/** The default catchment: everything. Individual tests narrow it. */
const EVERYWHERE = (): boolean => true;

function noFeatures(): { features: PolygonFeature[]; skippedNullGeometry: number } {
  return { features: [], skippedNullGeometry: 0 };
}

describe('building identity', () => {
  it('gives a DataSF footprint the OSM way id of the building it sits in', () => {
    // OSM's way id is the id a human editor will reach for and the one the rest of the
    // world already uses, so it wins wherever it exists.
    const set = buildBuildingSet(
      { features: [dataSfRow([square(100, 1_300, 12)], 'SF0001')], skippedNullGeometry: 0 },
      [way(24_601, square(100, 1_300, 20))],
      EVERYWHERE,
    );
    expect(set.buildings).toHaveLength(1);
    expect(set.buildings[0]?.featureId).toBe('osm:way/24601');
    expect(set.osmMatched).toBe(1);
    expect(set.osmOnly).toBe(0);
  });

  it('falls back to the DataSF persistent id when OSM has never seen the building', () => {
    const set = buildBuildingSet(
      { features: [dataSfRow([square(100, 1_300, 12)], 'SF0001')], skippedNullGeometry: 0 },
      [],
      EVERYWHERE,
    );
    expect(set.buildings[0]?.featureId).toBe('datasf:building/SF0001');
    expect(set.osmMatched).toBe(0);
  });

  it('drops a footprint that cannot be named rather than numbering it by row', () => {
    // A row index would be an identity that changes the next time upstream re-sorts its
    // export, and an id that moves cannot carry a human edit delta.
    const set = buildBuildingSet(
      {
        features: [feature([square(100, 1_300, 12)], { hgt_median_m: 9 })],
        skippedNullGeometry: 0,
      },
      [],
      EVERYWHERE,
    );
    expect(set.buildings).toHaveLength(0);
    expect(set.rejectedUnnameable).toBe(1);
  });

  it('gives the same ids whichever order the two sources arrive in', () => {
    // Overpass makes no ordering promise and DataSF re-exports whenever it likes. If either
    // order reached the ids, a re-bake would silently re-address the neighbourhood.
    const features = [
      dataSfRow([square(100, 1_300, 12)], 'SF0001', 12),
      dataSfRow([square(160, 1_300, 12)], 'SF0002', 15),
      dataSfRow([square(220, 1_300, 12)], 'SF0003', 21),
    ];
    const ways = [way(500, square(160, 1_300, 20)), way(700, square(220, 1_300, 20))];

    const forward = buildBuildingSet({ features, skippedNullGeometry: 0 }, ways, EVERYWHERE);
    const backward = buildBuildingSet(
      { features: [...features].reverse(), skippedNullGeometry: 0 },
      [...ways].reverse(),
      EVERYWHERE,
    );
    expect(backward.buildings.map((b) => b.featureId)).toEqual(
      forward.buildings.map((b) => b.featureId),
    );
    expect(backward.buildings.map((b) => b.heightM)).toEqual(
      forward.buildings.map((b) => b.heightM),
    );
    expect(forward.buildings.map((b) => b.featureId)).toEqual([
      'datasf:building/SF0001',
      'osm:way/500',
      'osm:way/700',
    ]);
  });

  it('takes the address rather than the block outline when OSM ways nest', () => {
    // Somebody has traced a whole block as one `building=yes` and somebody else has since
    // mapped the shops inside it. The footprint belongs to the shop.
    const set = buildBuildingSet(
      { features: [dataSfRow([square(100, 1_300, 10)], 'SF0001')], skippedNullGeometry: 0 },
      [way(900, square(100, 1_300, 80)), way(100, square(100, 1_300, 16))],
      EVERYWHERE,
    );
    expect(set.buildings[0]?.featureId).toBe('osm:way/100');
  });

  it('lets one OSM way name only one footprint', () => {
    // Two DataSF rows inside one traced outline: the second cannot also be `osm:way/700`,
    // because two buildings sharing an id is two buildings sharing an edit delta.
    const set = buildBuildingSet(
      {
        features: [
          dataSfRow([square(80, 1_300, 12)], 'SF0001'),
          dataSfRow([square(120, 1_300, 12)], 'SF0002'),
        ],
        skippedNullGeometry: 0,
      },
      [way(700, square(100, 1_300, 80))],
      EVERYWHERE,
    );
    expect(set.buildings.map((building) => building.featureId)).toEqual([
      'datasf:building/SF0002',
      'osm:way/700',
    ]);
    expect(set.osmMatched).toBe(1);
  });

  it('keeps an OSM building DataSF has never heard of', () => {
    // New construction post-dates the LiDAR flight. Dropping these would leave holes on
    // exactly the blocks that have changed most.
    const set = buildBuildingSet(noFeatures(), [way(31_337, square(100, 1_300, 18))], EVERYWHERE);
    expect(set.buildings).toHaveLength(1);
    expect(set.buildings[0]?.featureId).toBe('osm:way/31337');
    expect(set.osmOnly).toBe(1);
  });

  it('ignores OSM ways that are not closed buildings', () => {
    const openBuilding: OsmWay = { ...way(1, square(100, 1_300, 18)), closed: false };
    const street = way(2, square(160, 1_300, 18), { building: undefined as unknown as string });
    const road: OsmWay = { ...street, tags: { highway: 'residential' } };
    const set = buildBuildingSet(noFeatures(), [openBuilding, road], EVERYWHERE);
    expect(set.buildings).toHaveLength(0);
    expect(set.osmOnly).toBe(0);
  });

  it('emits buildings in id order, not in source order', () => {
    const set = buildBuildingSet(
      {
        features: [
          dataSfRow([square(100, 1_300, 12)], 'SF0300'),
          dataSfRow([square(140, 1_300, 12)], 'SF0100'),
          dataSfRow([square(180, 1_300, 12)], 'SF0200'),
        ],
        skippedNullGeometry: 0,
      },
      [],
      EVERYWHERE,
    );
    const ids = set.buildings.map((building) => building.featureId);
    expect(ids).toEqual([...ids].sort());
  });
});

describe('building height', () => {
  const heightOf = (
    properties: Readonly<Record<string, unknown>>,
    tags?: Record<string, string>,
  ): { heightM: number; heightSource: string } => {
    const set = buildBuildingSet(
      {
        features: [feature([square(100, 1_300, 12)], { sf16_bldgid: 'SF0001', ...properties })],
        skippedNullGeometry: 0,
      },
      tags === undefined ? [] : [way(11, square(100, 1_300, 20), tags)],
      EVERYWHERE,
    );
    const building = set.buildings[0];
    if (building === undefined) throw new Error('the fixture produced no building');
    return { heightM: building.heightM, heightSource: building.heightSource };
  };

  it('prefers the surveyed LiDAR median', () => {
    // The median return, not the peak: the peak picks up the lift overrun, the parapet and
    // occasionally a tree leaning over the roof edge.
    expect(heightOf({ hgt_median_m: 18.5, peak_1st_m: 31 })).toEqual({
      heightM: 18.5,
      heightSource: 'datasf-lidar',
    });
  });

  it('reconstructs the height from first return and ground when the median is missing', () => {
    expect(heightOf({ median_1st_m: 40, gnd_min_m: 22 })).toEqual({
      heightM: 18,
      heightSource: 'datasf-lidar',
    });
    // A negative difference is not a building, it is a data error, so the fallbacks run on.
    expect(heightOf({ median_1st_m: 20, gnd_min_m: 22 }).heightSource).toBe('default-storeys');
  });

  it('reads numbers that arrive as strings, because SODA sends them that way', () => {
    expect(heightOf({ hgt_median_m: '15.5' })).toEqual({
      heightM: 15.5,
      heightSource: 'datasf-lidar',
    });
    expect(heightOf({ hgt_median_m: '' }).heightSource).toBe('default-storeys');
    expect(heightOf({ hgt_median_m: 'tall' }).heightSource).toBe('default-storeys');
  });

  it('falls back through the OSM height tags in order', () => {
    expect(heightOf({}, { height: '24' })).toEqual({ heightM: 24, heightSource: 'osm-height' });
    expect(heightOf({}, { 'building:height': '24' })).toEqual({
      heightM: 24,
      heightSource: 'osm-height',
    });
    // Feet, and feet-and-inches, both of which appear in San Francisco often enough to
    // matter. Read as metres they would produce a three-times-too-tall Mission.
    expect(heightOf({}, { height: '40 ft' }).heightM).toBeCloseTo(12.192, 6);
    expect(heightOf({}, { height: '12\'6"' }).heightM).toBeCloseTo(12 * 0.3048 + 6 * 0.0254, 6);
    expect(heightOf({}, { 'building:levels': '5' })).toEqual({
      heightM: 17,
      heightSource: 'osm-levels',
    });
    // A tagged height outranks a levels count, and nonsense in either falls through.
    expect(heightOf({}, { height: '24', 'building:levels': '5' }).heightSource).toBe('osm-height');
    expect(heightOf({}, { height: 'about six', 'building:levels': '5' }).heightSource).toBe(
      'osm-levels',
    );
    expect(heightOf({}, { 'building:levels': '0' }).heightSource).toBe('default-storeys');
  });

  it('assumes two storeys over a shopfront when nothing at all is known', () => {
    expect(heightOf({})).toEqual({ heightM: 6.8, heightSource: 'default-storeys' });
  });

  it('clamps to the range the extruder can draw', () => {
    // A zero-height building is a hole in the street and a 900 m one is a LiDAR return off
    // a passing crane. Both are the source's problem; neither may reach the geometry.
    expect(heightOf({ hgt_median_m: 0.4 }).heightM).toBe(BUILDING_HEIGHT.minM);
    expect(heightOf({ hgt_median_m: 900 }).heightM).toBe(BUILDING_HEIGHT.maxM);
  });

  it('counts every building under exactly one height source', () => {
    // The report quotes these four numbers as evidence for "authoritative height data", so
    // they have to add up to the building count and not to something near it.
    const set = buildBuildingSet(
      {
        features: [
          dataSfRow([square(100, 1_300, 12)], 'SF0001', 18),
          feature([square(140, 1_300, 12)], { sf16_bldgid: 'SF0002' }),
          feature([square(180, 1_300, 12)], { sf16_bldgid: 'SF0003' }),
        ],
        skippedNullGeometry: 0,
      },
      [
        way(500, square(180, 1_300, 20), { 'building:levels': '4' }),
        way(9, square(400, 1_300, 14)),
      ],
      EVERYWHERE,
    );
    const counts = set.heightSourceCounts;
    expect(counts).toEqual({
      'datasf-lidar': 1,
      'osm-height': 0,
      'osm-levels': 1,
      'default-storeys': 2,
    });
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    expect(total).toBe(set.buildings.length);
  });
});

describe('building geometry', () => {
  it('keeps a two-part footprint as one building under one id', () => {
    // A main block and a rear cottage on one parcel is one DataSF row, one persistent id
    // and one height. Splitting it would invent a second edit target for something the city
    // considers one building — and the `osm:` id grammar admits no suffix anyway.
    const set = buildBuildingSet(
      {
        features: [dataSfRow([square(100, 1_300, 10), square(140, 1_300, 20)], 'SF0001')],
        skippedNullGeometry: 0,
      },
      [],
      EVERYWHERE,
    );
    const building = set.buildings[0];
    expect(set.buildings).toHaveLength(1);
    expect(set.multiPart).toBe(1);
    expect(building?.rings).toHaveLength(2);
    expect(building?.footprintAreaM2).toBeCloseTo(100 + 400, 2);
    // Area-weighted, so the centroid sits nearer the larger part.
    expect(building?.centroid.x).toBeCloseTo((100 * 100 + 140 * 400) / 500, 2);
    expect(building?.centroid.z).toBeCloseTo(1_300, 2);
    expect(building?.bounds.minX).toBeCloseTo(95, 2);
    expect(building?.bounds.maxX).toBeCloseTo(150, 2);
  });

  it('drops parts too small to be worth their triangles', () => {
    const set = buildBuildingSet(
      {
        features: [
          dataSfRow([square(100, 1_300, 12), square(140, 1_300, 2)], 'SF0001'),
          dataSfRow([square(200, 1_300, 3)], 'SF0002'),
        ],
        skippedNullGeometry: 0,
      },
      [],
      EVERYWHERE,
    );
    expect(FOOTPRINT_SIMPLIFY.minAreaM2).toBe(12);
    expect(set.buildings).toHaveLength(1);
    expect(set.buildings[0]?.rings).toHaveLength(1);
    expect(set.rejectedTiny).toBe(2);
    expect(set.multiPart).toBe(0);
  });

  it('reports a collapsed ring as degenerate rather than crashing on it', () => {
    const spike: Point2[] = [
      { x: 100, z: 1_300 },
      { x: 100.001, z: 1_300 },
      { x: 100, z: 1_300.001 },
    ];
    const set = buildBuildingSet(
      { features: [dataSfRow([spike], 'SF0001')], skippedNullGeometry: 0 },
      [],
      EVERYWHERE,
    );
    expect(set.buildings).toHaveLength(0);
    expect(set.rejectedDegenerate).toBe(1);
  });

  it('caps the vertex count so one traced curve cannot cost fifty walls', () => {
    // Simplification alone leaves about nine vertices on a 15 m radius at 0.9 m tolerance,
    // so this checks that the hard cap is what finally bites.
    const set = buildBuildingSet(
      { features: [dataSfRow([circle(100, 1_300, 15, 40)], 'SF0001')], skippedNullGeometry: 0 },
      [],
      EVERYWHERE,
    );
    expect(set.buildings[0]?.rings[0]).toHaveLength(FOOTPRINT_SIMPLIFY.maxVertices);
    // Still recognisably the same building: a regular octagon inscribed in r = 15 keeps
    // 2√2·r² ≈ 636 m² of the circle's 707 m².
    expect(set.buildings[0]?.footprintAreaM2).toBeGreaterThan(600);
  });

  it('passes the source-level rejections through to the report', () => {
    const set = buildBuildingSet(
      {
        features: [
          feature([square(100, 1_300, 12)], { sf16_bldgid: 'SF0001' }, 3),
          feature([square(140, 1_300, 12)], { sf16_bldgid: 'SF0002' }, 1),
        ],
        skippedNullGeometry: 7,
      },
      [],
      EVERYWHERE,
    );
    expect(set.droppedHoles).toBe(4);
    expect(set.skippedNullGeometry).toBe(7);
  });

  it('ignores anything whose centroid falls outside the area of interest', () => {
    // The fetch box is deliberately padded past the tile block, so the overhang is expected
    // rather than a data problem, and it is dropped without a counter.
    const insideAoi = (x: number): boolean => x < 200;
    const set = buildBuildingSet(
      {
        features: [
          dataSfRow([square(100, 1_300, 12)], 'SF0001'),
          dataSfRow([square(400, 1_300, 12)], 'SF0002'),
        ],
        skippedNullGeometry: 0,
      },
      [way(77, square(600, 1_300, 20))],
      insideAoi,
    );
    expect(set.buildings.map((building) => building.featureId)).toEqual(['datasf:building/SF0001']);
    expect(set.osmOnly).toBe(0);
    expect(set.rejectedTiny + set.rejectedDegenerate + set.rejectedUnnameable).toBe(0);
  });

  it('assigns each building to the tile its centroid lands in', () => {
    const set = buildBuildingSet(
      {
        features: [
          dataSfRow([square(100, 1_300, 12)], 'SF0001'),
          dataSfRow([square(-100, 1_300, 12)], 'SF0002'),
          dataSfRow([square(100, 1_800, 12)], 'SF0003'),
        ],
        skippedNullGeometry: 0,
      },
      [],
      EVERYWHERE,
    );
    expect(set.buildings.map((building) => building.tileId)).toEqual([
      'sf_p000_p005',
      'sf_m001_p005',
      'sf_p000_p007',
    ]);
  });
});
