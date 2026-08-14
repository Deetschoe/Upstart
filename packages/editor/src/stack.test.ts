import { describe, expect, it } from 'vitest';
import type { LocalTransform } from '@grandfun/shared';
import { IDENTITY_QUATERNION, isEditDelta, modelId, sourceFeatureId } from '@grandfun/shared';
import type { Command } from './command.js';
import {
  createAddCommand,
  createCompositeCommand,
  createDeleteCommand,
  createMoveCommand,
  createReplaceCommand,
  createSetHeightCommand,
  createSetPropertyCommand,
  createSetSelectionCommand,
} from './commands.js';
import type { EditorSceneModel } from './scene.js';
import { createEditorSceneModel } from './scene.js';
import { createEditSession } from './session.js';
import { MAX_UNDO_DEPTH, createCommandStack } from './stack.js';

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

/**
 * A clock that advances a millisecond per reading, so every delta lands on its own
 * timestamp and `(ts, deltaId)` order is unambiguous — a real session ticks slower than
 * that, and the ordering has to hold either way.
 */
function newSession() {
  let tick = 1_700_000_000_000;
  return createEditSession({
    sessionId: 'test',
    author: 'dieter',
    baseBakeRevision: 7,
    clock: () => (tick += 1),
  });
}

function newStack(onChange?: (stack: unknown) => void) {
  const scene = createEditorSceneModel();
  const session = newSession();
  const stack = createCommandStack({
    scene,
    session,
    ...(onChange === undefined ? {} : { onChange }),
  });
  return { scene, session, stack };
}

/** The comparison the round-trip tests turn on: structural, ordered, whole-scene. */
function snapshotOf(scene: EditorSceneModel): string {
  return JSON.stringify({ objects: scene.snapshot(), selection: scene.selection });
}

describe('createCommandStack — applying and undoing', () => {
  it('applies on execute and reverts on undo', () => {
    const { scene, stack } = newStack();
    stack.execute(createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(1, 0, 2) }));
    expect(scene.snapshot()).toHaveLength(1);

    expect(stack.undo()).toBe(true);
    expect(scene.snapshot()).toHaveLength(0);
  });

  it('leaves the scene byte-identical after a do/undo round trip', () => {
    const { scene, stack } = newStack();
    scene.insert(TOWER, BENCH, at(0, 0, 0));
    const before = snapshotOf(scene);

    stack.execute(createMoveCommand({ target: TOWER, from: at(0, 0, 0), to: at(9, 0, 9) }));
    stack.execute(createSetHeightCommand({ target: TOWER, from: null, to: 42 }));
    stack.execute(createSetPropertyCommand({ target: TOWER, key: 'opacity', from: null, to: 0.5 }));
    expect(snapshotOf(scene)).not.toBe(before);

    stack.undo();
    stack.undo();
    stack.undo();
    expect(snapshotOf(scene)).toBe(before);
  });

  it('leaves the scene byte-identical after do/undo/redo/undo', () => {
    const { scene, stack } = newStack();
    scene.insert(TOWER, BENCH, at(0, 0, 0));
    const before = snapshotOf(scene);

    stack.execute(createMoveCommand({ target: TOWER, from: at(0, 0, 0), to: at(5, 0, 5) }));
    const applied = snapshotOf(scene);

    stack.undo();
    stack.redo();
    expect(snapshotOf(scene)).toBe(applied);
    stack.undo();
    expect(snapshotOf(scene)).toBe(before);
  });

  it('reports canUndo and canRedo against the cursor', () => {
    const { stack } = newStack();
    expect(stack.canUndo).toBe(false);
    expect(stack.canRedo).toBe(false);

    stack.execute(createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(0, 0, 0) }));
    expect(stack.canUndo).toBe(true);
    expect(stack.canRedo).toBe(false);

    stack.undo();
    expect(stack.canUndo).toBe(false);
    expect(stack.canRedo).toBe(true);
  });

  it('returns false rather than throwing at either end of the stack', () => {
    const { stack } = newStack();
    expect(stack.undo()).toBe(false);
    expect(stack.redo()).toBe(false);
  });

  it('names the entries either side of the cursor for the menu', () => {
    const { stack } = newStack();
    expect(stack.peekUndo()).toBeNull();
    expect(stack.peekRedo()).toBeNull();

    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 30, label: 'Raise' }));
    expect(stack.peekUndo()?.command.label).toBe('Raise');
    expect(stack.peekRedo()).toBeNull();

    stack.undo();
    expect(stack.peekUndo()).toBeNull();
    expect(stack.peekRedo()?.command.label).toBe('Raise');
  });

  it('drops the redo branch when a new command is executed', () => {
    const { stack } = newStack();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    stack.execute(createSetHeightCommand({ target: TOWER, from: 20, to: 30 }));
    stack.undo();
    expect(stack.canRedo).toBe(true);

    stack.execute(createSetHeightCommand({ target: TOWER, from: 20, to: 99 }));
    expect(stack.canRedo).toBe(false);
    expect(stack.entries).toHaveLength(2);
    expect(stack.projectDeltas()).toHaveLength(2);
  });

  it('fires onChange for execute, undo, redo and markPublished', () => {
    let calls = 0;
    const { stack } = newStack(() => {
      calls += 1;
    });
    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    stack.undo();
    stack.redo();
    stack.markPublished();
    expect(calls).toBe(4);
  });

  it('does not fire onChange for an undo or redo that could not happen', () => {
    let calls = 0;
    const { stack } = newStack(() => {
      calls += 1;
    });
    stack.undo();
    stack.redo();
    expect(calls).toBe(0);
  });
});

