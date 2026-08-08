/**
 * The Phase 0 proving ground.
 *
 * This is the answer to one question: *can a browser running Three.js hold 60 fps inside
 * the budgets in ENGINE.md while drawing something shaped like San Francisco?* It is not
 * a game, it is not a level, and nothing in it is meant to survive into Phase 1 except
 * the numbers it produces and the modules it proves.
 *
 * What it puts on screen, and why each thing is there:
 *
 * | Element    | Bucket         | What it proves                                        |
 * |------------|----------------|-------------------------------------------------------|
 * | terrain    | merged static  | A ground plane with a street grid costs one draw call. |
 * | buildings  | merged static  | 420 buildings also cost one draw call, once merged.    |
 * | props      | InstancedMesh  | 10,000 street lamps cost one draw call.                |
 * | landmarks  | BatchedMesh    | Individually addressable geometry still batches.       |
 * | car body   | merged static  | A moving object is still bucket 1.                     |
 * | car wheels | InstancedMesh  | Four wheels, one call.                                 |
 *
 * Six elements, six draw calls predicted, against a budget of 150. The headroom is the
 * result: it says the budget is not spent on the things Phase 1 already knows how to do,
 * so it is available for the things Phase 1 has not built yet.
 *
 * Two modes:
 *
 * - **Free drive** (`?scene=phase0`) — WASD, orbit camera on `C`, for looking at it.
 * - **Benchmark** (`?scene=phase0&bench=1`) — the scripted route from `./route.js` drives,
 *   the canvas is pinned to 1440x900 so the number means something, and the report lands
 *   on `window.__GRANDFUN_BENCH__` for `tools/bench-runner.mjs` to collect.
 */

import { Scene, Vector3 } from 'three';
import { createChaseCamera } from '../camera/chase-camera.js';
import { createOrbitCamera } from '../camera/orbit-camera.js';
import { createDebugOverlay } from '../debug/overlay.js';
import type { SceneDebugStats } from '../debug/overlay.js';
import { createMaterialRegistry } from '../render/materials.js';
import { createManagedRenderer } from '../render/renderer.js';
import { SceneBudget } from '../render/scene-budget.js';
import { createSky } from '../render/sun.js';
import { createTileResidency } from '../stream/tile-residency.js';
import { createBuildings } from '../world/buildings.js';
import { createLandmarks } from '../world/landmarks.js';
import { createProps } from '../world/props.js';
import { createTerrain } from '../world/terrain.js';
import { createDriveInput, driveInputFromAxes } from '../vehicle/drive-input.js';
import { createVehicle } from '../vehicle/vehicle.js';
import { speedKph } from '../vehicle/vehicle-math.js';
import { createBenchmark } from './benchmark.js';
import type { BenchmarkReport } from './report.js';
import { formatReportText } from './report.js';
import { BENCHMARK_ROUTE_DURATION_S, routeAxesAt, routeSegmentAt } from './route.js';
import { TILE_SIZE_M, tileIdFromCoord } from '@grandfun/shared';

/** The size the budget in ENGINE.md is quoted at. Benchmark mode renders exactly this. */
export const BENCHMARK_CSS_WIDTH = 1440;
export const BENCHMARK_CSS_HEIGHT = 900;

/**
 * Device pixel ratio used in benchmark mode.
 *
 * Pinned to 1, not to the display's ratio. "60 fps at 1440x900" is a statement about
 * 1,296,000 fragments; running it at DPR 2 on a Retina panel quietly makes it a statement
 * about 5,184,000 and the two numbers are not comparable. Free-drive mode uses the real
 * ratio because that is what a player would see.
 */
export const BENCHMARK_PIXEL_RATIO = 1;

/** Simulation is clamped so a stalled tab cannot teleport the car through the city. */
const MAX_STEP_S = 1 / 20;

