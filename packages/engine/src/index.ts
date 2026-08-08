import { CONTRACT_VERSION } from '@grandfun/shared';

/**
 * **GrandEngine** — GrandFun's browser runtime layer, built on top of Three.js.
 *
 * GrandEngine is *not* a renderer. Three.js owns the WebGL context, the render loop
 * primitives, materials, geometry and the scene graph. GrandEngine is the layer above
 * that: tile streaming, LOD rings, the instancing and merging strategy, the city
 * imposter, the hand-rolled character and vehicle controllers, sun and weather, and the
 * debug overlay that keeps the whole thing inside its performance budget.
 *
 * Writing a custom WebGL renderer here is out of scope permanently, not "for now".
 *
 * ## What exists
 *
 * The F3 debug overlay and the frame loop it measures; a skinned character loaded from a
 * single GLB with its whole clip set; a kinematic WASD controller with turn-to-face; and a
 * third-person follow camera under pointer lock.
 *
 * ## Not built yet
 *
 * No city — `pipeline/` has no OSM ingest, so the ground is a plane and the only map is
 * the 250 m reference grid. No tile streaming, no LOD switching, no physics, no vehicles,
 * no sun or weather. See docs/ARCHITECTURE.md § Deferred.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/engine',
  role: 'GrandEngine — the browser runtime layer over Three.js',
  contractVersion: CONTRACT_VERSION,
});

export { BUDGETS, FRAME_RATE_FLOOR_HZ, FRAME_TIME_BUDGET_MS } from './debug/budgets.js';
export { formatAgainstBudget, isOverBudget } from './debug/budgets.js';
export type { Budget } from './debug/budgets.js';

export { FrameTimer } from './debug/frame-timer.js';

export { createDebugOverlay } from './debug/overlay.js';
export type { DebugOverlay, DebugOverlayOptions, SceneDebugStats } from './debug/overlay.js';

export { createRuntime } from './runtime/runtime.js';
export type { Runtime, RuntimeOptions } from './runtime/runtime.js';

export { createKeyboard } from './input/keyboard.js';
export type { InputEdges, Keyboard, MoveIntent } from './input/keyboard.js';

export { createFollowCamera } from './camera/follow-camera.js';
export type { FollowCamera, FollowCameraOptions } from './camera/follow-camera.js';

export {
  CLIP_ALIASES,
  OPTIONAL_CLIPS,
  REQUIRED_CLIPS,
  canonicalClipName,
  isKnownClip,
  isRequiredClip,
} from './character/clips.js';
export type { ClipName, OptionalClip, RequiredClip } from './character/clips.js';

export {
  BONE_PREFIX,
  CORE_BONES,
  LOADED_BONE_PREFIX,
  assertRig,
  inspectRig,
} from './character/rig.js';
export type { RigReport } from './character/rig.js';

export { CHARACTER_HEIGHT_M, loadCharacter } from './character/loader.js';
export type { LoadCharacterOptions, LoadedCharacter } from './character/loader.js';

export { createAnimator } from './character/animator.js';
export type { Animator } from './character/animator.js';

export {
  RUN_SPEED_MPS,
  SPRINT_SPEED_MPS,
  WALK_SPEED_MPS,
  createCharacterController,
} from './character/controller.js';
export type { CharacterController } from './character/controller.js';
