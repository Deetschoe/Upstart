import { describe, expect, it } from 'vitest';
import { IDENTITY_TRANSFORM } from './coords.js';
import type { EditDelta } from './delta.js';
import {
  CONTENT_PRECEDENCE,
  compareDeltas,
  contentLayerPrecedence,
  deltaTarget,
  isEditDelta,
  isTileDeltaDocument,
  pinnedFeatureIds,
  sortDeltas,
} from './delta.js';
import { CONTRACT_VERSION, DELTA_SCHEMA_VERSION } from './version.js';

const base = { author: 'deetschoe', ts: 1_786_000_000_000, baseBakeRevision: 1 } as const;

const setHeight: EditDelta = {
  ...base,
  deltaId: 'd-0001',
  op: 'setHeight',
  target: 'osm:way/24601',
  heightM: 14.5,
};

const replace: EditDelta = {
  ...base,
  deltaId: 'd-0002',
  op: 'replace',
  target: 'osm:way/24602',
  modelId: 'mdl_9f2a',
  transform: null,
};

const add: EditDelta = {
  ...base,
  deltaId: 'd-0003',
  op: 'add',
  featureId: 'grandfun:01J8Z2Q4',
  modelId: 'mdl_31bc',
  transform: IDENTITY_TRANSFORM,
};

const remove: EditDelta = {
  ...base,
  deltaId: 'd-0004',
  op: 'delete',
  target: 'osm:way/24603',
};

const move: EditDelta = {
  ...base,
  deltaId: 'd-0005',
  op: 'move',
  target: 'osm:node/551',
  transform: IDENTITY_TRANSFORM,
};

describe('the five edit operations', () => {
  it('validates every documented op', () => {
    for (const delta of [setHeight, replace, add, remove, move]) {
      expect(isEditDelta(delta)).toBe(true);
    }
  });

  it('rejects an unknown op', () => {
    expect(isEditDelta({ ...base, deltaId: 'd', op: 'setColour', target: 'osm:way/1' })).toBe(
      false,
    );
  });

  it('rejects a delta whose target could not survive a re-bake', () => {
    expect(isEditDelta({ ...remove, target: 'way/24603' })).toBe(false);
    expect(isEditDelta({ ...remove, target: 42 })).toBe(false);
  });

  it('rejects an op carrying the wrong payload', () => {
    expect(isEditDelta({ ...setHeight, heightM: -3 })).toBe(false);
    expect(isEditDelta({ ...setHeight, heightM: '14.5' })).toBe(false);
    expect(isEditDelta({ ...replace, modelId: 'nope' })).toBe(false);
    expect(isEditDelta({ ...move, transform: { position: { x: 0, y: 0, z: 0 } } })).toBe(false);
    expect(isEditDelta({ ...add, featureId: undefined })).toBe(false);
  });

  it('requires attribution and a timestamp on every delta', () => {
    expect(isEditDelta({ ...remove, author: '' })).toBe(false);
    expect(isEditDelta({ ...remove, author: 'Has Spaces' })).toBe(false);
    expect(isEditDelta({ ...remove, ts: -1 })).toBe(false);
    expect(isEditDelta({ ...remove, deltaId: '' })).toBe(false);
  });

  it('names the feature an add creates', () => {
    expect(deltaTarget(add)).toBe('grandfun:01J8Z2Q4');
    expect(deltaTarget(remove)).toBe('osm:way/24603');
  });
});

describe('composition order', () => {
  it('orders by timestamp, then deltaId', () => {
    const earlier = { ...remove, deltaId: 'd-9999', ts: 1 };
    const later = { ...remove, deltaId: 'd-0001', ts: 2 };
    expect(compareDeltas(earlier, later)).toBeLessThan(0);
  });

  it('breaks same-millisecond ties deterministically', () => {
    const a = { ...remove, deltaId: 'd-0001' };
    const b = { ...remove, deltaId: 'd-0002' };
    expect(compareDeltas(a, b)).toBeLessThan(0);
    expect(compareDeltas(b, a)).toBeGreaterThan(0);
    expect(compareDeltas(a, a)).toBe(0);
  });

  it('sorts without mutating the input', () => {
    const input = [move, add, setHeight];
    const sorted = sortDeltas(input);
    expect(input).toEqual([move, add, setHeight]);
    expect(sorted.map((delta) => delta.deltaId)).toEqual(['d-0001', 'd-0003', 'd-0005']);
  });
});

describe('precedence and pinning', () => {
  it('ranks deltas above rules above generation', () => {
    expect(CONTENT_PRECEDENCE).toEqual(['generated', 'rules', 'deltas']);
    expect(contentLayerPrecedence('deltas')).toBeGreaterThan(contentLayerPrecedence('rules'));
    expect(contentLayerPrecedence('rules')).toBeGreaterThan(contentLayerPrecedence('generated'));
  });

  it('pins every feature a human has touched', () => {
    const pinned = pinnedFeatureIds([setHeight, replace, add, remove, move]);
    expect(pinned.has('osm:way/24601')).toBe(true);
    expect(pinned.has('grandfun:01J8Z2Q4')).toBe(true);
    expect(pinned.has('osm:way/99999')).toBe(false);
    expect(pinned.size).toBe(5);
  });
});

describe('tile delta documents', () => {
  it('accepts a complete document', () => {
    expect(
      isTileDeltaDocument({
        schemaVersion: DELTA_SCHEMA_VERSION,
        contractVersion: CONTRACT_VERSION,
        tileId: 'sf_p012_m003',
        deltas: [setHeight, replace, add, remove],
      }),
    ).toBe(true);
  });

  it('accepts an empty edit log', () => {
    expect(
      isTileDeltaDocument({
        schemaVersion: DELTA_SCHEMA_VERSION,
        contractVersion: CONTRACT_VERSION,
        tileId: 'sf_p000_p000',
        deltas: [],
      }),
    ).toBe(true);
  });

  it('rejects a document with one bad delta in it', () => {
    expect(
      isTileDeltaDocument({
        schemaVersion: DELTA_SCHEMA_VERSION,
        contractVersion: CONTRACT_VERSION,
        tileId: 'sf_p012_m003',
        deltas: [setHeight, { ...remove, target: 'way/1' }],
      }),
    ).toBe(false);
  });
});
