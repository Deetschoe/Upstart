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
 * These are **measured, not assumed**, and every one of them comes from the same tool with
 * the same method: `measure-stride.mjs`, in this directory. Re-run it after re-exporting a
 * clip; do not edit a number here by eye.
 *
 * Guessing is expensive and invisible in code review, because a wrong constant looks exactly
 * like a right one: `running` was once assumed to be 4.2 m/s when it is 3.09, so at full run
 * the clip played at rate 1.0 while the character outran it by a metre a second. That gap is
 * the foot-slide. Mixing *methods* is the subtler version of the same mistake — rating one
 * clip from the ankle and another from the toe makes two clips of the same gait disagree.
 */
export const AUTHORED_SPEED_MPS: Readonly<Partial<Record<ClipName, number>>> = Object.freeze({
  walking: 1.84,
  running: 3.09,
  loopedInPlaceWalking: 1.9,
  loopedInPlaceRunning: 3.54,
  // Drunk locomotion is authored far slower than sober, which is why being drunk also caps
  // the controller's speed: playing a 0.63 m/s shuffle at a 4.2 m/s run is not a stagger,
  // it is a moonwalk.
  drunkWalk: 0.63,
  drunkRunForward: 1.31,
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

/**
 * The same crossover for the drunk set, which is authored at a completely different pace.
 *
 * `drunkWalk` is 0.63 m/s and `drunkRunForward` is 1.31; a drunk character is capped well
 * under 2 m/s, so against the sober 3.1 the run clip was simply **unreachable** — every
 * drunk step, including a sprint, played the 0.63 m/s shuffle, pinned at {@link MAX_RATE}
 * and sliding its feet across the road to keep up. These numbers straddle the two authored
 * speeds instead, so each drunk clip plays near the pace it was animated at.
 *
 * The band straddles the two speeds a drunk character actually travels at rather than the
 * two the clips were authored at: 0.76 m/s unsprinting and 1.15 sprinting, so the crossover
 * belongs at about 0.95. Sprinting drunk is a run; everything else is a stagger.
 *
 * Kept as their own pair rather than derived from `AUTHORED_SPEED_MPS`, because deriving
 * them would move the sober crossover too, and the sober one is tuned and correct.
 */
const START_DRUNK_RUNNING_MPS = 1.05;
const STOP_DRUNK_RUNNING_MPS = 0.85;

/**
 * Blend durations. Long enough to hide the pose change, short enough to feel responsive.
 *
 * The two are asymmetric on purpose. *Into* a one-shot has to be quick — a punch that takes a
 * fifth of a second to appear is a punch that feels late. Coming *out* of one is a locomotion
 * change like any other and gets the locomotion duration: a one-shot ends on whatever pose its
 * last frame holds, and a run cycle is at whatever phase it is at, so the two almost never
 * agree. At 0.09 s that disagreement is the visible hitch on landing from a jump.
 */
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
   * Ends the current one-shot early and hands the pose back to locomotion.
   *
   * Exists for exactly one caller's reason: `death` clamps and holds — `onFinished`
   * refuses to stand the corpse up — and a multiplayer respawn is the moment that stops
   * being a corpse. A no-op when nothing is playing, so calling it on every respawn is
   * safe whether or not the death clip ever ran.
   */
  release(): void;
  /**
   * Pins the locomotion layer to a looping clip, ignoring speed until cleared with `null`.
   *
   * For states the controller cannot describe in metres per second. Sitting in a moving car
   * is the case that forces it: ground speed is 20 m/s and the correct pose is `driving`,
   * so anything that picks a clip from speed alone gets it exactly wrong.
   */
  hold(name: ClipName | null): boolean;
  /**
   * Merges a clip set loaded from a second GLB, binding it to this character's skeleton.
   *
   * The drunk set is why this exists: it is a megabyte that most sessions never need, so it
   * is fetched on the first drink rather than at load. Binding across files works because
   * every pack is retargeted onto the same `mixamorig` skeleton and the tracks are addressed
   * by bone name.
   */
  addClips(clips: ReadonlyMap<ClipName, AnimationClip>): void;
  /**
   * Swaps the locomotion triple for the drunk one. A no-op until {@link addClips} has
   * supplied the drunk set, so a caller that has not loaded it cannot get a stuck pose.
   */
  setDrunk(drunk: boolean): void;
  readonly drunk: boolean;
  /**
   * Puts the character in the guard stance while standing still. A no-op if the pack has no
   * `fightingIdle`, which is the female case, so it degrades to the ordinary idle.
   *
   * Separate from the punch one-shot on purpose: a punch is an event and lasts a second,
   * whereas "in a fight" outlives it. Without a stance the character throws a punch and then
   * stands there with his arms down, which reads as the fight already being over.
   */
  setFighting(fighting: boolean): void;
  readonly fighting: boolean;
  /** The clip currently driving the pose. */
  readonly current: ClipName;
  readonly available: ReadonlySet<ClipName>;
  /**
   * Clip lengths in seconds, so callers can time against the asset instead of a constant
   * that silently goes stale when the clip is re-exported.
   */
  readonly durations: ReadonlyMap<ClipName, number>;
  dispose(): void;
}

export function createAnimator(
  root: Object3D,
  clips: ReadonlyMap<ClipName, AnimationClip>,
): Animator {
  const mixer = new AnimationMixer(root);
  const actions = new Map<ClipName, AnimationAction>();
  const durations = new Map<ClipName, number>();

  const register = (name: ClipName, clip: AnimationClip): void => {
    const action = mixer.clipAction(clip);
    if (ONE_SHOT_CLIPS.has(name)) {
      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = CLAMPED_CLIPS.has(name);
    } else {
      action.setLoop(LoopRepeat, Infinity);
    }
    actions.set(name, action);
    durations.set(name, clip.duration);
  };

  for (const [name, clip] of clips) {
    register(name, clip);
  }

  const idle = actions.get('idle');
  if (idle === undefined) {
    throw new Error('Animator requires an "idle" clip.');
  }

  /**
   * Which clip actually plays for each gait.
   *
   * Two fallbacks stack here. The looped in-place exports are preferred over the plain ones
   * because the female pack is deliberately half-complete and must degrade rather than fail;
   * and the drunk set overrides both, but only once it has actually been loaded.
   *
   * Re-resolved when the clip set or the drunk flag changes, never per frame.
   */
  let gait = { idle: 'idle' as ClipName, walk: 'walking' as ClipName, run: 'running' as ClipName };
  let drunk = false;
  let fighting = false;

  const pick = (...candidates: readonly ClipName[]): ClipName => {
    for (const candidate of candidates) {
      if (actions.has(candidate)) {
        return candidate;
      }
    }
    // The last candidate is always a required clip, so this is unreachable in practice; it
    // exists so the return type is not `ClipName | undefined` for every caller downstream.
    return candidates[candidates.length - 1] ?? 'idle';
  };

  const resolveGait = (): void => {
    gait = drunk
      ? {
          idle: pick('drunkIdle', 'idle'),
          walk: pick('drunkWalk', 'loopedInPlaceWalking', 'walking'),
          run: pick('drunkRunForward', 'loopedInPlaceRunning', 'running'),
        }
      : {
          idle: 'idle',
          walk: pick('loopedInPlaceWalking', 'walking'),
          run: pick('loopedInPlaceRunning', 'running'),
        };
    if (fighting) {
      // Only the idle slot. A fighting *walk* does not exist in either pack, and inventing
      // one by playing the guard stance while the character is moving would slide a static
      // pose across the ground. The stance is what you stand in between punches.
      //
      // Applied after the drunk branch, so a drunk brawler still puts his fists up: the
      // stance is the more specific statement about what the character is doing right now.
      gait = { ...gait, idle: pick('fightingIdle', gait.idle) };
    }
  };
  resolveGait();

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
        finished.crossFadeTo(resume, LOCOMOTION_FADE_S, false);
      }
      oneShot = null;
    }
  };

  mixer.addEventListener('finished', onFinished as (event: unknown) => void);

  const chooseLocomotion = (speedMps: number): ClipName => {
    const moving = locomotion !== gait.idle;
    if (speedMps < (moving ? STOP_MOVING_MPS : START_MOVING_MPS)) {
      return gait.idle;
    }
    const running = locomotion === gait.run;
    const start = drunk ? START_DRUNK_RUNNING_MPS : START_RUNNING_MPS;
    const stop = drunk ? STOP_DRUNK_RUNNING_MPS : STOP_RUNNING_MPS;
    return speedMps >= (running ? stop : start) ? gait.run : gait.walk;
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

    get durations(): ReadonlyMap<ClipName, number> {
      return durations;
    },

    get drunk(): boolean {
      return drunk;
    },

    get fighting(): boolean {
      return fighting;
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

    release(): void {
      if (oneShot === null) {
        return;
      }
      // The same hand-back `onFinished` performs for a clip that ended on its own.
      const finished = actions.get(oneShot);
      const resume = actions.get(locomotion);
      if (resume !== undefined) {
        resume.reset().play();
        finished?.crossFadeTo(resume, LOCOMOTION_FADE_S, false);
      }
      oneShot = null;
    },

    hold(name: ClipName | null): boolean {
      if (name !== null && !actions.has(name)) {
        return false;
      }
      heldClip = name;
      return true;
    },

    addClips(extra: ReadonlyMap<ClipName, AnimationClip>): void {
      for (const [name, clip] of extra) {
        // First registration wins. Re-registering a live clip would build a second action
        // on the same track set, and two actions fighting over one bone is a twitch.
        if (!actions.has(name)) {
          register(name, clip);
        }
      }
      resolveGait();
    },

    setDrunk(next: boolean): void {
      drunk = next;
      resolveGait();
      // The change lands on the next `update`, which crossfades to the new gait clip like
      // any other locomotion change. Nothing is forced here, so switching mid-stride does
      // not snap the pose.
    },

    setFighting(next: boolean): void {
      fighting = next;
      resolveGait();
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