export interface Phase0Options {
  readonly container: HTMLElement;
  /** Runs the scripted route and produces a report. Defaults to false. */
  readonly benchmark?: boolean;
  /** Prop instance count. Defaults to 10,000 — the number Phase 0 exists to prove. */
  readonly propCount?: number;
  /** Enables the single shadow-casting sun. Defaults to false; see `../render/sun.ts`. */
  readonly shadows?: boolean;
  /** Overlay starts visible. Defaults to true. */
  readonly debugOverlayVisible?: boolean;
  readonly onBenchmarkComplete?: (report: BenchmarkReport) => void;
}

export interface Phase0Runtime {
  start(): void;
  stop(): void;
  dispose(): void;
  /** Predicted cost from the three-bucket registry, independent of `renderer.info`. */
  readonly predicted: ReturnType<SceneBudget['totals']>;
  readonly report: BenchmarkReport | null;
}

const HUD_STYLE = [
  'position:fixed',
  'right:8px',
  'bottom:8px',
  'z-index:2147483646',
  'padding:8px 12px',
  'background:rgba(10,14,20,0.82)',
  'color:#d8dee9',
  'font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace',
  'border:1px solid rgba(143,188,187,0.3)',
  'border-radius:4px',
  'pointer-events:none',
  'white-space:pre',
  'text-align:right',
].join(';');

const REPORT_STYLE = [
  'position:fixed',
  'left:50%',
  'top:50%',
  'transform:translate(-50%,-50%)',
  'z-index:2147483645',
  'margin:0',
  'padding:16px 20px',
  'max-height:80vh',
  'overflow:auto',
  'background:rgba(8,11,16,0.95)',
  'color:#d8dee9',
  'font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace',
  'border:1px solid rgba(143,188,187,0.4)',
  'border-radius:6px',
  'pointer-events:auto',
  'white-space:pre',
].join(';');

