import { describe, expect, it } from 'vitest';
import type { FrameSample, FrameSummary } from './metrics.js';
import { summariseFrames } from './metrics.js';
import type { BenchmarkEnvironment, BudgetVerdict } from './report.js';
import { buildReport, evaluateBudgets, formatReportText } from './report.js';

/**
 * Summaries are built by running synthetic samples through the real `summariseFrames`
 * rather than by hand-writing a `FrameSummary`. A literal would let a test assert against
 * a shape the pipeline never actually produces, which is the one thing a report test must
 * not do.
 */

const MB = 1024 * 1024;

interface RunOptions {
  readonly frames?: number;
  readonly frameMs?: number;
  readonly drawCalls?: number;
  readonly triangles?: number;
  readonly programs?: number;
  /** `null` models a browser without `performance.memory`. */
  readonly heapStartBytes?: number | null;
  /** Final heap; the ramp between start and end is linear across the run. */
  readonly heapEndBytes?: number;
}

/**
 * A run of identical frames. `elapsedS` is derived from `frameMs` so the duration the
 * summary computes is the duration the frame times imply — heap extrapolation depends on
 * it, and a made-up timeline would make the MB/min figure meaningless.
 */
function makeSamples(options: RunOptions = {}): readonly FrameSample[] {
  const frames = options.frames ?? 120;
  const frameMs = options.frameMs ?? 16;
  const drawCalls = options.drawCalls ?? 6;
  const triangles = options.triangles ?? 300_000;
  const programs = options.programs ?? 7;
  const heapStartBytes = options.heapStartBytes === undefined ? 400 * MB : options.heapStartBytes;
  const heapEndBytes = options.heapEndBytes ?? heapStartBytes ?? 0;

  const samples: FrameSample[] = [];
  for (let index = 0; index < frames; index += 1) {
    const progress = frames <= 1 ? 0 : index / (frames - 1);
    samples.push({
      elapsedS: (index * frameMs) / 1000,
      frameMs,
      drawCalls,
      triangles,
      programs,
      heapBytes:
        heapStartBytes === null
          ? null
          : heapStartBytes + (heapEndBytes - heapStartBytes) * progress,
    });
  }
  return samples;
}

function summarise(options: RunOptions = {}): FrameSummary {
  return summariseFrames(makeSamples(options));
}

/** Replaces one frame's duration, leaving the rest of the run untouched. */
function withSpike(
  samples: readonly FrameSample[],
  index: number,
  frameMs: number,
): readonly FrameSample[] {
  return samples.map((sample, position) => (position === index ? { ...sample, frameMs } : sample));
}

const BASE_ENVIRONMENT: BenchmarkEnvironment = {
  rendererName: 'Apple M1',
  userAgent: 'node/vitest',
  cssWidth: 1280,
  cssHeight: 720,
  drawingBufferWidth: 1920,
  drawingBufferHeight: 1080,
  pixelRatio: 1.5,
  hasMultiDraw: true,
  shadowsEnabled: true,
  propCount: 400,
};

function makeEnvironment(overrides: Partial<BenchmarkEnvironment> = {}): BenchmarkEnvironment {
  return { ...BASE_ENVIRONMENT, ...overrides };
}

function verdictFor(verdicts: readonly BudgetVerdict[], metric: string): BudgetVerdict {
  const found = verdicts.find((entry) => entry.metric === metric);
  if (found === undefined) {
    const known = verdicts.map((entry) => entry.metric).join(', ');
    throw new Error(`no verdict named "${metric}" (have: ${known})`);
  }
  return found;
}

function failedMetrics(verdicts: readonly BudgetVerdict[]): readonly string[] {
  return verdicts.filter((entry) => !entry.passed).map((entry) => entry.metric);
}

describe('a clean 60 fps run', () => {
  it('meets every budget', () => {
    const verdicts = evaluateBudgets(summarise(), makeEnvironment());

    expect(failedMetrics(verdicts)).toEqual([]);
    expect(verdicts.every((entry) => entry.passed)).toBe(true);
    // 16.0 ms is inside the 16.67 ms budget, so 62.5 fps clears the 60 fps target.
    expect(verdictFor(verdicts, 'median fps').measured).toBe(62.5);
    expect(verdictFor(verdicts, 'median fps').limit).toBe(60);
  });

  it('produces a report that passes', () => {
    const report = buildReport('phase 0', summarise(), makeEnvironment(), []);

    expect(report.passed).toBe(true);
    expect(report.verdicts).toHaveLength(8);
  });
});

