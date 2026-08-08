/**
 * The timed benchmark controller.
 *
 * A benchmark is only worth running if two runs of it are comparable, so this file is
 * mostly about excluding things that are not the thing being measured:
 *
 * - **Warm-up is discarded.** The first second of a WebGL scene is shader compilation,
 *   buffer upload and JIT warm-up. Those frames are real, they are also unrepeatable, and
 *   averaging them in produces a number that improves every time you make the scene
 *   bigger enough to hide them. Measurement starts after {@link BenchmarkOptions.warmupS}.
 *
 * - **The route drives, not a human.** Input comes from `./route.js`, which is a pure
 *   function of elapsed simulated time. Same seed, same route, same frames.
 *
 * - **The sample buffer is preallocated.** Collecting 1,800 samples must not itself be
 *   the source of the heap growth the benchmark is checking for, so the frame loop writes
 *   into typed arrays and only materialises `FrameSample` objects at the end.
 *
 * The finished report is published on `window.__GRANDFUN_BENCH__` as plain JSON. That is
 * how `tools/bench-runner.mjs` reads it out of headless Chrome — polling a global is
 * cruder than a callback and it survives the page having no idea anyone is watching.
 */

import type { WebGLRenderer } from 'three';
import type { FrameSample } from './metrics.js';
import { summariseFrames } from './metrics.js';
import type { BenchmarkEnvironment, BenchmarkReport } from './report.js';
import { buildReport } from './report.js';

/** The global the headless runner polls. Named in `tools/bench-runner.mjs`. */
export const BENCH_GLOBAL_KEY = '__GRANDFUN_BENCH__';

export interface BenchmarkOptions {
  readonly renderer: WebGLRenderer;
  /** Seconds of rendering discarded before measurement begins. Defaults to 3. */
  readonly warmupS?: number;
  /** Seconds of measurement. Defaults to 30, matching one lap of the benchmark route. */
  readonly durationS?: number;
  /** Environment block, resolved once at start. */
  readonly environment: () => BenchmarkEnvironment;
  /** Caveats the host knows about and the report cannot infer. */
  readonly caveats?: readonly string[];
  /** Label written into the report, e.g. `'phase0-proving-ground'`. */
  readonly label?: string;
  /** Invoked once the report is final. */
  readonly onComplete?: (report: BenchmarkReport) => void;
  /** Publishes the finished report on `window`. Defaults to true. */
  readonly publishGlobal?: boolean;
}

export type BenchmarkPhase = 'idle' | 'warmup' | 'measuring' | 'done';

export interface Benchmark {
  readonly phase: BenchmarkPhase;
  /** Progress through the current phase, 0..1. Drives the on-screen banner. */
  readonly progress: number;
  readonly report: BenchmarkReport | null;
  /** Call once per frame, after `renderer.render`. */
  sample(timestampMs: number): void;
  /** Ends measurement early and finalises the report with whatever was collected. */
  finish(): BenchmarkReport;
  reset(): void;
}

interface MemoryInfo {
  readonly usedJSHeapSize: number;
}

function readHeapBytes(): number | null {
  const memory = (performance as Performance & { memory?: MemoryInfo }).memory;
  return memory === undefined ? null : memory.usedJSHeapSize;
}

/**
 * Upper bound on collected frames.
 *
 * 240 Hz for 60 s. Sized so a display faster than the benchmark expects cannot silently
 * truncate the run, and so the buffers are allocated exactly once.
 */
const MAX_SAMPLES = 14_400;

