/**
 * Statistics for the benchmark, kept pure so they can be tested without a renderer.
 *
 * The headline number is the **median** frame time, not the mean. A mean is dragged
 * around by the shader-compilation spike in the first second and by any hitch the OS
 * hands us, and it flatters a run that stutters. The median says what a typical frame
 * cost; the worst frame and the p99 say whether the run stuttered. Reporting all three
 * is the only honest summary — 60 fps median with a 90 ms worst frame is not a pass.
 */

/** One rendered frame. Collected per frame during a run and summarised at the end. */
export interface FrameSample {
  /** Seconds since measurement began, excluding warm-up. */
  readonly elapsedS: number;
  /** Wall-clock duration of this frame, milliseconds. */
  readonly frameMs: number;
  readonly drawCalls: number;
  readonly triangles: number;
  /** Compiled shader programs resident. A proxy for material count. */
  readonly programs: number;
  /** `performance.memory.usedJSHeapSize`, or `null` off Chrome. */
  readonly heapBytes: number | null;
}

/**
 * Nearest-rank percentile.
 *
 * Matches `FrameTimer.percentileMs` so the live overlay and the benchmark report cannot
 * disagree about what "p95" means. Returns 0 for an empty sample, which reads as
 * "nothing measured" rather than as a suspiciously fast frame.
 */
export function percentile(values: readonly number[], quantile: number): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.round(quantile * (sorted.length - 1))),
  );
  return sorted[index] ?? 0;
}

export function median(values: readonly number[]): number {
  return percentile(values, 0.5);
}

export function meanOf(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total / values.length;
}

export function maxOf(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  let highest = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    if (value > highest) {
      highest = value;
    }
  }
  return highest;
}

export function minOf(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  let lowest = Number.POSITIVE_INFINITY;
  for (const value of values) {
    if (value < lowest) {
      lowest = value;
    }
  }
  return lowest;
}

/** Frames per second implied by a frame time. Zero in, zero out. */
export function fpsFromMs(frameMs: number): number {
  return frameMs > 0 ? 1000 / frameMs : 0;
}

/** Binary-prefix byte formatting, e.g. `"412.7 MB"`. */
export function formatBytes(bytes: number, digits = 1): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = Math.abs(bytes);
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const sign = bytes < 0 ? '-' : '';
  return `${sign}${value.toFixed(unitIndex === 0 ? 0 : digits)} ${units[unitIndex] ?? 'B'}`;
}

export interface RangeSummary {
  readonly median: number;
  readonly max: number;
}

export interface HeapSummary {
  readonly startBytes: number;
  readonly endBytes: number;
  readonly peakBytes: number;
  /**
   * Extrapolated heap growth per minute.
   *
   * The budget is ~0 MB/min: a run that grows steadily is a run that is allocating in
   * the frame loop, and the GC pause that eventually follows reads to the player as a
   * stutter. Short runs extrapolate noisily — treat this as a smoke alarm, not a gauge.
   */
  readonly growthBytesPerMinute: number;
}

export interface FrameSummary {
  readonly frames: number;
  readonly durationS: number;
  readonly medianFrameMs: number;
  readonly meanFrameMs: number;
  readonly p95FrameMs: number;
  readonly p99FrameMs: number;
  readonly worstFrameMs: number;
  readonly bestFrameMs: number;
  readonly medianFps: number;
  /** FPS implied by the single worst frame. The number that decides "did it stutter". */
  readonly worstFrameFps: number;
  /** Frames that missed a 60 Hz deadline, as a fraction of the run. */
  readonly fractionOver16_7ms: number;
  readonly drawCalls: RangeSummary;
  readonly triangles: RangeSummary;
  readonly programs: RangeSummary;
  readonly heap: HeapSummary | null;
}

const SIXTY_HZ_FRAME_MS = 1000 / 60;

export function summariseFrames(samples: readonly FrameSample[]): FrameSummary {
  const frameMs = samples.map((sample) => sample.frameMs);
  const durationS =
    samples.length === 0
      ? 0
      : (samples[samples.length - 1]?.elapsedS ?? 0) - (samples[0]?.elapsedS ?? 0);

  const heapValues = samples
    .map((sample) => sample.heapBytes)
    .filter((value): value is number => value !== null);

  let heap: HeapSummary | null = null;
  if (heapValues.length >= 2) {
    const startBytes = heapValues[0] ?? 0;
    const endBytes = heapValues[heapValues.length - 1] ?? 0;
    // A run shorter than a second extrapolates to nonsense; report zero growth instead
    // of a number with three fabricated significant figures.
    const growthBytesPerMinute = durationS >= 1 ? ((endBytes - startBytes) / durationS) * 60 : 0;
    heap = {
      startBytes,
      endBytes,
      peakBytes: maxOf(heapValues),
      growthBytesPerMinute,
    };
  }

  const overBudgetFrames = frameMs.filter((ms) => ms > SIXTY_HZ_FRAME_MS).length;
  const medianFrameMs = median(frameMs);

  return {
    frames: samples.length,
    durationS,
    medianFrameMs,
    meanFrameMs: meanOf(frameMs),
    p95FrameMs: percentile(frameMs, 0.95),
    p99FrameMs: percentile(frameMs, 0.99),
    worstFrameMs: maxOf(frameMs),
    bestFrameMs: minOf(frameMs),
    medianFps: fpsFromMs(medianFrameMs),
    worstFrameFps: fpsFromMs(maxOf(frameMs)),
    fractionOver16_7ms: samples.length === 0 ? 0 : overBudgetFrames / samples.length,
    drawCalls: {
      median: median(samples.map((sample) => sample.drawCalls)),
      max: maxOf(samples.map((sample) => sample.drawCalls)),
    },
    triangles: {
      median: median(samples.map((sample) => sample.triangles)),
      max: maxOf(samples.map((sample) => sample.triangles)),
    },
    programs: {
      median: median(samples.map((sample) => sample.programs)),
      max: maxOf(samples.map((sample) => sample.programs)),
    },
    heap,
  };
}
