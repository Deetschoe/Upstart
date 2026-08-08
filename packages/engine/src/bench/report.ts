/**
 * Turns a finished benchmark run into a verdict.
 *
 * ENGINE.md calls the budgets acceptance criteria, so the last step of a run is not a
 * number, it is a pass or a fail. This module is where the run stops being telemetry and
 * starts being an answer.
 *
 * Two rules shape everything below.
 *
 * **The budgets have one home.** Every limit is read from {@link BUDGETS} or derived from
 * it. Restating `150` or `350_000` here would create a second place to edit and therefore
 * a guaranteed future disagreement between the overlay and the report — with the report
 * quietly passing a build the overlay is colouring red.
 *
 * **A frame rate without a resolution and a GPU is not a result.** 60 fps at 800x600 on a
 * desktop 4090 and 60 fps at 2560x1600 on an M1 Air are not the same claim, and the first
 * one is not evidence of anything. {@link BenchmarkEnvironment} is therefore not optional
 * garnish; it is part of the measurement, and {@link formatReportText} prints it first.
 *
 * Pure: no DOM, no `three`, no clock read at module scope.
 */

import { BUDGETS } from '../debug/budgets.js';
import { formatBytes } from './metrics.js';
import type { FrameSummary } from './metrics.js';

/** One budget, measured and judged. */
export interface BudgetVerdict {
  readonly metric: string;
  readonly limit: number;
  readonly measured: number;
  /** Rendered directly after the number, e.g. `' ms'`. Empty for plain counts. */
  readonly unit: string;
  readonly passed: boolean;
  /** Why this limit is this limit, or why the measurement is missing. */
  readonly note: string;
}

/**
 * What the run was measured on.
 *
 * `rendererName` is the unmasked `WEBGL_debug_renderer_info` string when the browser will
 * give it up. It is the field that decides whether the whole report means anything.
 */
export interface BenchmarkEnvironment {
  readonly rendererName: string;
  readonly userAgent: string;
  readonly cssWidth: number;
  readonly cssHeight: number;
  /** Real pixels rendered. This, not the CSS size, is what the GPU was asked to fill. */
  readonly drawingBufferWidth: number;
  readonly drawingBufferHeight: number;
  readonly pixelRatio: number;
  /** Whether `WEBGL_multi_draw` is present, which decides what a draw-call count means. */
  readonly hasMultiDraw: boolean;
  readonly shadowsEnabled: boolean;
  /** Instances in the dense prop field the route drives past. */
  readonly propCount: number;
}

export interface BenchmarkReport {
  readonly label: string;
  readonly environment: BenchmarkEnvironment;
  readonly summary: FrameSummary;
  readonly verdicts: readonly BudgetVerdict[];
  readonly passed: boolean;
  readonly caveats: readonly string[];
}

/**
 * 60 fps, derived from the frame-time budget so the two can never drift apart.
 *
 * `BUDGETS.fps` is deliberately *not* used as the target: it holds 30, the Android floor,
 * because that is the number the live overlay must turn red at on a phone. Passing the
 * desktop benchmark at 31 fps would be absurd, so this report holds the run to 60 and the
 * verdict note says so out loud rather than leaving a reader to assume the stricter test.
 *
 * Rounded because the budget is stored as `1000 / 60`, and dividing back out lands on
 * 59.99999999999999 — which would print in the note and, worse, would pass a run at
 * 59.999 fps. The intent was always the integer.
 */
const TARGET_FPS = Math.round(1000 / BUDGETS.frameTimeMs.limit);

/**
 * p99 allowance: two frames' worth of time.
 *
 * Demanding that the 99th percentile also clear 16.67 ms would fail every honest run —
 * something occasionally costs two frames. One dropped frame in a hundred is invisible;
 * the line is drawn where the hitch becomes perceptible rather than where it becomes
 * measurable.
 */
const P99_FRAME_MS_LIMIT = BUDGETS.frameTimeMs.limit * 2;

/**
 * Worst-frame allowance: three frames, ~50 ms.
 *
 * Below this a single stall reads as noise. Above it the player sees the world stop, and
 * a 60 fps median does not buy that back — which is exactly why the worst frame gets its
 * own verdict instead of being averaged away.
 */
const WORST_FRAME_MS_LIMIT = BUDGETS.frameTimeMs.limit * 3;

