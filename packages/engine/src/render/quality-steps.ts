/**
 * Decides how sharp the picture may be, from nothing but how long frames take.
 *
 * Pure bookkeeping with no renderer in it, so the awkward half of adaptive quality can be tested:
 * knowing when a lower resolution is *not* helping. A display held to 30 Hz by a battery saver,
 * a 50 Hz television and a page limited by its script all look slow, and a blurrier picture
 * speeds up none of them. Those go back to full sharpness and are left alone for a while.
 */

/**
 * Time per judgement, rather than frames: a slow machine shows few of them, and it is the one
 * that must not wait. A fifth of a second is twelve frames at 60 Hz.
 */
const WINDOW_S = 0.2;
/** Too few to tell a slow machine from one bad frame. */
const LEAST_FRAMES = 6;
/** Room for a window at 240 Hz and some over. */
const MOST_FRAMES = 64;
/** The slowest tenth is left out. Those are hitches, and resolution does not cause hitches. */
const LEFT_OUT = 0.1;
/** Frames after a change that were already on their way, or paid for the new picture's memory. */
const SETTLING_FRAMES = 4;

/** Over this a 60 Hz display is missing about one frame in six. */
const SLOW_S = 0.0195;
/** Under this it is missing next to none. The space between the two is left as it is. */
const CALM_S = 0.0178;
/** Over this it is so far off that a single step would only be a stop on the way. */
const FAR_OFF_S = 0.055;
/** A frame this long has missed its beat at 60 Hz, and is seen to. */
const MISSED_S = 0.022;
/**
 * The share of frames that may miss it. More is a game that is fast enough on average and still
 * looks uneven, which no average shows: one frame in eight is 53 frames a second.
 */
const MISSED_SHARE = 0.1;
/** Frames that share is taken over, and how long it has to last. */
const SHARE_FRAMES = 60;
const UNEVEN_FOR_S = 1;
/** What a frame has at 60 Hz. */
const BEAT_S = 1 / 60;
/** Slow windows in a row before anything is given up, so one busy corner costs nothing. */
const SLOW_WINDOWS = 3;
/** The same at the lowest step, before all that was given up is called a waste. */
const HOPELESS_WINDOWS = 2;
/** What the lowest step has to leave of the frame time to have been worth it. */
const WORTH_IT = 0.93;

/** Calm needed before a step back up, doubled each time that step turns out to be too much. */
const RESTORE_AFTER_S = 12;
const RESTORE_AFTER_MAX_S = 180;
/** A step up that is taken back inside this long was a mistake. */
const REGRET_S = 15;
/** This soon after a step up, the first slow window is enough to know. */
const DOUBTFUL_S = 2;
/** This long without trouble, and what was given up was enough. */
const ENOUGH_S = 3;
/**
 * A browser that saves the battery draws every page at 30 Hz: Chrome does below 20 %. If the
 * game began slower than that, the softest picture looks as if it had helped, and at 30 it would
 * never be calm enough to be given back. So frames this near the beat are put to the test.
 */
