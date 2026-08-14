import { describe, expect, it } from 'vitest';
import type { AssetProvenance, SourceFeatureId } from '@grandfun/shared';
import {
  IDENTITY_QUATERNION,
  PROVENANCE_SCHEMA_VERSION,
  modelId,
  sourceFeatureId,
  tileIdFromCoord,
} from '@grandfun/shared';
import { Object3D } from 'three';
import type { EditorObjectState } from '../scene.js';
import type { SelectionEntry } from '../selection.js';
import {
  HEIGHT_SOURCES,
  UNKNOWN_VALUE,
  formatFeatureRecord,
  inspectFeature,
  inspectSelection,
  isHeightSource,
  summariseSelection,
  type FeatureFacts,
} from './feature-inspector.js';

const TILE = tileIdFromCoord({ x: 4, z: 9 });
const BUILDING = sourceFeatureId('osm', 'way/24601');
const PLACED = sourceFeatureId('grandfun', 'sess/00000007');

function provenance(overrides: Partial<AssetProvenance>): AssetProvenance {
  return {
    schemaVersion: PROVENANCE_SCHEMA_VERSION,
    title: 'OpenStreetMap',
    sourceUrl: 'https://www.openstreetmap.org/copyright',
    licence: 'ODbL-1.0',
    attribution: '© OpenStreetMap contributors',
    rightsDeclared: true,
    submittedBy: 'deetschoe',
    submittedAt: '2026-08-08T12:30:00-07:00',
    optimization: null,
    ...overrides,
  };
}

const OSM = provenance({});
const LIDAR = provenance({
  title: 'DataSF building footprints',
  sourceUrl: 'https://data.sfgov.org/d/ynuv-fyni',
  licence: 'public-domain',
  attribution: null,
});

function entry(featureId: SourceFeatureId): SelectionEntry {
  return { featureId, tileId: TILE, object: new Object3D(), source: 'batch', index: 0 };
}

function state(overrides: Partial<EditorObjectState>): EditorObjectState {
  return {
    featureId: BUILDING,
    modelId: null,
    transform: null,
    hidden: false,
    heightM: null,
    properties: {},
    ...overrides,
  };
}

const withProvenance = {
  provenance: { dataSourcesFor: () => [OSM, LIDAR] },
};

function facts(value: FeatureFacts): { factsFor: () => FeatureFacts } {
  return { factsFor: () => value };
}

describe('the height source union', () => {
  it('is guarded, because it arrives from glTF extras the browser did not write', () => {
    for (const source of HEIGHT_SOURCES) {
      expect(isHeightSource(source)).toBe(true);
    }
    expect(isHeightSource('lidar')).toBe(false);
    expect(isHeightSource(undefined)).toBe(false);
  });
});

describe('inspecting one feature', () => {
  it('reads the stable id apart into a namespace and an origin', () => {
    expect(inspectFeature(entry(BUILDING)).namespace).toBe('osm');
    expect(inspectFeature(entry(BUILDING)).origin).toBe('baked');
    expect(inspectFeature(entry(PLACED)).origin).toBe('editor');
  });

  it('says unknown rather than inventing a height the bake never carried', () => {
    const record = inspectFeature(entry(BUILDING), withProvenance);
    expect(record.heightM).toBeNull();
    expect(record.heightSource).toBeNull();
    expect(record.heightDataset).toBeNull();
  });

  it('cites the dataset the height actually came from, not the one the geometry did', () => {
    const record = inspectFeature(entry(BUILDING), {
      ...withProvenance,
      facts: facts({ heightM: 31.4, heightSource: 'datasf-lidar' }),
    });

    expect(record.dataset?.title).toBe('OpenStreetMap');
    expect(record.heightM).toBe(31.4);
    expect(record.heightDataset?.title).toBe('DataSF building footprints');
  });

  it('attributes an OSM-tagged height to OSM', () => {
    const record = inspectFeature(entry(BUILDING), {
      ...withProvenance,
      facts: facts({ heightM: 12, heightSource: 'osm-height' }),
    });
    expect(record.heightDataset?.licence).toBe('ODbL-1.0');
  });

  it('refuses to put a licence on a default storey count', () => {
    // Nobody measured it, so there is no dataset to credit and none is claimed.
    const record = inspectFeature(entry(BUILDING), {
      ...withProvenance,
      facts: facts({ heightM: 9, heightSource: 'default-storeys' }),
    });
    expect(record.heightSource).toBe('default-storeys');
    expect(record.heightDataset).toBeNull();
  });

  it('drops the citation once a human has overridden the height', () => {
    const record = inspectFeature(entry(BUILDING), {
      ...withProvenance,
      facts: facts({ heightM: 31.4, heightSource: 'datasf-lidar' }),
      stateOf: () => state({ heightM: 18 }),
    });

    expect(record.heightM).toBe(18);
    expect(record.heightOverridden).toBe(true);
    // The lidar did not measure 18 m; saying it did would be a false citation.
    expect(record.heightDataset).toBeNull();
  });

  it('attributes nothing upstream for an object placed in the editor', () => {
    const record = inspectFeature(entry(PLACED), withProvenance);
    expect(record.dataset).toBeNull();
  });

  it('reports edited state without the caller having to diff anything', () => {
    const untouched = inspectFeature(entry(BUILDING), { stateOf: () => null });
    expect(untouched.edited).toBe(false);
    expect(untouched.hidden).toBe(false);

    const moved = inspectFeature(entry(BUILDING), {
      stateOf: () =>
        state({
          transform: {
            position: { x: 1, y: 0, z: 0 },
            rotation: IDENTITY_QUATERNION,
            scale: { x: 1, y: 1, z: 1 },
          },
        }),
    });
    expect(moved.edited).toBe(true);

    const deleted = inspectFeature(entry(BUILDING), { stateOf: () => state({ hidden: true }) });
    expect(deleted.hidden).toBe(true);
    expect(deleted.edited).toBe(true);

    const scripted = inspectFeature(entry(BUILDING), {
      stateOf: () => state({ properties: { opacity: 0.5 } }),
    });
    expect(scripted.edited).toBe(true);
  });

  it('works with no ports at all, which is what the editor has on a cold tile', () => {
    const record = inspectFeature(entry(BUILDING));
    expect(record.featureId).toBe(BUILDING);
    expect(record.tileId).toBe(TILE);
    expect(record.dataset).toBeNull();
    expect(Object.isFrozen(record)).toBe(true);
  });

  it('is a pure function of its inputs', () => {
    const one = entry(BUILDING);
    expect(inspectFeature(one, withProvenance)).toEqual(inspectFeature(one, withProvenance));
  });

  it('maps a whole selection in the order it was picked', () => {
    const records = inspectSelection([entry(PLACED), entry(BUILDING)]);
    expect(records.map((record) => record.featureId)).toEqual([PLACED, BUILDING]);
    expect(inspectSelection([])).toEqual([]);
  });
});