const BYTES_PER_MB = 1024 * 1024;

/**
 * Heap growth alarm, 8 MB/min.
 *
 * The budget is ~0: a run that grows steadily is allocating in the frame loop, and the GC
 * pause that eventually follows is a stutter. Zero is not testable, though — sampling
 * noise and lazily-filled caches move the number on a clean run — so the threshold is set
 * where extrapolation stops being noise and starts predicting a collection.
 */
const HEAP_GROWTH_LIMIT_MB_PER_MINUTE = 8;

/** Renderer strings that mean "a CPU is pretending to be a GPU". */
const SOFTWARE_RENDERER_PATTERN = /swiftshader|software|llvmpipe/i;

function verdict(
  metric: string,
  measured: number,
  limit: number,
  unit: string,
  failWhen: 'above' | 'below',
  note: string,
): BudgetVerdict {
  const passed = failWhen === 'above' ? measured <= limit : measured >= limit;
  return { metric, limit, measured, unit, passed, note };
}

/** Judges a finished run against every hard budget the summary can speak to. */
export function evaluateBudgets(
  summary: FrameSummary,
  environment: BenchmarkEnvironment,
): readonly BudgetVerdict[] {
  const verdicts: BudgetVerdict[] = [
    verdict(
      'median fps',
      summary.medianFps,
      TARGET_FPS,
      ' fps',
      'below',
      `Desktop target. BUDGETS.fps holds ${BUDGETS.fps.limit} because that is the Android floor, ` +
        `not the goal; this report compares against ${TARGET_FPS} explicitly.`,
    ),
    verdict(
      'median frame time',
      summary.medianFrameMs,
      BUDGETS.frameTimeMs.limit,
      ' ms',
      'above',
      environment.shadowsEnabled
        ? 'The whole frame, not our share of it, because the player experiences the whole frame.'
        : 'Shadows were DISABLED for this run, so this is not comparable to a shipping frame.',
    ),
    verdict(
      'p99 frame time',
      summary.p99FrameMs,
      P99_FRAME_MS_LIMIT,
      ' ms',
      'above',
      'Two frames of allowance: one dropped frame per hundred is invisible, three are not.',
    ),
    verdict(
      'worst frame time',
      summary.worstFrameMs,
      WORST_FRAME_MS_LIMIT,
      ' ms',
      'above',
      'A single stall past ~50 ms is a visible hitch that a 60 fps median does not excuse.',
    ),
    verdict(
      'draw calls (max)',
      summary.drawCalls.max,
      BUDGETS.drawCalls.limit,
      '',
      'above',
      environment.hasMultiDraw
        ? 'WEBGL_multi_draw present, so a BatchedMesh submits as one call.'
        : 'WEBGL_multi_draw ABSENT: BatchedMesh falls back to one call per instance, so this ' +
            'count is inflated relative to a device that has the extension.',
    ),
    verdict(
      'triangles (max)',
      summary.triangles.max,
      BUDGETS.triangles.limit,
      '',
      'above',
      `Peak submitted geometry, including the ${environment.propCount} prop instances ` +
        'the route drives past.',
    ),
    verdict(
      'shader programs (max)',
      summary.programs.max,
      BUDGETS.materials.limit,
      '',
      'above',
      `Programs stand in for materials against the ${BUDGETS.materials.limit}-material budget: ` +
        'a program is what a material actually costs the GPU.',
    ),
  ];

  const heap = summary.heap;
  if (heap === null) {
    verdicts.push({
      metric: 'heap growth',
      limit: HEAP_GROWTH_LIMIT_MB_PER_MINUTE,
      measured: 0,
      unit: ' MB/min',
      // Not measurable off Chrome. Failing here would fail every Safari and Firefox run
      // for the crime of being Safari or Firefox, so it passes — and says it is blind.
      passed: true,
      note: 'NOT MEASURED: performance.memory is Chrome-only. This is not evidence either way.',
    });
  } else {
    verdicts.push(
      verdict(
        'heap growth',
        heap.growthBytesPerMinute / BYTES_PER_MB,
        HEAP_GROWTH_LIMIT_MB_PER_MINUTE,
        ' MB/min',
        'above',
        'Target is ~0. Extrapolated from a short run, so treat it as a smoke alarm, not a gauge.',
      ),
    );
  }

  return verdicts;
}

