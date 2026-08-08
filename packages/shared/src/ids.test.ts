import { describe, expect, it } from 'vitest';
import {
  isAuthorId,
  isModelId,
  isSourceFeatureId,
  modelId,
  osmFeatureId,
  parseSourceFeatureId,
  sourceFeatureId,
} from './ids.js';

describe('source feature ids', () => {
  it('builds the canonical OSM form', () => {
    expect(osmFeatureId('way', 24601)).toBe('osm:way/24601');
    expect(osmFeatureId('node', 1)).toBe('osm:node/1');
    expect(osmFeatureId('relation', 999)).toBe('osm:relation/999');
  });

  it('refuses element ids that could not have come from OSM', () => {
    expect(() => osmFeatureId('way', 0)).toThrow(RangeError);
    expect(() => osmFeatureId('way', -5)).toThrow(RangeError);
    expect(() => osmFeatureId('way', 1.5)).toThrow(RangeError);
  });

  it('parses ids into namespace and local id', () => {
    expect(parseSourceFeatureId('osm:way/24601')).toEqual({
      namespace: 'osm',
      localId: 'way/24601',
    });
    expect(parseSourceFeatureId('grandfun:01J8Z2Q4')).toEqual({
      namespace: 'grandfun',
      localId: '01J8Z2Q4',
    });
  });

  it('rejects malformed ids rather than orphaning the deltas that target them', () => {
    expect(parseSourceFeatureId('way/24601')).toBeNull(); // no namespace
    expect(parseSourceFeatureId('osm:way/0')).toBeNull(); // zero element id
    expect(parseSourceFeatureId('osm:building/24601')).toBeNull(); // not an OSM element type
    expect(parseSourceFeatureId('osm:way/abc')).toBeNull();
    expect(parseSourceFeatureId('nope:way/1')).toBeNull(); // unknown namespace
    expect(parseSourceFeatureId(':way/1')).toBeNull();
    expect(parseSourceFeatureId('osm:')).toBeNull();
    expect(parseSourceFeatureId('osm:way 1')).toBeNull();
    expect(parseSourceFeatureId(42)).toBeNull();
  });

  it('narrows with isSourceFeatureId', () => {
    expect(isSourceFeatureId('datasf:building/13a9f')).toBe(true);
    expect(isSourceFeatureId('way/24601')).toBe(false);
  });

  it('validates when built through sourceFeatureId', () => {
    expect(sourceFeatureId('datasf', 'building/13a9f')).toBe('datasf:building/13a9f');
    expect(() => sourceFeatureId('osm', 'building/1')).toThrow(RangeError);
  });
});

describe('model ids', () => {
  it('accepts the documented shape', () => {
    expect(modelId('9f2a')).toBe('mdl_9f2a');
    expect(isModelId('mdl_31bc')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isModelId('9f2a')).toBe(false);
    expect(isModelId('mdl_AB')).toBe(false); // uppercase, and too short
    expect(isModelId('mdl_')).toBe(false);
    expect(() => modelId('no')).toThrow(RangeError);
  });
});

describe('author ids', () => {
  it('accepts ordinary usernames', () => {
    expect(isAuthorId('deetschoe')).toBe(true);
    expect(isAuthorId('jenny')).toBe(true);
    expect(isAuthorId('a1')).toBe(true);
  });

  it('rejects shapes that would break a credit list', () => {
    expect(isAuthorId('')).toBe(false);
    expect(isAuthorId('a')).toBe(false);
    expect(isAuthorId('-leading')).toBe(false);
    expect(isAuthorId('trailing-')).toBe(false);
    expect(isAuthorId('Has Spaces')).toBe(false);
  });
});
