/**
 * The `Q` state machine: which swing to play, when, and when a hit lands.
 *
 * Split out of the runtime because it is the one piece of combat that is pure timing. It
 * touches no scene, no animator and no controller — it takes the two input signals and the
 * clip lengths and says what should happen, which is what makes it testable at all.
 *
 * Three rules, in order of how much they matter:
 *
 * 1. **A swing cannot be interrupted.** Not by another press, not by a held key. Mashing used
 *    to restart the clip from frame one, which is a character who winds up over and over and
 *    never actually hits anybody. You cannot punch out of a punch, so the input has nowhere
 *    to go but into the queue.
 * 2. **Presses queue.** A press thrown away mid-swing is a press the player has to time, and
 *    timing an animation you cannot see the end of is guesswork. So it is buffered and spends
 *    itself the instant the swing ends: tapping repeatedly chains jab into jab with no gap.
 *    The buffer is one deep — it remembers that you asked, not how many times.
 * 3. **Holding continues into the combo.** Read only at a swing boundary, so a tap can never
 *    be mistaken for a hold no matter how the frame lands, and the *first* press always
 *    throws a plain jab with zero latency. Hold through the end of that jab and it rolls into
 *    `punchCombo`, and keeps rolling for as long as the key is down.
 */

export type SwingClip = 'punch' | 'punchCombo';

export interface SwingDurations {
  /**
   * Length of the jab. Doubles as the interval between contacts inside a longer swing: the
   * combo is a sequence of punches in one clip, so it lands one hit per jab rather than one
   * hit total. Without that, holding would be strictly worse than tapping — two seconds of
   * animation for a single point of damage.
   */
  readonly punchS: number;
  /** Length of the combo, or `null` on a character exported without one. */
  readonly comboS: number | null;
}

/** What the frame should do. Both fields are false/null on the overwhelming majority of them. */
export interface CombatStep {
  /** The swing that begins this frame, or `null` if none does. */
  readonly started: { readonly clip: SwingClip; readonly durationS: number } | null;
  /** Whether a hit lands this frame. Always true on the frame a swing starts. */
  readonly contact: boolean;
}

export interface Combat {
  /**
   * @param pressed The press edge — true for exactly one frame per keypress.
   * @param held Whether the key is still down, which is a different question.
   */
  step(elapsedS: number, pressed: boolean, held: boolean, durations: SwingDurations): CombatStep;
  /** Abandon the current swing and the queued press. For when something else takes the body
   * over — a jump, a death — and there is no longer a swing on screen to protect. */
  cancel(): void;
  readonly swinging: boolean;
}

const NOTHING: CombatStep = Object.freeze({ started: null, contact: false });

export function createCombat(): Combat {
  let swinging = false;
  let queued = false;
  let endsAtS = 0;
  let nextContactAtS = 0;

  function begin(elapsedS: number, clip: SwingClip, durations: SwingDurations): CombatStep {
    // The combo falls back to the jab rather than to silence: the female pack has no
    // `punchCombo`, and holding `Q` as her should still throw punches.
    const resolved: SwingClip = clip === 'punchCombo' && durations.comboS === null ? 'punch' : clip;
    const durationS =
      resolved === 'punchCombo' ? (durations.comboS ?? durations.punchS) : durations.punchS;
    swinging = true;
    endsAtS = elapsedS + durationS;
    nextContactAtS = elapsedS + durations.punchS;
    return { started: { clip: resolved, durationS }, contact: true };
  }

  return {
    get swinging() {
      return swinging;
    },

    cancel(): void {
      swinging = false;
      queued = false;
    },

    step(elapsedS: number, pressed: boolean, held: boolean, durations: SwingDurations): CombatStep {
      if (pressed) {
        queued = true;
      }

      if (swinging) {
        if (elapsedS < endsAtS) {
          // Rule 1. This branch is the entire feature.
          if (elapsedS >= nextContactAtS) {
            nextContactAtS += durations.punchS;
            return { started: null, contact: true };
          }
          return NOTHING;
        }
        swinging = false;
        if (held) {
          queued = false; // Held wins outright; the buffered press is the same key.
          return begin(elapsedS, 'punchCombo', durations);
        }
      }

      if (queued) {
        queued = false;
        return begin(elapsedS, 'punch', durations);
      }
      return NOTHING;
    },
  };
}
