/**
 * Locomotion blending and one-shot actions over a Three.js `AnimationMixer`.
 *
 * Two layers, and only two: a looping locomotion state chosen by ground speed, and an
 * optional one-shot that takes over until it finishes. Anything more (a real blend tree,
 * additive upper-body layers) is a separate decision, not an extension of this.
 */

import {
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  type AnimationAction,
  type AnimationClip,
  type Object3D,
} from 'three';

import { CLAMPED_CLIPS, ONE_SHOT_CLIPS, type ClipName } from './clips.js';

/**
 * The speed each locomotion clip was authored at, so playback rate can be set to actual
 * speed over authored speed and the feet stay planted instead of skating.
 *
 * These are **measured, not assumed**. The clips animate in place, so the number cannot be
 * read off root translation; it comes from stride — a foot's forward/back excursion
 * relative to the hips is one step, a cycle is two steps, so speed is `2 * step /
 * duration`. Guessing here is expensive and invisible in code review: `running` was
 * previously assumed to be 4.2 m/s when it is really 2.80, so at full run speed the clip
 * played at rate 1.0 while the character outran it by 1.4 m/s. That is the foot-slide.
 *
 * Re-measure with the same method if a clip is re-exported.
 */
export const AUTHORED_SPEED_MPS: Readonly<Partial<Record<ClipName, number>>> = Object.freeze({
  walking: 1.83,
  running: 2.8,
  loopedInPlaceWalking: 1.77,
  loopedInPlaceRunning: 3.49,
});

/**
 * Hysteresis bands, not single thresholds. A single threshold flickers whenever speed
 * hovers on it — which it does constantly, because a turn or a slope nudges speed either
 * side of the line several times a second. Entering a state costs more than staying in it.
 */
const START_MOVING_MPS = 0.2;
const STOP_MOVING_MPS = 0.1;
const START_RUNNING_MPS = 3.1;
const STOP_RUNNING_MPS = 2.5;

/** Blend duration. Long enough to hide the pose change, short enough to feel responsive. */
const LOCOMOTION_FADE_S = 0.18;
const ONE_SHOT_FADE_S = 0.09;

/** Playback rate is clamped so a slow crawl does not become a slideshow. */
const MIN_RATE = 0.55;
/** Sprint is 6.4 m/s against a 3.49 m/s run cycle, so the ceiling has to clear 1.83. */
const MAX_RATE = 1.9;

export interface PlayOptions {
  /** Playback multiplier. Defaults to 1. */
  readonly rate?: number;
  /** Seconds to skip from the head of the clip, to drop unwanted anticipation. */
  readonly startS?: number;
}

export interface Animator {
  /** Advance the mixer. `speedMps` is horizontal ground speed. */
  update(deltaS: number, speedMps: number): void;
  /**
   * Interrupts locomotion until the clip finishes. Returns false if the clip is not in
   * this character's set — the female pack is deliberately incomplete.
   *
   * Mixamo authors a one-shot as a *complete* action: anticipation, the event, then
   * recovery. That is usually longer than the simulated event it accompanies and usually
   * does not start on it, so the caller — the only thing that knows how long its event
   * lasts — can trim the front with `startS` and fit the rest with `rate`.
   */
  play(name: ClipName, options?: PlayOptions): boolean;
  /**
   * Pins the locomotion layer to a looping clip, ignoring speed until cleared with `null`.
   *
   * For states the controller cannot describe in metres per second. Sitting in a moving car
   * is the case that forces it: ground speed is 20 m/s and the correct pose is `driving`,
   * so anything that picks a clip from speed alone gets it exactly wrong.
   */
  hold(name: ClipName | null): boolean;
  /** The clip currently driving the pose. */
  readonly current: ClipName;
  readonly available: ReadonlySet<ClipName>;
  dispose(): void;
}

