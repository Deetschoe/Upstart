import { describe, expect, it } from 'vitest';
import type { LocalTransform } from '@grandfun/shared';
import { IDENTITY_QUATERNION, modelId, sourceFeatureId } from '@grandfun/shared';
import { createEditorSceneModel } from './scene.js';

const LAMP = modelId('lamppost');
const BENCH = modelId('bench');
const TOWER = sourceFeatureId('osm', 'way/24601');
const PROP = sourceFeatureId('grandfun', 'test/00000001');

function at(x: number, y: number, z: number): LocalTransform {
  return {
    position: { x, y, z },
    rotation: IDENTITY_QUATERNION,
    scale: { x: 1, y: 1, z: 1 },
  };
}

describe('createEditorSceneModel', () => {
  it('starts empty, with nothing selected', () => {
    const scene = createEditorSceneModel();
    expect(scene.snapshot()).toEqual([]);
    expect(scene.selection).toEqual([]);
  });

  it('inserts an editor-authored object with its model and pose', () => {
    const scene = createEditorSceneModel();
    scene.insert(PROP, LAMP, at(1, 2, 3));
    expect(scene.snapshot()).toEqual([
      {
        featureId: PROP,
        modelId: LAMP,
        transform: at(1, 2, 3),
        hidden: false,
        heightM: null,
        properties: {},
      },
    ]);
  });

  it('un-hides on insert, so re-adding a hidden feature brings it back visible', () => {
    const scene = createEditorSceneModel();
    scene.setHidden(PROP, true);
    scene.insert(PROP, LAMP, at(0, 0, 0));
    expect(scene.snapshot()[0]?.hidden).toBe(false);
  });

  it('erases an object entirely, leaving no husk behind', () => {
    const scene = createEditorSceneModel();
    scene.insert(PROP, LAMP, at(0, 0, 0));
    scene.erase(PROP);
    expect(scene.snapshot()).toEqual([]);
  });

  it('hides a generated feature without destroying its state', () => {
    // A delete is composition dropping the feature, not the base geometry going away.
    const scene = createEditorSceneModel();
    scene.setHeight(TOWER, 30);
    scene.setHidden(TOWER, true);
    scene.setHidden(TOWER, false);
    expect(scene.snapshot()[0]?.heightM).toBe(30);
    expect(scene.snapshot()[0]?.hidden).toBe(false);
  });

  it('materialises a blank state for a generated feature on first touch', () => {
    // The editor never enumerates the bake. A feature exists in this model the moment an
    // edit names it, and every field reads "whatever the bake said" until one is set.
    const scene = createEditorSceneModel();
    scene.setTransform(TOWER, at(4, 0, 0));
    expect(scene.snapshot()[0]).toEqual({
      featureId: TOWER,
      modelId: null,
      transform: at(4, 0, 0),
      hidden: false,
      heightM: null,
      properties: {},
    });
  });

  it('clears a model override back to the generated mesh with null', () => {
    const scene = createEditorSceneModel();
    scene.setModel(TOWER, BENCH);
    scene.setModel(TOWER, null);
    expect(scene.snapshot()[0]?.modelId).toBeNull();
  });

  it('clears a height override back to the baked extrusion with null', () => {
    const scene = createEditorSceneModel();
    scene.setHeight(TOWER, 55);
    scene.setHeight(TOWER, null);
    expect(scene.snapshot()[0]?.heightM).toBeNull();
  });

  it('removes a property key on null rather than storing null under it', () => {
    // Storing it would leave the key behind after an undo, and a snapshot that no longer
    // matches where it started — which is what the round-trip tests compare.
    const scene = createEditorSceneModel();
    const before = JSON.stringify(scene.snapshot());
    scene.setProperty(TOWER, 'opacity', 0.4);
    scene.setProperty(TOWER, 'opacity', null);
    expect(scene.snapshot()[0]?.properties).toEqual({});
    expect(JSON.stringify(scene.snapshot())).not.toBe(before);
  });

  it('holds each property value type the inspector can produce', () => {
    const scene = createEditorSceneModel();
    scene.setProperty(TOWER, 'opacity', 0.25);
    scene.setProperty(TOWER, 'texture', 'brick');
    scene.setProperty(TOWER, 'scripted', true);
    expect(scene.snapshot()[0]?.properties).toEqual({
      opacity: 0.25,
      scripted: true,
      texture: 'brick',
    });
  });

  it('copies the selection rather than aliasing the caller array', () => {
    const scene = createEditorSceneModel();
    const picked = [TOWER];
    scene.setSelection(picked);
    picked.push(PROP);
    expect(scene.selection).toEqual([TOWER]);
  });

  it('freezes the selection, so an undo cannot be defeated by a stray push', () => {
    const scene = createEditorSceneModel();
    scene.setSelection([TOWER]);
    expect(Object.isFrozen(scene.selection)).toBe(true);
  });
});

describe('createEditorSceneModel snapshots', () => {
  it('sorts objects by feature id so two snapshots compare equal regardless of edit order', () => {
    const first = createEditorSceneModel();
    first.insert(PROP, LAMP, at(0, 0, 0));
    first.setHeight(TOWER, 12);

    const second = createEditorSceneModel();
    second.setHeight(TOWER, 12);
    second.insert(PROP, LAMP, at(0, 0, 0));

    expect(JSON.stringify(first.snapshot())).toBe(JSON.stringify(second.snapshot()));
  });

  it('sorts property keys, for the same reason', () => {
    const first = createEditorSceneModel();
    first.setProperty(TOWER, 'texture', 'brick');
    first.setProperty(TOWER, 'opacity', 0.5);

    const second = createEditorSceneModel();
    second.setProperty(TOWER, 'opacity', 0.5);
    second.setProperty(TOWER, 'texture', 'brick');

    expect(JSON.stringify(first.snapshot())).toBe(JSON.stringify(second.snapshot()));
  });

  it('freezes each snapshot entry', () => {
    const scene = createEditorSceneModel();
    scene.insert(PROP, LAMP, at(0, 0, 0));
    const entry = scene.snapshot()[0];
    expect(Object.isFrozen(entry)).toBe(true);
    expect(Object.isFrozen(entry?.properties)).toBe(true);
  });

  it('does not change an old snapshot when the scene moves on', () => {
    const scene = createEditorSceneModel();
    scene.setHeight(TOWER, 10);
    const taken = JSON.stringify(scene.snapshot());
    scene.setHeight(TOWER, 20);
    expect(taken).not.toBe(JSON.stringify(scene.snapshot()));
    expect(JSON.parse(taken)).toEqual([
      {
        featureId: TOWER,
        modelId: null,
        transform: null,
        hidden: false,
        heightM: 10,
        properties: {},
      },
    ]);
  });
});
