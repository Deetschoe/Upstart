import { describe, expect, it } from 'vitest';
import type { EditorKeyEvent } from './keys.js';
import { EDITOR_SHORTCUT_LABELS, createEditorShortcuts, matchEditorShortcut } from './keys.js';

function key(overrides: Partial<EditorKeyEvent> = {}): EditorKeyEvent {
  return {
    code: 'KeyZ',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...overrides,
  };
}

function recordingStack() {
  const calls: string[] = [];
  return {
    calls,
    undo: (): boolean => {
      calls.push('undo');
      return true;
    },
    redo: (): boolean => {
      calls.push('redo');
      return true;
    },
  };
}

describe('matchEditorShortcut', () => {
  it('reads Ctrl+Z and Cmd+Z as undo', () => {
    expect(matchEditorShortcut(key({ ctrlKey: true }))).toBe('undo');
    expect(matchEditorShortcut(key({ metaKey: true }))).toBe('undo');
  });

  it('reads the shifted chord as redo', () => {
    expect(matchEditorShortcut(key({ ctrlKey: true, shiftKey: true }))).toBe('redo');
    expect(matchEditorShortcut(key({ metaKey: true, shiftKey: true }))).toBe('redo');
  });

  it('ignores Z with no modifier, which is a character somebody is typing', () => {
    expect(matchEditorShortcut(key())).toBeNull();
  });

  it('ignores the chord with Alt held, which belongs to some other binding', () => {
    expect(matchEditorShortcut(key({ ctrlKey: true, altKey: true }))).toBeNull();
  });

  it('ignores every other key', () => {
    expect(matchEditorShortcut(key({ code: 'KeyY', ctrlKey: true }))).toBeNull();
    expect(matchEditorShortcut(key({ code: 'KeyW', metaKey: true }))).toBeNull();
  });

  it('matches on the physical key, so the binding survives a non-QWERTY layout', () => {
    // `event.key` moves with the layout; on AZERTY the undo key would stop being the undo
    // key. `code` is the position on the board.
    expect(matchEditorShortcut(key({ code: 'KeyZ', ctrlKey: true }))).toBe('undo');
  });
});

describe('createEditorShortcuts', () => {
  it('drives undo and redo through the stack', () => {
    const stack = recordingStack();
    const shortcuts = createEditorShortcuts({ stack, isActive: () => true });

    expect(shortcuts.handleKeyDown(key({ metaKey: true }))).toBe(true);
    expect(shortcuts.handleKeyDown(key({ metaKey: true, shiftKey: true }))).toBe(true);
    expect(stack.calls).toEqual(['undo', 'redo']);
  });

  it('is inert while something else has the keyboard', () => {
    // The gate is what makes the editor stop listening when the chat line is open, using
    // the same captured-keyboard discipline everything else respects.
    const stack = recordingStack();
    const shortcuts = createEditorShortcuts({ stack, isActive: () => false });

    expect(shortcuts.handleKeyDown(key({ metaKey: true }))).toBe(false);
    expect(stack.calls).toEqual([]);
  });

  it('claims the chord even when there is nothing left to undo', () => {
    // Otherwise it falls through to the browser's own undo and puts the caret in some
    // background field.
    const shortcuts = createEditorShortcuts({
      stack: { undo: () => false, redo: () => false },
      isActive: () => true,
    });
    expect(shortcuts.handleKeyDown(key({ ctrlKey: true }))).toBe(true);
  });

  it('leaves keys it does not claim to the rest of the runtime', () => {
    const stack = recordingStack();
    const shortcuts = createEditorShortcuts({ stack, isActive: () => true });
    expect(shortcuts.handleKeyDown(key({ code: 'KeyW' }))).toBe(false);
    expect(stack.calls).toEqual([]);
  });

  it('does not de-repeat, because holding the chord is the expected gesture', () => {
    const stack = recordingStack();
    const shortcuts = createEditorShortcuts({ stack, isActive: () => true });
    for (let press = 0; press < 4; press += 1) {
      shortcuts.handleKeyDown(key({ ctrlKey: true }));
    }
    expect(stack.calls).toEqual(['undo', 'undo', 'undo', 'undo']);
  });

  it('re-reads the gate on every event rather than latching it', () => {
    let active = false;
    const stack = recordingStack();
    const shortcuts = createEditorShortcuts({ stack, isActive: () => active });

    shortcuts.handleKeyDown(key({ ctrlKey: true }));
    active = true;
    shortcuts.handleKeyDown(key({ ctrlKey: true }));
    expect(stack.calls).toEqual(['undo']);
  });
});

describe('EDITOR_SHORTCUT_LABELS', () => {
  it('is frozen, and covers both shortcuts', () => {
    expect(Object.isFrozen(EDITOR_SHORTCUT_LABELS)).toBe(true);
    expect(Object.keys(EDITOR_SHORTCUT_LABELS).sort()).toEqual(['redo', 'undo']);
  });
});