describe('createCommandStack — the delta projection', () => {
  it('mints only deltas that pass isEditDelta', () => {
    // The test that stops a malformed delta reaching disk. Every persisting command is
    // represented, because the validator is per-op and a hole in one op is invisible here
    // until the tile is loaded back.
    const { stack } = newStack();
    stack.execute(createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(1, 2, 3) }));
    stack.execute(createMoveCommand({ target: PROP, from: at(1, 2, 3), to: at(4, 5, 6) }));
    stack.execute(createSetHeightCommand({ target: TOWER, from: null, to: 18.5 }));
    stack.execute(
      createReplaceCommand({
        target: TOWER,
        modelId: BENCH,
        transform: null,
        previousModelId: null,
        previousTransform: null,
      }),
    );
    stack.execute(createDeleteCommand({ target: TOWER }));

    const deltas = stack.projectDeltas();
    expect(deltas).toHaveLength(5);
    for (const delta of deltas) {
      expect(isEditDelta(delta)).toBe(true);
    }
    expect(deltas.map((delta) => delta.op)).toEqual([
      'add',
      'move',
      'setHeight',
      'replace',
      'delete',
    ]);
  });

  it('stamps every delta with the session identity', () => {
    const { stack } = newStack();
    stack.execute(createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(0, 0, 0) }));
    const delta = stack.projectDeltas()[0];
    expect(delta?.author).toBe('dieter');
    expect(delta?.baseBakeRevision).toBe(7);
  });

  it('projects in (ts, deltaId) composition order', () => {
    const { stack } = newStack();
    for (let index = 0; index < 12; index += 1) {
      stack.execute(createSetHeightCommand({ target: TOWER, from: index + 1, to: index + 2 }));
    }
    const ids = stack.projectDeltas().map((delta) => delta.deltaId);
    expect([...ids].sort()).toEqual(ids);
  });

  it('projects nothing for a command that has nothing to say', () => {
    const { stack } = newStack();
    stack.execute(createSetSelectionCommand({ from: [], to: [TOWER] }));
    stack.execute(createSetPropertyCommand({ target: TOWER, key: 'opacity', from: null, to: 0.2 }));
    expect(stack.entries).toHaveLength(2);
    expect(stack.projectDeltas()).toHaveLength(0);
  });

  it('excludes undone entries from the projection without re-minting on redo', () => {
    const { stack } = newStack();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    stack.execute(createSetHeightCommand({ target: TOWER, from: 20, to: 30 }));
    const original = stack.projectDeltas();

    stack.undo();
    expect(stack.projectDeltas()).toHaveLength(1);

    stack.redo();
    const redone = stack.projectDeltas();
    // Identity, not just equality: a redone edit keeps its original deltaId and ts rather
    // than jumping to the head of the log, or do/undo/redo would reorder the tile.
    expect(redone[0]).toBe(original[0]);
    expect(redone[1]).toBe(original[1]);
  });

  it('freezes minted deltas so a saved edit cannot be rewritten in place', () => {
    const { stack } = newStack();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    const delta = stack.projectDeltas()[0];
    expect(Object.isFrozen(delta)).toBe(true);
  });

  it('reports the deltas that have not been published yet', () => {
    const { stack } = newStack();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    stack.markPublished();
    expect(stack.pendingDeltas()).toHaveLength(0);

    stack.execute(createSetHeightCommand({ target: TOWER, from: 20, to: 30 }));
    const pending = stack.pendingDeltas();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.op).toBe('setHeight');
  });

  it('counts every delta of a composite as pending, not just the first', () => {
    // pendingDeltas() slices the projection by delta count, not entry count. A composite
    // contributing more deltas than entries is exactly where an entry-count slice breaks.
    const { stack } = newStack();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    stack.markPublished();
    stack.execute(
      createCompositeCommand('Move both', [
        createMoveCommand({ target: TOWER, from: at(0, 0, 0), to: at(1, 0, 0) }),
        createMoveCommand({ target: PROP, from: at(0, 0, 0), to: at(2, 0, 0) }),
      ]),
    );
    expect(stack.pendingDeltas()).toHaveLength(2);
  });
});

