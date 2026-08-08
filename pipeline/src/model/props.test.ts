import { localToGeodetic, osmFeatureId } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import {
  REFERENCE_TREE_DBH_IN,
  STREET_LAMP_MODEL,
  STREET_TREE_MODEL,
  buildPropSet,
} from './props.js';
import type { Heightfield } from '../dem/heightfield.js';
import type { GeoPosition } from '../geo/geojson.js';
import type { OsmNode } from '../geo/osm.js';
import type { SodaRow } from '../geo/soda.js';

function geo(x: number, z: number): GeoPosition {
  const position = localToGeodetic({ x, y: 0, z });
  return [position.longitudeDeg, position.latitudeDeg];
}

/** A ground plane that tilts east, so a draped y proves the sample happened. */
const SLOPE: Heightfield = {
  heightAt: (x) => 20 + x / 10,
  normalAt: () => ({ x: 0, y: 1, z: 0 }),
  minHeightM: 0,
  maxHeightM: 100,
  nodeCount: 4,
  despikedNodeCount: 0,
};

/** A height with no short decimal expansion, for the quantisation test. */
const THIRDS: Heightfield = { ...SLOPE, heightAt: () => 1 / 3 };

function lamp(id: number, x: number, z: number, tags: Record<string, string> = {}): OsmNode {
  return {
    id,
    featureId: osmFeatureId('node', id),
    tags: { highway: 'street_lamp', ...tags },
    position: geo(x, z),
  };
}

function tree(treeid: string, x: number, z: number, extra: Record<string, unknown> = {}): SodaRow {
  const [longitude, latitude] = geo(x, z);
  return {
    treeid,
    planttype: 'Tree',
    latitude: String(latitude),
    longitude: String(longitude),
    ...extra,
  };
}

const EVERYWHERE = (): boolean => true;

