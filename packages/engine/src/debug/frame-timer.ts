/**
 * A fixed-size ring buffer of frame durations.
 *
 * The overlay reports the median and the 95th percentile rather than the instantaneous
 * frame time, because the instantaneous number is unreadable and the average hides
 * exactly the thing that matters. A game that averages 16 ms but spikes to 40 ms every
 * two seconds feels broken, and only the p95 says so.
 *
 * Allocation-free after construction: the budget includes ~0 MB/min heap growth, and an
 * instrument that allocates is an instrument that changes what it measures.
 */
export class FrameTimer {
  private readonly samples: Float32Array;
  private readonly scratch: Float32Array;
  private cursor = 0;
  private filled = 0;
  private lastTimestampMs: number | null = null;

  /** @param windowSize Frames retained. 120 is about two seconds at 60 fps. */
  constructor(windowSize = 120) {
    this.samples = new Float32Array(windowSize);
    this.scratch = new Float32Array(windowSize);
  }

  /**
   * Records the interval since the previous call.
   *
   * @param timestampMs A `performance.now()`-style timestamp, normally the one
   *   `requestAnimationFrame` already hands the callback.
   */
  sample(timestampMs: number): void {
    if (this.lastTimestampMs !== null) {
      const delta = timestampMs - this.lastTimestampMs;
      // A backgrounded tab produces a multi-second "frame" on return. Recording it would
      // poison the percentiles for the next two seconds of real play.
      if (delta > 0 && delta < 1000) {
        this.samples[this.cursor] = delta;
        this.cursor = (this.cursor + 1) % this.samples.length;
        this.filled = Math.min(this.filled + 1, this.samples.length);
      }
    }
    this.lastTimestampMs = timestampMs;
  }

  /** Number of samples currently retained. */
  get count(): number {
    return this.filled;
  }

  /**
   * The frame time at `quantile` across the window, in milliseconds.
   *
   * Returns 0 before any frame has been sampled, which reads correctly in the overlay as
   * "nothing measured yet" rather than as a suspiciously fast frame.
   */
  percentileMs(quantile: number): number {
    if (this.filled === 0) {
      return 0;
    }
    const window = this.scratch.subarray(0, this.filled);
    window.set(this.samples.subarray(0, this.filled));
    window.sort();
    const index = Math.min(this.filled - 1, Math.max(0, Math.round(quantile * (this.filled - 1))));
    return window[index] ?? 0;
  }

  /** Median frame time in milliseconds. */
  medianMs(): number {
    return this.percentileMs(0.5);
  }

  /** Frames per second implied by the median frame time. */
  fps(): number {
    const median = this.medianMs();
    return median > 0 ? 1000 / median : 0;
  }

  /** Discards every sample. Used when the tab regains focus after a long pause. */
  reset(): void {
    this.samples.fill(0);
    this.cursor = 0;
    this.filled = 0;
    this.lastTimestampMs = null;
  }
}
