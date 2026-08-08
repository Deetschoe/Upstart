import { osmFeatureId } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import { SIDEWALK_COLOUR } from '../config/palette.js';
import { KERB_COLOUR, classifyRoad, compareRoadDrawOrder, totalWidthM } from './roads.js';
import type { OsmWay } from '../geo/osm.js';
import type { RoadKind } from './roads.js';

/** Classification reads tags and nothing else, so the geometry stays empty. */
function way(tags: Record<string, string>, id = 1): OsmWay {
  return { id, featureId: osmFeatureId('way', id), tags, geometry: [], closed: false };
}

function classify(tags: Record<string, string>): RoadKind {
  const kind = classifyRoad(way(tags));
  if (kind === null) throw new Error(`expected ${JSON.stringify(tags)} to classify as a road`);
  return kind;
}

const DRIVABLE_CLASSES = [
  'motorway',
  'motorway_link',
  'trunk',
  'trunk_link',
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
  'tertiary',
  'tertiary_link',
  'residential',
  'unclassified',
  'living_street',
  'service',
] as const;

const PATH_CLASSES = ['pedestrian', 'footway', 'path', 'cycleway', 'steps'] as const;

describe('classifyRoad', () => {
  it('skips anything that is not a rendered surface', () => {
    // `proposed`, `construction` and friends are either not there yet or not a surface. A
    // ribbon along one of them is a road the player can see and drive on that does not
    // exist in the city.
    expect(classifyRoad(way({}))).toBeNull();
    expect(classifyRoad(way({ building: 'yes' }))).toBeNull();
    expect(classifyRoad(way({ highway: 'proposed' }))).toBeNull();
    expect(classifyRoad(way({ highway: 'construction' }))).toBeNull();
    expect(classifyRoad(way({ highway: 'elevator' }))).toBeNull();
  });

  it('rejects a plaza polygon tagged as a highway', () => {
    // `highway=pedestrian` + `area=yes` is the outline of a square, not a path across it.
    // Ribboning it draws a loop around the plaza and leaves the middle bare.
    expect(classifyRoad(way({ highway: 'pedestrian', area: 'yes' }))).toBeNull();
    expect(classifyRoad(way({ highway: 'pedestrian' }))).not.toBeNull();
  });

  it('gives a Mission residential street a carriageway you can park either side of', () => {
    // The width judgement this module exists to make: OSM's class is functional, and 5.5 m
    // would be a European village rather than a street between two rows of parked cars.
    expect(classify({ highway: 'residential' })).toEqual({
      roadClass: 'street',
      widthM: 7.5,
      kerbWidthM: 2.6,
      drivable: true,
    });
  });

  it('prefers a surveyed width to a lane count to a class guess', () => {
    expect(classify({ highway: 'residential', width: '9' }).widthM).toBe(9);
    expect(classify({ highway: 'residential', lanes: '4' }).widthM).toBe(15);
    // Both tagged: the measurement wins, because the lane count is still an inference.
    expect(classify({ highway: 'residential', width: '9', lanes: '4' }).widthM).toBe(9);
  });

  it('reads a width in feet, which is how half of San Francisco is tagged', () => {
    expect(classify({ highway: 'residential', width: '30 ft' }).widthM).toBeCloseTo(9.144, 9);
    expect(classify({ highway: 'residential', width: "20'" }).widthM).toBeCloseTo(6.096, 9);
    expect(classify({ highway: 'residential', width: '8 m' }).widthM).toBe(8);
    // Unusable values fall through to the lane count rather than producing NaN metres.
    expect(classify({ highway: 'residential', width: 'wide' }).widthM).toBe(7.5);
    expect(classify({ highway: 'residential', width: '' }).widthM).toBe(7.5);
  });

  it('ignores a lane count that cannot be true', () => {
    for (const lanes of ['0', '-2', '13', 'two', '']) {
      expect(classify({ highway: 'residential', lanes }).widthM).toBe(7.5);
    }
    expect(classify({ highway: 'residential', lanes: '3' }).widthM).toBe(11.25);
  });

  it('halves an untagged one-way, and only an untagged one', () => {
    // An alley tagged `oneway=yes` and nothing else would otherwise be drawn at the
    // two-lane class default — twice its real width, which on the Mission's alleys reads as
    // a street where there is a gap between buildings.
    expect(classify({ highway: 'service', oneway: 'yes' }).widthM).toBe(1.5);
    expect(classify({ highway: 'service' }).widthM).toBe(3);
    // A one-way that carries its own numbers already tells the truth about its width.
    expect(classify({ highway: 'service', oneway: 'yes', lanes: '1' }).widthM).toBe(3);
    expect(classify({ highway: 'service', oneway: 'yes', width: '4' }).widthM).toBe(4);
    expect(classify({ highway: 'service', oneway: 'no' }).widthM).toBe(3);
  });

  it('never emits a ribbon too narrow to see or wide enough to swallow a block', () => {
    expect(classify({ highway: 'residential', width: '0.3' }).widthM).toBe(1.2);
    expect(classify({ highway: 'residential', width: '80' }).widthM).toBe(40);
    // 12 lanes of motorway is 44.4 m, which is nothing in the Mission and is clamped.
    expect(classify({ highway: 'motorway', lanes: '12' }).widthM).toBe(40);
    // The one-way halving cannot push a footpath below the floor either.
    expect(classify({ highway: 'path', oneway: 'yes' }).widthM).toBe(1.2);
  });

  it('marks every motor class drivable and every path class not', () => {
    // `drivable` is the flag a routing graph will be built from later, so it has to mean
    // exactly one thing now rather than be tidied up then.
    for (const highway of DRIVABLE_CLASSES) {
      expect(classify({ highway }).drivable).toBe(true);
    }
    for (const highway of PATH_CLASSES) {
      const kind = classify({ highway });
      expect(kind.drivable).toBe(false);
      expect(kind.roadClass).toBe('path');
      // Paths are kerbless: a sidewalk with a sidewalk beside it.
      expect(kind.kerbWidthM).toBe(0);
    }
  });

  it('gives every known class a width and kerb the ribboner can use', () => {
    for (const highway of [...DRIVABLE_CLASSES, ...PATH_CLASSES]) {
      const kind = classify({ highway });
      expect(kind.widthM).toBeGreaterThanOrEqual(1.2);
      expect(kind.widthM).toBeLessThanOrEqual(40);
      expect(kind.kerbWidthM).toBeGreaterThanOrEqual(0);
      expect(['arterial', 'street', 'service', 'path']).toContain(kind.roadClass);
    }
  });

  it('widens with the class, from alley to arterial', () => {
    const widthOf = (highway: string): number => totalWidthM(classify({ highway }));
    expect(widthOf('service')).toBeLessThan(widthOf('residential'));
    expect(widthOf('residential')).toBeLessThan(widthOf('secondary'));
    expect(widthOf('secondary')).toBeLessThan(widthOf('primary'));
  });
});

