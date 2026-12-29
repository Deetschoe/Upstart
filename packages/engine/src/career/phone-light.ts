/**
 * The light that falls on the phone and on the hand round it.
 *
 * Neither of them is in the scene. What the sun does to the street is worked out for them from the
 * same sun: how bright it is, how warm, from which side it comes for somebody looking that way,
 * and whether it is on the glass. After dark the screen is what lights the hand.
 *
 * It comes out as a few colours and numbers for the style sheet, in steps coarse enough that
 * standing still writes nothing at all.
 */

import { clamp } from '../core/math.js';
import type { HandLook } from '../runtime/world-layer.js';
import { isNight, solarPosition } from '../render/solar.js';

export interface PhoneLight {
  /** `0` in the middle of the night, `1` with the sun well up. */
  readonly day: number;
  /** `-1` for a sun on the left of whoever holds it, `1` on their right. */
  readonly side: number;
  /** `1` for a sun low behind them, which is the one that is seen in the glass. */
  readonly behind: number;
  /** `1` for a sun near the horizon, which is orange. */
  readonly low: number;
  readonly isIndoors: boolean;
}

type Rgb = readonly [number, number, number];

const DARK_RAD = -0.1;
const BRIGHT_RAD = 0.2;
/** Where the last of the orange has gone out of it. */
const PLAIN_RAD = 0.42;
/** Eight degrees, where the sun of the street has its full light too. */
const LOW_RAD = 0.14;
const STEPS = 12;

const DAYLIGHT: Rgb = [1, 1, 1];
const SUNSET: Rgb = [1.04, 0.87, 0.74];
/** Street lamps and a screen. Dark, and still a hand of the colour it is by day. */
const NIGHT: Rgb = [0.7, 0.64, 0.68];
const LAMPS: Rgb = [0.97, 0.92, 0.84];
const METAL: Rgb = [168, 172, 180];

const ramp = (from: number, to: number, value: number): number =>
  clamp((value - from) / (to - from), 0, 1);
const step = (value: number): number => Math.round(value * STEPS) / STEPS;
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const under = (paint: Rgb, light: Rgb, by = 1): Rgb => [
  paint[0] * light[0] * by,
  paint[1] * light[1] * by,
  paint[2] * light[2] * by,
];

/** Which of its three pictures the screen shows. */
export type WallSky = 'day' | 'dusk' | 'night';

export function skyOf(skyMs: number): WallSky {
  const { altitudeRad } = solarPosition(skyMs);
  return isNight(altitudeRad) ? 'night' : altitudeRad < LOW_RAD ? 'dusk' : 'day';
}

/** `headingRad` is the way they look, clockwise from north as the sun's own azimuth is. */
export function phoneLight(skyMs: number, headingRad: number, isIndoors: boolean): PhoneLight {
  const { altitudeRad, azimuthRad } = solarPosition(skyMs);
  const day = step(ramp(DARK_RAD, BRIGHT_RAD, altitudeRad));
  if (isIndoors) return { day, side: 0, behind: 0, low: 0, isIndoors };
  const off = azimuthRad - headingRad;
  const flat = Math.cos(altitudeRad) * day;
  return {
    day,
    side: step(Math.sin(off) * flat),
    behind: step(Math.max(0, -Math.cos(off)) * flat),
    low: step(day * (1 - ramp(0, PLAIN_RAD, altitudeRad))),
    isIndoors,
  };
}

function rgbOf(hex: string): Rgb {
  const full = /^#[\da-f]{3}$/i.test(hex) ? hex.replace(/[\da-f]/gi, '$&$&') : hex;
  const value = Number.parseInt(full.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
const css = (rgb: Rgb): string =>
  `rgb(${rgb.map((part) => String(Math.round(clamp(part, 0, 255)))).join(' ')})`;

const WHITE: Rgb = [255, 255, 255];
/** Skin in its own shadow is redder, and not only darker. */
const FLESH: Rgb = [0.74, 0.62, 0.58];
const CLOTH: Rgb = [0.66, 0.67, 0.72];

/** The custom properties of the style sheet, by name. */
export function lightStyle(light: PhoneLight, hand: HandLook): ReadonlyMap<string, string> {
  const { day, side, behind, low, isIndoors } = light;
  const sun = blend(NIGHT, blend(DAYLIGHT, SUNSET, low), day);
  const all = isIndoors ? LAMPS : sun;
  const skin = under(rgbOf(hand.skin), all);
  const cloth = under(rgbOf(hand.sleeve ?? hand.skin), all);
  const metal = under(METAL, all);
  const from = isIndoors ? 0.35 : 0.25 + 0.45 * day;
  return new Map([
    ['--gph-skin', css(skin)],
    ['--gph-skin-lit', css(blend(skin, WHITE, 0.1 + 0.12 * from))],
    ['--gph-skin-dim', css(under(skin, FLESH))],
    ['--gph-nail', css(blend(skin, under([255, 226, 218], all), 0.42))],
    ['--gph-cloth', css(cloth)],
    ['--gph-cloth-lit', css(blend(cloth, WHITE, 0.12))],
    ['--gph-cloth-dim', css(under(cloth, CLOTH))],
    ['--gph-metal', css(metal)],
    ['--gph-metal-lit', css(blend(metal, WHITE, 0.35 + 0.45 * from))],
    ['--gph-metal-dim', css(under(metal, [0.46, 0.47, 0.5]))],
    ['--gph-side', side.toFixed(2)],
    ['--gph-left', (Math.max(0, -side) * 0.5).toFixed(2)],
    ['--gph-right', (Math.max(0, side) * 0.5).toFixed(2)],
    ['--gph-glare', (isIndoors ? 0.45 : 0.2 + 0.25 * day + 0.55 * behind).toFixed(2)],
    ['--gph-glow', (isIndoors ? 0 : 0.6 * (1 - day)).toFixed(2)],
  ]);
}
