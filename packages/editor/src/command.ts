/**
 * The one shape every editing operation takes.
 *
 * Nothing in the editor mutates the scene directly. The gizmo, the palette, the material
 * inspector and the script binder all build a {@link Command} and hand it to the stack,
 * which is the only code that calls `apply`. Retrofitting undo onto direct mutation is
 * the known way this feature fails, so the interface exists before any of its callers do.
 *
 * ## Three separate obligations
 *
 * A command has to answer three different questions, and they are genuinely different:
 *
 * 1. `apply` / `revert` — what happens to the scene, now, locally. Cheap, exact, and able
 *    to undo things the delta schema cannot express (un-hiding a deleted generated
 *    building, clearing a local opacity override).
 * 2. `toDeltas` — what gets written down. Only the five ops in `@grandfun/shared/delta`
 *    exist here; a command with nothing to say returns `[]` and sets `persists: false`.
 * 3. `inverse` — the *forward* command that cancels this one. This is what "undo a
 *    published edit" means under an append-only log: not the removal of a delta, but a new
 *    delta that happens to restore the earlier state. `null` when the schema cannot say it
 *    — see {@link createDeleteCommand}, which cannot un-delete a generated feature because
 *    there is no op for it.
 *
 * `revert` is not `inverse().apply()`. They differ in exactly the cases that matter.
 */

import type { EditDelta, SourceFeatureId } from '@grandfun/shared';
import type { EditorScene } from './scene.js';
import type { EditSession } from './session.js';

/**
 * `add`, `move`, `delete`, `replace` and `setHeight` mirror `EditOp` one-for-one and are
 * the persisting kinds. `setProperty`, `select` and `composite` are editor-side concepts;
 * a composite persists whatever its children do.
 */
export const COMMAND_KINDS = [
  'add',
  'move',
  'delete',
  'replace',
  'setHeight',
  'setProperty',
  'select',
  'composite',
] as const;

export type CommandKind = (typeof COMMAND_KINDS)[number];

export interface Command {
  readonly kind: CommandKind;
  /** One short phrase, shown in the history list and the undo tooltip. */
  readonly label: string;
  /** The features this command edits. Empty for commands that edit none. */
  readonly targets: readonly SourceFeatureId[];
  /**
   * False when `toDeltas` can only ever return `[]`. Callers use it to tell a real edit
   * from a local-only one without executing anything — the save indicator, for instance,
   * must not light up because somebody clicked a different building.
   */
  readonly persists: boolean;
  apply(scene: EditorScene): void;
  revert(scene: EditorScene): void;
  /**
   * Called exactly once, by the stack, at execute time. The result is frozen onto the
   * history entry and reused verbatim on redo, so a redone edit keeps its original
   * `deltaId` and `ts` rather than jumping to the head of the log.
   */
  toDeltas(session: EditSession): readonly EditDelta[];
  inverse(): Command | null;
}
