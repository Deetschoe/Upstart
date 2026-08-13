import { describe, expect, it } from 'vitest';
import type { LocalTransform, SourceFeatureId } from '@grandfun/shared';
import { IDENTITY_QUATERNION, modelId, sourceFeatureId, tileIdFromCoord } from '@grandfun/shared';
import { Object3D } from 'three';
import { createEditorSceneModel } from './scene.js';
import {
  DUPLICATE_OFFSET_M,
  boxSelectionMode,
  clickSelectionMode,
  createDeleteSelectionCommand,
  createDuplicateSelectionCommand,
  createEditorSelection,
  type SelectionEntry,
} from './selection.js';

const TILE = tileIdFromCoord({ x: 12, z: -3 });
const A = sourceFeatureId('osm', 'way/1');
const B = sourceFeatureId('osm', 'way/2');
const C = sourceFeatureId('grandfun', 'sess/00000001');
const LAMP = modelId('streetlamp');

function entry(featureId: SourceFeatureId, index = 0, object = new Object3D()): SelectionEntry {
  return { featureId, tileId: TILE, object, source: 'batch', index };
}

function transformAt(x: number, y: number, z: number): LocalTransform {
  return {
    position: { x, y, z },
    rotation: IDENTITY_QUATERNION,
    scale: { x: 1, y: 1, z: 1 },
  };
}

describe('what a click means', () => {
  it('replaces bare, toggles with shift, removes with alt', () => {
    expect(clickSelectionMode({})).toBe('replace');
    expect(clickSelectionMode({ shift: true })).toBe('toggle');
    expect(clickSelectionMode({ alt: true })).toBe('remove');
    // Alt wins: "remove this" is unambiguous where "toggle and remove" is not.
    expect(clickSelectionMode({ shift: true, alt: true })).toBe('remove');
  });

  it('adds rather than toggles for a box, so a rectangle never deselects what it covers', () => {
    expect(boxSelectionMode({})).toBe('replace');
    expect(boxSelectionMode({ shift: true })).toBe('add');
    expect(boxSelectionMode({ alt: true })).toBe('remove');
  });
});

describe('the selection set', () => {
  it('is keyed by feature id and ordered by when it was picked', () => {
    const selection = createEditorSelection();
    expect(selection.apply([entry(A), entry(B)], 'replace')).toBe(true);

    expect(selection.size).toBe(2);
    expect(selection.featureIds).toEqual([A, B]);
    expect(selection.primary?.featureId).toBe(B);
    expect(selection.has(A)).toBe(true);
    expect(selection.has(C)).toBe(false);
  });

  it('reports no change when the same thing is clicked twice', () => {
    const selection = createEditorSelection();
    const only = entry(A);
    expect(selection.apply([only], 'replace')).toBe(true);
    expect(selection.apply([only], 'replace')).toBe(false);
  });

  it('hands back the same array until something changes', () => {
    const selection = createEditorSelection();
    selection.apply([entry(A)], 'replace');
    const first = selection.entries;
    expect(selection.entries).toBe(first);

    selection.apply([entry(B)], 'add');
    expect(selection.entries).not.toBe(first);
  });

  it('toggles a feature out and back with shift-click', () => {
    const selection = createEditorSelection();
    selection.apply([entry(A), entry(B)], 'replace');

    expect(selection.apply([entry(B)], 'toggle')).toBe(true);
    expect(selection.featureIds).toEqual([A]);
    expect(selection.apply([entry(B)], 'toggle')).toBe(true);
    expect(selection.featureIds).toEqual([A, B]);
  });

  it('removes only what it was given', () => {
    const selection = createEditorSelection();
    selection.apply([entry(A), entry(B)], 'replace');

    expect(selection.apply([entry(B), entry(C)], 'remove')).toBe(true);
    expect(selection.featureIds).toEqual([A]);
    // Removing something that was not selected changes nothing and says so.
    expect(selection.apply([entry(C)], 'remove')).toBe(false);
  });

  it('survives the tile that drew it being reloaded onto a new mesh', () => {
    const selection = createEditorSelection();
    selection.apply([entry(A, 3)], 'replace');

    const reloaded = entry(A, 7, new Object3D());
    expect(selection.apply([reloaded], 'add')).toBe(true);
    expect(selection.size).toBe(1);
    expect(selection.primary?.index).toBe(7);
    expect(selection.primary?.object).toBe(reloaded.object);
  });

  it('clears, and says so only when there was something to clear', () => {
    const selection = createEditorSelection();
    expect(selection.clear()).toBe(false);
    selection.apply([entry(A)], 'replace');
    expect(selection.clear()).toBe(true);
    expect(selection.size).toBe(0);
    expect(selection.primary).toBeNull();
  });
});

