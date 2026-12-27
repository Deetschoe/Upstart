/**
 * What a face is doing from moment to moment: blinking, glancing about, and acting.
 *
 * Quantised on purpose. Every change of face is a texture upload, so the state moves in a few
 * visible steps and reports when it has, rather than easing through a hundred that nobody at the
 * far end of the follow camera could tell apart.
 */

import type { FaceState } from './face-texture.js';
import type { CharacterLook, MouthShape } from './look.js';

export type Expression =
  'neutral' | 'happy' | 'talking' | 'eating' | 'hurt' | 'angry' | 'drunk' | 'dead';

interface Acting {
  readonly closure: number;
  readonly squint: number;
  /** `null` keeps the mouth the player chose. */
  readonly mouth: MouthShape | null;
  readonly open: number;
  /** How far, and how often a second, the mouth moves. */
  readonly chew: number;
  readonly rate: number;
  readonly browLift: number;
  readonly browScowl: number;
  readonly flush: number;
}

const ACTING: Readonly<Record<Expression, Acting>> = Object.freeze({
  neutral: {
    closure: 0,
    squint: 0,
    mouth: null,
    open: 0,
    chew: 0,
    rate: 0,
    browLift: 0,
    browScowl: 0,
    flush: 0,
  },
  happy: {
    closure: 0.12,
    squint: 0.55,
    mouth: 'grin',
    open: 0.15,
    chew: 0,
    rate: 0,
    browLift: 0.005,
    browScowl: -0.08,
    flush: 0.1,
  },
  talking: {
    closure: 0,
    squint: 0,
    mouth: null,
    open: 0.45,
    chew: 0.45,
    rate: 7,
    browLift: 0.002,
    browScowl: 0,
    flush: 0,
  },
  eating: {
    closure: 0.15,
    squint: 0.3,
    mouth: 'neutral',
    open: 0.2,
    chew: 0.2,
    rate: 5,
    browLift: 0.002,
    browScowl: 0,
    flush: 0.12,
  },
  hurt: {
    closure: 0.72,
    squint: 0.7,
    mouth: 'frown',
    open: 0.7,
    chew: 0,
    rate: 0,
    browLift: -0.006,
    browScowl: 0.4,
    flush: 0.22,
  },
  angry: {
    closure: 0.24,
    squint: 0.3,
    mouth: 'frown',
    open: 0.35,
    chew: 0,
    rate: 0,
    browLift: -0.008,
    browScowl: 0.5,
    flush: 0.12,
  },
  drunk: {
    closure: 0.46,
    squint: 0.1,
    mouth: 'smirk',
    open: 0.3,
    chew: 0.2,
    rate: 0.7,
    browLift: 0.006,
    browScowl: -0.2,
    flush: 0.42,
  },
  dead: {
    closure: 0,
    squint: 0,
    mouth: 'neutral',
    open: 0.4,
    chew: 0,
    rate: 0,
    browLift: 0.002,
    browScowl: -0.25,
    flush: 0,
  },
});

const BLINK_S = 0.17;
/** Turn of the head, in radians, for a glance to one side. */
const GLANCE_YAW = 0.2;
const MOUTH_STEPS = 4;

export interface ExpressionPlayer {
  set(expression: Expression, durationS?: number): void;
  /** Advances, and says whether the face has to be drawn again. */
  update(deltaS: number): boolean;
  face(look: CharacterLook): FaceState;
  /** Where the head is leaning, in radians on top of whatever the clip says. */
  readonly yaw: number;
  readonly pitch: number;
}

