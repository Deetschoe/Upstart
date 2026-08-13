/**
 * Local-only behaviour scripts attached to a picked object.
 *
 * ## The invariant this module exists to protect
 *
 * **A script body never leaves this machine.** `POPULATION.md` locks executable code out
 * of world content — it breaks determinism, it cannot be safely shared, and it makes the
 * re-bake test meaningless. That lock has been narrowly overridden for *authoring*: you
 * may attach a generated script to an object in your own editor session. The override does
 * not extend to content. So:
 *
 * - Nothing here constructs, imports or references `EditDelta`. A script is not an edit.
 * - Persistence goes through {@link ScriptStorage}, which the runtime wires to
 *   `localStorage`. Not to `content/deltas/`, not to the dev server, not to the network.
 * - The only thing that may ever reach a shared artefact is the *prompt* — inert English —
 *   under {@link SCRIPT_PROMPT_PROPERTY_KEY}. Even that is belt-and-braces: the editor
 *   writes properties through `createSetPropertyCommand`, which is `persists: false` and
 *   whose `toDeltas` returns `[]`, so a property cannot become a delta by accident.
 *
 * Making that boundary hold is a design property, not a review item: there is no code path
 * from a `ScriptBinding` to a delta, and adding one would mean importing a module this file
 * deliberately does not import.
 *
 * ## What running a script does and does not protect you from
 *
 * {@link compileScript} builds the source into a `Function` whose parameter list shadows
 * the handful of globals a generated script has no business touching, and hands it exactly
 * one useful binding: {@link ScriptApi}. That is a **footgun guard for code the local user
 * asked for** — it stops a model that helpfully reached for `fetch` or `document` from
 * doing so by reflex, and it makes the intended surface the obvious one.
 *
 * It is **not** a security sandbox. `globalThis.fetch` still resolves, `constructor` walks
 * back to `Function`, and nothing here is a realm boundary. Do not attach a script you did
 * not ask for, and do not accept one from anybody else. Claiming this is a sandbox would be
 * worse than saying plainly that it is not.
 */

import {
  IDENTITY_TRANSFORM,
  type LocalTransform,
  type Quaternion,
  type SourceFeatureId,
  type Vec3,
} from '@grandfun/shared';

// ---------------------------------------------------------------------------
// The script API — deliberately tiny
// ---------------------------------------------------------------------------

/**
 * Everything a script may touch.
 *
 * Small on purpose. Every method here is a method a language model has to get right and a
 * method a bad script can misuse, so the surface is transform, visibility, one line of
 * chat, and two callbacks. Anything an object genuinely needs beyond this — physics,
 * inventory, navigation — belongs in `packages/game` behind a real system, not in a text
 * box in the editor.
 */
export interface ScriptApi {
  /** The object this script is attached to. */
  readonly featureId: SourceFeatureId;
  /** Position in the local ENU frame, in metres. The returned object is a copy. */
  getPosition(): Vec3;
  setPosition(position: Vec3): void;
  /** Heading about `+y`, in radians. */
  getYaw(): number;
  /** Replaces rotation with a pure yaw. Pitch and roll are discarded — props stand up. */
  setYaw(radians: number): void;
  /** Uniform scale. Non-uniform scale is not offered: a skewed building is never the ask. */
  getScale(): number;
  setScale(scale: number): void;
  isVisible(): boolean;
  setVisible(visible: boolean): void;
  /** Seconds of script time since the script was attached. Advances with `update`. */
  elapsed(): number;
  /** One line of chat, attributed to this object. */
  say(line: string): void;
  /** Called once per frame with the frame's delta time in seconds. */
  onTick(handler: (dt: number) => void): void;
  /** Called when the player interacts with the object — a click, or the use key. */
  onInteract(handler: () => void): void;
  /**
   * Called when the player enters the object's trigger radius.
   *
   * Separate from `onInteract` because proximity and intent are different events: a shop
   * sign that greets everyone who walks past is not the same object as one that only
   * answers when you click it, and a script should not have to disambiguate them itself.
   */
  onEnter(handler: () => void): void;
}