const HELD_BEAT_S = 1 / 30;
const HELD_WITHIN_S = 0.0008;
/** Windows at full sharpness, all of them on that beat, before it is kept. */
const HELD_WINDOWS = 3;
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
  const frames = new Float32Array(MOST_FRAMES);
  let filled = 0;
  let windowS = 0;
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
  let settling = 0;
  let changedAtS = -Infinity;
  /** The share of frames that missed their beat of late, and for how long it has been too many. */
  let missed = 0;
  let unevenS = 0;
  /** How long the softest picture has been on the beat of a display held to 30 Hz. */
  let heldS = 0;
  /** Windows left of a look at whether full sharpness is on that beat as well. */
  let trying = 0;

  function changeTo(next: number): boolean {
    step = next;
    slowWindows = 0;
    calmS = 0;
    settling = SETTLING_FRAMES;
    changedAtS = elapsedS;
    missed = 0;
    unevenS = 0;
    heldS = 0;
    return true;
  }

  /** How many slow windows in a row it takes to act on them, as things stand. */
  function patience(): number {
    // Once it has started down the case is made, and one more slow window is enough.
    if (descending) return step < lowest ? 1 : HOPELESS_WINDOWS;
    return elapsedS - steppedUpAtS < DOUBTFUL_S ? 1 : SLOW_WINDOWS;
  }

  function judge(typicalS: number, forS: number): boolean {
    const held = Math.abs(typicalS - HELD_BEAT_S) < HELD_WITHIN_S;
    if (trying > 0) {
      trying -= 1;
      if (typicalS > HELD_BEAT_S + HELD_WITHIN_S) {
        // It was the picture after all.
        trying = 0;
        restoreAfterS = Math.min(restoreAfterS * 2, RESTORE_AFTER_MAX_S);
        return changeTo(lowest);
      }
      if (trying === 0) holdUntilS = elapsedS + hopelessForS;
      return false;
    }
    heldS = held && step === lowest && !descending ? heldS + forS : 0;
    if (step > 0 && heldS >= restoreAfterS) {
      trying = HELD_WINDOWS;
      return changeTo(0);
    }
    unevenS = missed > MISSED_SHARE ? unevenS + forS : 0;
    const uneven = unevenS >= UNEVEN_FOR_S;
    const slow = typicalS > SLOW_S;
    slowWindows = slow ? slowWindows + 1 : 0;
    if (slow || uneven) {
      calmS = 0;
      if (elapsedS < holdUntilS || !(uneven || slowWindows >= patience())) {
        return false;
      }
      const costS = Math.max(typicalS, BEAT_S * (1 + missed));
      if (step < lowest) {
        if (!descending) {
          descending = true;
          fromStep = step;
          fromS = costS;
          if (elapsedS - steppedUpAtS < REGRET_S) {
            restoreAfterS = Math.min(restoreAfterS * 2, RESTORE_AFTER_MAX_S);
          }
        }
        return changeTo(Math.min(lowest, step + (typicalS > FAR_OFF_S ? 2 : 1)));
      }
      if (descending && costS > fromS * WORTH_IT) {
        descending = false;
        holdUntilS = elapsedS + hopelessForS;
        hopelessForS = Math.min(hopelessForS * 2, HOPELESS_FOR_MAX_S);
        return changeTo(fromStep);
      }
      // Slow still, but less slow than it was. This is the best on offer.
      descending = false;
      return false;
    }
    // One good window straight after a change does not say that it was enough.
    if (elapsedS - changedAtS > ENOUGH_S) descending = false;
    if (typicalS > CALM_S || missed > MISSED_SHARE / 2) {
      calmS = 0;
      return false;
    }
    calmS += forS;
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
      if (settling > 0) {
        settling -= 1;
        return false;
      }
      missed += ((frameS > MISSED_S ? 1 : 0) - missed) / SHARE_FRAMES;
      frames[filled] = frameS;
      filled += 1;
      windowS += frameS;
      if (filled < MOST_FRAMES && (windowS < WINDOW_S || filled < LEAST_FRAMES)) {
        return false;
      }
      const window = frames.subarray(0, filled);
      const kept = filled - Math.ceil(filled * LEFT_OUT);
      const forS = windowS;
      filled = 0;
      windowS = 0;
      // In place, and numeric for a typed array.
      window.sort();
      let keptS = 0;
      for (let index = 0; index < kept; index += 1) {
        keptS += window[index] ?? 0;
      }
      return judge(keptS / kept, forS);
    },
    reset(): void {
      filled = 0;
      windowS = 0;
      step = 0;
      slowWindows = 0;
      calmS = 0;
      restoreAfterS = RESTORE_AFTER_S;
      steppedUpAtS = -Infinity;
      holdUntilS = 0;
      hopelessForS = HOPELESS_FOR_S;
      descending = false;
      settling = 0;
      changedAtS = -Infinity;
      missed = 0;
      unevenS = 0;
      heldS = 0;
      trying = 0;
    },
  };
}