describe('a slow run', () => {
  it('fails the frame-time and median-fps budgets and says so in the report', () => {
    const summary = summarise({ frameMs: 33 });
    const environment = makeEnvironment();
    const verdicts = evaluateBudgets(summary, environment);

    expect(verdictFor(verdicts, 'median frame time').passed).toBe(false);
    expect(verdictFor(verdicts, 'median fps').passed).toBe(false);
    expect(verdictFor(verdicts, 'median frame time').measured).toBe(33);
    expect(verdictFor(verdicts, 'median fps').measured).toBeCloseTo(1000 / 33, 10);
    // 33 ms is a slow frame, not a hitch: the worst-frame allowance is ~50 ms.
    expect(verdictFor(verdicts, 'worst frame time').passed).toBe(true);

    const report = buildReport('slow run', summary, environment, []);
    expect(report.passed).toBe(false);
    expect(formatReportText(report)).toContain('VERDICT: FAIL');
  });
});

describe('per-budget failures', () => {
  it('fails the draw-call budget at 200 draws and nothing else', () => {
    const verdicts = evaluateBudgets(summarise({ drawCalls: 200 }), makeEnvironment());

    expect(failedMetrics(verdicts)).toEqual(['draw calls (max)']);
    expect(verdictFor(verdicts, 'draw calls (max)').measured).toBe(200);
    expect(verdictFor(verdicts, 'draw calls (max)').limit).toBe(150);
  });

  it('fails the triangle budget one triangle over the limit, and passes exactly on it', () => {
    const over = evaluateBudgets(summarise({ triangles: 350_001 }), makeEnvironment());
    expect(failedMetrics(over)).toEqual(['triangles (max)']);
    expect(verdictFor(over, 'triangles (max)').measured).toBe(350_001);

    const exact = evaluateBudgets(summarise({ triangles: 350_000 }), makeEnvironment());
    expect(verdictFor(exact, 'triangles (max)').passed).toBe(true);
  });

  it('fails the material budget at 21 programs, and passes at 20', () => {
    const over = evaluateBudgets(summarise({ programs: 21 }), makeEnvironment());
    expect(failedMetrics(over)).toEqual(['shader programs (max)']);
    expect(verdictFor(over, 'shader programs (max)').limit).toBe(20);

    const exact = evaluateBudgets(summarise({ programs: 20 }), makeEnvironment());
    expect(verdictFor(exact, 'shader programs (max)').passed).toBe(true);
  });
});

describe('verdict shape', () => {
  it('carries a limit, a measurement, a unit and a note for every budget', () => {
    const verdicts = evaluateBudgets(summarise(), makeEnvironment());

    expect(verdicts.length).toBeGreaterThan(0);
    for (const entry of verdicts) {
      expect(entry.metric.length).toBeGreaterThan(0);
      expect(Number.isFinite(entry.limit)).toBe(true);
      expect(Number.isFinite(entry.measured)).toBe(true);
      // Counts carry an empty unit on purpose; it must still be a string, not undefined.
      expect(typeof entry.unit).toBe('string');
      expect(entry.note.length).toBeGreaterThan(0);
    }

    expect(verdictFor(verdicts, 'median fps').unit).toBe(' fps');
    expect(verdictFor(verdicts, 'median frame time').unit).toBe(' ms');
    expect(verdictFor(verdicts, 'draw calls (max)').unit).toBe('');
    expect(verdictFor(verdicts, 'heap growth').unit).toBe(' MB/min');
  });
});

describe('a single catastrophic frame', () => {
  it('fails the worst-frame budget while the median still reads as 60 fps', () => {
    const summary = summariseFrames(withSpike(makeSamples(), 40, 200));
    const verdicts = evaluateBudgets(summary, makeEnvironment());

    expect(verdictFor(verdicts, 'worst frame time').passed).toBe(false);
    expect(verdictFor(verdicts, 'worst frame time').measured).toBe(200);
    // The stall is averaged away everywhere else — which is why it gets its own verdict.
    expect(verdictFor(verdicts, 'median fps').passed).toBe(true);
    expect(verdictFor(verdicts, 'median frame time').passed).toBe(true);
    expect(verdictFor(verdicts, 'p99 frame time').passed).toBe(true);
    expect(failedMetrics(verdicts)).toEqual(['worst frame time']);

    expect(buildReport('hitch', summary, makeEnvironment(), []).passed).toBe(false);
  });
});

