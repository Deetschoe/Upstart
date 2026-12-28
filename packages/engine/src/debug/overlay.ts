import { TILE_SIZE_M, tileCoordFromLocal, tileIdFromCoord } from '@upstart/shared';
import type { LocalPosition } from '@upstart/shared';
import { Vector2 } from 'three';
import type { WebGLRenderer } from 'three';
import { BUDGETS, formatAgainstBudget, isOverBudget } from './budgets.js';
import type { Budget } from './budgets.js';
import { FrameTimer } from './frame-timer.js';

/**
 * The F3 debug overlay — the first thing UpstartEngine ships.
 *
 * ENGINE.md sets nine hard budgets and calls them acceptance criteria. A budget nobody
 * can see is a budget nobody holds, so the instrument comes before the thing it measures:
 * every number here is one of those budgets, shown against its limit, and turned red the
 * moment it goes over. If this panel is green the frame is shippable; if it is not, the
 * feature that turned it red is the feature that is not done.
 *
 * The overlay reads `WebGLRenderer.info`, which Three.js already maintains, so it costs a
 * property read per frame and one DOM write per 200 ms.
 */

/** Counts UpstartEngine knows and Three.js does not. Supplied by the runtime host. */
export interface SceneDebugStats {
  /** Tiles with geometry resident in memory. */
  readonly tilesResident: number;
  /** Tiles requested but not yet resident. */
  readonly tilesPending: number;
  /** Objects with `castShadow` enabled. The budget is exactly one. */
  readonly shadowCasters: number;
  /** Camera position in the local ENU frame, metres. */
  readonly cameraPosition: LocalPosition;
  /**
   * Distinct `Material` instances across every declared scene element.
   *
   * This is the number ENGINE.md budgets at 20, and it is *not* the same as
   * `renderer.info.programs.length`. Three.js compiles a program per material *variant* —
   * the same material used on a skinned mesh and on a static one is two programs, and a
   * material that has never been rendered is zero. Programs are what the driver pays for;
   * materials are what we choose. The overlay shows both, because a gap between them
   * means a variant is being generated that nobody asked for.
   *
   * Omitted when the host has no material registry; the row then reads as the program
   * count alone.
   */
  readonly materials?: number;
  /**
   * Round-trip time to the relay in milliseconds, or `null` when not connected.
   *
   * Measured by `packages/net`'s clock-sync pings (Part 01) and handed across the
   * engine/net seam as this one number — the overlay only colours it, against
   * {@link PING_AMBER_MS} and {@link PING_RED_MS}. Omitted when the host has no
   * multiplayer at all; the row then reads `—`, same as disconnected.
   */
  readonly pingMs?: number | null;
  /**
   * The editor's material budget, which is **not** the city's twenty keys.
   *
   * Imported art is allowed its own ceiling precisely so that a model somebody dropped in
   * `content/models/` cannot spend the budget the whole city has to fit inside. Two
   * budgets need two rows, or the separation is invisible at exactly the moment it
   * matters. Omitted when no editor is loaded, which is every session that never typed
   * `/build`.
   */
  readonly editorMaterials?: EditorMaterialBudget;
}

/**
 * Structurally satisfied by `EditorMaterialStats` from `@upstart/editor`.
 *
 * Restated rather than imported: ESLint forbids `packages/engine` from importing the
 * editor, and this is the shape the shell hands back across that line.
 */
export interface EditorMaterialBudget {
  readonly materials: number;
  readonly maxMaterials: number;
  readonly textures: number;
  readonly maxTextures: number;
  readonly textureBytes: number;
  readonly maxTextureBytes: number;
}