describe('totalWidthM', () => {
  it('counts the kerb on both sides', () => {
    expect(totalWidthM(classify({ highway: 'residential' }))).toBeCloseTo(7.5 + 2.6 * 2, 9);
    expect(totalWidthM(classify({ highway: 'footway' }))).toBe(2.2);
  });
});

describe('compareRoadDrawOrder', () => {
  const entry = (highway: string, featureId: string): { kind: RoadKind; featureId: string } => ({
    kind: classify({ highway }),
    featureId,
  });

  it('draws the wide road first so the alley does not pave over Valencia', () => {
    // Ribbons overlap at every junction and at equal height the later triangle wins the
    // depth fight, so order is the whole of the answer here.
    const sorted = [
      entry('service', 'osm:way/3'),
      entry('primary', 'osm:way/1'),
      entry('residential', 'osm:way/2'),
    ].sort(compareRoadDrawOrder);
    expect(sorted.map((road) => road.featureId)).toEqual(['osm:way/1', 'osm:way/2', 'osm:way/3']);
  });

  it('breaks a tie on the feature id, never on arrival order', () => {
    // Two residential streets are exactly the same width. Overpass's order is not a fact
    // about the city, and letting it decide would make the bake non-reproducible.
    const roads = [
      entry('residential', 'osm:way/900'),
      entry('residential', 'osm:way/100'),
      entry('residential', 'osm:way/500'),
    ];
    expect([...roads].sort(compareRoadDrawOrder).map((road) => road.featureId)).toEqual([
      'osm:way/100',
      'osm:way/500',
      'osm:way/900',
    ]);
    expect(
      [...roads]
        .reverse()
        .sort(compareRoadDrawOrder)
        .map((road) => road.featureId),
    ).toEqual(['osm:way/100', 'osm:way/500', 'osm:way/900']);
  });

  it('is a consistent comparator', () => {
    const a = entry('primary', 'osm:way/1');
    const b = entry('residential', 'osm:way/2');
    expect(compareRoadDrawOrder(a, a)).toBe(0);
    expect(Math.sign(compareRoadDrawOrder(a, b))).toBe(-Math.sign(compareRoadDrawOrder(b, a)));
  });
});

describe('KERB_COLOUR', () => {
  it('is the sidewalk colour, so kerbs and pavements stay one material', () => {
    expect(KERB_COLOUR).toBe(SIDEWALK_COLOUR);
  });
});