describe('heap growth', () => {
  it('fails when the heap ramps hard over the run', () => {
    const summary = summarise({ heapStartBytes: 400 * MB, heapEndBytes: 464 * MB });
    const verdicts = evaluateBudgets(summary, makeEnvironment());

    const heap = verdictFor(verdicts, 'heap growth');
    expect(heap.passed).toBe(false);
    expect(heap.measured).toBeGreaterThan(heap.limit);
    expect(failedMetrics(verdicts)).toEqual(['heap growth']);
  });

  it('passes on a flat heap', () => {
    const verdicts = evaluateBudgets(
      summarise({ heapStartBytes: 400 * MB, heapEndBytes: 400 * MB }),
      makeEnvironment(),
    );

    const heap = verdictFor(verdicts, 'heap growth');
    expect(heap.passed).toBe(true);
    expect(heap.measured).toBe(0);
  });

  it('passes but declares itself blind when the browser never sampled a heap', () => {
    const summary = summarise({ heapStartBytes: null });
    const verdicts = evaluateBudgets(summary, makeEnvironment());

    const heap = verdictFor(verdicts, 'heap growth');
    expect(heap.passed).toBe(true);
    expect(heap.note).toContain('NOT MEASURED');

    const report = buildReport('no heap', summary, makeEnvironment(), []);
    expect(report.passed).toBe(true);
    expect(report.caveats).toContain(
      'Heap was not sampled on this browser, so the ~0 MB/min budget went unchecked.',
    );
  });
});

describe('buildReport', () => {
  it('passes the label, environment and caller caveats through unchanged', () => {
    const environment = makeEnvironment({ propCount: 1234 });
    const summary = summarise();
    const caveats = ['Run taken with the browser window in the background.'];

    const report = buildReport('route A, second pass', summary, environment, caveats);

    expect(report.label).toBe('route A, second pass');
    expect(report.environment).toBe(environment);
    expect(report.summary).toBe(summary);
    // Nothing is auto-detected for a clean run on a real GPU, so the caveats are exactly
    // what the caller supplied — and in the caller's order.
    expect([...report.caveats]).toEqual(caveats);
  });

  it('adds the software-rasteriser caveat for SwiftShader and llvmpipe', () => {
    for (const rendererName of ['ANGLE (Google, Google SwiftShader)', 'llvmpipe (LLVM 15.0.7)']) {
      const report = buildReport('software', summarise(), makeEnvironment({ rendererName }), []);

      expect(report.caveats).toHaveLength(1);
      expect(report.caveats[0]).toContain('SOFTWARE RASTERISATION');
      expect(report.caveats[0]).toContain(rendererName);
    }
  });

  it('adds no such caveat for a real GPU string', () => {
    const report = buildReport('real gpu', summarise(), makeEnvironment(), []);

    expect([...report.caveats]).toEqual([]);
  });

  it('auto-detects disabled shadows and missing multi-draw, and de-duplicates', () => {
    const shared =
      'Shadows were disabled. The budget is exactly one realtime shadow caster, so a run ' +
      'without it is measuring a cheaper scene than the one that ships.';
    const report = buildReport(
      'reduced',
      summarise(),
      makeEnvironment({ shadowsEnabled: false, hasMultiDraw: false }),
      [shared],
    );

    expect(report.caveats.filter((entry) => entry === shared)).toHaveLength(1);
    expect(report.caveats.some((entry) => entry.includes('WEBGL_multi_draw unavailable'))).toBe(
      true,
    );
  });
});

describe('formatReportText', () => {
  it('names the run, the hardware, the resolution and every budget it judged', () => {
    const environment = makeEnvironment();
    const report = buildReport('phase 0 baseline', summarise(), environment, []);
    const text = formatReportText(report);

    expect(text.length).toBeGreaterThan(0);
    expect(text).toContain('phase 0 baseline');
    expect(text).toContain('Apple M1');
    expect(text).toContain('1920 x 1080');
    expect(text).toContain('px drawing buffer');
    expect(text).toContain('css 1280 x 720');

    for (const entry of report.verdicts) {
      expect(text).toContain(entry.metric);
    }

    expect(text).toContain('VERDICT: PASS');
    expect(text).toContain('8 of 8 budgets met');
  });
});