export interface DebugOverlayOptions {
  /** The renderer whose `info` block is sampled. */
  readonly renderer: WebGLRenderer;
  /** Pixels to a point the world is drawn at, where that is not the canvas's own ratio. */
  readonly drawnRatio?: () => number;
  /** Where the panel is attached. Defaults to `document.body`. */
  readonly mount?: HTMLElement;
  /** `KeyboardEvent.code` that toggles the panel. Defaults to `'F3'`. */
  readonly toggleKey?: string;
  /** Whether the panel starts visible. Defaults to `true`. */
  readonly visible?: boolean;
  /**
   * How often the DOM is rewritten, in milliseconds. Sampling is per-frame regardless;
   * this only throttles the text so it is readable. Defaults to 200 ms.
   */
  readonly refreshIntervalMs?: number;
  /** Scene-level counts. Omit until there is a scene; the rows then read as zero. */
  readonly sceneStats?: () => SceneDebugStats;
}

export interface DebugOverlay {
  /** Whether the panel is currently shown. */
  readonly visible: boolean;
  /** Sample this frame. Call once per frame, after `renderer.render`. */
  update(timestampMs: number): void;
  setVisible(visible: boolean): void;
  toggle(): void;
  /**
   * Fires whenever the panel is shown or hidden, however it happened — key, API or both.
   *
   * Exists so a control elsewhere (the settings panel) can show the overlay's real state
   * rather than a copy of it that F3 silently invalidates.
   *
   * @returns An unsubscribe function.
   */
  onVisibleChange(listener: (visible: boolean) => void): () => void;
  /** Removes the panel and unbinds the key handler. */
  dispose(): void;
}

/** Chrome exposes a non-standard heap reading. Nothing else does; we degrade to "n/a". */
interface MemoryInfo {
  readonly usedJSHeapSize: number;
}

function readHeapMb(): number | null {
  const memory = (performance as Performance & { memory?: MemoryInfo }).memory;
  if (memory === undefined) {
    return null;
  }
  return memory.usedJSHeapSize / (1024 * 1024);
}

const PANEL_STYLE = [
  'position:fixed',
  'top:8px',
  'left:8px',
  'z-index:2147483647',
  'padding:8px 10px',
  'background:rgba(10,14,20,0.82)',
  'color:#d8dee9',
  'font:11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace',
  'border:1px solid rgba(143,188,187,0.3)',
  'border-radius:4px',
  'pointer-events:none',
  'white-space:pre',
  'min-width:300px',
].join(';');

const OVER_BUDGET_COLOR = '#d9707a';
const WITHIN_BUDGET_COLOR = '#a3be8c';
const NEUTRAL_COLOR = '#7d8899';
const WARN_COLOR = '#ebcb8b';

/**
 * The ping row's two thresholds. 100 ms is where interpolation stops hiding the network —
 * it is the buffer's whole delay — and 250 ms is `NET_MAX_EXTRAPOLATION_MS`, the ceiling
 * past which remote avatars are visibly guessing and then fading. Restated as plain
 * numbers rather than imported: the second is a coincidence of values today, and the
 * overlay colouring must not silently move if the net contract retunes its buffer.
 */
export const PING_AMBER_MS = 100;
export const PING_RED_MS = 250;

/** The ping row, as text and colour. Pure, so the banding is testable without a DOM. */
export function formatPing(pingMs: number | null | undefined): {
  readonly text: string;
  readonly colour: string;
} {
  if (pingMs === null || pingMs === undefined) {
    return { text: '—', colour: NEUTRAL_COLOR };
  }
  const colour =
    pingMs >= PING_RED_MS
      ? OVER_BUDGET_COLOR
      : pingMs >= PING_AMBER_MS
        ? WARN_COLOR
        : WITHIN_BUDGET_COLOR;
  return { text: `${pingMs.toFixed(0)} ms`, colour };
}

interface Row {
  readonly value: HTMLSpanElement;
  readonly budget: Budget | null;
}