/**
 * The API as prose, for the system prompt in `script-source.ts`.
 *
 * It lives beside the implementation so the two cannot drift: a model told about a method
 * that no longer exists writes a script that throws on its first frame.
 */
export const SCRIPT_API_REFERENCE = `interface ScriptApi {
  readonly featureId: string;
  getPosition(): { x: number; y: number; z: number };  // local metres, +x East, +y Up, +z South
  setPosition(position: { x: number; y: number; z: number }): void;
  getYaw(): number;                    // radians about +y
  setYaw(radians: number): void;
  getScale(): number;                  // uniform only
  setScale(scale: number): void;
  isVisible(): boolean;
  setVisible(visible: boolean): void;
  elapsed(): number;                   // seconds since the script was attached
  say(line: string): void;             // one line of chat from this object
  onTick(handler: (dt: number) => void): void;     // once per frame, dt is seconds
  onInteract(handler: () => void): void;           // player clicked or used the object
  onEnter(handler: () => void): void;              // player walked into range
}`;

// ---------------------------------------------------------------------------
// The host port
// ---------------------------------------------------------------------------

/**
 * What the runtime must provide for a script to affect anything.
 *
 * Deliberately *not* the command stack. A script that nudges a sign a centimetre every
 * frame would push sixty undo entries a second and bury every real edit; script-driven
 * motion is playback, not authoring. The implementation writes straight to the render
 * scene, and none of it is recorded.
 *
 * `getTransform` is total — an unknown feature returns `IDENTITY_TRANSFORM` — so a
 * generated script never has to null-check, which is the check it would forget.
 */
export interface ScriptHost {
  getTransform(featureId: SourceFeatureId): LocalTransform;
  setTransform(featureId: SourceFeatureId, transform: LocalTransform): void;
  isVisible(featureId: SourceFeatureId): boolean;
  setVisible(featureId: SourceFeatureId, visible: boolean): void;
  say(featureId: SourceFeatureId, line: string): void;
}

/** One line a script emitted, as recorded by {@link createRecordingScriptHost}. */
export interface RecordedScriptLine {
  readonly featureId: SourceFeatureId;
  readonly line: string;
}

export interface RecordingScriptHost extends ScriptHost {
  readonly lines: readonly RecordedScriptLine[];
  /** Seeds a starting pose, as a real host would read one from the scene. */
  place(featureId: SourceFeatureId, transform: LocalTransform): void;
}

/**
 * A host with no renderer behind it: the reference semantics the render-layer host has to
 * match, and what the tests run against. Same role `createEditorSceneModel` plays for
 * commands.
 */
