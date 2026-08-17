import { describe, expect, it } from 'vitest';
import type { AssetProvenance } from './provenance.js';
import {
  ASSET_LICENCES,
  isAssetOptimizationRecord,
  isAssetProvenance,
  requiresAttribution,
} from './provenance.js';
import { PROVENANCE_SCHEMA_VERSION } from './version.js';

const provenance: AssetProvenance = {
  schemaVersion: PROVENANCE_SCHEMA_VERSION,
  title: 'Street lamp, Victorian',
  sourceUrl: 'https://poly.pizza/m/example',
  licence: 'CC-BY-4.0',
  attribution: 'Poly by Google',
  rightsDeclared: true,
  submittedBy: 'deetschoe',
  submittedAt: '2026-08-08T12:30:00-07:00',
  optimization: {
    tool: 'gltf-transform',
    toolVersion: '4.0.0',
    triangleCountBefore: 12_400,
    triangleCountAfter: 148,
    byteLengthBefore: 2_100_000,
    byteLengthAfter: 31_400,
    maxTextureDimensionPx: 1024,
  },
};

describe('the licence gate', () => {
  it('has no unknown option', () => {
    expect(ASSET_LICENCES).not.toContain('unknown');
    expect(isAssetProvenance({ ...provenance, licence: 'unknown' })).toBe(false);
    expect(isAssetProvenance({ ...provenance, licence: null })).toBe(false);
  });

  it('requires attribution for every licence that demands it', () => {
    expect(requiresAttribution('CC-BY-4.0')).toBe(true);
    expect(requiresAttribution('CC-BY-SA-4.0')).toBe(true);
    expect(requiresAttribution('ODbL-1.0')).toBe(true);
    expect(requiresAttribution('original-work')).toBe(true);
    expect(requiresAttribution('CC0-1.0')).toBe(false);
    expect(requiresAttribution('public-domain')).toBe(false);
  });

  it('enforces the attribution rule rather than trusting the submitter', () => {
    expect(isAssetProvenance({ ...provenance, attribution: null })).toBe(false);
    expect(isAssetProvenance({ ...provenance, licence: 'CC0-1.0', attribution: null })).toBe(true);
  });

  it('makes an undeclared rights checkbox unrepresentable', () => {
    expect(isAssetProvenance({ ...provenance, rightsDeclared: false })).toBe(false);
    expect(isAssetProvenance({ ...provenance, rightsDeclared: 'yes' })).toBe(false);
  });

  it('requires a source URL and a submitter', () => {
    expect(isAssetProvenance({ ...provenance, sourceUrl: '' })).toBe(false);
    expect(isAssetProvenance({ ...provenance, submittedBy: '' })).toBe(false);
  });

  it('accepts a dataset with no optimisation pass', () => {
    expect(isAssetProvenance({ ...provenance, optimization: null })).toBe(true);
  });
});

describe('optimisation records', () => {
  it('accepts a complete record', () => {
    expect(isAssetOptimizationRecord(provenance.optimization)).toBe(true);
  });

  it('rejects a record missing the numbers the budget check needs', () => {
    expect(isAssetOptimizationRecord({ tool: 'gltf-transform', toolVersion: '4.0.0' })).toBe(false);
    expect(
      isAssetOptimizationRecord({ ...provenance.optimization, maxTextureDimensionPx: 0 }),
    ).toBe(false);
  });
});

describe('committed provenance records', () => {
  it('content/face/model.provenance.json is a valid AssetProvenance', async () => {
    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
    const raw: unknown = JSON.parse(
      await readFile(join(repoRoot, 'content', 'face', 'model.provenance.json'), 'utf8'),
    );
    expect(isAssetProvenance(raw)).toBe(true);
  });
});
