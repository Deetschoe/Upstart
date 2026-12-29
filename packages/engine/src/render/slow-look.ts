/**
 * What slowed time looks like: the colour drains, all but the reds, and the edges close in.
 *
 * It is a few lines in the step that finishes the picture anyway, in either look and with the
 * effects given up, so it costs no pass and the menus and the signs, which are not in the picture,
 * keep their colours. The reds stay because they are what matters on a street: brake lights, a
 * signal, a siren, and the bridge.
 *
 * Going in, a ring runs out from the middle of the screen and bends what it passes over; coming
 * out it runs back. Not under reduced motion.
 */

import { Vector4 } from 'three';

/** How long the ring is under way. Longer than the change itself, so it is seen to leave. */
export const RING_IN_S = 0.75;
export const RING_OUT_S = 0.5;
/** Past the corner of a wide screen, in heights of it. */
const RING_FAR = 1.25;

/**
 * Shared by reference with every material that finishes a picture, as `CITY_UNIFORMS` is.
 *
 * `slow` is how far in, how wide the ring is, how strong it is, and the width of the screen over
 * its height. `pace` is the speed of the world, for a sky that a look moves by itself and for
 * what is timed by the world's seconds and should not be, see `places/door-fade.ts`.
 */
export const SLOW_LOOK = { slow: { value: new Vector4(0, 0, 0, 1) }, pace: 1 };

export const SLOW_GLSL = /* glsl */ `
uniform vec4 slow;
float slowRing(vec2 uv) {
  float away = (length((uv - 0.5) * vec2(slow.w, 1.0)) - slow.y) / 0.11;
  return slow.z * exp(-away * away);
}
/** Where to read the picture: the ring is a lens. */
vec2 slowAt(vec2 uv) {
  if (slow.z <= 0.0) return uv;
  vec2 off = uv - 0.5;
  return uv - off * (0.05 * slowRing(uv) / max(length(off), 0.08));
}
/** Of what the eye gets, not of light. */
vec3 slowed(vec3 shown, vec2 uv) {
  if (slow.x + slow.z <= 0.0) return shown;
  float grey = dot(shown, vec3(0.2126, 0.7152, 0.0722));
  // How red for how bright it is, so that a red car is one at night as well, and brick never is.
  // Blue counts for less, because the night puts some on everything.
  float over = shown.r - max(shown.g, shown.b * 0.6);
  float red = smoothstep(0.52, 0.64, over / max(shown.r, 0.05)) * smoothstep(0.05, 0.13, over);
  // Silver rather than ash: the shade a little blue, as on a day before rain.
  vec3 drained = mix(vec3(grey), shown, 0.24) + vec3(-0.012, 0.0, 0.016) * (1.0 - grey);
  vec3 seen = clamp(mix(drained, shown, red), 0.0, 1.0);
  // Contrast from the lights down to the middle. The dark is dark enough at night.
  seen = mix(seen, seen * seen * (3.0 - 2.0 * seen), 0.42 * smoothstep(0.05, 0.5, grey));
  vec2 off = (uv - 0.5) * vec2(mix(1.0, slow.w, 0.35), 1.0);
  seen *= 1.0 - 0.52 * smoothstep(0.16, 0.95, dot(off, off) * 1.6);
  return mix(shown, seen, slow.x) + slowRing(uv) * 0.09;
}`;

export interface SlowLookFrame {
  readonly realS: number;
  /** `SlowTime.on` and `SlowTime.amount`. */
  readonly on: boolean;
  readonly amount: number;
  readonly pace: number;
  /** Width over height. */
  readonly aspect: number;
  /** Reduced motion: no ring. */
  readonly still: boolean;
}

export interface SlowLook {
  update(frame: SlowLookFrame): void;
  /** Gives the picture its colours back, for whoever draws with it next. */
  dispose(): void;
}

export function createSlowLook(): SlowLook {
  const slow = SLOW_LOOK.slow.value;
  let wasOn = false;
  /** How much of the ring's way is behind it. `1` is gone. */
  let way = 1;

  return {
    update({ realS, on, amount, pace, aspect, still }): void {
      if (on !== wasOn) {
        wasOn = on;
        // Turned round half way it runs back from where it is.
        way = 1 - way;
      }
      way = Math.min(1, way + realS / (on ? RING_IN_S : RING_OUT_S));
      const out = on ? way : 1 - way;
      const strength = still || way >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(way));
      slow.set(amount, out * RING_FAR, strength, aspect);
      SLOW_LOOK.pace = pace;
    },
    dispose(): void {
      slow.set(0, 0, 0, 1);
      SLOW_LOOK.pace = 1;
    },
  };
}
