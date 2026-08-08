import { TILE_SIZE_M } from '@grandfun/shared';
import {
  AmbientLight,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';

import { createFollowCamera, type FollowCamera } from '../camera/follow-camera.js';
import { createAnimator, type Animator } from '../character/animator.js';
import { createCharacterController, type CharacterController } from '../character/controller.js';
import { loadCharacter } from '../character/loader.js';
import { createDebugOverlay } from '../debug/overlay.js';
import type { DebugOverlay, SceneDebugStats } from '../debug/overlay.js';
import { createKeyboard, type Keyboard } from '../input/keyboard.js';

/**
 * The playable runtime: a frame loop, the 250 m reference grid, and a player character.
 *
 * There is still no city here. `pipeline/` has no OSM ingest yet, so the ground is a plane
 * and the grid lines are the real TileId boundaries rather than streets. Tile streaming,
 * vehicles and physics belong to the systems that come after and do not go in this file.
 */

export interface RuntimeOptions {
  /** Element the canvas is appended to. */
  readonly container: HTMLElement;
  /** Whether the debug overlay starts visible. Defaults to `true`. */
  readonly debugOverlayVisible?: boolean;
  /** Character GLB to load. Defaults to the male reference character. */
  readonly characterUrl?: string;
}

export interface Runtime {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly overlay: DebugOverlay;
  readonly keyboard: Keyboard;
  /** Resolves once the character is in the scene. Rejects if the GLB is unusable. */
  readonly ready: Promise<void>;
  /** Begins the render loop. Idempotent. */
  start(): void;
  /** Stops the render loop, releases GPU resources and removes the canvas. */
  dispose(): void;
}

const GROUND_EXTENT_M = 16 * TILE_SIZE_M;
const DEFAULT_CHARACTER_URL = '/models/character-male.glb';

/** Largest frame step the simulation will accept. A backgrounded tab returns a delta of
 * many seconds, which would teleport the character through the world in one step. */
const MAX_STEP_S = 0.1;

/**
 * The `jump` clip is a complete 1.87 s action — crouch, spring, flight, recovery — while
 * the controller's hop is airborne for 0.56 s. Played at 1× the character lands and runs
 * on while still visibly crouching. 2× skips most of the anticipation and puts touchdown
 * near the clip's own landing frames; the ~0.4 s that overhangs is the recovery, which is
 * exactly what should be playing just after the character is back on the ground.
 */
const JUMP_CLIP_RATE = 2;

export function createRuntime(options: RuntimeOptions): Runtime {
  const { container, debugOverlayVisible = true, characterUrl = DEFAULT_CHARACTER_URL } = options;

  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  // Above 2x the pixel-ratio cost is real and the visible gain is not. Retina caps here.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  container.append(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color(0x0f1420);

  const camera = new PerspectiveCamera(
    60,
    container.clientWidth / container.clientHeight,
    0.1,
    4000,
  );

  // The ground plane. PlaneGeometry is XY-facing by default; the local frame is Y-up, so
  // it rotates onto the XZ plane rather than being authored pre-rotated.
  const ground = new Mesh(
    new PlaneGeometry(GROUND_EXTENT_M, GROUND_EXTENT_M),
    new MeshBasicMaterial({ color: 0x161c2a }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // One line per tile boundary, so what you are looking at is the actual 250 m grid that
  // TileId addresses — not a decorative grid at some convenient spacing.
  const grid = new GridHelper(GROUND_EXTENT_M, GROUND_EXTENT_M / TILE_SIZE_M, 0x8fbcbb, 0x2b3446);
  grid.position.y = 0.05;
  scene.add(grid);

  // The budget is exactly one realtime shadow caster, so there is exactly one directional
  // light. Ambient fills the shadow side and costs nothing — it is a constant term.
  const sun = new DirectionalLight(0xfff2e0, 2.1);
  sun.position.set(40, 90, 30);
  sun.castShadow = false; // Turned on with the shadow camera, once there is a city to fit it to.
  scene.add(sun);
  scene.add(new AmbientLight(0x6c7a99, 1.4));

  const player = new Group();
  scene.add(player);

  const controller: CharacterController = createCharacterController(player);
  const keyboard = createKeyboard();
  const follow: FollowCamera = createFollowCamera({ camera, domElement: renderer.domElement });

  let animator: Animator | null = null;

  const ready = loadCharacter({ url: characterUrl, label: 'player character' }).then(
    (character) => {
      player.add(character.root);
      animator = createAnimator(character.root, character.clips);
      if (character.unrecognised.length > 0) {
        console.warn(
          `Character exported clips with no runtime binding: ${character.unrecognised.join(', ')}`,
        );
      }
    },
  );

  // Mutated in place each frame and read by the overlay. `LocalPosition` is readonly, and
  // a mutable object satisfies it structurally, so the contract still holds at the
  // boundary while the loop stays allocation-free.
  const cameraPosition = { x: 0, y: 0, z: 0 };

  const overlay = createDebugOverlay({
    renderer,
    visible: debugOverlayVisible,
    sceneStats: (): SceneDebugStats => ({
      tilesResident: 0,
      tilesPending: 0,
      shadowCasters: 0,
      cameraPosition,
    }),
  });

  function onResize(): void {
    const { clientWidth, clientHeight } = container;
    if (clientWidth === 0 || clientHeight === 0) {
      return;
    }
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  }

  let frameHandle: number | null = null;
  let previousMs: number | null = null;
  const focus = new Vector3();

  function frame(timestampMs: number): void {
    frameHandle = requestAnimationFrame(frame);

    const deltaS =
      previousMs === null ? 0 : Math.min((timestampMs - previousMs) / 1000, MAX_STEP_S);
    previousMs = timestampMs;

    const intent = keyboard.sample();
    controller.update(deltaS, intent, follow.yawRad);

    if (animator !== null) {
      // Driven off the controller's takeoff/landing edges rather than the raw key, so the
      // clip cannot play when the jump was refused — pressing Space mid-air used to
      // trigger the animation while the character kept falling.
      // `hardLanding` is deliberately not played on `controller.landed`: the Mixamo `jump`
      // clip already contains its own landing, so firing a second one would cut it off.
      // Landing stays on the interface for the fall-from-height case that does need it.
      if (controller.tookOff) {
        animator.play('jump', JUMP_CLIP_RATE);
      } else if (intent.edges.punch) {
        animator.play('punch');
      }
      animator.update(deltaS, controller.speedMps);
    }

    follow.update(deltaS, focus.copy(player.position));

    cameraPosition.x = camera.position.x;
    cameraPosition.y = camera.position.y;
    cameraPosition.z = camera.position.z;

    renderer.render(scene, camera);
    // Sampled after the draw so `renderer.info` describes the frame just submitted.
    overlay.update(timestampMs);
  }

  return {
    renderer,
    scene,
    camera,
    overlay,
    keyboard,
    ready,
    start(): void {
      if (frameHandle !== null) {
        return;
      }
      window.addEventListener('resize', onResize);
      onResize();
      previousMs = null;
      frameHandle = requestAnimationFrame(frame);
    },
    dispose(): void {
      if (frameHandle !== null) {
        cancelAnimationFrame(frameHandle);
        frameHandle = null;
      }
      window.removeEventListener('resize', onResize);
      animator?.dispose();
      follow.dispose();
      keyboard.dispose();
      overlay.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
      grid.geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
