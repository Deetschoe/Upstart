import { describe, expect, it } from 'vitest';
import type { LocalTransform } from '@grandfun/shared';
import { IDENTITY_QUATERNION, isEditDelta, modelId, sourceFeatureId } from '@grandfun/shared';
import {
  createAddCommand,
  createCompositeCommand,
  createDeleteCommand,
  createDuplicateCommand,
  createMoveCommand,
  createReplaceCommand,
  createSetHeightCommand,
  createSetPropertyCommand,
  createSetSelectionCommand,
} from './commands.js';
import { createEditorSceneModel } from './scene.js';
import { createEditSession } from './session.js';

const LAMP = modelId('lamppost');
const KIOSK = modelId('kiosk');
const BUILDING = sourceFeatureId('osm', 'way/24601');
const PROP = sourceFeatureId('grandfun', 'test/00000001');

function at(x: number, y: number, z: number): LocalTransform {
  return {
    position: { x, y, z },
    rotation: IDENTITY_QUATERNION,
    scale: { x: 1, y: 1, z: 1 },
  };
}

function newSession() {
  let tick = 1_700_000_000_000;
  return createEditSession({
    sessionId: 'test',
    author: 'dieter',
    baseBakeRevision: 7,
    clock: () => (tick += 1),
  });
}

describe('every persisting command emits a delta its own validator accepts', () => {
  const cases: Record<string, () => readonly unknown[]> = {
    add: () =>
      createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(1, 0, 2) }) //
        .toDeltas(newSession()),
    move: () =>
      createMoveCommand({ target: BUILDING, from: at(0, 0, 0), to: at(3, 0, 0) }).toDeltas(
        newSession(),
      ),
    delete: () => createDeleteCommand({ target: BUILDING }).toDeltas(newSession()),
    replace: () =>
      createReplaceCommand({
        target: BUILDING,
        modelId: KIOSK,
        transform: null,
        previousModelId: null,
        previousTransform: null,
      }).toDeltas(newSession()),
    setHeight: () =>
      createSetHeightCommand({ target: BUILDING, from: null, to: 18.5 }).toDeltas(newSession()),
  };

  for (const [name, build] of Object.entries(cases)) {
    it(name, () => {
      const deltas = build();
      expect(deltas).toHaveLength(1);
      expect(deltas.every(isEditDelta)).toBe(true);
      expect(deltas.every((delta) => Object.isFrozen(delta))).toBe(true);
    });
  }
});

describe('non-persisting commands', () => {
  it('emit nothing and say so', () => {
    const opacity = createSetPropertyCommand({
      target: BUILDING,
      key: 'opacity',
      from: null,
      to: 0.5,
    });
    expect(opacity.persists).toBe(false);
    expect(opacity.toDeltas(newSession())).toHaveLength(0);

    const selection = createSetSelectionCommand({ from: [], to: [BUILDING] });
    expect(selection.persists).toBe(false);
    expect(selection.toDeltas(newSession())).toHaveLength(0);
  });

  it('still round-trip through the scene', () => {
    const scene = createEditorSceneModel();
    const command = createSetPropertyCommand({
      target: BUILDING,
      key: 'opacity',
      from: null,
      to: 0.5,
    });
    command.apply(scene);
    expect(scene.snapshot()[0]?.properties['opacity']).toBe(0.5);
    command.revert(scene);
    // `null` clears the key rather than storing null, or the snapshot would not match
    // where it started.
    expect(scene.snapshot()[0]?.properties).toEqual({});
  });
});

describe('normalisation', () => {
  it('happens before a delta is minted, not at the persistence boundary', () => {
    const drifted: LocalTransform = {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1.01 },
      scale: { x: 1, y: 1, z: 1 },
    };
    const deltas = createAddCommand({
      featureId: PROP,
      modelId: LAMP,
      transform: drifted,
    }).toDeltas(newSession());
    expect(deltas.every(isEditDelta)).toBe(true);
  });
});