function automaticCaveats(
  summary: FrameSummary,
  environment: BenchmarkEnvironment,
): readonly string[] {
  const notes: string[] = [];

  if (SOFTWARE_RENDERER_PATTERN.test(environment.rendererName)) {
    notes.push(
      `SOFTWARE RASTERISATION ("${environment.rendererName}"). There is no GPU in this ` +
        'measurement: a CPU is emulating one, so frame times are unrelated to real hardware ' +
        'and neither a pass nor a fail here may be quoted as a result.',
    );
  }

  if (!environment.shadowsEnabled) {
    notes.push(
      'Shadows were disabled. The budget is exactly one realtime shadow caster, so a run ' +
        'without it is measuring a cheaper scene than the one that ships.',
    );
  }

  if (!environment.hasMultiDraw) {
    notes.push(
      'WEBGL_multi_draw unavailable, so batched geometry did not collapse into single ' +
        'draw calls. The draw-call figure is pessimistic for this device.',
    );
  }

  if (summary.heap === null) {
    notes.push('Heap was not sampled on this browser, so the ~0 MB/min budget went unchecked.');
  }

  if (summary.frames < 60) {
    notes.push(
      `Only ${summary.frames} frames were sampled. Percentiles over a sample this small are ` +
        'anecdote, not statistics.',
    );
  }

  return notes;
}

export function buildReport(
  label: string,
  summary: FrameSummary,
  environment: BenchmarkEnvironment,
  caveats: readonly string[],
): BenchmarkReport {
  const verdicts = evaluateBudgets(summary, environment);
  // Caller caveats first — they are the run-specific ones a human bothered to write.
  // The Set drops duplicates when a caller has already noted something we detect anyway.
  const combined = [...new Set([...caveats, ...automaticCaveats(summary, environment)])];

  return {
    label,
    environment,
    summary,
    verdicts,
    // Every budget, or none. A report that passes "mostly" is a report that gets skimmed.
    passed: verdicts.every((entry) => entry.passed),
    caveats: Object.freeze(combined),
  };
}

// Fixed-width layout. 78 columns fits an 80-column terminal and a Markdown code fence
// without wrapping, which is the whole point of a fixed-width table.
const REPORT_WIDTH = 78;
const FIELD_LABEL_WIDTH = 16;
const METRIC_WIDTH = 22;
const VALUE_WIDTH = 13;
const RESULT_WIDTH = 8;
const TABLE_WIDTH = METRIC_WIDTH + VALUE_WIDTH * 2 + RESULT_WIDTH;

