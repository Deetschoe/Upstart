/**
 * The Stonemill block census gate (docs/GOAL-VALENCIA-STONEMILL.md, HP3/HP7).
 *
 * Asserts that the delta documents in content/deltas/ place exactly what the census
 * says the block has — per feature type, by count — and that every document validates
 * against the shared schema. A regression that drops a trash can or doubles the bike
 * racks fails here, before anyone looks at a screenshot.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isTileDeltaDocument, type AddDelta } from '@grandfun/shared';

const ROOT = join(__dirname, '..');
const CENSUS_COUNTS = join(ROOT, 'docs', 'stonemill-block', 'census-counts.json');
const DELTAS_DIR = join(ROOT, 'content', 'deltas');

/** census kind -> the ModelId its adds use. Paint kinds share a model and are summed. */
const MODEL_OF: Record<string, string> = {
  'sf-trash-can': 'mdl_blocksftrashcan',
  'bike-rack': 'mdl_blockbikerack',
  'city-bike': 'mdl_blockcitybike',
  'street-lamp': 'mdl_blockstreetlamp',
  'parking-meter': 'mdl_blockparkingmeter',
  'fire-hydrant': 'mdl_blockfirehydrant',
  'newspaper-box': 'mdl_blocknewspaperbox',
  'utility-box': 'mdl_blockutilitybox',
  parklet: 'mdl_blockparklet',
  'crosswalk-bar': 'mdl_blockpaintwhite',
  'centre-dash': 'mdl_blockpaintwhite',
  'bike-lane': 'mdl_blockpaintgreen',
};

interface CensusCounts {
  readonly deltaCounts: Record<string, number>;
  readonly tiles: readonly string[];
}

function loadDeltas(): { adds: AddDelta[]; docs: unknown[] } {
  const adds: AddDelta[] = [];
  const docs: unknown[] = [];
  for (const file of readdirSync(DELTAS_DIR)) {
    if (!file.endsWith('.json')) {
      continue;
    }
    const parsed: unknown = JSON.parse(readFileSync(join(DELTAS_DIR, file), 'utf8'));
    docs.push(parsed);
    if (isTileDeltaDocument(parsed)) {
      for (const delta of parsed.deltas) {
        if (delta.op === 'add') {
          adds.push(delta);
        }
      }
    }
  }
  return { adds, docs };
}

describe('stonemill block census parity', () => {
  const counts = JSON.parse(readFileSync(CENSUS_COUNTS, 'utf8')) as CensusCounts;
  const { adds, docs } = loadDeltas();

  it('every delta document validates against the shared schema', () => {
    expect(docs.length).toBeGreaterThan(0);
    for (const doc of docs) {
      expect(isTileDeltaDocument(doc)).toBe(true);
    }
  });

  it('places every census feature type at its census count', () => {
    const placedByModel = new Map<string, number>();
    for (const add of adds) {
      placedByModel.set(add.modelId, (placedByModel.get(add.modelId) ?? 0) + 1);
    }
    const expectedByModel = new Map<string, number>();
    for (const [kind, count] of Object.entries(counts.deltaCounts)) {
      const model = MODEL_OF[kind];
      expect(model, `census kind "${kind}" has no model mapping`).toBeDefined();
      if (model !== undefined) {
        expectedByModel.set(model, (expectedByModel.get(model) ?? 0) + count);
      }
    }
    for (const [model, expected] of expectedByModel) {
      expect(placedByModel.get(model) ?? 0, model).toBe(expected);
    }
  });

  it('the block has its signature furniture', () => {
    expect(counts.deltaCounts['sf-trash-can']).toBeGreaterThanOrEqual(4);
    expect(counts.deltaCounts['bike-rack']).toBeGreaterThanOrEqual(3);
    expect(counts.deltaCounts['city-bike']).toBeGreaterThanOrEqual(3);
    expect(counts.deltaCounts['parklet']).toBeGreaterThanOrEqual(1);
    expect(counts.deltaCounts['bike-lane']).toBe(2);
  });
});
