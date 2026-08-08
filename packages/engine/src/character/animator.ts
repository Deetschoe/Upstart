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
 * Authored speeds. `walking` and `running` were captured at roughly these, so playing
 * them back at a rate proportional to actual speed keeps the feet planted instead of
 * skating — the difference between "animated" and "convincing".
 */
export const AUTHORED_WALK_SPEED_MPS = 1.5;
export const AUTHORED_RUN_SPEED_MPS = 4.2;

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
const MAX_RATE = 1.7;

export interface Animator {
  /** Advance the mixer. `speedMps` is horizontal ground speed. */
  update(deltaS: number, speedMps: number): void;
  /**
   * Interrupts locomotion until the clip finishes. Returns false if the clip is not in
   * this character's set — the female pack is deliberately incomplete.
   *
   * `rate` scales playback. Mixamo authors a one-shot as a complete action including
   * anticipation and recovery, which can run several times longer than the simulated
   * event it accompanies; the caller is the only thing that knows how long that event
   * lasts.
   */
  play(name: ClipName, rate?: number): boolean;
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

  let locomotion: ClipName = 'idle';
  let oneShot: ClipName | null = null;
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
    const running = locomotion === 'running';
    return speedMps >= (running ? STOP_RUNNING_MPS : START_RUNNING_MPS) ? 'running' : 'walking';
  };

  const rateFor = (name: ClipName, speedMps: number): number => {
    if (name === 'walking') {
      return clamp(speedMps / AUTHORED_WALK_SPEED_MPS);
    }
    if (name === 'running') {
      return clamp(speedMps / AUTHORED_RUN_SPEED_MPS);
    }
    return 1;
  };

  return {
    get current(): ClipName {
      return oneShot ?? locomotion;
    },

    get available(): ReadonlySet<ClipName> {
      return new Set(actions.keys());
    },

    update(deltaS: number, speedMps: number): void {
      const next = chooseLocomotion(speedMps);
      if (oneShot === null) {
        fadeTo(next, LOCOMOTION_FADE_S);

        const action = actions.get(locomotion);
        if (action !== undefined) {
          action.setEffectiveTimeScale(rateFor(locomotion, speedMps));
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

    play(name: ClipName, rate = 1): boolean {
      const action = actions.get(name);
      if (action === undefined) {
        return false;
      }
      const previous = actions.get(oneShot ?? locomotion);
      action.reset();
      action.setEffectiveTimeScale(rate);
      action.setEffectiveWeight(1);
      action.play();
      if (previous !== undefined && previous !== action) {
        previous.crossFadeTo(action, ONE_SHOT_FADE_S, false);
      }
      oneShot = name;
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
