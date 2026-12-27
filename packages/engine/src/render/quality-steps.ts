/**
 * Decides how sharp the picture may be, from nothing but how long frames take.
 *
 * Pure bookkeeping with no renderer in it, so the awkward half of adaptive quality can be tested:
 * knowing when a lower resolution is *not* helping. A display held to 30 Hz by a battery saver,
 * a 50 Hz television and a page limited by its script all look slow, and a blurrier picture
 * speeds up none of them. Those go back to full sharpness and are left alone for a while.
 */

/** Frames per judgement: a second and a half at 60 Hz. */
const WINDOW = 90;
/** The slowest tenth is left out. Those are hitches, and resolution does not cause hitches. */
const KEPT = Math.floor(WINDOW * 0.9);

/** Over this a 60 Hz display is missing about one frame in six. */
const SLOW_S = 0.0195;
/** Under this it is missing next to none. The space between the two is left as it is. */
const CALM_S = 0.0178;
/** Slow windows in a row before anything is given up, so one busy corner costs nothing. */
const SLOW_WINDOWS = 2;
/** What the lowest step has to leave of the frame time to have been worth it. */
const WORTH_IT = 0.93;

/** Calm needed before a step back up, doubled each time that step turns out to be too much. */
const RESTORE_AFTER_S = 12;
const RESTORE_AFTER_MAX_S = 180;
/** A step up that is taken back inside this long was a mistake. */
const REGRET_S = 15;
/** How long to leave a machine alone that lower resolution did not help. */
const HOPELESS_FOR_S = 60;
const HOPELESS_FOR_MAX_S = 960;

/** The ratios to step through: full first, then down by a fifth each time to the floor. */
export function qualitySteps(fullRatio: number): readonly number[] {
  // Below one the pixels start to show, so a plain display has a single, small step to give.
  const floor = fullRatio > 1 ? 1 : fullRatio * 0.85;
  const steps = [fullRatio];
  let ratio = fullRatio * 0.8;
  while (ratio > floor * 1.05) {
    steps.push(ratio);
    ratio *= 0.8;
  }
  steps.push(floor);
  return Object.freeze(steps);
}

export interface QualityGovernor {
  /** Index into the steps. `0` is full sharpness. */
  readonly step: number;
  /** Takes one frame's duration in seconds. @returns Whether `step` just changed. */
  sample(frameS: number): boolean;
  reset(): void;
}

export function createQualityGovernor(stepCount: number): QualityGovernor {
  const lowest = stepCount - 1;
  const frames = new Float32Array(WINDOW);
  let filled = 0;
  let step = 0;
  let elapsedS = 0;
  let slowWindows = 0;
  let calmS = 0;
  let restoreAfterS = RESTORE_AFTER_S;
  let steppedUpAtS = -Infinity;
  let holdUntilS = 0;
  let hopelessForS = HOPELESS_FOR_S;
  /** Where this descent began, and how slow it was there. */
  let fromStep = 0;
  let fromS = 0;
  let descending = false;
  /** The window a change lands in is part old and part new, and says nothing about either. */
  let skipWindow = false;

  function changeTo(next: number): boolean {
    step = next;
    slowWindows = 0;
    calmS = 0;
    skipWindow = true;
    return true;
  }

  function judge(typicalS: number, windowS: number): boolean {
    if (skipWindow) {
      skipWindow = false;
      return false;
    }
    if (typicalS > SLOW_S) {
      calmS = 0;
      slowWindows += 1;
      // Once it has started down the case is made, and one more slow window is enough.
      if (elapsedS < holdUntilS || slowWindows < (descending ? 1 : SLOW_WINDOWS)) {
        return false;
      }
      if (step < lowest) {
        if (!descending) {
          descending = true;
          fromStep = step;
          fromS = typicalS;
          if (elapsedS - steppedUpAtS < REGRET_S) {
            restoreAfterS = Math.min(restoreAfterS * 2, RESTORE_AFTER_MAX_S);
          }
        }
        return changeTo(step + 1);
      }
      if (descending && typicalS > fromS * WORTH_IT) {
        descending = false;
        holdUntilS = elapsedS + hopelessForS;
        hopelessForS = Math.min(hopelessForS * 2, HOPELESS_FOR_MAX_S);
        return changeTo(fromStep);
      }
      // Slow still, but less slow than it was. This is the best on offer.
      descending = false;
      return false;
    }
    slowWindows = 0;
    descending = false;
    if (typicalS > CALM_S) {
      calmS = 0;
      return false;
    }
    calmS += windowS;
    if (step > 0 && calmS >= restoreAfterS) {
      steppedUpAtS = elapsedS;
      return changeTo(step - 1);
    }
    return false;
  }

  return {
    get step(): number {
      return step;
    },
    sample(frameS: number): boolean {
      if (frameS <= 0) {
        return false;
      }
      elapsedS += frameS;
      frames[filled] = frameS;
      filled += 1;
      if (filled < WINDOW) {
        return false;
      }
      filled = 0;
      let windowS = 0;
      for (const value of frames) {
        windowS += value;
      }
      // In place, and numeric for a typed array: a judgement allocates nothing.
      frames.sort();
      let keptS = 0;
      for (let index = 0; index < KEPT; index += 1) {
        keptS += frames[index] ?? 0;
      }
      return judge(keptS / KEPT, windowS);
    },
    reset(): void {
      filled = 0;
      step = 0;
      slowWindows = 0;
      calmS = 0;
      restoreAfterS = RESTORE_AFTER_S;
      steppedUpAtS = -Infinity;
      holdUntilS = 0;
      hopelessForS = HOPELESS_FOR_S;
      descending = false;
      skipWindow = false;
    },
  };
}
