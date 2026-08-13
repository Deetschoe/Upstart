/**
 * The undo/redo keybindings, as a handler the runtime drives rather than a listener.
 *
 * ## Why this does not add a listener of its own
 *
 * `packages/engine/src/input/keyboard.ts` says there is exactly one window-level key
 * listener in the engine, and `ui/chat.ts` depends on that being true — the chat field
 * stops propagation so its keystrokes never reach that one listener. A second global
 * listener here would sit outside that arrangement and would fire on every character typed
 * into a chat line, or on a `Z` typed into a future name field.
 *
 * There is a second, blunter reason. That listener returns early on `metaKey`, `ctrlKey`
 * and `altKey`, on the grounds that browser chords belong to the browser, so it will never
 * see `Cmd+Z` at all. The seam is therefore a plain function: the runtime routes a keydown
 * here first, and calls `preventDefault()` when it returns `true`.
 *
 * ## The gate
 *
 * `isActive()` is the whole gate. The runtime supplies it, and it should read as
 * "builder mode, and nothing is capturing the keyboard":
 *
 * ```ts
 * const shortcuts = createEditorShortcuts({
 *   stack,
 *   isActive: () => gamemode.current === 'builder' && !keyboard.captured,
 * });
 * window.addEventListener('keydown', (event) => {
 *   if (shortcuts.handleKeyDown(event)) event.preventDefault();
 * });
 * ```
 *
 * Reading `keyboard.captured` is what makes the editor inert while the chat line is open,
 * using the same `setCaptured(true)` discipline everything else already respects, instead
 * of a second source of truth about whether the player is typing.
 */

import type { CommandStack } from './stack.js';

/**
 * The parts of a `KeyboardEvent` a shortcut needs. Structural, so a real DOM event is
 * accepted directly and a test can pass an object literal.
 */
export interface EditorKeyEvent {
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

export type EditorShortcut = 'undo' | 'redo';

/** For a help overlay. The strings are display text, not a parseable binding format. */
export const EDITOR_SHORTCUT_LABELS: Readonly<Record<EditorShortcut, string>> = Object.freeze({
  undo: 'Ctrl/Cmd + Z',
  redo: 'Ctrl/Cmd + Shift + Z',
});

/**
 * Pure. `KeyZ` is the physical key, for the reason `input/keyboard.ts` gives: `event.key`
 * moves with the layout, and on AZERTY the undo key would stop being the undo key.
 *
 * Ctrl *or* Cmd, not one per platform. Detecting the platform to reject the other
 * modifier buys nothing — no GrandFun binding uses `Ctrl+Z` for anything else — and gets
 * it wrong for anyone on an external keyboard.
 */
export function matchEditorShortcut(event: EditorKeyEvent): EditorShortcut | null {
  if (event.code !== 'KeyZ' || event.altKey) {
    return null;
  }
  if (!event.ctrlKey && !event.metaKey) {
    return null;
  }
  return event.shiftKey ? 'redo' : 'undo';
}

export interface EditorShortcutOptions {
  readonly stack: Pick<CommandStack, 'undo' | 'redo'>;
  /** True only when the editor should be listening: builder mode, keyboard not captured. */
  readonly isActive: () => boolean;
}

export interface EditorShortcutHandler {
  /**
   * @returns `true` when the event was a shortcut the editor claims — whether or not it
   * changed anything. `Ctrl+Z` at the bottom of the stack still has to be swallowed, or it
   * falls through to the browser's own undo and puts the caret in some background field.
   *
   * Auto-repeat is deliberately not filtered: holding the chord to walk back through a
   * dozen edits is the expected gesture, unlike the movement edges the engine's keyboard
   * de-repeats.
   */
  handleKeyDown(event: EditorKeyEvent): boolean;
}

export function createEditorShortcuts(options: EditorShortcutOptions): EditorShortcutHandler {
  const { stack, isActive } = options;

  return {
    handleKeyDown(event: EditorKeyEvent): boolean {
      if (!isActive()) {
        return false;
      }
      const shortcut = matchEditorShortcut(event);
      if (shortcut === null) {
        return false;
      }
      if (shortcut === 'undo') {
        stack.undo();
      } else {
        stack.redo();
      }
      return true;
    },
  };
}
