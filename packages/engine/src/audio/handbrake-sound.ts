/**
 * The handbrake's one-shot-that-can-be-held, as a state machine over the key.
 *
 * The sound is a lock-up: tyres bite, then howl. Held down it has to *end* rather than loop,
 * because a howl on a loop is a siren — so it winds down instead, dropping in pitch and fading
 * out over the last stretch. And once it has ended it stays ended: the key is still down, and
 * a sound that restarted itself under a held finger would be the loop it was written to avoid.
 * Only a fresh press starts it again, which is exactly what the player asked for.
 *
 * Pure timing, no Web Audio. `mixer.ts` turns the rate and gain into node parameters.
 */

import { clamp } from '../core/math.js';

/**
 * How long the sound runs at full pitch before it begins winding down, in seconds.
 *
 * The clip is about a second and a half, and the bite is the front of it. Tapping the key —
 * which is what most handbrake use is — never reaches this, so a tap plays the sound as
 * recorded and the wind-down is a thing you only hear when you deserve it.
 */
export const HANDBRAKE_SUSTAIN_S = 0.9;

/** How long the wind-down takes once it starts. */
export const HANDBRAKE_DECAY_S = 0.8;

/**
 * Where the pitch ends up, as a playback rate.
 *
 * 0.55 is most of an octave down. Less than that and the wind-down is not audible as one; much
 * more and the tail turns into a growl that sounds like a different vehicle entirely.
 */
export const HANDBRAKE_END_RATE = 0.55;

/** Fade applied when the key is released early, in seconds. Short: this is a stop, not a tail. */
export const HANDBRAKE_RELEASE_FADE_S = 0.14;

export interface HandbrakeStep {
  /** Start the sound this frame, from the top. */
  readonly started: boolean;
  /** Stop it this frame, fading over `fadeS`. */
  readonly stopped: boolean;
  readonly fadeS: number;
  /** Playback rate and gain for a sound that is already running. Both `1` while sustaining. */
  readonly rate: number;
  readonly gain: number;
  /** Whether anything is sounding after this frame. */
  readonly sounding: boolean;
}

export interface HandbrakeSound {
  /** @param held Whether the handbrake key is down *this* frame. */
  step(deltaS: number, held: boolean): HandbrakeStep;
  /** Silence it and disarm the press, for leaving the car mid-skid. */
  cancel(): void;
}

const SILENT: HandbrakeStep = Object.freeze({
  started: false,
  stopped: false,
  fadeS: 0,
  rate: 1,
  gain: 1,
  sounding: false,
});

export function createHandbrakeSound(): HandbrakeSound {
  /** Seconds since the sound started, or `null` when nothing is playing. */
  let playedS: number | null = null;
  /**
   * Whether the current hold has already had its sound.
   *
   * This is the flag that makes "only plays again if they press it again" true: it is set when
   * the sound starts and cleared only by a release, so the wind-down cannot be followed by a
   * restart under the same finger.
   */
  let spent = false;
  let wasHeld = false;

  return {
    cancel(): void {
      playedS = null;
      spent = false;
      wasHeld = false;
    },

    step(deltaS: number, held: boolean): HandbrakeStep {
      const pressed = held && !wasHeld;
      wasHeld = held;

      if (!held) {
        spent = false;
        if (playedS !== null) {
          playedS = null;
          return { ...SILENT, stopped: true, fadeS: HANDBRAKE_RELEASE_FADE_S };
        }
        return SILENT;
      }

      if (pressed && !spent) {
        playedS = 0;
        spent = true;
        return { started: true, stopped: false, fadeS: 0, rate: 1, gain: 1, sounding: true };
      }

      if (playedS === null) {
        return SILENT;
      }

      playedS += deltaS;
      if (playedS <= HANDBRAKE_SUSTAIN_S) {
        return { started: false, stopped: false, fadeS: 0, rate: 1, gain: 1, sounding: true };
      }

      const through = clamp((playedS - HANDBRAKE_SUSTAIN_S) / HANDBRAKE_DECAY_S, 0, 1);
      if (through >= 1) {
        playedS = null;
        // No fade: the gain ramp below has already reached zero by the time this frame runs.
        return { ...SILENT, stopped: true, fadeS: 0 };
      }
      return {
        started: false,
        stopped: false,
        fadeS: 0,
        rate: 1 + (HANDBRAKE_END_RATE - 1) * through,
        gain: 1 - through,
        sounding: true,
      };
    },
  };
}
