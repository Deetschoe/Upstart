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
import { createMaterialRegistry, type MaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';
import { driveInputFromAxes } from '../vehicle/drive-input.js';
import { NEUTRAL_INPUT } from '../vehicle/vehicle-math.js';
import { createVehicle, type Vehicle } from '../vehicle/vehicle.js';

/**
 * The playable runtime: a frame loop, the 250 m reference grid, a player character and one
 * parked car.
 *
 * There is still no city here. `pipeline/` has no OSM ingest yet, so the ground is a plane
 * and the grid lines are the real TileId boundaries rather than streets. Tile streaming and
 * physics belong to the systems that come after and do not go in this file.
 */

export interface RuntimeOptions {
  /** Element the canvas is appended to. */
  readonly container: HTMLElement;
  /** Whether the debug overlay starts visible. Defaults to `true`. */
  readonly debugOverlayVisible?: boolean;
  /** Character GLB to load. Defaults to the male reference character. */
  readonly characterUrl?: string;
}

/** Where the player's input is going this frame. */
export type PlayerMode = 'onFoot' | 'driving';

export interface Runtime {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly overlay: DebugOverlay;
  readonly keyboard: Keyboard;
  readonly mode: PlayerMode;
  /** 0..100. */
  readonly health: number;
  /** Applies damage and plays the hit reaction. Clamped at 0; no respawn yet. */
  damage(amount: number): void;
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
 * Where the jump clip's own liftoff is, and how fast to run it.
 *
 * Measured, not guessed: `jump` is 1.87 s long, bottoms out of its crouch at 0.56 s and
 * peaks at 1.07 s, so roughly a second of it is flight and the first half-second is
 * anticipation. The controller's hop is airborne for 0.56 s and starts *immediately*, so
 * playing from zero spends half the airtime crouching on the way up — which is what made
 * the jump read as barely animated. Starting at the crouch and running the ~1.0 s of flight
 * over 0.56 s of airtime puts the clip's apex on the physical apex and its touchdown on the
 * physical landing.
 */
const JUMP_CLIP_START_S = 0.56;
const JUMP_CLIP_RATE = 1.8;

/**
 * A second `Q` inside this window continues into the combo instead of restarting a jab.
 *
 * `punch` runs 1.03 s, so a window shorter than that would make the combo unreachable
 * without interrupting the jab you just threw; much longer and a deliberate second jab
 * becomes a combo you did not ask for.
 */
const PUNCH_COMBO_WINDOW_S = 1.2;

const MAX_HEALTH = 100;

/** Reach for `F`. Generous, because there is no door and no collision to walk into yet. */
const VEHICLE_ENTER_RADIUS_M = 3.5;

/**
 * Where the driver sits, in car-local metres.
 *
 * The cabin is 0.82 m to 1.44 m and the seated pose stands 1.07 m from root to crown, so
 * the root has to drop to 0.2 m for the head to clear the roof. `+x` is the driver's left
 * (see the note in vehicle.ts), so a left-hand-drive seat is at `+x`.
 */
const SEAT_OFFSET = Object.freeze({ x: 0.35, y: 0.2, z: -0.15 });

/** Half-extents of the box that counts as "the car ran into you", in car-local metres. */
const CAR_HALF_LENGTH_M = 2.2;
const CAR_HALF_WIDTH_M = 0.95;
/** Below this the car is parking, not hitting. */
const CAR_HIT_SPEED_MPS = 4;
const CAR_HIT_DAMAGE = 18;
/** One hit per pass, rather than one per frame of contact. */
const CAR_HIT_COOLDOWN_S = 1.2;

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

  // One car, parked a few metres away, so driving is reachable without a spawn system.
  // The budget and the registry are constructed here because this file owns the scene;
  // `createVehicle` deliberately leaves its root unparented for the caller to place.
  const sceneBudget = new SceneBudget(scene);
  const materials: MaterialRegistry = createMaterialRegistry();
  const car: Vehicle = createVehicle(sceneBudget, materials, { startX: 6, startZ: 4 });
  scene.add(car.root);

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

  let mode: PlayerMode = 'onFoot';
  let health = MAX_HEALTH;
  let elapsedS = 0;
  let lastPunchAtS = Number.NEGATIVE_INFINITY;
  let lastCarHitAtS = Number.NEGATIVE_INFINITY;

  function damage(amount: number): void {
    if (amount <= 0 || health <= 0) {
      return;
    }
    health = Math.max(0, health - amount);
    animator?.play(health === 0 ? 'death' : 'ribHit');
  }

  function enterCar(): void {
    mode = 'driving';
    // `enteringCar` is not played. The clip carries 13.3 m of baked root travel — it is a
    // walk-up-to-the-door animation, not a sit-down — so it would slide the character
    // across the street. Using it needs the translation stripped in the converter first.
    animator?.hold('driving');
  }

  function exitCar(): void {
    mode = 'onFoot';
    animator?.hold(null);
    // Step out on the driver's side, clear of the shell, and hand control back level.
    const sin = Math.sin(car.state.headingRad);
    const cos = Math.cos(car.state.headingRad);
    const offsetX = 1.6;
    controller.teleport(car.state.x + offsetX * cos, 0, car.state.z - offsetX * sin);
  }

  /** True when the car is moving fast enough, and overlapping enough, to hurt. */
  function carIsHittingPlayer(): boolean {
    if (Math.abs(car.state.speedMps) < CAR_HIT_SPEED_MPS) {
      return false;
    }
    // Into car-local space: rotate the offset by -heading, then compare against the box.
    const dx = player.position.x - car.state.x;
    const dz = player.position.z - car.state.z;
    const sin = Math.sin(-car.state.headingRad);
    const cos = Math.cos(-car.state.headingRad);
    const localX = dx * cos - dz * sin;
    const localZ = dx * sin + dz * cos;
    return Math.abs(localX) < CAR_HALF_WIDTH_M && Math.abs(localZ) < CAR_HALF_LENGTH_M;
  }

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
    elapsedS += deltaS;

    const intent = keyboard.sample();

    if (mode === 'driving') {
      if (intent.edges.vehicle) {
        exitCar();
      } else {
        // Shift is the handbrake here rather than sprint: it is the only key already
        // bound to "hold", and a car has no use for a sprint.
        car.update(
          driveInputFromAxes(intent.z, intent.x, intent.sprint, car.state.speedMps),
          deltaS,
        );
        // Ride in the seat. The character is posed, not simulated, while driving.
        const sin = Math.sin(car.state.headingRad);
        const cos = Math.cos(car.state.headingRad);
        player.position.set(
          car.state.x + SEAT_OFFSET.x * cos + SEAT_OFFSET.z * sin,
          SEAT_OFFSET.y,
          car.state.z - SEAT_OFFSET.x * sin + SEAT_OFFSET.z * cos,
        );
        player.rotation.set(0, car.state.headingRad, 0);
      }
    } else {
      controller.update(deltaS, intent, follow.yawRad);
      // The car keeps rolling with no driver: it is still integrating drag and rolling
      // resistance, which is what brings it to a stop after you step out of a moving one.
      car.update(NEUTRAL_INPUT, deltaS);

      if (intent.edges.vehicle && withinReachOfCar()) {
        enterCar();
      }
    }

    if (animator !== null) {
      if (mode === 'onFoot') {
        if (controller.tookOff) {
          // `hardLanding` is deliberately not played on `controller.landed`: this clip
          // already contains its own landing. Landing stays on the interface for the
          // fall-from-height case that does need it.
          animator.play('jump', { rate: JUMP_CLIP_RATE, startS: JUMP_CLIP_START_S });
        } else if (intent.edges.punch) {
          // Tap once for a jab, again inside the window to continue into the combo.
          const combo = elapsedS - lastPunchAtS < PUNCH_COMBO_WINDOW_S;
          animator.play(combo ? 'punchCombo' : 'punch');
          lastPunchAtS = elapsedS;
        }

        if (carIsHittingPlayer() && elapsedS - lastCarHitAtS > CAR_HIT_COOLDOWN_S) {
          lastCarHitAtS = elapsedS;
          damage(CAR_HIT_DAMAGE);
        }
      }
      animator.update(deltaS, mode === 'driving' ? 0 : controller.speedMps);
    }

    // The camera follows whatever the player is currently driving or standing in.
    focus.copy(player.position);
    if (mode === 'driving') {
      focus.set(car.state.x, 0, car.state.z);
    }
    follow.update(deltaS, focus);

    cameraPosition.x = camera.position.x;
    cameraPosition.y = camera.position.y;
    cameraPosition.z = camera.position.z;

    renderer.render(scene, camera);
    // Sampled after the draw so `renderer.info` describes the frame just submitted.
    overlay.update(timestampMs);
  }

  function withinReachOfCar(): boolean {
    const dx = player.position.x - car.state.x;
    const dz = player.position.z - car.state.z;
    return Math.hypot(dx, dz) < VEHICLE_ENTER_RADIUS_M;
  }

  return {
    renderer,
    scene,
    camera,
    overlay,
    keyboard,
    ready,
    damage,

    get mode(): PlayerMode {
      return mode;
    },

    get health(): number {
      return health;
    },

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
      car.dispose();
      sceneBudget.dispose();
      materials.dispose();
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
