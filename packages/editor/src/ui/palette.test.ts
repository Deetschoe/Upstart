/**
 * The palette's view model, tested without a DOM.
 *
 * `vitest.config.ts` runs the whole workspace in the `node` environment and neither
 * `jsdom` nor `happy-dom` is a dependency of this repository, so `createModelPalette`
 * itself is not exercised here — a test that needed `document` would have to add a
 * dependency to make one assertion, which is the wrong trade for a list panel. Everything
 * with a decision in it lives above the DOM in `palette.ts` and is covered below; the DOM
 * half is element construction and two event listeners.
 */

import { describe, expect, it } from 'vitest';

import {
  buildModelCatalogue,
  type DropFolderListing,
  type DropFolderModel,
} from '../model-source.js';
import {
  buildPaletteGroups,
  describePaletteRow,
  formatBytes,
  paletteStatusLines,
} from './palette.js';

function model(overrides: Partial<DropFolderModel> = {}): DropFolderModel {
  return {
    path: 'props/bench.glb',
    name: 'bench',
    format: 'glb',
    bytes: 4096,
    textures: [],
    materialLibrary: null,
    ...overrides,
  };
}

function catalogueOf(overrides: Partial<DropFolderListing> = {}) {
  return buildModelCatalogue({ models: [], textures: [], truncated: false, ...overrides });
}

describe('formatBytes', () => {
  it('uses the units a file browser uses', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(4096)).toBe('4.0 KB');
    expect(formatBytes(64 * 1024)).toBe('64 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
  });

  it('does not invent a number for a size it was not given', () => {
    expect(formatBytes(Number.NaN)).toBe('—');
    expect(formatBytes(-1)).toBe('—');
  });
});

describe('describePaletteRow', () => {
  it('shows the format and the size', () => {
    const catalogue = catalogueOf({ models: [model({ bytes: 421_888 })] });
    const entry = catalogue.entries[0];
    if (entry === undefined) throw new Error('fixture');
    const row = describePaletteRow(entry);
    expect(row.title).toBe('bench');
    expect(row.detail).toBe('glb · 412 KB');
    expect(row.warning).toBeNull();
  });

  it('mentions a material library an OBJ shipped with', () => {
    const catalogue = catalogueOf({
      models: [model({ path: 'props/lamp.obj', format: 'obj', materialLibrary: 'props/lamp.mtl' })],
    });
    const entry = catalogue.entries[0];
    if (entry === undefined) throw new Error('fixture');
    expect(describePaletteRow(entry).detail).toContain('+ mtl');
  });

  it('warns about textures the drop folder does not have, and agrees with itself on plurals', () => {
    const one = catalogueOf({ models: [model({ textures: ['props/a.png'] })] });
    const first = one.entries[0];
    if (first === undefined) throw new Error('fixture');
    expect(describePaletteRow(first).warning).toBe('1 texture listed but not in the drop folder');

    const two = catalogueOf({
      models: [model({ textures: ['props/a.png', 'props/b.png'] })],
    });
    const second = two.entries[0];
    if (second === undefined) throw new Error('fixture');
    expect(describePaletteRow(second).warning).toBe('2 textures listed but not in the drop folder');
  });
});

describe('buildPaletteGroups', () => {
  const catalogue = catalogueOf({
    models: [
      model({ path: 'bench.glb', name: 'bench' }),
      model({ path: 'props/lamp.obj', name: 'lamp', format: 'obj' }),
      model({ path: 'props/tree.glb', name: 'tree' }),
      model({ path: 'vehicles/van.fbx', name: 'van', format: 'fbx' }),
    ],
  });

  it('groups by folder and labels the root with where the files actually are', () => {
    const groups = buildPaletteGroups(catalogue);
    expect(groups.map((group) => group.label)).toEqual(['content/models/', 'props', 'vehicles']);
    expect(groups[1]?.rows.map((row) => row.title)).toEqual(['lamp', 'tree']);
  });

  it('filters on the whole path, case-insensitively', () => {
    const groups = buildPaletteGroups(catalogue, { query: 'VEHIC' });
    expect(groups).toHaveLength(1);
    expect(groups[0]?.rows.map((row) => row.title)).toEqual(['van']);
  });

  it('drops a folder that has nothing left in it after filtering', () => {
    expect(buildPaletteGroups(catalogue, { query: 'nothing-matches' })).toEqual([]);
  });

  it('filters by format, and treats a null format as no filter', () => {
    expect(
      buildPaletteGroups(catalogue, { format: 'glb' }).flatMap((group) => group.rows),
    ).toHaveLength(2);
    expect(
      buildPaletteGroups(catalogue, { format: null }).flatMap((group) => group.rows),
    ).toHaveLength(4);
  });

  it('combines a query with a format', () => {
    const rows = buildPaletteGroups(catalogue, { query: 'props', format: 'glb' }).flatMap(
      (group) => group.rows,
    );
    expect(rows.map((row) => row.title)).toEqual(['tree']);
  });
});

describe('paletteStatusLines', () => {
  it('teaches the workflow when the drop folder is empty', () => {
    const lines = paletteStatusLines(catalogueOf(), 0);
    expect(lines[0]).toContain('content/models/');
  });

  it('distinguishes "no models" from "no match"', () => {
    const catalogue = catalogueOf({ models: [model()] });
    expect(paletteStatusLines(catalogue, 0)[0]).toContain('No match');
    expect(paletteStatusLines(catalogue, 1)[0]).toContain('1 of 1 models');
  });

  it('says so when the listing was capped', () => {
    const catalogue = catalogueOf({ models: [model()], truncated: true });
    expect(paletteStatusLines(catalogue, 1).join(' ')).toContain('more');
  });

  it('names a file it cannot load rather than leaving the user to wonder', () => {
    const catalogue = catalogueOf({
      models: [model({ path: 'props/scene.blend', format: 'blend' })],
    });
    const lines = paletteStatusLines(catalogue, 0).join(' ');
    expect(lines).toContain('props/scene.blend');
    expect(lines).toContain('glb, gltf, fbx, obj');
  });
});