export function createRecordingScriptHost(): RecordingScriptHost {
  const transforms = new Map<SourceFeatureId, LocalTransform>();
  const hidden = new Set<SourceFeatureId>();
  const lines: RecordedScriptLine[] = [];

  return {
    get lines(): readonly RecordedScriptLine[] {
      return lines;
    },
    place(featureId, transform): void {
      transforms.set(featureId, transform);
    },
    getTransform(featureId): LocalTransform {
      return transforms.get(featureId) ?? IDENTITY_TRANSFORM;
    },
    setTransform(featureId, transform): void {
      transforms.set(featureId, transform);
    },
    isVisible(featureId): boolean {
      return !hidden.has(featureId);
    },
    setVisible(featureId, visible): void {
      if (visible) {
        hidden.delete(featureId);
      } else {
        hidden.add(featureId);
      }
    },
    say(featureId, line): void {
      lines.push(Object.freeze({ featureId, line }));
    },
  };
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

/**
 * One script's slice of a frame, in milliseconds.
 *
 * 60 fps is 16.67 ms end to end, and the renderer needs nearly all of it. 2 ms is about an
 * eighth of a frame handed to the behaviour of a *single* prop — generous for the "spin,
 * bob, greet the player" scripts this feature is for, and small enough that eight of them
 * misbehaving still cannot eat the frame. A script that wants more than 2 ms is doing work
 * that belongs in an engine system, not in a text box.
 */
export const SCRIPT_FRAME_BUDGET_MS = 2;

/**
 * Consecutive throwing frames before a script is disabled.
 *
 * One throw can be a transient — an object that has not streamed in yet, a divide by a dt
 * of zero on the first frame. Three in a row is a broken script, and the console does not
 * need sixty copies of the same stack per second.
 */
export const MAX_CONSECUTIVE_SCRIPT_ERRORS = 3;

/** Same reasoning for the budget: one overrun is a GC pause, three in a row is the script. */
export const MAX_CONSECUTIVE_BUDGET_OVERRUNS = 3;

/**
 * Frame delta handed to scripts is clamped to this many seconds.
 *
 * Alt-tab for a minute and the next frame's real dt is 60 s, which teleports every
 * position-integrating script into the bay. Clamping is a lie about time, and the right
 * lie: gameplay stops rather than jumps.
 */
export const MAX_SCRIPT_DELTA_SECONDS = 0.25;

/**
 * Longest source a script may have, in characters.
 *
 * The dev-server proxy caps generation at 2048 tokens, so anything past this arrived by
 * hand-editing. It is a sanity bound on what gets compiled and stored, not a security
 * control.
 */
export const MAX_SCRIPT_SOURCE_CHARS = 12000;

// ---------------------------------------------------------------------------
// Compilation
// ---------------------------------------------------------------------------

/**
 * Globals shadowed away from a script by being named as parameters and passed `undefined`.
 *
 * Two purposes. It stops a model reaching for the browser by reflex — a generated script
 * that calls `fetch` or grabs `document.body` fails loudly at authoring time instead of
 * quietly doing something the editor never promised. And it makes `api` the only thing in
 * scope that does anything, which is the strongest hint about the intended surface a
 * generated script can get.
 *
 * `Math`, `console`, `JSON` and the rest are deliberately left alone; scripts need them.
 */
export const SHADOWED_GLOBALS = Object.freeze([
  'window',
  'document',
  'globalThis',
  'self',
  'top',
  'parent',
  'navigator',
  'location',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  // `eval` is absent on purpose: a parameter named `eval` is a syntax error in strict
  // mode, so it cannot be shadowed this way. One more reason this is a guard and not a
  // sandbox.
  'Function',
  'importScripts',
  'postMessage',
  'open',
]);

/** A compiled script's setup function: run once, at attach, to register its handlers. */
export type CompiledScript = (api: ScriptApi) => void;

/**
 * Compiles source into a function whose only useful binding is `api`.
 *
 * Throws `SyntaxError` for source that does not parse — the caller turns that into a
 * `failed` binding rather than letting it reach a frame. See this module's docstring for
 * exactly how much protection the shadowed parameter list is and is not.
 */
export function compileScript(source: string): CompiledScript {
  if (source.length > MAX_SCRIPT_SOURCE_CHARS) {
    throw new RangeError(
      `Script is ${source.length} characters; the limit is ${MAX_SCRIPT_SOURCE_CHARS}.`,
    );
  }
  const factory = new Function(
    ...SHADOWED_GLOBALS,
    'api',
    `"use strict";\n${source}\n`,
  ) as unknown as (...args: readonly unknown[]) => void;
  const blanks = SHADOWED_GLOBALS.map(() => undefined);
  return (api: ScriptApi): void => {
    factory(...blanks, api);
  };
}

// ---------------------------------------------------------------------------
// Bindings
// ---------------------------------------------------------------------------

/**
 * `running` — attached and ticking.
 * `failed` — never ran: the source did not compile, or setup threw on the first call.
 * `disabled` — ran, then broke its error or time budget and was taken out of the loop.
 */
export const SCRIPT_STATUSES = Object.freeze(['running', 'failed', 'disabled'] as const);

export type ScriptStatus = (typeof SCRIPT_STATUSES)[number];

export interface ScriptBinding {
  readonly featureId: SourceFeatureId;
  readonly source: string;
  /** The English the script was generated from, or `null` if it was written by hand. */
  readonly prompt: string | null;
  readonly status: ScriptStatus;
  /** Why it is `failed` or `disabled`. `null` while it is running cleanly. */
  readonly error: string | null;
  /** Milliseconds the last `update` spent in this script. */
  readonly lastFrameMs: number;
  /** Worst frame since attach — the number worth reading before shipping a script. */
  readonly peakFrameMs: number;
}

/** The inert, shareable half of a script: the prompt, never the code. */
export const SCRIPT_PROMPT_PROPERTY_KEY = 'scriptPrompt';

interface ScriptRecord {
  readonly featureId: SourceFeatureId;
  source: string;
  prompt: string | null;
  status: ScriptStatus;
  error: string | null;
  lastFrameMs: number;
  peakFrameMs: number;
  elapsedSeconds: number;
  consecutiveErrors: number;
  consecutiveOverruns: number;
  readonly tickHandlers: ((dt: number) => void)[];
  readonly interactHandlers: (() => void)[];
  readonly enterHandlers: (() => void)[];
}

/** Empties every handler list. Used wherever a script stops running, for any reason. */
function clearHandlers(record: ScriptRecord): void {
  record.tickHandlers.length = 0;
  record.interactHandlers.length = 0;
  record.enterHandlers.length = 0;
}

function snapshot(record: ScriptRecord): ScriptBinding {
  return Object.freeze({
    featureId: record.featureId,
    source: record.source,
    prompt: record.prompt,
    status: record.status,
    error: record.error,
    lastFrameMs: record.lastFrameMs,
    peakFrameMs: record.peakFrameMs,
  });
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

/**
 * The `localStorage` shape, narrowed to the three methods used.
 *
 * Injected rather than reached for so the tests stay headless, and so there is exactly one
 * place to look when asking "where can a script body end up?" — the answer must always be
 * "this machine's browser storage, and nowhere else".
 */
export interface ScriptStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Versioned so a future shape change can be detected rather than silently mis-parsed. */
export const SCRIPT_STORAGE_KEY = 'grandfun.editor.scripts.v1';

const SCRIPT_STORAGE_VERSION = 1;

export interface PersistedScript {
  readonly featureId: SourceFeatureId;
  readonly source: string;
  readonly prompt: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Hand-written and dependency-free, next to the type it guards. */
export function isPersistedScript(value: unknown): value is PersistedScript {
  if (!isRecord(value)) {
    return false;
  }
  const featureId = value['featureId'];
  const prompt = value['prompt'];
  return (
    typeof featureId === 'string' &&
    featureId.length > 0 &&
    typeof value['source'] === 'string' &&
    (prompt === null || typeof prompt === 'string')
  );
}

/**
 * Reads the stored scripts back.
 *
 * Anything unreadable — absent, not JSON, wrong version, wrong shape — returns `[]`. A
 * corrupt store loses local scratch work, which is annoying; throwing on load would take
 * the editor down on startup, which is worse.
 */
export function loadPersistedScripts(storage: ScriptStorage): readonly PersistedScript[] {
  const raw = storage.getItem(SCRIPT_STORAGE_KEY);
  if (raw === null) {
    return Object.freeze([]);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return Object.freeze([]);
  }
  if (!isRecord(parsed) || parsed['version'] !== SCRIPT_STORAGE_VERSION) {
    return Object.freeze([]);
  }
  const entries = parsed['entries'];
  if (!Array.isArray(entries)) {
    return Object.freeze([]);
  }
  const kept: PersistedScript[] = [];
  for (const entry of entries) {
    if (isPersistedScript(entry)) {
      kept.push(
        Object.freeze({
          featureId: entry.featureId,
          source: entry.source,
          prompt: entry.prompt,
        }),
      );
    }
  }
  return Object.freeze(kept);
}

export function savePersistedScripts(
  storage: ScriptStorage,
  entries: readonly PersistedScript[],
): void {
  if (entries.length === 0) {
    storage.removeItem(SCRIPT_STORAGE_KEY);
    return;
  }
  storage.setItem(SCRIPT_STORAGE_KEY, JSON.stringify({ version: SCRIPT_STORAGE_VERSION, entries }));
}

// ---------------------------------------------------------------------------
// The registry
// ---------------------------------------------------------------------------

/** What one `update` cost, for the F3 overlay and for the panel's status line. */
export interface ScriptTickReport {
  readonly scriptsRun: number;
  readonly totalMs: number;
  /** Scripts this tick took out of the loop. Usually empty. */
  readonly disabled: readonly SourceFeatureId[];
}

export type ScriptChangeListener = (
  featureId: SourceFeatureId,
  binding: ScriptBinding | null,
) => void;

export interface ScriptRegistry {
  /**
   * Compiles, runs setup, and starts ticking. Replaces any script already on the feature.
   * Never throws: a script that will not compile comes back with `status: 'failed'`.
   */
  attach(featureId: SourceFeatureId, source: string, prompt?: string): ScriptBinding;
  detach(featureId: SourceFeatureId): void;
  get(featureId: SourceFeatureId): ScriptBinding | null;
  /** Sorted by feature id, so two snapshots compare equal. */
  list(): readonly ScriptBinding[];
  /** Drive from the frame loop, once per frame, with the real frame delta in seconds. */
  update(deltaSeconds: number): ScriptTickReport;
  /** Drive from picking, or from the use key. */
  interact(featureId: SourceFeatureId): void;
  /**
   * Drive from a proximity trigger, on the frame the player crosses into range.
   *
   * The registry deliberately does not track range itself: it has no player position and no
   * business having one. Edge detection belongs to whatever owns the trigger volumes.
   */
  enter(featureId: SourceFeatureId): void;
  onChange(listener: ScriptChangeListener): () => void;
  /** Drops every script and its handlers. Storage is left alone — reload restores them. */
  dispose(): void;
}

export interface ScriptRegistryOptions {
  readonly host: ScriptHost;
  /** Omit and scripts live only as long as the tab. */
  readonly storage?: ScriptStorage;
  /** Injected for tests; defaults to `performance.now`. */
  readonly now?: () => number;
  /** Where "your script disabled itself" goes. Defaults to `console.warn`. */
  readonly onDiagnostic?: (message: string) => void;
}

function defaultNow(): number {
  return typeof performance === 'undefined' ? Date.now() : performance.now();
}

function yawQuaternion(radians: number): Quaternion {
  const half = radians * 0.5;
  return Object.freeze({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
}

function yawOf(rotation: Quaternion): number {
  return Math.atan2(
    2 * (rotation.w * rotation.y + rotation.x * rotation.z),
    1 - 2 * (rotation.y * rotation.y + rotation.z * rotation.z),
  );
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function describe(error: unknown): string {
  if (error instanceof Error) {
    return error.message.length > 0 ? `${error.name}: ${error.message}` : error.name;
  }
  return String(error);
}

export function createScriptRegistry(options: ScriptRegistryOptions): ScriptRegistry {
  const { host } = options;
  const storage = options.storage;
  const now = options.now ?? defaultNow;
  const onDiagnostic =
    options.onDiagnostic ??
    ((message: string): void => {
      console.warn(`[script] ${message}`);
    });

  const records = new Map<SourceFeatureId, ScriptRecord>();
  const listeners = new Set<ScriptChangeListener>();

  const emit = (featureId: SourceFeatureId, binding: ScriptBinding | null): void => {
    for (const listener of listeners) {
      listener(featureId, binding);
    }
  };

  const persist = (): void => {
    if (storage === undefined) {
      return;
    }
    const entries = [...records.values()]
      .sort((a, b) => (a.featureId < b.featureId ? -1 : a.featureId > b.featureId ? 1 : 0))
      .map((record) => ({
        featureId: record.featureId,
        source: record.source,
        prompt: record.prompt,
      }));
    savePersistedScripts(storage, entries);
  };

  const apiFor = (record: ScriptRecord): ScriptApi => {
    const featureId = record.featureId;
    const withTransform = (next: (current: LocalTransform) => LocalTransform): void => {
      host.setTransform(featureId, next(host.getTransform(featureId)));
    };
    return Object.freeze({
      featureId,
      getPosition(): Vec3 {
        const { position } = host.getTransform(featureId);
        // A copy: a script that keeps the object and mutates it later must not reach
        // into whatever the host handed back.
        return { x: position.x, y: position.y, z: position.z };
      },
      setPosition(position: Vec3): void {
        withTransform((current) => ({
          position: {
            x: finiteOr(position.x, current.position.x),
            y: finiteOr(position.y, current.position.y),
            z: finiteOr(position.z, current.position.z),
          },
          rotation: current.rotation,
          scale: current.scale,
        }));
      },
      getYaw(): number {
        return yawOf(host.getTransform(featureId).rotation);
      },
      setYaw(radians: number): void {
        if (!Number.isFinite(radians)) {
          return;
        }
        withTransform((current) => ({
          position: current.position,
          rotation: yawQuaternion(radians),
          scale: current.scale,
        }));
      },
      getScale(): number {
        return host.getTransform(featureId).scale.x;
      },
      setScale(scale: number): void {
        if (!Number.isFinite(scale) || scale <= 0) {
          return;
        }
        withTransform((current) => ({
          position: current.position,
          rotation: current.rotation,
          scale: { x: scale, y: scale, z: scale },
        }));
      },
      isVisible(): boolean {
        return host.isVisible(featureId);
      },
      setVisible(visible: boolean): void {
        host.setVisible(featureId, visible === true);
      },
      elapsed(): number {
        return record.elapsedSeconds;
      },
      say(line: string): void {
        host.say(featureId, String(line));
      },
      onTick(handler: (dt: number) => void): void {
        if (typeof handler === 'function') {
          record.tickHandlers.push(handler);
        }
      },
      onInteract(handler: () => void): void {
        if (typeof handler === 'function') {
          record.interactHandlers.push(handler);
        }
      },
      onEnter(handler: () => void): void {
        if (typeof handler === 'function') {
          record.enterHandlers.push(handler);
        }
      },
    });
  };

  /** Takes a script out of the loop and says why, once. */
  const disable = (record: ScriptRecord, reason: string): void => {
    record.status = 'disabled';
    record.error = reason;
    clearHandlers(record);
    onDiagnostic(`${record.featureId}: ${reason}`);
    emit(record.featureId, snapshot(record));
  };

  /**
   * Runs one of the event handler lists under the same guard the frame loop uses.
   *
   * `interact` and `enter` differ only in which list they fire and in the word that ends up
   * in the diagnostic, so they share this: two copies of the disable logic would drift, and
   * the drift would show up as a script that survives one kind of throw but not the other.
   */
  const fireEvent = (
    featureId: SourceFeatureId,
    handlersOf: (record: ScriptRecord) => readonly (() => void)[],
    noun: string,
  ): void => {
    const record = records.get(featureId);
    if (record === undefined || record.status !== 'running') {
      return;
    }
    try {
      // A copy, for the same reason the frame loop takes one: a handler that registers
      // another must not extend the pass it is already inside.
      for (const handler of [...handlersOf(record)]) {
        handler();
      }
      record.consecutiveErrors = 0;
    } catch (error) {
      record.consecutiveErrors += 1;
      record.error = describe(error);
      if (record.consecutiveErrors >= MAX_CONSECUTIVE_SCRIPT_ERRORS) {
        disable(
          record,
          `threw on ${MAX_CONSECUTIVE_SCRIPT_ERRORS} consecutive ${noun} — ${record.error}`,
        );
        return;
      }
      emit(featureId, snapshot(record));
    }
  };

  return {
    attach(featureId, source, prompt): ScriptBinding {
      records.delete(featureId);
      const record: ScriptRecord = {
        featureId,
        source,
        prompt: prompt ?? null,
        status: 'running',
        error: null,
        lastFrameMs: 0,
        peakFrameMs: 0,
        elapsedSeconds: 0,
        consecutiveErrors: 0,
        consecutiveOverruns: 0,
        tickHandlers: [],
        interactHandlers: [],
        enterHandlers: [],
      };
      records.set(featureId, record);

      try {
        const compiled = compileScript(source);
        const started = now();
        compiled(apiFor(record));
        record.lastFrameMs = now() - started;
        record.peakFrameMs = record.lastFrameMs;
      } catch (error) {
        // `failed`, not `disabled`: it never ran a frame, so there is nothing to take out
        // of the loop and the message the user needs is the compile error, verbatim.
        record.status = 'failed';
        record.error = describe(error);
        clearHandlers(record);
      }

      persist();
      const binding = snapshot(record);
      emit(featureId, binding);
      return binding;
    },

    detach(featureId): void {
      const record = records.get(featureId);
      if (record === undefined) {
        return;
      }
      clearHandlers(record);
      records.delete(featureId);
      persist();
      emit(featureId, null);
    },

    get(featureId): ScriptBinding | null {
      const record = records.get(featureId);
      return record === undefined ? null : snapshot(record);
    },

    list(): readonly ScriptBinding[] {
      const sorted = [...records.values()].sort((a, b) =>
        a.featureId < b.featureId ? -1 : a.featureId > b.featureId ? 1 : 0,
      );
      return Object.freeze(sorted.map(snapshot));
    },

    update(deltaSeconds): ScriptTickReport {
      const dt = Math.min(Math.max(finiteOr(deltaSeconds, 0), 0), MAX_SCRIPT_DELTA_SECONDS);
      const disabledThisTick: SourceFeatureId[] = [];
      let scriptsRun = 0;
      let totalMs = 0;

      for (const record of [...records.values()]) {
        if (record.status !== 'running' || record.tickHandlers.length === 0) {
          continue;
        }
        record.elapsedSeconds += dt;
        const started = now();
        let threw: unknown;
        try {
          // A copy of the handler list: a handler that registers another one mid-frame
          // must not extend the frame it is already inside.
          for (const handler of [...record.tickHandlers]) {
            handler(dt);
          }
        } catch (error) {
          threw = error;
        }
        const spent = now() - started;
        record.lastFrameMs = spent;
        record.peakFrameMs = Math.max(record.peakFrameMs, spent);
        totalMs += spent;
        scriptsRun += 1;

        if (threw !== undefined) {
          record.consecutiveErrors += 1;
          record.error = describe(threw);
          if (record.consecutiveErrors >= MAX_CONSECUTIVE_SCRIPT_ERRORS) {
            disable(
              record,
              `threw on ${MAX_CONSECUTIVE_SCRIPT_ERRORS} consecutive frames — ${record.error}`,
            );
            disabledThisTick.push(record.featureId);
            continue;
          }
          emit(record.featureId, snapshot(record));
          continue;
        }
        record.consecutiveErrors = 0;
        record.error = null;

        if (spent > SCRIPT_FRAME_BUDGET_MS) {
          record.consecutiveOverruns += 1;
          if (record.consecutiveOverruns >= MAX_CONSECUTIVE_BUDGET_OVERRUNS) {
            disable(
              record,
              `spent ${spent.toFixed(2)} ms of its ${SCRIPT_FRAME_BUDGET_MS} ms frame budget on ` +
                `${MAX_CONSECUTIVE_BUDGET_OVERRUNS} consecutive frames`,
            );
            disabledThisTick.push(record.featureId);
          }
        } else {
          record.consecutiveOverruns = 0;
        }
      }

      return Object.freeze({
        scriptsRun,
        totalMs,
        disabled: Object.freeze(disabledThisTick),
      });
    },

    interact(featureId): void {
      fireEvent(featureId, (record) => record.interactHandlers, 'interactions');
    },

    enter(featureId): void {
      fireEvent(featureId, (record) => record.enterHandlers, 'entries');
    },

    onChange(listener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    dispose(): void {
      for (const record of records.values()) {
        clearHandlers(record);
      }
      records.clear();
      listeners.clear();
    },
  };
}

/**
 * Restores the scripts a previous session attached.
 *
 * Separate from the registry's constructor because loading is a decision, not a default:
 * the runtime should be able to stand up a registry with no scripts in it (a fresh session,
 * a test) without a stored blob deciding otherwise.
 */
export function restoreScripts(registry: ScriptRegistry, storage: ScriptStorage): number {
  const entries = loadPersistedScripts(storage);
  for (const entry of entries) {
    registry.attach(entry.featureId, entry.source, entry.prompt ?? undefined);
  }
  return entries.length;
}
