/**
 * What the piano in the arcade plays: a rag of our own, struck strings, rendered between frames.
 * And one of its keys alone, for the stairs on the pier.
 */

import type { Mixer } from '../audio/mixer.js';
import type { Building } from '../sights/scene.js';

const RATE = 22050;
/** An eighth. */
const STEP_S = 0.17;
const BARS = 8;
export const PIANO_S = BARS * 8 * STEP_S + 0.9;

/** The right hand, sixteen bars of eighths in pairs of a key and how many of them it lasts. */
const RIGHT: readonly (readonly [key: number, eighths: number])[] = Object.freeze([
  [76, 1],
  [79, 1],
  [84, 2],
  [79, 1],
  [76, 2],
  [72, 1],
  [74, 1],
  [77, 1],
  [81, 2],
  [77, 1],
  [74, 2],
  [69, 1],
  [71, 1],
  [74, 1],
  [79, 2],
  [77, 1],
  [74, 2],
  [71, 1],
  [72, 1],
  [76, 2],
  [79, 1],
  [84, 3],
  [82, 1],
  [81, 1],
  [84, 1],
  [89, 2],
  [84, 1],
  [81, 2],
  [77, 1],
  [76, 1],
  [79, 1],
  [84, 2],
  [79, 1],
  [76, 2],
  [72, 1],
  [74, 1],
  [78, 1],
  [81, 2],
  [79, 1],
  [77, 2],
  [74, 1],
  [72, 1],
  [76, 1],
  [79, 1],
  [84, 1],
  [88, 1],
  [84, 3],
]);
/** The left hand strides: a low note, and a chord in the middle after it. */
const LEFT: readonly (readonly [low: number, high: number, ...chord: number[]])[] = Object.freeze([
  [48, 43, 60, 64, 67],
  [50, 45, 60, 62, 65],
  [43, 38, 59, 62, 65],
  [48, 43, 60, 64, 67],
  [41, 48, 60, 65, 69],
  [48, 43, 60, 64, 67],
  [50, 43, 59, 62, 66],
  [48, 48, 60, 64, 67],
]);

interface Struck {
  readonly key: number;
  readonly atS: number;
  readonly longS: number;
  readonly loud: number;
}
const NOTES: readonly Struck[] = Object.freeze(
  ((): Struck[] => {
    const out: Struck[] = [];
    let at = 0;
    for (const [key, eighths] of RIGHT) {
      out.push({ key, atS: at * STEP_S, longS: eighths * STEP_S, loud: 0.17 });
      at += eighths;
    }
    LEFT.forEach(([low, high, ...chord], bar) => {
      for (const [i, key] of [low, high].entries()) {
        out.push({ key, atS: (bar * 8 + i * 4) * STEP_S, longS: STEP_S * 1.6, loud: 0.17 });
        for (const one of chord)
          out.push({ key: one, atS: (bar * 8 + i * 4 + 2) * STEP_S, longS: STEP_S, loud: 0.07 });
      }
    });
    return out;
  })(),
);

let tune: Float32Array | null = null;

function strike(out: Float32Array, { key, atS, longS, loud }: Struck): void {
  const hz = 440 * 2 ** ((key - 69) / 12);
  const from = Math.round(atS * RATE);
  const count = Math.min(out.length - from, Math.round((longS + 0.35) * RATE));
  // Two strings to a key that have not been tuned for years.
  for (const [detune, share] of [
    [0.9975, 0.5],
    [1.003, 0.5],
  ] as const) {
    const step = (hz * detune * Math.PI * 2) / RATE;
    for (let i = 0; i < count; i += 1) {
      const t = i / RATE;
      const fall =
        Math.exp(-t * (2.6 + key * 0.03)) * (t > longS ? Math.exp(-(t - longS) * 16) : 1);
      const p = i * step;
      const wave =
        Math.sin(p) +
        0.5 * Math.sin(p * 2) * Math.exp(-t * 4) +
        0.3 * Math.sin(p * 3) * Math.exp(-t * 7) +
        0.16 * Math.sin(p * 5) * Math.exp(-t * 14);
      out[from + i] = (out[from + i] ?? 0) + wave * fall * loud * share * Math.min(1, i / 30);
    }
  }
}

export function* tunePiano(): Building<void> {
  if (tune !== null) return;
  const out = new Float32Array(Math.round(PIANO_S * RATE));
  for (const one of NOTES) {
    strike(out, one);
    yield;
  }
  tune = out;
}

export function playPiano(mixer: Mixer): void {
  if (tune !== null) mixer.speech(tune, RATE, { gain: 0.8, pan: -0.15 });
}

/** The key every step of the stairs is tuned from: the C in the middle. */
const MIDDLE = 60;
let middle: Float32Array | null = null;

export function tuneStairs(): void {
  if (middle !== null) return;
  middle = new Float32Array(Math.round(1.2 * RATE));
  strike(middle, { key: MIDDLE, atS: 0, longS: 0.8, loud: 0.3 });
}

/** The same string played faster or slower. A short one rings shorter, as it does in a piano. */
export function playKey(mixer: Mixer, key: number): void {
  if (middle === null) return;
  mixer.speech(middle, RATE * 2 ** ((key - MIDDLE) / 12), { gain: 0.8, pan: 0 });
}

/** One bit for each of so many keys that are down at a moment of the tune. */
export function keysDown(t: number, keys: number): number {
  let down = 0;
  for (const { key, atS, longS } of NOTES) {
    if (t < atS || t > atS + longS * 0.8) continue;
    down |= 1 << Math.max(0, Math.min(keys - 1, Math.round(((key - 38) / 51) * (keys - 1))));
  }
  return down;
}