describe('createCommandStack — composites are one step', () => {
  it('treats a multi-select drag as a single undo entry', () => {
    const { scene, stack } = newStack();
    scene.insert(TOWER, BENCH, at(0, 0, 0));
    scene.insert(PROP, LAMP, at(0, 0, 0));
    const before = snapshotOf(scene);

    stack.execute(
      createCompositeCommand('Move 2 objects', [
        createMoveCommand({ target: TOWER, from: at(0, 0, 0), to: at(3, 0, 0) }),
        createMoveCommand({ target: PROP, from: at(0, 0, 0), to: at(0, 0, 3) }),
      ]),
    );
    expect(stack.entries).toHaveLength(1);
    expect(stack.projectDeltas()).toHaveLength(2);

    expect(stack.undo()).toBe(true);
    expect(stack.canUndo).toBe(false);
    expect(snapshotOf(scene)).toBe(before);
  });

  it('reverts children in reverse order, so overlapping edits compose', () => {
    // Two edits to the same feature inside one gesture: click-to-select then nudge twice.
    // Reverting forwards would restore the intermediate pose, not the original.
    const { scene, stack } = newStack();
    scene.insert(TOWER, BENCH, at(0, 0, 0));
    const before = snapshotOf(scene);

    stack.execute(
      createCompositeCommand('Nudge twice', [
        createMoveCommand({ target: TOWER, from: at(0, 0, 0), to: at(1, 0, 0) }),
        createMoveCommand({ target: TOWER, from: at(1, 0, 0), to: at(2, 0, 0) }),
      ]),
    );
    stack.undo();
    expect(snapshotOf(scene)).toBe(before);
  });

  it('carries the selection change inside the same entry as the geometry change', () => {
    const { scene, stack } = newStack();
    scene.insert(TOWER, BENCH, at(0, 0, 0));
    const before = snapshotOf(scene);

    stack.execute(
      createCompositeCommand('Select and move', [
        createSetSelectionCommand({ from: [], to: [TOWER] }),
        createMoveCommand({ target: TOWER, from: at(0, 0, 0), to: at(7, 0, 0) }),
      ]),
    );
    expect(scene.selection).toEqual([TOWER]);

    stack.undo();
    expect(snapshotOf(scene)).toBe(before);
    expect(scene.selection).toEqual([]);
  });
});

