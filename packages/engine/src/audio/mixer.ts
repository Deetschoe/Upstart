/**
 * The Web Audio adapter: decode once, play many, and never let a sound break the game.
 *
 * This is the only file in the engine that touches `AudioContext`, and it is deliberately the
 * dullest part of the audio layer — the decisions about *which* sound and *how fast* live in
 * `sfx.ts`, `motion-sound.ts` and `handbrake-sound.ts`, where they are testable in Node. What
 * is here is the part that cannot be: buffers, nodes and the browser's autoplay policy.
 *
 * ## Three rules
 *
 * **Silence is always an acceptable outcome.** A failed fetch, a codec the browser will not
 * decode, a context the user's browser refuses to resume — every one of them ends in a sound
 * that does not play, never in a throw. Audio is the one subsystem where degrading is strictly
 * better than reporting, because the game underneath it still works perfectly.
 *
 * **Nothing is heard before a gesture.** Browsers start an `AudioContext` suspended and will
 * not resume it except from a user gesture. The context is built at construction and resumed
 * from the first pointer or key event, which in this game is the same gesture that takes
 * pointer lock — so by the time anything can happen, sound is running.
 *
 * **Not a positional mixer.** No `PannerNode`, no distance model, no listener orientation.
 * Everything here is either the player's own body or the car they are sitting in, both of which
 * are at the ear by definition. When something in the world needs to sound like it is over
 * there, that is a `PannerNode` and a listener pose, and it is a change to this file rather
 * than a second one.
 */

import { SFX, SOUND_NAMES, type SoundName } from './sfx.js';

export interface PlayOptions {
  /** Seconds to wait before the sound starts. Scheduled on the audio clock, not a timer. */
  readonly delayS?: number;
  /** Playback rate. Moves pitch and duration together, which is the point of using it. */
  readonly rate?: number;
  /** Multiplier on the sound's catalogue gain. */
  readonly gain?: number;
}

export interface LoopOptions extends PlayOptions {
  /** Seconds to fade up from silence. `0` starts at full level. */
  readonly fadeInS?: number;
}

/** A sound that is playing. Every method is safe to call after it has stopped. */
export interface Sound {
  /**
   * @param smoothS Time constant for the change. Stepping a rate discontinuously on a running
   * buffer is audible as a click, so the default glides.
   */
  setRate(rate: number, smoothS?: number): void;
  setGain(gain: number, fadeS?: number): void;
  stop(fadeS?: number): void;
}

export interface Mixer {
  /** Resolves when every sound has been fetched and decoded, or given up on. */
  readonly ready: Promise<void>;
  /** One-shot. Returns `null` if the sound is not decoded yet, or if audio is unavailable. */
  play(name: SoundName, options?: PlayOptions): Sound | null;
  /**
   * Starts a loop, which keeps running until it is stopped.
   *
   * Unlike {@link play}, this waits for the buffer: a loop is a *state* — walking, driving —
   * and a state that failed to make a sound because a decode was 200 ms late would stay silent
   * for as long as it lasted. The handle is returned immediately and works either way.
   */
  loop(name: SoundName, options?: LoopOptions): Sound;
  /** Master level, `0`–`1`. Applied to everything, including loops already running. */
  setMasterGain(gain: number): void;
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  dispose(): void;
}

/** How quickly a rate change glides by default, as a `setTargetAtTime` time constant. */
const RATE_SMOOTH_S = 0.06;

/** A gain ramp of exactly zero is a step, and a step on a running buffer clicks. */
const MIN_FADE_S = 0.005;

const NOOP_SOUND: Sound = Object.freeze({
  setRate(): void {},
  setGain(): void {},
  stop(): void {},
});

/**
 * A mixer that makes no sound and never fails.
 *
 * Returned when there is no `AudioContext` — a headless test, an old browser, a hardened
 * embedding. Every caller in the runtime is written against this shape, so nothing needs a
 * null check at the call site.
 */
export function createSilentMixer(): Mixer {
  return {
    ready: Promise.resolve(),
    play: () => null,
    loop: () => NOOP_SOUND,
    setMasterGain: () => {},
    muted: false,
    setMuted: () => {},
    dispose: () => {},
  };
}

