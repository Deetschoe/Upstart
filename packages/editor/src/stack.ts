/**
 * The undo/redo stack, and the projection from it to an ordered `EditDelta[]`.
 *
 * ## What the stack is
 *
 * `entries` is the whole session's edit log, and `cursor` says how much of it is currently
 * applied. Undo moves the cursor down and calls `revert`; redo moves it up and calls
 * `apply`. Executing a new command while the cursor is below the top discards the entries
 * above it — the standard branch-drop, and the only place entries are ever removed.
 *
 * ## How that squares with "deltas are append-only"
 *
 * The composition law forbids rewriting *published* delta history. It does not forbid a
 * local session from changing its mind before anything is written down, and conflating the
 * two would mean either no undo at all or a log full of edits nobody ever saw.
 *
 * The boundary is {@link CommandStack.markPublished}. Everything below `publishedCount`
 * has been handed to persistence and is frozen in three separate ways:
 *
 *   - `undo()` refuses to cross it, so a published entry can never be reverted away;
 *   - the branch-drop in `execute()` truncates to `cursor`, and `cursor >= publishedCount`
 *     always holds, so a published entry can never be discarded;
 *   - the `EditDelta` objects themselves are frozen at mint time and re-used by identity,
 *     so no projection can alter one that has already been saved.
 *
 * Reversing a published edit is therefore not an undo. It is {@link CommandStack.revert},
 * which executes the *inverse command* — a new, forward, attributed, timestamped edit that
 * appends to the log like any other. That is what the docs mean by "never rewrite delta
 * history to fix a bake".
 *
 * A stack that is never told anything was published — which is every unit test, and the
 * editor before its first save — has `publishedCount === 0` and undoes freely.
 */

import type { EditDelta } from '@grandfun/shared';
import { sortDeltas } from '@grandfun/shared';
import type { Command } from './command.js';
import type { EditorScene } from './scene.js';
import type { EditSession } from './session.js';

/**
 * How far back `Ctrl+Z` reaches.
 *
 * The brief calls for at least 50; 128 is the next power of two clear of it, and the cost
 * of the headroom is nil — an entry is a closure and a frozen delta or two, so the whole
 * window is a few tens of kilobytes against a 1.2 GB memory budget. Entries below the
 * window are kept, because they are still part of the log that has to be persisted; only
 * the *reach of undo* is bounded, not the history.
 */
export const MAX_UNDO_DEPTH = 128;

export interface CommandStackEntry {
  /** Monotonic within the session and stable across undo and redo. */
  readonly id: number;
  readonly command: Command;
  /**
   * Minted once, when the command was first executed, and never re-minted. A redone edit
   * keeps its original `deltaId` and `ts` rather than jumping to the head of the log,
   * which is what makes do/undo/redo produce the projection it started with.
   */
  readonly deltas: readonly EditDelta[];
}

export interface CommandStackOptions {
  readonly scene: EditorScene;
  readonly session: EditSession;
  /** Fires after any change to `cursor`, `entries` or `publishedCount`. */
  readonly onChange?: (stack: CommandStack) => void;
}

export interface CommandStack {
  /** The full session log. `[0, cursor)` is applied; the rest is redoable. */
  readonly entries: readonly CommandStackEntry[];
  readonly cursor: number;
  /** Entries handed to persistence. Never reverted, never discarded. */
  readonly publishedCount: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  execute(command: Command): CommandStackEntry;
  /** @returns false when there is nothing to undo, or the next entry is published. */
  undo(): boolean;
  redo(): boolean;
  /**
   * Reverse an applied entry by executing its inverse as a new command.
   *
   * The append-only way to take back an edit that has already been saved. Returns `null`
   * when the entry is not applied, or when the five-op schema cannot express the
   * reversal — deleting a generated feature and replacing a generated mesh both have no
   * inverse op. Those are undoable locally, before publication, and not afterwards.
   */
  revert(entryId: number): CommandStackEntry | null;
  /** The next entry `undo()` would revert, or `null`. For labelling the menu item. */
  peekUndo(): CommandStackEntry | null;
  peekRedo(): CommandStackEntry | null;
  /** Every applied delta, in composition order. This is what persistence consumes. */
  projectDeltas(): readonly EditDelta[];
  /** The applied deltas that have not been published yet. */
  pendingDeltas(): readonly EditDelta[];
  /** Declare everything currently applied as written down. Not reversible. */
  markPublished(): void;
}