describe('createCommandStack — the published boundary', () => {
  it('refuses to undo past what has been written down', () => {
    // The append-only law. A published entry is a record of something that happened, and
    // reverting it locally would leave the stack disagreeing with the file on disk.
    const { stack } = newStack();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    stack.markPublished();

    expect(stack.canUndo).toBe(false);
    expect(stack.undo()).toBe(false);
    expect(stack.projectDeltas()).toHaveLength(1);
  });

  it('still undoes freely above the boundary', () => {
    const { stack } = newStack();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    stack.markPublished();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 20, to: 30 }));

    expect(stack.undo()).toBe(true);
    expect(stack.undo()).toBe(false);
    expect(stack.projectDeltas()).toHaveLength(1);
  });

  it('never lets the branch-drop discard a published entry', () => {
    const { stack } = newStack();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    stack.markPublished();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 20, to: 30 }));
    stack.undo();
    stack.execute(createSetHeightCommand({ target: TOWER, from: 20, to: 44 }));

    expect(stack.entries).toHaveLength(2);
    expect(stack.publishedCount).toBe(1);
    expect(stack.projectDeltas()).toHaveLength(2);
  });

  it('reverses a published edit by appending its inverse as a new forward edit', () => {
    // This is what "undo a published edit" means under an append-only log: not the removal
    // of a delta, but a new delta that happens to restore the earlier state.
    const { scene, stack } = newStack();
    scene.insert(TOWER, BENCH, at(0, 0, 0));
    const before = snapshotOf(scene);

    const entry = stack.execute(
      createMoveCommand({ target: TOWER, from: at(0, 0, 0), to: at(8, 0, 0) }),
    );
    stack.markPublished();

    const reversal = stack.revert(entry.id);
    expect(reversal).not.toBeNull();
    expect(snapshotOf(scene)).toBe(before);
    // Two deltas, not zero: the original move is still on the record, and the reversal is
    // its own attributed, timestamped edit.
    const deltas = stack.projectDeltas();
    expect(deltas).toHaveLength(2);
    expect(deltas.every((delta) => isEditDelta(delta))).toBe(true);
    expect(deltas[0]?.deltaId).not.toBe(deltas[1]?.deltaId);
  });

  it('refuses to revert an entry that is not currently applied', () => {
    const { stack } = newStack();
    const entry = stack.execute(createSetHeightCommand({ target: TOWER, from: 10, to: 20 }));
    stack.undo();
    expect(stack.revert(entry.id)).toBeNull();
  });

  it('refuses to revert an entry id that does not exist', () => {
    const { stack } = newStack();
    expect(stack.revert(9999)).toBeNull();
  });
});

