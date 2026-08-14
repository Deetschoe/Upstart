import { describe, expect, it, vi } from 'vitest';
import { IDENTITY_QUATERNION, sourceFeatureId, type SourceFeatureId } from '@grandfun/shared';
import {
  MAX_CONSECUTIVE_BUDGET_OVERRUNS,
  MAX_CONSECUTIVE_SCRIPT_ERRORS,
  MAX_SCRIPT_DELTA_SECONDS,
  MAX_SCRIPT_SOURCE_CHARS,
  SCRIPT_FRAME_BUDGET_MS,
  SCRIPT_STORAGE_KEY,
  compileScript,
  createRecordingScriptHost,
  createScriptRegistry,
  isPersistedScript,
  loadPersistedScripts,
  restoreScripts,
  savePersistedScripts,
  type ScriptHost,
  type ScriptStorage,
} from './script-binding.js';

const SIGN: SourceFeatureId = sourceFeatureId('osm', 'way/1');
const LAMP: SourceFeatureId = sourceFeatureId('osm', 'way/2');

function memoryStorage(): ScriptStorage & { readonly map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

/** A registry with a clock the test drives and a diagnostic sink it can read. */
function harness(): {
  readonly host: ReturnType<typeof createRecordingScriptHost>;
  readonly registry: ReturnType<typeof createScriptRegistry>;
  readonly diagnostics: string[];
  advance(ms: number): void;
  /** Every `say` costs this many milliseconds of fake time. */
  costPerSay: number;
} {
  const host = createRecordingScriptHost();
  const diagnostics: string[] = [];
  let clock = 0;
  const state = { costPerSay: 0 };
  const timedHost: ScriptHost = {
    getTransform: (id) => host.getTransform(id),
    setTransform: (id, transform) => {
      host.setTransform(id, transform);
    },
    isVisible: (id) => host.isVisible(id),
    setVisible: (id, visible) => {
      host.setVisible(id, visible);
    },
    say: (id, line) => {
      clock += state.costPerSay;
      host.say(id, line);
    },
  };
  const registry = createScriptRegistry({
    host: timedHost,
    now: () => clock,
    onDiagnostic: (message) => diagnostics.push(message),
  });
  return {
    host,
    registry,
    diagnostics,
    advance: (ms) => {
      clock += ms;
    },
    get costPerSay(): number {
      return state.costPerSay;
    },
    set costPerSay(value: number) {
      state.costPerSay = value;
    },
  };
}

describe('compileScript', () => {
  it('hands the script exactly one useful binding', () => {
    const seen: string[] = [];
    const compiled = compileScript('api.say(String(api.getScale()));');
    compiled({
      featureId: SIGN,
      getPosition: () => ({ x: 0, y: 0, z: 0 }),
      setPosition: () => undefined,
      getYaw: () => 0,
      setYaw: () => undefined,
      getScale: () => 3,
      setScale: () => undefined,
      isVisible: () => true,
      setVisible: () => undefined,
      elapsed: () => 0,
      say: (line) => seen.push(line),
      onTick: () => undefined,
      onInteract: () => undefined,
      onEnter: () => undefined,
    });
    expect(seen).toEqual(['3']);
  });

  it('shadows the globals a generated script reaches for by reflex', () => {
    const seen: string[] = [];
    const compiled = compileScript(
      'api.say([typeof fetch, typeof document, typeof localStorage].join(","));',
    );
    compiled({
      featureId: SIGN,
      getPosition: () => ({ x: 0, y: 0, z: 0 }),
      setPosition: () => undefined,
      getYaw: () => 0,
      setYaw: () => undefined,
      getScale: () => 1,
      setScale: () => undefined,
      isVisible: () => true,
      setVisible: () => undefined,
      elapsed: () => 0,
      say: (line) => seen.push(line),
      onTick: () => undefined,
      onInteract: () => undefined,
      onEnter: () => undefined,
    });
    expect(seen).toEqual(['undefined,undefined,undefined']);
  });

  it('throws on source that does not parse', () => {
    expect(() => compileScript('api.onTick(() => {')).toThrow(SyntaxError);
  });

  it('refuses source past the length bound', () => {
    expect(() => compileScript('a'.repeat(MAX_SCRIPT_SOURCE_CHARS + 1))).toThrow(RangeError);
  });
});

describe('attach', () => {
  it('runs setup once and reports a running binding', () => {
    const { registry, host } = harness();
    const binding = registry.attach(SIGN, "api.say('ready');", 'greet me');
    expect(binding.status).toBe('running');
    expect(binding.error).toBeNull();
    expect(binding.prompt).toBe('greet me');
    expect(host.lines).toEqual([{ featureId: SIGN, line: 'ready' }]);
  });

  it('reports a compile failure instead of throwing', () => {
    const { registry } = harness();
    const binding = registry.attach(SIGN, 'this is not javascript {');
    expect(binding.status).toBe('failed');
    expect(binding.error).toContain('SyntaxError');
  });

  it('reports a setup that throws as failed, and never ticks it', () => {
    const { registry } = harness();
    const binding = registry.attach(SIGN, "throw new Error('nope');");
    expect(binding.status).toBe('failed');
    expect(binding.error).toBe('Error: nope');
    expect(registry.update(0.016).scriptsRun).toBe(0);
  });

  it('replaces a script already on the feature', () => {
    const { registry, host } = harness();
    registry.attach(SIGN, "api.onTick(() => api.say('old'));");
    registry.attach(SIGN, "api.onTick(() => api.say('new'));");
    registry.update(0.016);
    expect(host.lines.map((entry) => entry.line)).toEqual(['new']);
    expect(registry.list()).toHaveLength(1);
  });
});

describe('the script API', () => {
  it('moves, turns, scales and hides the object it is attached to', () => {
    const { registry, host } = harness();
    registry.attach(
      SIGN,
      [
        'api.setPosition({ x: 1, y: 2, z: 3 });',
        'api.setYaw(Math.PI / 2);',
        'api.setScale(2);',
        'api.setVisible(false);',
      ].join('\n'),
    );
    const transform = host.getTransform(SIGN);
    expect(transform.position).toEqual({ x: 1, y: 2, z: 3 });
    expect(transform.scale).toEqual({ x: 2, y: 2, z: 2 });
    expect(host.isVisible(SIGN)).toBe(false);
    // A quarter turn about +y is (0, sin(45°), 0, cos(45°)).
    expect(transform.rotation.y).toBeCloseTo(Math.SQRT1_2, 6);
    expect(transform.rotation.w).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('ignores non-finite and non-positive values rather than corrupting the transform', () => {
    const { registry, host } = harness();
    host.place(SIGN, {
      position: { x: 5, y: 5, z: 5 },
      rotation: IDENTITY_QUATERNION,
      scale: { x: 1, y: 1, z: 1 },
    });
    registry.attach(
      SIGN,
      [
        'api.setPosition({ x: NaN, y: 7, z: 5 });',
        'api.setScale(0);',
        'api.setYaw(Infinity);',
      ].join('\n'),
    );
    const transform = host.getTransform(SIGN);
    expect(transform.position).toEqual({ x: 5, y: 7, z: 5 });
    expect(transform.scale.x).toBe(1);
    expect(transform.rotation).toEqual(IDENTITY_QUATERNION);
  });

  it('hands out a copy of the position', () => {
    const { registry, host } = harness();
    registry.attach(SIGN, 'const p = api.getPosition(); p.x = 999; api.say(String(p.x));');
    expect(host.getTransform(SIGN).position.x).toBe(0);
  });

  it('advances elapsed with the frame delta, clamped', () => {
    const { registry, host } = harness();
    registry.attach(SIGN, 'api.onTick(() => api.say(api.elapsed().toFixed(3)));');
    registry.update(0.5);
    registry.update(0.25);
    expect(host.lines.map((entry) => entry.line)).toEqual([
      MAX_SCRIPT_DELTA_SECONDS.toFixed(3),
      (MAX_SCRIPT_DELTA_SECONDS * 2).toFixed(3),
    ]);
  });

  it('runs interact handlers only on interact', () => {
    const { registry, host } = harness();
    registry.attach(SIGN, "api.onInteract(() => api.say('hello'));");
    registry.update(0.016);
    expect(host.lines).toHaveLength(0);
    registry.interact(SIGN);
    expect(host.lines).toEqual([{ featureId: SIGN, line: 'hello' }]);
  });

  it('keeps enter and interact separate', () => {
    const { registry, host } = harness();
    registry.attach(
      SIGN,
      "api.onEnter(() => api.say('hi')); api.onInteract(() => api.say('yes?'));",
    );
    registry.enter(SIGN);
    expect(host.lines).toEqual([{ featureId: SIGN, line: 'hi' }]);
    registry.interact(SIGN);
    expect(host.lines).toEqual([
      { featureId: SIGN, line: 'hi' },
      { featureId: SIGN, line: 'yes?' },
    ]);
  });

  it('ignores enter on a feature with no script', () => {
    const { registry, host } = harness();
    expect(() => registry.enter(SIGN)).not.toThrow();
    expect(host.lines).toHaveLength(0);
  });
});

describe('failure containment', () => {
  it('does not let a throwing script escape the frame loop', () => {
    const { registry } = harness();
    registry.attach(SIGN, "api.onTick(() => { throw new Error('boom'); });");
    expect(() => registry.update(0.016)).not.toThrow();
    expect(registry.get(SIGN)?.status).toBe('running');
    expect(registry.get(SIGN)?.error).toBe('Error: boom');
  });

  it('disables a script that throws on three consecutive frames', () => {
    const { registry, diagnostics } = harness();
    registry.attach(SIGN, "api.onTick(() => { throw new Error('boom'); });");
    for (let frame = 0; frame < MAX_CONSECUTIVE_SCRIPT_ERRORS - 1; frame += 1) {
      registry.update(0.016);
      expect(registry.get(SIGN)?.status).toBe('running');
    }
    const report = registry.update(0.016);
    expect(registry.get(SIGN)?.status).toBe('disabled');
    expect(report.disabled).toEqual([SIGN]);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toContain('boom');
    // And it stops costing anything at all.
    expect(registry.update(0.016).scriptsRun).toBe(0);
  });

  it('forgives an isolated throw', () => {
    const { registry } = harness();
    registry.attach(
      SIGN,
      'let n = 0; api.onTick(() => { n += 1; if (n === 1) { throw new Error("first"); } });',
    );
    registry.update(0.016);
    registry.update(0.016);
    registry.update(0.016);
    registry.update(0.016);
    expect(registry.get(SIGN)?.status).toBe('running');
    expect(registry.get(SIGN)?.error).toBeNull();
  });

  it('disables a script that blows its frame budget three frames running', () => {
    const h = harness();
    h.costPerSay = SCRIPT_FRAME_BUDGET_MS + 1;
    h.registry.attach(SIGN, "api.onTick(() => api.say('slow'));");
    for (let frame = 0; frame < MAX_CONSECUTIVE_BUDGET_OVERRUNS; frame += 1) {
      h.registry.update(0.016);
    }
    const binding = h.registry.get(SIGN);
    expect(binding?.status).toBe('disabled');
    expect(binding?.error).toContain('frame budget');
    expect(binding?.peakFrameMs).toBeGreaterThan(SCRIPT_FRAME_BUDGET_MS);
  });

  it('leaves a script that stays inside its budget alone', () => {
    const h = harness();
    h.costPerSay = SCRIPT_FRAME_BUDGET_MS - 0.5;
    h.registry.attach(SIGN, "api.onTick(() => api.say('quick'));");
    for (let frame = 0; frame < 10; frame += 1) {
      h.registry.update(0.016);
    }
    expect(h.registry.get(SIGN)?.status).toBe('running');
  });

  it('contains a throwing interact handler', () => {
    const { registry } = harness();
    registry.attach(SIGN, "api.onInteract(() => { throw new Error('click boom'); });");
    for (let click = 0; click < MAX_CONSECUTIVE_SCRIPT_ERRORS; click += 1) {
      expect(() => registry.interact(SIGN)).not.toThrow();
    }
    expect(registry.get(SIGN)?.status).toBe('disabled');
  });

  it('contains a throwing enter handler and says which event it was', () => {
    const { registry, diagnostics } = harness();
    registry.attach(SIGN, "api.onEnter(() => { throw new Error('range boom'); });");
    for (let pass = 0; pass < MAX_CONSECUTIVE_SCRIPT_ERRORS; pass += 1) {
      expect(() => registry.enter(SIGN)).not.toThrow();
    }
    expect(registry.get(SIGN)?.status).toBe('disabled');
    expect(diagnostics.join('\n')).toContain('consecutive entries');
  });
});

describe('registry bookkeeping', () => {
  it('lists bindings sorted by feature id', () => {
    const { registry } = harness();
    registry.attach(LAMP, '');
    registry.attach(SIGN, '');
    expect(registry.list().map((binding) => binding.featureId)).toEqual([SIGN, LAMP].sort());
  });

  it('notifies listeners on attach and detach, and stops on unsubscribe', () => {
    const { registry } = harness();
    const listener = vi.fn();
    const unsubscribe = registry.onChange(listener);
    registry.attach(SIGN, '');
    expect(listener).toHaveBeenLastCalledWith(SIGN, expect.objectContaining({ featureId: SIGN }));
    registry.detach(SIGN);
    expect(listener).toHaveBeenLastCalledWith(SIGN, null);
    unsubscribe();
    registry.attach(SIGN, '');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('stops ticking a detached script', () => {
    const { registry, host } = harness();
    registry.attach(SIGN, "api.onTick(() => api.say('tick'));");
    registry.detach(SIGN);
    registry.update(0.016);
    expect(host.lines).toHaveLength(0);
    expect(registry.get(SIGN)).toBeNull();
  });

  it('drops everything on dispose', () => {
    const { registry, host } = harness();
    registry.attach(SIGN, "api.onTick(() => api.say('tick'));");
    registry.dispose();
    registry.update(0.016);
    expect(registry.list()).toEqual([]);
    expect(host.lines).toHaveLength(0);
  });
});

describe('persistence', () => {
  it('round-trips through the storage port', () => {
    const storage = memoryStorage();
    const host = createRecordingScriptHost();
    const registry = createScriptRegistry({ host, storage });
    registry.attach(SIGN, "api.onTick(() => api.say('a'));", 'say a');
    registry.attach(LAMP, '', undefined);

    const restoredInto = createScriptRegistry({ host: createRecordingScriptHost() });
    expect(restoreScripts(restoredInto, storage)).toBe(2);
    expect(restoredInto.get(SIGN)?.prompt).toBe('say a');
    expect(restoredInto.get(SIGN)?.source).toContain('api.onTick');
    expect(restoredInto.get(LAMP)?.prompt).toBeNull();
  });

  it('clears the key rather than storing an empty list', () => {
    const storage = memoryStorage();
    const registry = createScriptRegistry({ host: createRecordingScriptHost(), storage });
    registry.attach(SIGN, '');
    expect(storage.map.has(SCRIPT_STORAGE_KEY)).toBe(true);
    registry.detach(SIGN);
    expect(storage.map.has(SCRIPT_STORAGE_KEY)).toBe(false);
  });

  it('treats an unreadable store as empty instead of throwing', () => {
    const storage = memoryStorage();
    storage.map.set(SCRIPT_STORAGE_KEY, 'not json at all');
    expect(loadPersistedScripts(storage)).toEqual([]);

    storage.map.set(SCRIPT_STORAGE_KEY, JSON.stringify({ version: 99, entries: [] }));
    expect(loadPersistedScripts(storage)).toEqual([]);

    storage.map.set(
      SCRIPT_STORAGE_KEY,
      JSON.stringify({ version: 1, entries: [{ featureId: SIGN }, 7] }),
    );
    expect(loadPersistedScripts(storage)).toEqual([]);
  });

  it('keeps the readable entries out of a partly corrupt store', () => {
    const storage = memoryStorage();
    storage.map.set(
      SCRIPT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        entries: [{ featureId: SIGN, source: 'ok', prompt: null }, { source: 'orphan' }],
      }),
    );
    expect(loadPersistedScripts(storage)).toEqual([
      { featureId: SIGN, source: 'ok', prompt: null },
    ]);
  });

  it('round-trips a written list', () => {
    const storage = memoryStorage();
    const entries = [
      { featureId: SIGN, source: 'a', prompt: 'why a' },
      { featureId: LAMP, source: 'b', prompt: null },
    ];
    savePersistedScripts(storage, entries);
    expect(loadPersistedScripts(storage)).toEqual(entries);
    savePersistedScripts(storage, []);
    expect(storage.map.has(SCRIPT_STORAGE_KEY)).toBe(false);
  });

  it('validates a persisted entry by hand', () => {
    expect(isPersistedScript({ featureId: SIGN, source: 'x', prompt: null })).toBe(true);
    expect(isPersistedScript({ featureId: SIGN, source: 'x', prompt: 'why' })).toBe(true);
    expect(isPersistedScript({ featureId: '', source: 'x', prompt: null })).toBe(false);
    expect(isPersistedScript({ featureId: SIGN, prompt: null })).toBe(false);
    expect(isPersistedScript({ featureId: SIGN, source: 'x', prompt: 7 })).toBe(false);
    expect(isPersistedScript(null)).toBe(false);
    expect(isPersistedScript([{ featureId: SIGN, source: 'x', prompt: null }])).toBe(false);
  });
});
