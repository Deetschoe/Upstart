/**
 * Holding the focus button: the camera leans towards somebody, the player turns to them, and two
 * buttons become two things to say.
 *
 * `people/` decides who is meant and how they take it. This decides when, points the camera, and
 * draws the marker.
 */

import { Vector3, type PerspectiveCamera } from 'three';

import type { PlayerVoice } from '../audio/player-voice.js';
import type { Situation } from '../audio/voice-lines.js';
import { key, picture } from '../hud/prompt-text.js';
import type { PadLabels } from '../input/gamepad.js';
import type { Tone } from '../people/greeting.js';
import { touchKey } from '../ui/touch-labels.js';
import type { FocusTarget, LayerStack } from './world-layer.js';

/** How long a tap of a greeting key focuses for, with nothing held down. */
const TAP_S = 1.8;
const CAMERA_RATE = 3.2;
const TURN_RAD_S = 7;
/** How far to one side of the player's back the other person is to be seen. */
const CLEAR_OF_BACK_M = 1;
const MOST_ASIDE_RAD = 0.42;
/** Standing on their toes, "towards them" swings about too fast to follow. */
const TOO_CLOSE_M = 0.9;
const STILL_MPS = 0.4;
/** Quicker than this and there is only time for a word in passing. */
const RUNNING_MPS = 3.4;
/** A turn of the camera that nobody here asked for was the player looking round. */
const LOOKED_RAD = 0.004;
const LOOK_PAUSE_S = 0.7;
const ANSWER_ANYWAY_S = 0.4;