describe('buildPropSet', () => {
  it('places a mapped street lamp and drapes it on the terrain', () => {
    const set = buildPropSet([lamp(88, 100, 1_300)], [], SLOPE, EVERYWHERE);
    const placement = set.placements[0];
    expect(set.placements).toHaveLength(1);
    expect(placement?.featureId).toBe('osm:node/88');
    expect(placement?.modelId).toBe(STREET_LAMP_MODEL);
    expect(placement?.x).toBeCloseTo(100, 3);
    expect(placement?.z).toBeCloseTo(1_300, 3);
    expect(placement?.y).toBeCloseTo(30, 3);
    expect(placement?.tileId).toBe('sf_p000_p005');
  });

  it('invents nothing: no input, no street furniture', () => {
    // The brief rules out procedural population, so there is deliberately no "a lamp every
    // 30 metres" path for this to fall back to.
    const set = buildPropSet([], [], SLOPE, EVERYWHERE);
    expect(set.placements).toHaveLength(0);
    expect(set.countsByModel.size).toBe(0);
  });

  it('skips OSM nodes that are not street lamps', () => {
    // The Overpass query asks for exactly this tag; anything else arriving here means a
    // query change nobody propagated, and guessing at it would place invented objects.
    const set = buildPropSet(
      [
        lamp(1, 100, 1_300),
        lamp(2, 110, 1_300, { highway: 'crossing' }),
        { ...lamp(3, 120, 1_300), tags: {} },
      ],
      [],
      SLOPE,
      EVERYWHERE,
    );
    expect(set.placements.map((placement) => placement.featureId)).toEqual(['osm:node/1']);
  });

  it('places inventory trees under their own persistent tree id', () => {
    const set = buildPropSet([], [tree('112233', 100, 1_300)], SLOPE, EVERYWHERE);
    expect(set.placements[0]?.featureId).toBe('datasf:tree/112233');
    expect(set.placements[0]?.modelId).toBe(STREET_TREE_MODEL);
  });

  it('refuses to plant a tree on a planter box', () => {
    // The inventory tracks landscaping in the same table. A tree model on a `Landscaping`
    // row is a fabricated object in a bake whose whole claim is provenance.
    const rows = [
      tree('1', 100, 1_300),
      { ...tree('2', 110, 1_300), planttype: 'Landscaping' },
      { ...tree('3', 120, 1_300), planttype: 'Planting' },
    ];
    const set = buildPropSet([], rows, SLOPE, EVERYWHERE);
    expect(set.placements.map((placement) => placement.featureId)).toEqual(['datasf:tree/1']);
    expect(set.nonTreeRows).toBe(2);
  });

  it('skips a row that has been hand-edited into uselessness', () => {
    // The canonicaliser drops these upstream, so reaching here means the cache was edited.
    // There is nothing to place either way, and a crash would be the wrong answer.
    const rows: SodaRow[] = [
      { ...tree('1', 100, 1_300), treeid: '' },
      { ...tree('2', 110, 1_300), latitude: 'north a bit' },
      { ...tree('3', 120, 1_300), longitude: undefined },
      tree('4', 130, 1_300),
    ];
    const set = buildPropSet([], rows, SLOPE, EVERYWHERE);
    expect(set.placements.map((placement) => placement.featureId)).toEqual(['datasf:tree/4']);
    expect(set.nonTreeRows).toBe(0);
  });

  it('counts what the area of interest excluded, for both populations', () => {
    const insideAoi = (x: number): boolean => x < 200;
    const set = buildPropSet(
      [lamp(1, 100, 1_300), lamp(2, 400, 1_300)],
      [tree('1', 100, 1_300), tree('2', 500, 1_300), tree('3', 600, 1_300)],
      SLOPE,
      insideAoi,
    );
    expect(set.placements).toHaveLength(2);
    expect(set.outsideAoi).toBe(3);
  });

  it('sizes a tree by the square root of its trunk diameter', () => {
    // Canopy spread grows roughly with √dbh, so a 28-inch veteran is twice a 7-inch one
    // rather than sixteen times. Linear scaling puts the AOI's 100-inch palm through the
    // top of the frustum.
    const scaleOf = (dbh: unknown): number => {
      const set = buildPropSet([], [tree('1', 100, 1_300, { dbh })], SLOPE, EVERYWHERE);
      return set.placements[0]?.scale ?? Number.NaN;
    };
    expect(REFERENCE_TREE_DBH_IN).toBe(7);
    expect(scaleOf(7)).toBe(1);
    expect(scaleOf('28')).toBe(2);
    expect(scaleOf(14)).toBeCloseTo(Math.SQRT2, 4);
    // Clamped at both ends: a shrub and a redwood both stop reading as a street tree.
    expect(scaleOf(0.5)).toBe(0.5);
    expect(scaleOf(100)).toBe(2);
  });

  it('falls back to a hashed size when the diameter was never recorded', () => {
    const withoutDbh = buildPropSet([], [tree('991', 100, 1_300)], SLOPE, EVERYWHERE);
    const zeroDbh = buildPropSet([], [tree('991', 100, 1_300, { dbh: '0' })], SLOPE, EVERYWHERE);
    const scale = withoutDbh.placements[0]?.scale ?? Number.NaN;
    // ±6% of nominal: enough to break the stamped-out look, not enough to read as a
    // different object.
    expect(scale).toBeGreaterThanOrEqual(0.94);
    expect(scale).toBeLessThanOrEqual(1.06);
    expect(zeroDbh.placements[0]?.scale).toBe(scale);
    expect(withoutDbh.treesSizedFromDbh).toBe(0);

    const measured = buildPropSet([], [tree('991', 100, 1_300, { dbh: 7 })], SLOPE, EVERYWHERE);
    expect(measured.treesSizedFromDbh).toBe(1);
  });

  it('derives rotation from the stable id, never from a random number', () => {
    // `Math.random()` here would break byte-identical re-bakes, which is the property the
    // whole pipeline is built around.
    const once = buildPropSet([lamp(88, 100, 1_300)], [], SLOPE, EVERYWHERE);
    const twice = buildPropSet([lamp(88, 100, 1_300)], [], SLOPE, EVERYWHERE);
    expect(twice.placements).toEqual(once.placements);

    const yaws = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => {
      const set = buildPropSet([lamp(id, 100, 1_300)], [], SLOPE, EVERYWHERE);
      return set.placements[0]?.yawRad ?? Number.NaN;
    });
    for (const yaw of yaws) {
      expect(yaw).toBeGreaterThanOrEqual(0);
      expect(yaw).toBeLessThan(Math.PI * 2);
    }
    // Eight lamps in a row all facing the same way would be visibly stamped out.
    expect(new Set(yaws).size).toBeGreaterThan(6);
  });

  it('quantises yaw and draped height, because f32 determinism starts here', () => {
    const set = buildPropSet([lamp(88, 100, 1_300)], [], THIRDS, EVERYWHERE);
    const placement = set.placements[0];
    expect(placement?.y).toBe(0.3333);
    expect(placement?.yawRad).toBe(Math.round((placement?.yawRad ?? 0) * 1e5) / 1e5);
  });

  it('emits placements grouped by model and ordered by id', () => {
    // The 20-byte instance buffer is written in this order, so leaving it to the input's
    // order would leave the bake's bytes to the input's order too.
    const lamps = [lamp(30, 100, 1_300), lamp(10, 110, 1_300), lamp(20, 120, 1_300)];
    const trees = [tree('300', 130, 1_300), tree('100', 140, 1_300)];
    const forward = buildPropSet(lamps, trees, SLOPE, EVERYWHERE);
    const backward = buildPropSet([...lamps].reverse(), [...trees].reverse(), SLOPE, EVERYWHERE);

    expect(forward.placements.map((placement) => placement.featureId)).toEqual([
      'osm:node/10',
      'osm:node/20',
      'osm:node/30',
      'datasf:tree/100',
      'datasf:tree/300',
    ]);
    expect(backward.placements).toEqual(forward.placements);
  });

  it('counts placements per model, which is what the report and the buffers need', () => {
    const set = buildPropSet(
      [lamp(1, 100, 1_300), lamp(2, 110, 1_300)],
      [tree('1', 120, 1_300), tree('2', 130, 1_300), tree('3', 140, 1_300)],
      SLOPE,
      EVERYWHERE,
    );
    expect(set.countsByModel.get(STREET_LAMP_MODEL)).toBe(2);
    expect(set.countsByModel.get(STREET_TREE_MODEL)).toBe(3);
    expect([...set.countsByModel.values()].reduce((sum, count) => sum + count, 0)).toBe(
      set.placements.length,
    );
  });

  it('assigns each placement to the tile it stands in', () => {
    const set = buildPropSet([lamp(1, 100, 1_300), lamp(2, -100, 1_800)], [], SLOPE, EVERYWHERE);
    expect(set.placements.map((placement) => placement.tileId)).toEqual([
      'sf_p000_p005',
      'sf_m001_p007',
    ]);
  });
});