export function createMixer(): Mixer {
  if (typeof AudioContext === 'undefined') {
    return createSilentMixer();
  }

  const context = new AudioContext();
  const master = context.createGain();
  master.connect(context.destination);

  let masterGain = 1;
  let muted = false;
  let disposed = false;

  /**
   * One entry per sound, resolving to its buffer or to `null` if it could not be loaded.
   *
   * A promise rather than the buffer, so `loop` can wait on a decode without the caller
   * knowing there was one. Started immediately: the files total about 2 MB, they are served
   * from the same origin as everything else, and a fetch that overlaps the character GLB costs
   * nothing that is on the critical path to the first frame.
   */
  const buffers = new Map<SoundName, Promise<AudioBuffer | null>>();
  for (const name of SOUND_NAMES) {
    buffers.set(name, decode(SFX[name].url));
  }
  const decoded = new Map<SoundName, AudioBuffer>();

  async function decode(url: string): Promise<AudioBuffer | null> {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${String(response.status)}`);
      }
      return await context.decodeAudioData(await response.arrayBuffer());
    } catch (error: unknown) {
      // Warned once per file, at load, rather than on every attempt to play it: a missing
      // punch sound would otherwise print sixty lines a second while you punch.
      console.warn(`Sound unavailable, continuing without it: ${url}`, error);
      return null;
    }
  }

  const ready: Promise<void> = Promise.all(
    SOUND_NAMES.map(async (name) => {
      const buffer = await buffers.get(name);
      if (buffer !== null && buffer !== undefined) {
        decoded.set(name, buffer);
      }
    }),
  ).then(() => undefined);

  /**
   * Resumes the context on the first gesture of any kind.
   *
   * `once` on both listeners and both removed when either fires, so this costs one event
   * handler for the life of the page. `keydown` as well as `pointerdown` because the game is
   * playable from the keyboard alone and a player who never clicks should still hear it.
   */
  const wake = (): void => {
    window.removeEventListener('pointerdown', wake);
    window.removeEventListener('keydown', wake);
    void context.resume().catch(() => {
      // A browser that refuses to resume leaves a silent game, which is the fallback the whole
      // file is built around. There is nothing useful to do and nothing worth logging.
    });
  };
  window.addEventListener('pointerdown', wake, { once: true });
  window.addEventListener('keydown', wake, { once: true });

  function level(name: SoundName, gain: number | undefined): number {
    return SFX[name].gain * (gain ?? 1);
  }

  /** Wires a buffer through its own gain node and returns the handle that owns both. */
  function start(
    name: SoundName,
    buffer: AudioBuffer,
    options: LoopOptions,
    looping: boolean,
  ): Sound {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = looping;
    source.playbackRate.value = options.rate ?? 1;

    const gain = context.createGain();
    const target = level(name, options.gain);
    const at = context.currentTime + (options.delayS ?? 0);
    const fadeInS = options.fadeInS ?? 0;
    if (fadeInS > 0) {
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(target, at + fadeInS);
    } else {
      gain.gain.setValueAtTime(target, at);
    }

    source.connect(gain);
    gain.connect(master);
    source.start(at);

    let live = true;
    // One-shots free themselves; a loop only ends when it is stopped.
    source.onended = (): void => {
      live = false;
      source.disconnect();
      gain.disconnect();
    };

    return {
      setRate(rate: number, smoothS: number = RATE_SMOOTH_S): void {
        if (live) {
          source.playbackRate.setTargetAtTime(rate, context.currentTime, Math.max(smoothS, 1e-3));
        }
      },
      setGain(next: number, fadeS: number = 0.05): void {
        if (live) {
          const now = context.currentTime;
          // Anchored at the current value first: without it, a ramp scheduled over a previous
          // ramp starts from wherever the last `setValueAtTime` left the automation curve,
          // which is a jump.
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value, now);
          gain.gain.linearRampToValueAtTime(level(name, next), now + Math.max(fadeS, MIN_FADE_S));
        }
      },
      stop(fadeS: number = 0.05): void {
        if (!live) {
          return;
        }
        live = false;
        const now = context.currentTime;
        const over = Math.max(fadeS, MIN_FADE_S);
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + over);
        source.stop(now + over);
      },
    };
  }

  return {
    ready,

    play(name: SoundName, options: PlayOptions = {}): Sound | null {
      const buffer = decoded.get(name);
      if (disposed || buffer === undefined) {
        // Dropped rather than queued. A one-shot is a reaction to something that just happened,
        // and a punch sound that arrives once the decode finishes is a punch sound over the
        // wrong punch.
        return null;
      }
      return start(name, buffer, options, false);
    },

    loop(name: SoundName, options: LoopOptions = {}): Sound {
      const buffer = decoded.get(name);
      if (buffer !== undefined) {
        return disposed ? NOOP_SOUND : start(name, buffer, options, true);
      }

      // Not decoded yet. The handle is real from this line on and remembers what was asked of
      // it, so a caller can set a rate, or stop it, before it has made a sound.
      let inner: Sound | null = null;
      let stopped = false;
      let pendingRate = options.rate ?? 1;
      let pendingGain = options.gain ?? 1;

      void buffers.get(name)?.then((late) => {
        if (late === null || stopped || disposed) {
          return;
        }
        inner = start(name, late, { ...options, rate: pendingRate, gain: pendingGain }, true);
      });

      return {
        setRate(rate: number, smoothS?: number): void {
          pendingRate = rate;
          inner?.setRate(rate, smoothS);
        },
        setGain(gain: number, fadeS?: number): void {
          pendingGain = gain;
          inner?.setGain(gain, fadeS);
        },
        stop(fadeS?: number): void {
          stopped = true;
          inner?.stop(fadeS);
        },
      };
    },

    setMasterGain(gain: number): void {
      masterGain = Math.max(0, Math.min(1, gain));
      master.gain.setTargetAtTime(muted ? 0 : masterGain, context.currentTime, 0.02);
    },

    get muted(): boolean {
      return muted;
    },

    setMuted(next: boolean): void {
      muted = next;
      master.gain.setTargetAtTime(next ? 0 : masterGain, context.currentTime, 0.02);
    },

    dispose(): void {
      disposed = true;
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
      master.disconnect();
      void context.close().catch(() => {
        // Closing a context that is already closed throws, and there is nothing to recover.
      });
    },
  };
}