const MARKER = `
<svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.6))">
<path d="M3 4 L13 15 L23 4" fill="none" stroke="#0d1119" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M3 4 L13 15 L23 4" fill="none" stroke="#f5f8fd" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export interface FocusFrame {
  readonly deltaS: number;
  /** On foot, on the ground, in the street, with nothing open. */
  readonly allowed: boolean;
  readonly held: boolean;
  readonly greet: boolean;
  readonly tease: boolean;
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly speedMps: number;
}

export interface FocusControlOptions {
  readonly container: HTMLElement;
  readonly camera: PerspectiveCamera;
  readonly follow: { readonly yawRad: number; easeYaw(targetRad: number, amount: number): void };
  readonly layers: () => Pick<LayerStack, 'focus' | 'address'> | null;
  readonly voice: Pick<PlayerVoice, 'say' | 'prepare' | 'talking'>;
  /** Turns the body to a heading. */
  readonly face: (headingRad: number) => void;
  readonly reduceMotion: () => boolean;
  /** Something was said to somebody. */
  readonly onAddress?: () => void;
}

export interface FocusControl {
  update(frame: FocusFrame): void;
  /** Places the marker. After the camera has been put where it is drawn from. */
  draw(): void;
  readonly active: boolean;
  /** What the buttons do just now, or `null` while nobody is being focused on. */
  prompt(pad: PadLabels | null): string | null;
  dispose(): void;
}

function shortest(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Where to look from: not straight along the line between the two, which puts the player's own
 * back in front of whoever they are talking to, but just off it, on the side the camera is on.
 */
export function besideYaw(yawRad: number, straightRad: number, distanceM: number): number {
  const aside = Math.min(MOST_ASIDE_RAD, Math.asin(Math.min(1, CLEAR_OF_BACK_M / distanceM)));
  return straightRad + (shortest(straightRad, yawRad) < 0 ? -aside : aside);
}

/** What to say: a hello first, then something nicer, and only a word when running past. */
export function wordsFor(
  tone: Tone,
  target: Pick<FocusTarget, 'greeted'> | null,
  speedMps: number,
  roll: number,
): Situation {
  if (target === null) return 'passing';
  if (tone === 'cheeky') return 'cheeky';
  if (speedMps > RUNNING_MPS) return 'passing';
  if (!target.greeted) return 'hello';
  return roll < 0.65 ? 'compliment' : 'reply';
}

export function createFocusControl(options: FocusControlOptions): FocusControl {
  const { container, camera, follow, layers, voice, face, reduceMotion } = options;
  const marker = document.createElement('div');
  marker.dataset['focusMarker'] = '';
  marker.style.cssText =
    'position:absolute;left:0;top:0;pointer-events:none;z-index:3;visibility:hidden;will-change:transform';
  marker.innerHTML = MARKER;
  container.append(marker);

  let target: FocusTarget | null = null;
  let active = false;
  let tapS = 0;
  let lookedS = 0;
  let yawBefore = 0;
  let bobS = 0;
  const at = new Vector3();

  const letGo = (): void => {
    if (active) layers()?.focus(null);
    active = false;
    target = null;
    tapS = 0;
  };

  const speak = (tone: Tone, speedMps: number): void => {
    const words = wordsFor(tone, target, speedMps, Math.random());
    const takesS = voice.say(words);
    // Still busy with the last thing they said. One at a time, like anybody else.
    if (takesS === 0 && voice.talking) return;
    options.onAddress?.();
    if (target !== null) layers()?.address(tone, takesS > 0 ? takesS : ANSWER_ANYWAY_S);
  };

  return {
    get active() {
      return active;
    },

    update(frame) {
      const { deltaS, allowed, held, greet, tease, x, z, headingRad, speedMps } = frame;
      if (!allowed) {
        letGo();
        return;
      }
      // Only a press on its own holds on for a while. Letting go of the button lets go.
      if (held) tapS = 0;
      else tapS = greet || tease ? TAP_S : Math.max(0, tapS - deltaS);
      if (!held && tapS === 0) {
        letGo();
        return;
      }
      const began = !active;
      active = true;
      bobS += deltaS;

      lookedS = Math.max(0, lookedS - deltaS);
      if (!began && Math.abs(shortest(yawBefore, follow.yawRad)) > LOOKED_RAD) {
        lookedS = LOOK_PAUSE_S;
        // Looking at somebody else is how somebody else is chosen.
        layers()?.focus(null);
      }
      const before = target;
      target = layers()?.focus(follow.yawRad + Math.PI) ?? null;
      if (began) voice.prepare(['hello', 'cheeky']);
      else if (before === null && target?.greeted === true) voice.prepare(['compliment']);

      if (target !== null) {
        const dx = target.x - x;
        const dz = target.z - z;
        if (Math.hypot(dx, dz) > TOO_CLOSE_M) {
          const towards = Math.atan2(dx, dz);
          if (lookedS === 0 && !reduceMotion()) {
            const aim = besideYaw(follow.yawRad, towards + Math.PI, Math.hypot(dx, dz));
            follow.easeYaw(aim, 1 - Math.exp(-CAMERA_RATE * deltaS));
          }
          if (speedMps < STILL_MPS) {
            const turn = shortest(headingRad, towards);
            const most = TURN_RAD_S * deltaS;
            face(headingRad + Math.min(most, Math.max(-most, turn)));
          }
        }
      }
      yawBefore = follow.yawRad;

      if (greet) speak('friendly', speedMps);
      else if (tease) speak('cheeky', speedMps);
    },

    draw() {
      const marked = target === null || target.speaking ? null : target;
      if (marked !== null) at.set(marked.x, marked.y + 0.12, marked.z).project(camera);
      if (marked === null || at.z > 1 || Math.abs(at.x) > 1 || Math.abs(at.y) > 1) {
        marker.style.visibility = 'hidden';
        return;
      }
      const left = (at.x * 0.5 + 0.5) * container.clientWidth;
      const top = (0.5 - at.y * 0.5) * container.clientHeight;
      const bob = reduceMotion() ? 0 : Math.sin(bobS * 5) * 2.5;
      marker.style.visibility = 'visible';
      marker.style.transform = `translate(${left.toFixed(1)}px,${(top + bob).toFixed(1)}px) translate(-50%,-100%)`;
    },

    prompt(pad) {
      if (!active) return null;
      if (pad !== null && touchKey(pad.south) !== null) {
        const who = target?.name ?? null;
        const words = `${key('touch:greet')}Hello ${key('touch:tease')}Cheeky`;
        return target === null ? 'Nobody near' : who === null ? words : `${who} ${words}`;
      }
      if (target === null) {
        return pad === null
          ? 'Nobody near'
          : `Nobody near ${key(pad.leftStickPress)}${picture('run', 'sprint')}`;
      }
      const words =
        pad === null
          ? `${key('G')}Hello ${key('H')}Cheeky`
          : `${key(pad.south)}Hello ${key(pad.west)}Cheeky`;
      return target.name === null ? words : `${target.name} ${words}`;
    },

    dispose() {
      letGo();
      marker.remove();
    },
  };
}