export function createBenchmark(options: BenchmarkOptions): Benchmark {
  const {
    renderer,
    warmupS = 3,
    durationS = 30,
    environment,
    caveats = [],
    label = 'phase0-proving-ground',
    onComplete,
    publishGlobal = true,
  } = options;

  const elapsedS = new Float64Array(MAX_SAMPLES);
  const frameMs = new Float64Array(MAX_SAMPLES);
  const drawCalls = new Int32Array(MAX_SAMPLES);
  const triangles = new Float64Array(MAX_SAMPLES);
  const programs = new Int32Array(MAX_SAMPLES);
  const heapBytes = new Float64Array(MAX_SAMPLES);
  // Float64Array cannot hold null, so absence is tracked separately rather than encoded
  // as a sentinel that would quietly become a real heap reading of zero.
  let heapAvailable = false;
  let count = 0;

  let phase: BenchmarkPhase = 'idle';
  let startMs = 0;
  let measureStartMs = 0;
  let previousMs = 0;
  let report: BenchmarkReport | null = null;

  function collect(): readonly FrameSample[] {
    const samples: FrameSample[] = [];
    for (let index = 0; index < count; index += 1) {
      samples.push({
        elapsedS: elapsedS[index] ?? 0,
        frameMs: frameMs[index] ?? 0,
        drawCalls: drawCalls[index] ?? 0,
        triangles: triangles[index] ?? 0,
        programs: programs[index] ?? 0,
        heapBytes: heapAvailable ? (heapBytes[index] ?? 0) : null,
      });
    }
    return samples;
  }

  function finish(): BenchmarkReport {
    if (report !== null) {
      return report;
    }
    const allCaveats = [...caveats];
    if (count === 0) {
      allCaveats.push('No frames were measured; the run ended before warm-up completed.');
    }
    report = buildReport(label, summariseFrames(collect()), environment(), allCaveats);
    phase = 'done';

    if (publishGlobal) {
      // Assigned through an index signature rather than a declared global so the engine
      // does not export a `Window` augmentation that leaks into every consumer's types.
      (globalThis as unknown as Record<string, unknown>)[BENCH_GLOBAL_KEY] = report;
    }
    onComplete?.(report);
    return report;
  }

  function sample(timestampMs: number): void {
    if (phase === 'done') {
      return;
    }

    if (phase === 'idle') {
      phase = 'warmup';
      startMs = timestampMs;
      previousMs = timestampMs;
      return;
    }

    const deltaMs = timestampMs - previousMs;
    previousMs = timestampMs;

    if (phase === 'warmup') {
      if (timestampMs - startMs < warmupS * 1000) {
        return;
      }
      phase = 'measuring';
      measureStartMs = timestampMs;
      // This frame spans the warm-up boundary, so its duration is partly warm-up. Drop it.
      return;
    }

    const sinceMeasureS = (timestampMs - measureStartMs) / 1000;

    // A delta of zero or a multi-second delta means the tab was throttled or the debugger
    // paused; neither is a frame the GPU actually rendered.
    if (count < MAX_SAMPLES && deltaMs > 0 && deltaMs < 1000) {
      const info = renderer.info;
      const heap = readHeapBytes();
      elapsedS[count] = sinceMeasureS;
      frameMs[count] = deltaMs;
      drawCalls[count] = info.render.calls;
      triangles[count] = info.render.triangles;
      programs[count] = info.programs?.length ?? 0;
      if (heap !== null) {
        heapAvailable = true;
        heapBytes[count] = heap;
      }
      count += 1;
    }

    if (sinceMeasureS >= durationS || count >= MAX_SAMPLES) {
      finish();
    }
  }

  return {
    get phase(): BenchmarkPhase {
      return phase;
    },
    get progress(): number {
      if (phase === 'warmup') {
        const warmupMs = warmupS * 1000;
        return warmupMs <= 0 ? 1 : Math.min(1, (previousMs - startMs) / warmupMs);
      }
      if (phase === 'measuring') {
        const totalMs = durationS * 1000;
        return totalMs <= 0 ? 1 : Math.min(1, (previousMs - measureStartMs) / totalMs);
      }
      return phase === 'done' ? 1 : 0;
    },
    get report(): BenchmarkReport | null {
      return report;
    },
    sample,
    finish,
    reset(): void {
      count = 0;
      heapAvailable = false;
      phase = 'idle';
      report = null;
      startMs = 0;
      measureStartMs = 0;
      previousMs = 0;
      if (publishGlobal) {
        delete (globalThis as unknown as Record<string, unknown>)[BENCH_GLOBAL_KEY];
      }
    },
  };
}