export function createPhase0Runtime(options: Phase0Options): Phase0Runtime {
  const {
    container,
    benchmark: benchmarkMode = false,
    propCount = 10_000,
    shadows = false,
    debugOverlayVisible = true,
    onBenchmarkComplete,
  } = options;

  const scene = new Scene();
  const budget = new SceneBudget(scene);
  const materials = createMaterialRegistry();

  const managed = createManagedRenderer({
    container,
    pixelRatioCap: benchmarkMode ? BENCHMARK_PIXEL_RATIO : 2,
    fixedSize: benchmarkMode
      ? { widthCss: BENCHMARK_CSS_WIDTH, heightCss: BENCHMARK_CSS_HEIGHT }
      : null,
  });
  const { renderer, camera } = managed;

  // The renderer goes in because `sun.castShadow` on its own draws nothing — the shadow
  // pass is gated on `renderer.shadowMap.enabled` as well, and `createSky` owns both.
  const sky = createSky(scene, { renderer });
  sky.setShadowsEnabled(shadows);

  const terrain = createTerrain(budget, materials);
  // Registered for its side effect: the builder declares itself to `budget`, which is
  // where its count and triangle cost are recorded and reported from.
  createBuildings(budget, materials);
  const props = createProps(budget, materials, { count: propCount });
  const landmarks = createLandmarks(budget, materials);

  const vehicle = createVehicle(budget, materials);
  scene.add(vehicle.root);

  const chase = createChaseCamera({ camera });
  const orbit = createOrbitCamera({ camera, domElement: renderer.domElement });
  orbit.setEnabled(false);

  const drive = createDriveInput();

  /**
   * Tile residency is populated from the generated world rather than from a loader.
   *
   * The proving ground genuinely occupies these tiles — it is 1.2 km of ground on the
   * same 250 m grid the pipeline will bake to — so the overlay's tile count is a real
   * count, not a placeholder. What is absent is the *fetching*: Phase 0 generates where
   * Phase 1 will download. The bookkeeping is identical either way, which is the point.
   */
  const residency = createTileResidency();
  const tilesPerSide = Math.ceil(terrain.extentM / TILE_SIZE_M);
  const halfTiles = Math.floor(tilesPerSide / 2);
  const tileCount = tilesPerSide * tilesPerSide;
  const predictedTotals = budget.totals();
  for (let tileX = -halfTiles; tileX < tilesPerSide - halfTiles; tileX += 1) {
    for (let tileZ = -halfTiles; tileZ < tilesPerSide - halfTiles; tileZ += 1) {
      residency.markResident(tileIdFromCoord({ x: tileX, z: tileZ }), 0, {
        // Cost is shared evenly: the world is generated as one merged whole, so no tile
        // owns a distinguishable slice of it. Reported honestly as an average.
        triangles: Math.round(predictedTotals.triangles / tileCount),
        drawCalls: 0,
      });
    }
  }

  const overlay = createDebugOverlay({
    renderer,
    visible: debugOverlayVisible,
    sceneStats: (): SceneDebugStats => {
      const counts = residency.counts();
      return {
        tilesResident: counts.resident,
        tilesPending: counts.pending,
        shadowCasters: sky.shadowCasters,
        cameraPosition: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        materials: budget.materials().size,
      };
    },
  });

  const hud = document.createElement('div');
  hud.setAttribute('style', HUD_STYLE);
  container.append(hud);

  /**
   * The finished report is rendered into the page, not logged.
   *
   * A human who runs the benchmark by hand should see the result without being expected
   * to open devtools and know the name of a global. The headless runner reads
   * `window.__GRANDFUN_BENCH__` and never looks at this panel.
   */
  const reportPanel = document.createElement('pre');
  reportPanel.setAttribute('style', REPORT_STYLE);
  reportPanel.hidden = true;
  container.append(reportPanel);

  function showReport(finished: BenchmarkReport): void {
    reportPanel.textContent = formatReportText(finished);
    reportPanel.style.borderColor = finished.passed
      ? 'rgba(163,190,140,0.65)'
      : 'rgba(217,112,122,0.75)';
    reportPanel.hidden = false;
  }

  const bench = benchmarkMode
    ? createBenchmark({
        renderer,
        durationS: BENCHMARK_ROUTE_DURATION_S,
        environment: () => {
          const resolution = managed.resolution();
          return {
            rendererName: managed.rendererName,
            userAgent: navigator.userAgent,
            cssWidth: resolution.cssWidth,
            cssHeight: resolution.cssHeight,
            drawingBufferWidth: resolution.drawingBufferWidth,
            drawingBufferHeight: resolution.drawingBufferHeight,
            pixelRatio: resolution.pixelRatio,
            hasMultiDraw: managed.hasMultiDraw,
            shadowsEnabled: sky.shadowCasters > 0,
            propCount: props.count,
          };
        },
        caveats: buildCaveats(),
        onComplete: (finished) => {
          showReport(finished);
          onBenchmarkComplete?.(finished);
        },
      })
    : null;

  function buildCaveats(): readonly string[] {
    const caveats: string[] = [];
    const multiDraw = budget.multiDrawCaveat(managed.hasMultiDraw);
    if (multiDraw !== null) {
      caveats.push(multiDraw);
    }
    const findings = budget.audit();
    if (findings.length > 0) {
      caveats.push(
        `Scene audit found ${String(findings.length)} undeclared renderable(s): ` +
          findings.map((finding) => finding.path).join(', '),
      );
    }
    if (!benchmarkMode) {
      caveats.push('Not benchmark mode: canvas size and pixel ratio were not pinned.');
    }
    return caveats;
  }

  // Reported once at startup so a run's predicted cost is in the log next to its measured
  // cost. When the two disagree, that disagreement is the finding.
  const audit = budget.audit();
  if (audit.length > 0) {
    console.warn(
      'GrandEngine scene audit: undeclared renderables found (every element must be ' +
        'merged static, InstancedMesh or BatchedMesh):',
      audit,
    );
  }

  let orbitEnabled = false;
  let running = false;
  let frameHandle = 0;
  let previousMs = 0;
  let simulatedS = 0;

  function onKeyDown(event: KeyboardEvent): void {
    if (event.code === 'KeyC' && !benchmarkMode) {
      orbitEnabled = !orbitEnabled;
      orbit.setEnabled(orbitEnabled);
      if (!orbitEnabled) {
        chase.snap(vehicle.state);
      }
      return;
    }
    if (event.code === 'KeyR' && !benchmarkMode) {
      vehicle.reset();
      chase.snap(vehicle.state);
    }
  }

  function updateHud(): void {
    const totals = budget.totals();
    if (bench !== null) {
      const segment = routeSegmentAt(simulatedS);
      const percent = Math.round(bench.progress * 100);
      hud.textContent =
        `BENCHMARK · ${bench.phase} ${String(percent)}%\n` +
        `route: ${segment.label}\n` +
        `${speedKph(vehicle.state.speedMps).toFixed(0)} km/h\n` +
        `predicted: ${String(totals.drawCalls)} draws · ` +
        `${totals.triangles.toLocaleString('en-US')} tris`;
      return;
    }
    hud.textContent =
      `${speedKph(vehicle.state.speedMps).toFixed(0)} km/h\n` +
      `${orbitEnabled ? 'orbit camera' : 'chase camera'} · C to swap · R to reset\n` +
      `predicted: ${String(totals.drawCalls)} draws · ` +
      `${totals.triangles.toLocaleString('en-US')} tris · ` +
      `${String(totals.materials)} materials`;
  }

  function frame(timestampMs: number): void {
    frameHandle = requestAnimationFrame(frame);

    const deltaS = Math.min(MAX_STEP_S, Math.max(0, (timestampMs - previousMs) / 1000));
    previousMs = timestampMs;
    simulatedS += deltaS;

    if (bench === null) {
      // `sample()` returns raw axes, not a resolved input: the keyboard cannot know how
      // fast the car is going, and that is exactly what decides whether pulling back
      // brakes or engages reverse. Both branches finish the job here, where speed is in
      // scope, so free drive and the benchmark share one set of rules.
      const held = drive.sample();
      vehicle.update(
        driveInputFromAxes(held.throttle, held.steer, drive.handbrake, vehicle.state.speedMps),
        deltaS,
      );
    } else {
      // The route is a pure function of simulated time, so the same wall-clock jitter
      // that changes frame times cannot change the line the car drives.
      const axes = routeAxesAt(simulatedS);
      vehicle.update(
        driveInputFromAxes(
          axes.forwardAxis,
          axes.steerAxis,
          axes.handbrake,
          vehicle.state.speedMps,
        ),
        deltaS,
      );
    }

    if (orbitEnabled) {
      orbit.setTarget(vehicle.state.x, 1, vehicle.state.z);
      orbit.update(deltaS);
    } else {
      chase.update(deltaS, vehicle.state);
    }

    // Landmarks fade in with distance travelled purely to exercise per-instance
    // visibility on the BatchedMesh every run rather than only at startup.
    landmarks.setVisibleFraction(
      0.5 + 0.5 * Math.sin(simulatedS * 0.35) * (bench === null ? 1 : 0.4),
    );

    renderer.render(scene, camera);
    overlay.update(timestampMs);
    bench?.sample(timestampMs);
    updateHud();
  }

  function onResize(): void {
    managed.resize();
  }

  function start(): void {
    if (running) {
      return;
    }
    running = true;
    previousMs = performance.now();
    chase.snap(vehicle.state);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    frameHandle = requestAnimationFrame(frame);
  }

  function stop(): void {
    if (!running) {
      return;
    }
    running = false;
    cancelAnimationFrame(frameHandle);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onResize);
  }

  return {
    start,
    stop,

    dispose(): void {
      stop();
      overlay.dispose();
      drive.dispose();
      vehicle.dispose();
      hud.remove();
      reportPanel.remove();
      sky.dispose();
      budget.dispose();
      materials.dispose();
      residency.clear();
      managed.dispose();
    },

    get predicted(): ReturnType<SceneBudget['totals']> {
      return budget.totals();
    },

    get report(): BenchmarkReport | null {
      return bench?.report ?? null;
    },
  };
}

/** Kept so a caller can position anything relative to the world without re-deriving it. */
export const PHASE0_SPAWN = Object.freeze(new Vector3(0, 0, 0));