describe('deleting a selection', () => {
  it('is nothing at all when nothing is selected', () => {
    expect(createDeleteSelectionCommand({ featureIds: [] })).toBeNull();
  });

  it('stays a plain delete for one object', () => {
    const command = createDeleteSelectionCommand({ featureIds: [A] });
    expect(command?.kind).toBe('delete');
    expect(command?.targets).toEqual([A]);
  });

  it('becomes one undo step for many', () => {
    const command = createDeleteSelectionCommand({ featureIds: [A, B, C] });
    expect(command?.kind).toBe('composite');
    expect(command?.label).toBe('Delete 3 objects');
    expect(command?.targets).toEqual([A, B, C]);
  });

  it('hides a generated feature and erases an editor-authored one', () => {
    const restore = { modelId: LAMP, transform: transformAt(0, 0, 0) };
    const command = createDeleteSelectionCommand({
      featureIds: [A, C],
      restoreOf: (featureId) => (featureId === C ? restore : null),
    });

    const scene = createEditorSceneModel();
    scene.insert(C, LAMP, restore.transform);
    command?.apply(scene);

    const states = scene.snapshot();
    expect(states.find((state) => state.featureId === A)?.hidden).toBe(true);
    // The editor-authored copy is gone rather than left behind as a hidden husk.
    expect(states.find((state) => state.featureId === C)).toBeUndefined();
  });

  it('refuses to invert a batch that contains an un-restorable generated feature', () => {
    // A generated building has no `add` that brings it back, and half-undoing a composite
    // would leave a scene the user never authored.
    expect(createDeleteSelectionCommand({ featureIds: [A, B] })?.inverse()).toBeNull();
  });
});

describe('duplicating a selection', () => {
  const sources = new Map([
    [A, { modelId: LAMP, transform: transformAt(10, 0, -20) }],
    [B, { modelId: LAMP, transform: transformAt(30, 0, -20) }],
  ]);

  function nextId(): () => SourceFeatureId {
    let n = 0;
    return () => {
      n += 1;
      return sourceFeatureId('grandfun', `sess/${String(n).padStart(8, '0')}`);
    };
  }

  it('is nothing when the selection is baked geometry with no model behind it', () => {
    expect(
      createDuplicateSelectionCommand({
        featureIds: [A, B],
        sourceOf: () => null,
        nextFeatureId: nextId(),
      }),
    ).toBeNull();
  });

  it('mints a new stable id per copy and offsets it off the original', () => {
    const command = createDuplicateSelectionCommand({
      featureIds: [A],
      sourceOf: (featureId) => sources.get(featureId) ?? null,
      nextFeatureId: nextId(),
    });

    // A duplicate is an `add`: the copy is a new object from the moment it exists.
    expect(command?.kind).toBe('add');
    expect(command?.label).toBe(`Duplicate ${A}`);

    const scene = createEditorSceneModel();
    command?.apply(scene);
    const copy = scene.snapshot()[0];
    expect(copy?.featureId).toBe(sourceFeatureId('grandfun', 'sess/00000001'));
    expect(copy?.transform?.position.x).toBe(10 + DUPLICATE_OFFSET_M.x);
    expect(copy?.transform?.position.z).toBe(-20);
  });

  it('skips what cannot be copied and keeps the rest as one undo step', () => {
    const command = createDuplicateSelectionCommand({
      featureIds: [A, C, B],
      sourceOf: (featureId) => sources.get(featureId) ?? null,
      nextFeatureId: nextId(),
    });

    expect(command?.kind).toBe('composite');
    expect(command?.label).toBe('Duplicate 2 objects');
  });

  it('honours an explicit offset', () => {
    const command = createDuplicateSelectionCommand({
      featureIds: [A],
      sourceOf: (featureId) => sources.get(featureId) ?? null,
      nextFeatureId: nextId(),
      offsetM: { x: 0, y: 5, z: 0 },
    });

    const scene = createEditorSceneModel();
    command?.apply(scene);
    expect(scene.snapshot()[0]?.transform?.position.y).toBe(5);
  });
});
