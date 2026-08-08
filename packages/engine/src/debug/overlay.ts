import { TILE_SIZE_M, tileCoordFromLocal, tileIdFromCoord } from '@grandfun/shared';
import type { LocalPosition } from '@grandfun/shared';
import type { WebGLRenderer } from 'three';
import { BUDGETS, formatAgainstBudget, isOverBudget } from './budgets.js';
import type { Budget } from './budgets.js';
import { FrameTimer } from './frame-timer.js';

/**
 * The F3 debug overlay — the first thing GrandEngine ships.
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

/** Counts GrandEngine knows and Three.js does not. Supplied by the runtime host. */
export interface SceneDebugStats {
  /** Tiles with geometry resident in memory. */
  readonly tilesResident: number;
  /** Tiles requested but not yet resident. */
  readonly tilesPending: number;
  /** Objects with `castShadow` enabled. The budget is exactly one. */
  readonly shadowCasters: number;
  /** Camera position in the local ENU frame, metres. */
  readonly cameraPosition: LocalPosition;
}

export interface DebugOverlayOptions {
  /** The renderer whose `info` block is sampled. */
  readonly renderer: WebGLRenderer;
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
  'min-width:230px',
].join(';');

const OVER_BUDGET_COLOR = '#d9707a';
const WITHIN_BUDGET_COLOR = '#a3be8c';
const NEUTRAL_COLOR = '#7d8899';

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
  const panel = document.createElement('div');
  panel.setAttribute('style', PANEL_STYLE);
  panel.setAttribute('aria-hidden', 'true');

  const title = document.createElement('div');
  title.textContent = `GrandEngine · ${toggleKey} to hide`;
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
  addRow('programs', 'materials', BUDGETS.materials);
  addRow('textures', 'textures', BUDGETS.textures);
  addRow('shadows', 'shadows', BUDGETS.shadowCasters);
  addRow('heap', 'heap', BUDGETS.memoryMb);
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

  function setVisible(next: boolean): void {
    shown = next;
    panel.style.display = next ? 'block' : 'none';
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.code !== toggleKey) {
      return;
    }
    // F3 is "find again" in most browsers; the overlay is more use than that here.
    event.preventDefault();
    setVisible(!shown);
  }

  function refresh(): void {
    const info = renderer.info;
    const scene = sceneStats?.();

    writeBudgeted('fps', timer.fps(), BUDGETS.fps);
    writeBudgeted('frame', timer.medianMs(), BUDGETS.frameTimeMs);
    writeBudgeted('p95', timer.percentileMs(0.95), BUDGETS.frameTimeMs);
    writeBudgeted('draws', info.render.calls, BUDGETS.drawCalls);
    writeBudgeted('tris', info.render.triangles, BUDGETS.triangles);
    writeBudgeted('programs', info.programs?.length ?? 0, BUDGETS.materials);
    writeBudgeted('textures', info.memory.textures, BUDGETS.textures);
    writeBudgeted('shadows', scene?.shadowCasters ?? 0, BUDGETS.shadowCasters);

    const heapMb = readHeapMb();
    if (heapMb === null) {
      write('heap', 'n/a (Chrome only)', null);
    } else {
      writeBudgeted('heap', heapMb, BUDGETS.memoryMb);
    }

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
  setVisible(initiallyVisible);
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
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      panel.remove();
    },
  };
}

/** Re-exported so a host can size a reference grid to the tile grid without guessing. */
export { TILE_SIZE_M };
