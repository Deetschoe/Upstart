import { CONTRACT_VERSION } from '@grandfun/shared';

/**
 * The in-browser city editor.
 *
 * Editor mode is how 49 square miles get art-directed by one person, and later how the
 * community contributes. Its acceptance criterion is the re-bake test: edit twenty
 * buildings, regenerate the base from scratch, and confirm all twenty edits re-apply.
 * That is only possible because edits are stored as `EditDelta`s against stable
 * `SourceFeatureId`s — see `@grandfun/shared/delta`.
 *
 * ## Not built yet
 *
 * This package is a scaffold. No camera, no picking, no gizmo, no undo stack.
 * Deferred to Phase 2.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/editor',
  role: 'City editor — deferred',
  contractVersion: CONTRACT_VERSION,
});