describe('formatting a record', () => {
  it('never shows a blank where a fact is missing', () => {
    const rows = formatFeatureRecord(inspectFeature(entry(BUILDING)));
    const byLabel = new Map(rows.map((row) => [row.label, row]));

    expect(byLabel.get('Feature')?.value).toBe(BUILDING);
    expect(byLabel.get('Dataset')?.value).toBe(UNKNOWN_VALUE);
    expect(byLabel.get('Licence')?.value).toBe(UNKNOWN_VALUE);
    expect(byLabel.get('Height')?.value).toBe(UNKNOWN_VALUE);
    expect(byLabel.get('Height')?.hint).toBe('not carried by the bake');
  });

  it('puts the licence and its credit line where they can be read together', () => {
    const rows = formatFeatureRecord(inspectFeature(entry(BUILDING), withProvenance));
    const licence = rows.find((row) => row.label === 'Licence');
    expect(licence?.value).toBe('ODbL-1.0');
    expect(licence?.hint).toBe('© OpenStreetMap contributors');
  });

  it('names the height provenance in words rather than in its enum', () => {
    const rows = formatFeatureRecord(
      inspectFeature(entry(BUILDING), {
        ...withProvenance,
        facts: facts({ heightM: 31.42, heightSource: 'datasf-lidar' }),
      }),
    );
    const height = rows.find((row) => row.label === 'Height');
    expect(height?.value).toBe('31.4 m');
    expect(height?.hint).toBe('DataSF lidar — DataSF building footprints');
  });

  it("marks an overridden height as the artist's own", () => {
    const rows = formatFeatureRecord(
      inspectFeature(entry(BUILDING), { stateOf: () => state({ heightM: 18 }) }),
    );
    expect(rows.find((row) => row.label === 'Height')?.hint).toBe('edited in this session');
  });

  it('calls a deleted feature hidden rather than destroyed', () => {
    const rows = formatFeatureRecord(
      inspectFeature(entry(BUILDING), { stateOf: () => state({ hidden: true }) }),
    );
    const stateRow = rows.find((row) => row.label === 'State');
    expect(stateRow?.value).toBe('deleted');
    expect(stateRow?.hint).toBe('hidden by an edit, not destroyed');
  });

  it('adds a model row only when there is a model', () => {
    const bare = formatFeatureRecord(inspectFeature(entry(BUILDING)));
    expect(bare.some((row) => row.label === 'Model')).toBe(false);

    const placed = formatFeatureRecord(
      inspectFeature(entry(PLACED), { stateOf: () => state({ modelId: modelId('streetlamp') }) }),
    );
    expect(placed.find((row) => row.label === 'Model')?.value).toBe('mdl_streetlamp');
  });
});

describe('the heading over a selection', () => {
  it('names one feature and counts many', () => {
    expect(summariseSelection([])).toBe('Nothing selected');
    expect(summariseSelection(inspectSelection([entry(BUILDING)]))).toBe(BUILDING);
    expect(summariseSelection(inspectSelection([entry(BUILDING), entry(PLACED)]))).toBe(
      '2 features selected',
    );
  });
});