export function createAnimator(
  root: Object3D,
  clips: ReadonlyMap<ClipName, AnimationClip>,
): Animator {
  const mixer = new AnimationMixer(root);
  const actions = new Map<ClipName, AnimationAction>();

  for (const [name, clip] of clips) {
    const action = mixer.clipAction(clip);
    if (ONE_SHOT_CLIPS.has(name)) {
      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = CLAMPED_CLIPS.has(name);
    } else {
      action.setLoop(LoopRepeat, Infinity);
    }
    actions.set(name, action);
  }

  const idle = actions.get('idle');
  if (idle === undefined) {
    throw new Error('Animator requires an "idle" clip.');
  }

  /**
   * Which clip actually plays for each gait.
   *
   * The looped in-place exports are preferred and the plain ones are the fallback, because
   * the female pack is deliberately half-complete and must degrade rather than fail. This
   * is resolved once, at construction, so the frame loop never asks the question.
   */
  const walkClip: ClipName = actions.has('loopedInPlaceWalking')
    ? 'loopedInPlaceWalking'
    : 'walking';
  const runClip: ClipName = actions.has('loopedInPlaceRunning')
    ? 'loopedInPlaceRunning'
    : 'running';

  let locomotion: ClipName = 'idle';
  let oneShot: ClipName | null = null;
  let heldClip: ClipName | null = null;
  idle.play();

  const fadeTo = (next: ClipName, duration: number): void => {
    if (next === locomotion) {
      return;
    }
    const from = actions.get(locomotion);
    const to = actions.get(next);
    if (to === undefined) {
      return;
    }
    to.reset().play();
    if (from === undefined) {
      to.setEffectiveWeight(1);
    } else {
      from.crossFadeTo(to, duration, false);
    }
    locomotion = next;
  };

  const onFinished = (event: { action: AnimationAction }): void => {
    if (oneShot === null) {
      return;
    }
    const finished = actions.get(oneShot);
    if (event.action !== finished) {
      return;
    }
    // `death` clamps and holds; releasing it back to idle would stand the corpse up.
    if (!CLAMPED_CLIPS.has(oneShot)) {
      const resume = actions.get(locomotion);
      if (resume !== undefined) {
        resume.reset().play();
        finished.crossFadeTo(resume, ONE_SHOT_FADE_S, false);
      }
      oneShot = null;
    }
  };

  mixer.addEventListener('finished', onFinished as (event: unknown) => void);

  const chooseLocomotion = (speedMps: number): ClipName => {
    const moving = locomotion !== 'idle';
    if (speedMps < (moving ? STOP_MOVING_MPS : START_MOVING_MPS)) {
      return 'idle';
    }
    const running = locomotion === runClip;
    return speedMps >= (running ? STOP_RUNNING_MPS : START_RUNNING_MPS) ? runClip : walkClip;
  };

  const rateFor = (name: ClipName, speedMps: number): number => {
    const authored = AUTHORED_SPEED_MPS[name];
    return authored === undefined ? 1 : clamp(speedMps / authored);
  };

  return {
    get current(): ClipName {
      return oneShot ?? locomotion;
    },

    get available(): ReadonlySet<ClipName> {
      return new Set(actions.keys());
    },

    update(deltaS: number, speedMps: number): void {
      const next = heldClip ?? chooseLocomotion(speedMps);
      if (oneShot === null) {
        fadeTo(next, LOCOMOTION_FADE_S);

        const action = actions.get(locomotion);
        if (action !== undefined) {
          // A held clip plays at its authored rate: the character is a passenger of the
          // speed, not the source of it, so scaling by it would spin the pose faster the
          // faster the car goes.
          action.setEffectiveTimeScale(heldClip === null ? rateFor(locomotion, speedMps) : 1);
        }
      } else if (next !== locomotion) {
        // A one-shot owns the pose, so crossfading underneath it would fight the clip
        // that is actually meant to be visible — the punch would play at partial weight
        // over a running loop. Record where locomotion should resume and stop the clip
        // that is no longer it; `onFinished` fades the recorded one back in.
        actions.get(locomotion)?.stop();
        locomotion = next;
      }

      mixer.update(deltaS);
    },

    play(name: ClipName, options: PlayOptions = {}): boolean {
      const action = actions.get(name);
      if (action === undefined) {
        return false;
      }
      const previous = actions.get(oneShot ?? locomotion);
      action.reset();
      action.setEffectiveTimeScale(options.rate ?? 1);
      action.setEffectiveWeight(1);
      // After `reset`, which zeroes it. Clamped so a startS past the end cannot leave the
      // action parked on its final frame with nothing left to fire `finished`.
      if (options.startS !== undefined) {
        action.time = Math.max(0, Math.min(options.startS, action.getClip().duration * 0.95));
      }
      action.play();
      if (previous !== undefined && previous !== action) {
        previous.crossFadeTo(action, ONE_SHOT_FADE_S, false);
      }
      oneShot = name;
      return true;
    },

    hold(name: ClipName | null): boolean {
      if (name !== null && !actions.has(name)) {
        return false;
      }
      heldClip = name;
      return true;
    },

    dispose(): void {
      mixer.removeEventListener('finished', onFinished as (event: unknown) => void);
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
}

function clamp(rate: number): number {
  return Math.min(MAX_RATE, Math.max(MIN_RATE, rate));
}