export function createCommandStack(options: CommandStackOptions): CommandStack {
  const { scene, session } = options;
  const onChange = options.onChange;

  let entries: CommandStackEntry[] = [];
  let cursor = 0;
  let publishedCount = 0;
  let nextEntryId = 1;

  // Projection is O(entries); it is called on save and on a history-panel repaint, never
  // in the frame loop, but memoising it keeps an accidental per-frame call from mattering.
  let cachedProjection: readonly EditDelta[] | null = null;
  let cachedAt = -1;

  const invalidate = (): void => {
    cachedProjection = null;
    cachedAt = -1;
  };

  const undoFloor = (): number => Math.max(publishedCount, entries.length - MAX_UNDO_DEPTH);

  const stack: CommandStack = {
    get entries(): readonly CommandStackEntry[] {
      return entries;
    },

    get cursor(): number {
      return cursor;
    },

    get publishedCount(): number {
      return publishedCount;
    },

    get canUndo(): boolean {
      return cursor > undoFloor();
    },

    get canRedo(): boolean {
      return cursor < entries.length;
    },

    execute(command: Command): CommandStackEntry {
      command.apply(scene);
      // Minted after `apply`, so a command that throws costs no delta ids and leaves no
      // gap in the sequence.
      const entry: CommandStackEntry = Object.freeze({
        id: nextEntryId,
        command,
        deltas: command.toDeltas(session),
      });
      nextEntryId += 1;
      // The branch-drop. `cursor >= publishedCount` always holds, so this can only ever
      // discard entries that were undone and therefore never published.
      entries = entries.slice(0, cursor);
      entries.push(entry);
      cursor = entries.length;
      invalidate();
      onChange?.(stack);
      return entry;
    },

    undo(): boolean {
      if (cursor <= undoFloor()) {
        return false;
      }
      const entry = entries[cursor - 1];
      if (entry === undefined) {
        return false;
      }
      entry.command.revert(scene);
      cursor -= 1;
      invalidate();
      onChange?.(stack);
      return true;
    },

    redo(): boolean {
      const entry = entries[cursor];
      if (entry === undefined) {
        return false;
      }
      entry.command.apply(scene);
      cursor += 1;
      invalidate();
      onChange?.(stack);
      return true;
    },

    revert(entryId: number): CommandStackEntry | null {
      const index = entries.findIndex((candidate) => candidate.id === entryId);
      if (index < 0 || index >= cursor) {
        return null;
      }
      const entry = entries[index];
      if (entry === undefined) {
        return null;
      }
      const inverse = entry.command.inverse();
      if (inverse === null) {
        return null;
      }
      return stack.execute(inverse);
    },

    peekUndo(): CommandStackEntry | null {
      return stack.canUndo ? (entries[cursor - 1] ?? null) : null;
    },

    peekRedo(): CommandStackEntry | null {
      return entries[cursor] ?? null;
    },

    projectDeltas(): readonly EditDelta[] {
      if (cachedProjection !== null && cachedAt === cursor) {
        return cachedProjection;
      }
      const flat: EditDelta[] = [];
      for (let index = 0; index < cursor; index += 1) {
        const entry = entries[index];
        if (entry === undefined) {
          continue;
        }
        flat.push(...entry.deltas);
      }
      // `EditSession.now()` is monotonic, so execution order already *is* `(ts, deltaId)`
      // order. Running it through the shared comparator anyway means the editor and the
      // composer cannot disagree about what "ordered" means.
      const projection = Object.freeze(sortDeltas(flat));
      cachedProjection = projection;
      cachedAt = cursor;
      return projection;
    },

    pendingDeltas(): readonly EditDelta[] {
      let published = 0;
      for (let index = 0; index < publishedCount; index += 1) {
        published += entries[index]?.deltas.length ?? 0;
      }
      return Object.freeze(stack.projectDeltas().slice(published));
    },

    markPublished(): void {
      publishedCount = cursor;
      onChange?.(stack);
    },
  };

  return stack;
}