describe('createCommandStack — operations the schema cannot reverse', () => {
  it('cannot revert a deleted generated feature, and says so', () => {
    // There is no op that un-hides a generated building. Locally `revert` on the command
    // still restores it, which is why this is undoable before publication and not after.
    const { scene, stack } = newStack();
    const entry = stack.execute(createDeleteCommand({ target: TOWER }));
    expect(stack.revert(entry.id)).toBeNull();
    expect(stack.projectDeltas()).toHaveLength(1);

    expect(stack.undo()).toBe(true);
    expect(scene.snapshot()[0]?.hidden).toBe(false);
  });

  it('cannot revert a replace that covered a generated mesh', () => {
    const { stack } = newStack();
    const entry = stack.execute(
      createReplaceCommand({
        target: TOWER,
        modelId: BENCH,
        transform: null,
        previousModelId: null,
        previousTransform: null,
      }),
    );
    expect(stack.revert(entry.id)).toBeNull();
  });

  it('cannot revert a height edit that had no previous override', () => {
    const { stack } = newStack();
    const entry = stack.execute(createSetHeightCommand({ target: TOWER, from: null, to: 25 }));
    expect(stack.revert(entry.id)).toBeNull();
  });

  it('refuses to partially reverse a composite with one irreversible child', () => {
    // Half a reversal leaves the scene in a state the user never authored, which is worse
    // than refusing outright.
    const { stack } = newStack();
    const entry = stack.execute(
      createCompositeCommand('Clear the corner', [
        createMoveCommand({ target: PROP, from: at(0, 0, 0), to: at(1, 0, 0) }),
        createDeleteCommand({ target: TOWER }),
      ]),
    );
    expect(stack.revert(entry.id)).toBeNull();
    expect(stack.projectDeltas()).toHaveLength(2);
  });

  it('reverts an editor-authored delete, because an add can put it back', () => {
    const { scene, stack } = newStack();
    stack.execute(createAddCommand({ featureId: PROP, modelId: LAMP, transform: at(2, 0, 2) }));
    const afterAdd = snapshotOf(scene);

    const entry = stack.execute(
      createDeleteCommand({ target: PROP, restore: { modelId: LAMP, transform: at(2, 0, 2) } }),
    );
    stack.markPublished();
    expect(stack.revert(entry.id)).not.toBeNull();
    expect(snapshotOf(scene)).toBe(afterAdd);
  });

  it('reverts a non-persisting command locally without touching the log', () => {
    const { scene, stack } = newStack();
    const entry = stack.execute(
      createSetPropertyCommand({ target: TOWER, key: 'opacity', from: null, to: 0.3 }),
    );
    stack.markPublished();
    expect(stack.revert(entry.id)).not.toBeNull();
    expect(scene.snapshot()[0]?.properties).toEqual({});
    expect(stack.projectDeltas()).toHaveLength(0);
  });
});

describe('createCommandStack — the bounded window', () => {
  it('stops undoing MAX_UNDO_DEPTH entries back', () => {
    const { stack } = newStack();
    const total = MAX_UNDO_DEPTH + 5;
    for (let index = 0; index < total; index += 1) {
      stack.execute(createSetHeightCommand({ target: TOWER, from: index + 1, to: index + 2 }));
    }

    let undone = 0;
    while (stack.undo()) {
      undone += 1;
    }
    expect(undone).toBe(MAX_UNDO_DEPTH);
  });

  it('keeps entries below the window, because they still have to be persisted', () => {
    // Only the reach of undo is bounded. Dropping the entries themselves would lose edits
    // that were never written down.
    const { stack } = newStack();
    const total = MAX_UNDO_DEPTH + 5;
    for (let index = 0; index < total; index += 1) {
      stack.execute(createSetHeightCommand({ target: TOWER, from: index + 1, to: index + 2 }));
    }
    expect(stack.entries).toHaveLength(total);
    expect(stack.projectDeltas()).toHaveLength(total);
  });
});

describe('createCommandStack — execution failure', () => {
  it('costs no delta id when a command throws in apply', () => {
    // Ids are minted after apply, so a failed command leaves no gap in the sequence and
    // nothing half-applied on the stack.
    const { stack, session } = newStack();
    const exploding: Command = {
      kind: 'move',
      label: 'Explode',
      targets: Object.freeze([TOWER]),
      persists: true,
      apply(): void {
        throw new Error('gizmo lost the drag');
      },
      revert(): void {},
      toDeltas(): readonly [] {
        return [];
      },
      inverse(): null {
        return null;
      },
    };

    expect(() => stack.execute(exploding)).toThrow('gizmo lost the drag');
    expect(stack.entries).toHaveLength(0);
    expect(session.nextDeltaId()).toBe('test.00000001');
  });
});