export function createDebugOverlay(options: DebugOverlayOptions): DebugOverlay {
  const {
    renderer,
    mount = document.body,
    toggleKey = 'F3',
    visible: initiallyVisible = true,
    refreshIntervalMs = 200,
    sceneStats,
  } = options;

  const timer = new FrameTimer();
  // Reused every refresh: the overlay must not be a source of the garbage it is measuring.
  const sizeScratch = new Vector2();
  const panel = document.createElement('div');
  panel.setAttribute('style', PANEL_STYLE);
  panel.setAttribute('aria-hidden', 'true');

  const title = document.createElement('div');
  title.textContent = `UpstartEngine · ${toggleKey} to hide`;
  title.setAttribute('style', `color:${NEUTRAL_COLOR};margin-bottom:6px`);
  panel.append(title);

  const rows = new Map<string, Row>();

  function addRow(key: string, label: string, budget: Budget | null): void {
    const line = document.createElement('div');
    const name = document.createElement('span');
    name.textContent = label.padEnd(10, ' ');
    name.setAttribute('style', `color:${NEUTRAL_COLOR}`);
    const value = document.createElement('span');
    value.textContent = '—';
    line.append(name, value);
    panel.append(line);
    rows.set(key, { value, budget });
  }

  addRow('fps', 'fps', BUDGETS.fps);
  addRow('frame', 'frame', BUDGETS.frameTimeMs);
  addRow('p95', 'p95', BUDGETS.frameTimeMs);
  addRow('draws', 'draws', BUDGETS.drawCalls);
  addRow('tris', 'tris', BUDGETS.triangles);
  addRow('materials', 'materials', BUDGETS.materials);
  addRow('programs', 'programs', BUDGETS.materials);
  addRow('textures', 'textures', BUDGETS.textures);
  addRow('shadows', 'shadows', BUDGETS.shadowCasters);
  addRow('edit-mat', 'edit-mat', null);
  addRow('heap', 'heap', BUDGETS.memoryMb);
  addRow('ping', 'ping', null);
  addRow('res', 'res', null);
  addRow('tiles', 'tiles', null);
  addRow('tile', 'tile', null);
  addRow('pos', 'pos', null);

  function write(key: string, text: string, over: boolean | null): void {
    const row = rows.get(key);
    if (row === undefined) {
      return;
    }
    row.value.textContent = text;
    const color = over === null ? NEUTRAL_COLOR : over ? OVER_BUDGET_COLOR : WITHIN_BUDGET_COLOR;
    row.value.setAttribute('style', `color:${color}`);
  }

  function writeBudgeted(key: string, value: number, budget: Budget): void {
    write(key, formatAgainstBudget(value, budget), isOverBudget(value, budget));
  }

  let shown = initiallyVisible;
  let lastRefreshMs = 0;

  // A `Set` rather than an array so an unsubscribe from inside a listener is safe.
  const visibleListeners = new Set<(visible: boolean) => void>();

  function applyVisible(next: boolean): void {
    shown = next;
    panel.style.display = next ? 'block' : 'none';
  }

  function setVisible(next: boolean): void {
    // Silent on a no-op, because subscribers repaint on this: a control that redraws every
    // time somebody restates the value it already has is a control that fights the cursor.
    if (next === shown) {
      return;
    }
    applyVisible(next);
    for (const listener of visibleListeners) {
      listener(shown);
    }
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.code !== toggleKey) {
      return;
    }
    // F3 is "find again" in most browsers; the overlay is more use than that here.
    event.preventDefault();
    setVisible(!shown);
  }

  /**
   * One line for three separate ceilings, because the editor's budget is only interesting
   * as a whole: a build is refused when it crosses any of them, and which one it crossed
   * is what tells the artist whether to merge materials or shrink a texture.
   */
  function writeEditorMaterials(stats: EditorMaterialBudget | undefined): void {
    if (stats === undefined) {
      write('edit-mat', 'no editor', null);
      return;
    }
    const megabytes = (bytes: number): string => (bytes / (1024 * 1024)).toFixed(1);
    const over =
      stats.materials > stats.maxMaterials ||
      stats.textures > stats.maxTextures ||
      stats.textureBytes > stats.maxTextureBytes;
    write(
      'edit-mat',
      `${String(stats.materials)}/${String(stats.maxMaterials)} mat · ` +
        `${String(stats.textures)}/${String(stats.maxTextures)} tex · ` +
        `${megabytes(stats.textureBytes)}/${megabytes(stats.maxTextureBytes)} MB`,
      over,
    );
  }

  function refresh(): void {
    const info = renderer.info;
    const scene = sceneStats?.();

    writeBudgeted('fps', timer.fps(), BUDGETS.fps);
    writeBudgeted('frame', timer.medianMs(), BUDGETS.frameTimeMs);
    writeBudgeted('p95', timer.percentileMs(0.95), BUDGETS.frameTimeMs);
    writeBudgeted('draws', info.render.calls, BUDGETS.drawCalls);
    writeBudgeted('tris', info.render.triangles, BUDGETS.triangles);

    const programs = info.programs?.length ?? 0;
    // Falls back to the program count so the row is never blank; see `SceneDebugStats`
    // for why the two numbers are not interchangeable.
    writeBudgeted('materials', scene?.materials ?? programs, BUDGETS.materials);
    writeBudgeted('programs', programs, BUDGETS.materials);
    writeBudgeted('textures', info.memory.textures, BUDGETS.textures);
    writeBudgeted('shadows', scene?.shadowCasters ?? 0, BUDGETS.shadowCasters);
    writeEditorMaterials(scene?.editorMaterials);

    const heapMb = readHeapMb();
    if (heapMb === null) {
      write('heap', 'n/a (Chrome only)', null);
    } else {
      writeBudgeted('heap', heapMb, BUDGETS.memoryMb);
    }

    // "Is it the network" answered with a number, banded rather than budgeted: there is
    // no ping the player controls, only ping the player should know about.
    const ping = formatPing(scene?.pingMs);
    const pingRow = rows.get('ping');
    if (pingRow !== undefined) {
      pingRow.value.textContent = ping.text;
      pingRow.value.setAttribute('style', `color:${ping.colour}`);
    }

    // Resolution is stated because a frame time without one is not a measurement. The
    // same scene at 1440x900 and at 3024x1964 differ by a factor of four in fragments,
    // and the budget in ENGINE.md is quoted at a specific size.
    renderer.getSize(sizeScratch);
    const context = renderer.getContext();
    const canvasRatio = renderer.getPixelRatio();
    const pixelRatio = options.drawnRatio?.() ?? canvasRatio;
    const drawn = (pixels: number): string =>
      String(Math.floor((pixels * pixelRatio) / canvasRatio));
    write(
      'res',
      `${sizeScratch.x.toFixed(0)}x${sizeScratch.y.toFixed(0)} @${pixelRatio.toFixed(2)}x` +
        ` → ${drawn(context.drawingBufferWidth)}x${drawn(context.drawingBufferHeight)}`,
      null,
    );

    if (scene === undefined) {
      write('tiles', 'no streamer', null);
      write('tile', '—', null);
      write('pos', '—', null);
      return;
    }

    write('tiles', `${scene.tilesResident} resident · ${scene.tilesPending} pending`, null);
    write('tile', tileIdFromCoord(tileCoordFromLocal(scene.cameraPosition)), null);
    const { x, y, z } = scene.cameraPosition;
    write('pos', `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)} m`, null);
  }

  function update(timestampMs: number): void {
    timer.sample(timestampMs);
    if (!shown) {
      return;
    }
    if (timestampMs - lastRefreshMs < refreshIntervalMs) {
      return;
    }
    lastRefreshMs = timestampMs;
    refresh();
  }

  // A backgrounded tab stops issuing frames; the first one back is not a real sample.
  function onVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      timer.reset();
    }
  }

  mount.append(panel);
  // `applyVisible`, not `setVisible`: the initial paint has to happen even though `shown`
  // already holds this value, and nobody can have subscribed yet.
  applyVisible(initiallyVisible);
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibilityChange);

  return {
    get visible(): boolean {
      return shown;
    },
    update,
    setVisible,
    toggle(): void {
      setVisible(!shown);
    },
    onVisibleChange(listener: (visible: boolean) => void): () => void {
      visibleListeners.add(listener);
      return () => {
        visibleListeners.delete(listener);
      };
    },
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      panel.remove();
    },
  };
}

/** Re-exported so a host can size a reference grid to the tile grid without guessing. */
export { TILE_SIZE_M };