function wrapText(text: string, width: number): readonly string[] {
  const words = text.split(/\s+/).filter((word) => word.length > 0);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (current.length === 0) {
      current = word;
    } else if (current.length + 1 + word.length <= width) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

/** A `label   value` row, with long values wrapped under the value column. */
function field(label: string, value: string): readonly string[] {
  const indent = '  ';
  const available = REPORT_WIDTH - indent.length - FIELD_LABEL_WIDTH;
  return wrapText(value, available).map((line, index) =>
    index === 0
      ? `${indent}${label.padEnd(FIELD_LABEL_WIDTH)}${line}`
      : `${indent}${' '.repeat(FIELD_LABEL_WIDTH)}${line}`,
  );
}

/**
 * Counts print as integers; times, rates and fps carry two decimals because that is the
 * precision at which a 16.67 ms budget is actually decided.
 */
function formatMeasure(value: number, unit: string): string {
  const digits = unit.trim().length === 0 ? 0 : 2;
  return `${value.toFixed(digits)}${unit}`;
}

function tableRow(metric: string, measured: string, limit: string, result: string): string {
  return `  ${metric.padEnd(METRIC_WIDTH)}${measured.padStart(VALUE_WIDTH)}${limit.padStart(
    VALUE_WIDTH,
  )}${result.padStart(RESULT_WIDTH)}`;
}

function bulleted(text: string): readonly string[] {
  const indent = '  ';
  const bullet = '- ';
  return wrapText(text, REPORT_WIDTH - indent.length - bullet.length).map((line, index) =>
    index === 0 ? `${indent}${bullet}${line}` : `${indent}${'  '}${line}`,
  );
}

/** Plain-text report, safe to paste into a Markdown fence or print to a console. */
export function formatReportText(report: BenchmarkReport): string {
  const { environment: env, summary } = report;
  const lines: string[] = [];
  const failures = report.verdicts.filter((entry) => !entry.passed).length;

  lines.push(`GrandFun benchmark - ${report.label}`);
  lines.push('='.repeat(REPORT_WIDTH));
  lines.push(
    `VERDICT: ${report.passed ? 'PASS' : 'FAIL'}   ` +
      `${report.verdicts.length - failures} of ${report.verdicts.length} budgets met`,
  );
  lines.push('');

  lines.push('ENVIRONMENT');
  lines.push(...field('renderer', env.rendererName));
  lines.push(
    ...field(
      'resolution',
      `${env.drawingBufferWidth} x ${env.drawingBufferHeight} px drawing buffer ` +
        `(css ${env.cssWidth} x ${env.cssHeight} @ ${env.pixelRatio.toFixed(2)}x)`,
    ),
  );
  lines.push(...field('multi-draw', env.hasMultiDraw ? 'yes' : 'no'));
  lines.push(...field('shadows', env.shadowsEnabled ? 'enabled' : 'DISABLED'));
  lines.push(...field('props', `${env.propCount} instances`));
  lines.push(...field('user agent', env.userAgent));
  lines.push('');

  lines.push('FRAMES');
  lines.push(
    ...field('sampled', `${summary.frames} frames over ${summary.durationS.toFixed(2)} s`),
  );
  lines.push(
    ...field(
      'median',
      `${summary.medianFrameMs.toFixed(2)} ms (${summary.medianFps.toFixed(1)} fps)`,
    ),
  );
  lines.push(...field('mean', `${summary.meanFrameMs.toFixed(2)} ms`));
  lines.push(
    ...field(
      'p95 / p99',
      `${summary.p95FrameMs.toFixed(2)} ms / ${summary.p99FrameMs.toFixed(2)} ms`,
    ),
  );
  lines.push(
    ...field(
      'worst / best',
      `${summary.worstFrameMs.toFixed(2)} ms (${summary.worstFrameFps.toFixed(1)} fps) / ` +
        `${summary.bestFrameMs.toFixed(2)} ms`,
    ),
  );
  lines.push(
    ...field('missed 60 Hz', `${(summary.fractionOver16_7ms * 100).toFixed(1)}% of frames`),
  );
  lines.push(
    ...field(
      'draws / tris',
      `median ${summary.drawCalls.median} / ${summary.triangles.median}, ` +
        `peak ${summary.drawCalls.max} / ${summary.triangles.max}`,
    ),
  );
  const heap = summary.heap;
  lines.push(
    ...field(
      'heap',
      heap === null
        ? 'not sampled (Chrome only)'
        : `${formatBytes(heap.startBytes)} -> ${formatBytes(heap.endBytes)}, ` +
            `peak ${formatBytes(heap.peakBytes)}, ` +
            `${heap.growthBytesPerMinute >= 0 ? '+' : ''}` +
            `${formatBytes(heap.growthBytesPerMinute)}/min`,
    ),
  );
  lines.push('');

  lines.push('BUDGETS');
  lines.push(tableRow('METRIC', 'MEASURED', 'LIMIT', 'RESULT'));
  lines.push(`  ${'-'.repeat(TABLE_WIDTH)}`);
  for (const entry of report.verdicts) {
    lines.push(
      tableRow(
        entry.metric,
        formatMeasure(entry.measured, entry.unit),
        formatMeasure(entry.limit, entry.unit),
        entry.passed ? 'PASS' : 'FAIL',
      ),
    );
  }
  lines.push(`  ${'-'.repeat(TABLE_WIDTH)}`);
  lines.push(tableRow('', '', '', report.passed ? 'PASS' : 'FAIL'));
  lines.push('');

  lines.push('NOTES');
  for (const entry of report.verdicts) {
    lines.push(...bulleted(`${entry.metric}: ${entry.note}`));
  }

  if (report.caveats.length > 0) {
    lines.push('');
    lines.push('CAVEATS');
    for (const caveat of report.caveats) {
      lines.push(...bulleted(caveat));
    }
  }

  return lines.join('\n');
}