export function createExpressionPlayer(random: () => number = Math.random): ExpressionPlayer {
  let standing: Expression = 'neutral';
  let passing: Expression | null = null;
  let passingS = 0;
  let clockS = random() * 10;
  let blinkInS = 1 + random() * 3;
  let blinkS = 0;
  let glanceInS = 2 + random() * 3;
  let gazeX = 0;
  let gazeY = 0;
  let yaw = 0;
  let pitch = 0;
  let drawn = -1;

  const current = (): Expression => passing ?? standing;
  const lids = (): number => {
    if (blinkS <= 0) return 0;
    // Shut faster than it opens, in three drawn steps.
    const t = 1 - blinkS / BLINK_S;
    return t < 0.25 ? 0.6 : t < 0.65 ? 1 : 0.5;
  };
  const mouthStep = (): number => {
    const { open, chew, rate } = ACTING[current()];
    if (chew === 0) return Math.round(open * MOUTH_STEPS);
    // Two rates that do not divide: speech has a rhythm but not a metronome.
    const wave = 0.6 * Math.sin(clockS * rate * 6.283) + 0.4 * Math.sin(clockS * rate * 3.9 + 1);
    return Math.max(0, Math.round((open + chew * wave) * MOUTH_STEPS));
  };
  const expressionIds = Object.keys(ACTING);

  return {
    get yaw() {
      return yaw;
    },
    get pitch() {
      return pitch;
    },
    set(expression, durationS) {
      if (durationS === undefined) {
        standing = expression;
        // Dying interrupts whatever was being said; anything milder waits its turn.
        if (expression === 'dead') passing = null;
        return;
      }
      if (standing === 'dead') return;
      passing = expression;
      passingS = durationS;
    },
    update(deltaS) {
      clockS += deltaS;
      if (passing !== null) {
        passingS -= deltaS;
        if (passingS <= 0) passing = null;
      }
      const now = current();
      const still = now === 'dead';

      blinkS = Math.max(0, blinkS - deltaS);
      blinkInS -= deltaS;
      if (blinkInS <= 0) {
        blinkS = BLINK_S;
        // Now and then twice in a row, which is the difference between alive and on a timer.
        blinkInS = random() < 0.15 ? 0.3 : 2.2 + random() * 3.6;
      }
      glanceInS -= deltaS;
      if (glanceInS <= 0) {
        const away = gazeX === 0 && random() < 0.75;
        gazeX = away ? (random() < 0.5 ? -1 : 1) : 0;
        gazeY = away && random() < 0.3 ? 1 : 0;
        glanceInS = away ? 0.7 + random() * 1.4 : 2.2 + random() * 4;
      }
      if (now !== 'neutral' && now !== 'drunk') {
        gazeX = 0;
        gazeY = 0;
      }

      // The eyes arrive first and the head follows, slower and not as far.
      const follow = 1 - Math.exp(-deltaS * (now === 'drunk' ? 1.5 : 5));
      const sway = now === 'drunk' ? 0.12 * Math.sin(clockS * 1.3) : 0;
      const hang =
        now === 'drunk' ? 0.1 + 0.06 * Math.sin(clockS * 0.9) : now === 'hurt' ? 0.14 : 0;
      yaw += ((still ? 0 : gazeX * GLANCE_YAW + sway) - yaw) * follow;
      pitch += ((still ? 0 : hang - gazeY * 0.08) - pitch) * follow;
      if (Math.abs(yaw) < 1e-4) yaw = 0;
      if (Math.abs(pitch) < 1e-4) pitch = 0;

      const key =
        expressionIds.indexOf(now) +
        10 * (gazeX + 1) +
        100 * (gazeY + 1) +
        1000 * Math.round(lids() * 9) +
        100000 * mouthStep();
      if (key === drawn) return false;
      drawn = key;
      return true;
    },
    face(look) {
      const now = current();
      const acting = ACTING[now];
      return {
        closure: Math.max(acting.closure, lids()),
        squint: acting.squint,
        gazeX,
        gazeY,
        mouth: acting.mouth ?? look.mouth,
        mouthOpen: mouthStep() / MOUTH_STEPS,
        browLift: acting.browLift,
        browScowl: acting.browScowl,
        flush: acting.flush,
        knockedOut: now === 'dead',
      };
    },
  };
}