describe('inverse', () => {
  it('turns an add into a delete that can put the object back', () => {
    const scene = createEditorSceneModel();
    const add = createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(1, 0, 2) });
    add.apply(scene);

    const undoIt = add.inverse();
    expect(undoIt).not.toBeNull();
    undoIt?.apply(scene);
    expect(scene.snapshot()).toHaveLength(0);

    const redoIt = undoIt?.inverse() ?? null;
    expect(redoIt).not.toBeNull();
    redoIt?.apply(scene);
    expect(scene.snapshot()[0]?.modelId).toBe(LAMP);
  });

  it('is null for a deleted generated feature, because no op un-hides one', () => {
    expect(createDeleteCommand({ target: BUILDING }).inverse()).toBeNull();
  });

  it('is null for a replace of a still-generated mesh', () => {
    const replace = createReplaceCommand({
      target: BUILDING,
      modelId: KIOSK,
      transform: null,
      previousModelId: null,
      previousTransform: null,
    });
    expect(replace.inverse()).toBeNull();
  });

  it('is null for a setHeight with no prior override', () => {
    expect(createSetHeightCommand({ target: BUILDING, from: null, to: 12 }).inverse()).toBeNull();
  });

  it('refuses a composite it can only partly reverse', () => {
    const composite = createCompositeCommand('Clear block', [
      createMoveCommand({ target: BUILDING, from: at(0, 0, 0), to: at(1, 0, 0) }),
      createDeleteCommand({ target: BUILDING }),
    ]);
    expect(composite.inverse()).toBeNull();
  });
});

describe('validation', () => {
  it('rejects a non-positive height rather than minting a delta that fails isEditDelta', () => {
    expect(() => createSetHeightCommand({ target: BUILDING, from: null, to: 0 })).toThrow(
      RangeError,
    );
  });

  it('rejects a malformed feature id', () => {
    expect(() =>
      createMoveCommand({
        target: 'osm:way/nope' as typeof BUILDING,
        from: at(0, 0, 0),
        to: at(1, 0, 0),
      }),
    ).toThrow(RangeError);
  });
});

describe('duplicate', () => {
  it('is an add against a new stable id', () => {
    const copy = createDuplicateCommand({
      source: PROP,
      featureId: sourceFeatureId('grandfun', 'test/00000002'),
      modelId: LAMP,
      transform: at(4, 0, 0),
    });
    expect(copy.kind).toBe('add');
    const deltas = copy.toDeltas(newSession());
    expect(deltas[0]?.op).toBe('add');
    expect(copy.label).toContain(PROP);
  });
});

describe('composite', () => {
  it('reverts in reverse order and emits one delta per child', () => {
    const scene = createEditorSceneModel();
    const other = sourceFeatureId('osm', 'way/24602');
    scene.insert(BUILDING, LAMP, at(0, 0, 0));
    scene.insert(other, LAMP, at(0, 0, 0));
    const before = scene.snapshot();

    const drag = createCompositeCommand('Move 2', [
      createMoveCommand({ target: BUILDING, from: at(0, 0, 0), to: at(5, 0, 0) }),
      createMoveCommand({ target: other, from: at(0, 0, 0), to: at(5, 0, 0) }),
    ]);
    expect(drag.targets).toEqual([BUILDING, other]);
    expect(drag.toDeltas(newSession())).toHaveLength(2);

    drag.apply(scene);
    expect(scene.snapshot()[0]?.transform?.position.x).toBe(5);
    drag.revert(scene);
    expect(scene.snapshot()).toEqual(before);
  });

  it('persists when any child does', () => {
    const mixed = createCompositeCommand('Select and move', [
      createSetSelectionCommand({ from: [], to: [BUILDING] }),
      createMoveCommand({ target: BUILDING, from: at(0, 0, 0), to: at(1, 0, 0) }),
    ]);
    expect(mixed.persists).toBe(true);
    expect(mixed.toDeltas(newSession())).toHaveLength(1);
  });
});
