/** What the hall of 1896 sounds like: a waltz for four horns and a drum, voices, and splashes. */

import type { Mixer } from '../audio/mixer.js';
import { createMurmur, noise, playSound, sound } from '../sights/sounds.js';
import { BAND } from './baths-plan.js';

const BEAT_S = 0.385;
const BAR_S = BEAT_S * 3;
/** Half tones over the G under middle C, and how many beats each lasts. Written for this game. */
const TUNE: readonly (readonly (readonly [tone: number, beats: number])[])[] = Object.freeze([
  [[12, 2], [16, 1]], [[19, 2], [16, 1]], [[17, 1], [21, 1], [17, 1]], [[14, 3]],
  [[11, 2], [14, 1]], [[17, 2], [14, 1]], [[16, 1], [19, 1], [16, 1]], [[12, 3]],
]); // prettier-ignore
/** The low horn's note, and the two that answer it. */
const UNDER = Object.freeze([
  [0, 4, 7], [0, 4, 7], [5, 9, 12], [7, 11, 14], [7, 11, 14], [7, 11, 14], [0, 4, 7], [0, 4, 7],
] as const); // prettier-ignore

/** Brass, roughly: a wave with a corner in it that is brighter while the note is young. */
function horn(phase: number, bright: number): number {
  const p = phase - Math.floor(phase);
  const round = p < 0.5 ? 16 * p * (0.5 - p) : 16 * (p - 0.5) * (p - 1);
  return round * (1 - bright) + (p * 2 - 1) * bright;
}
const pitch = (tone: number): number => 196 * 2 ** (tone / 12);

export const BARS = TUNE.length;
export const waltzBar = (n: number): Float32Array =>
  sound(`baths-waltz-${n}`, BAR_S * 0.99, () => {
    const notes = TUNE[n]!;
    const [low, mid, high] = UNDER[n]!;
    const skin = noise(0.5);
    return (t) => {
      let out = 0;
      let from = 0;
      for (const [tone, beats] of notes) {
        const [at, lasts] = [t - from, beats * BEAT_S * 0.94];
        from += beats * BEAT_S;
        if (at < 0 || at > lasts) continue;
        const loud = Math.min(1, at * 40) * Math.min(1, (lasts - at) * 25) * (0.75 + 0.25 * Math.exp(-at * 6)); // prettier-ignore
        const wide = Math.sin(at * 34) * 0.012;
        out += horn(pitch(tone) * at + wide, 0.22 + 0.25 * Math.exp(-at * 9)) * loud * 0.26;
      }
      const beat = Math.floor(t / BEAT_S);
      const at = t - beat * BEAT_S;
      if (beat === 0) {
        out += horn((pitch(low) / 4) * at, 0.3) * Math.min(1, at * 50) * Math.exp(-at * 4) * 0.4;
        out += Math.sin(at * 380 * Math.exp(-at * 9)) * Math.exp(-at * 13) * 0.35;
      } else {
        const loud = Math.min(1, at * 60) * Math.exp(-at * 11) * 0.13;
        out += (horn((pitch(mid) / 1) * at, 0.25) + horn(pitch(high) * at, 0.25)) * loud;
        out += skin() * Math.exp(-at * 45) * 0.22;
      }
      return out * 0.8;
    };
  });

/** Out of nowhere, glass and iron: a chord that opens upwards, or closes. */
export const chime = (isComing: boolean): Float32Array =>
  sound(`baths-${isComing ? 'come' : 'go'}`, 3.4, () => {
    const tones = isComing ? [0, 7, 12, 16, 19, 24, 28] : [28, 24, 19, 16, 12, 7, 0];
    return (t) =>
      tones.reduce((out, tone, k) => {
        const at = t - k * 0.26;
        if (at < 0) return out;
        const f = pitch(tone + 12);
        return out + (Math.sin(at * f * 6.283) + Math.sin(at * f * 17.3) * 0.25) * Math.exp(-at * 2.2) * Math.min(1, at * 90) * 0.11; // prettier-ignore
      }, 0);
  });

export interface BathsSounds {
  /** While the hall stands and somebody is `awayM` from its band. */
  step(deltaS: number, x: number, z: number, isInside: boolean): void;
  stop(): void;
}

export function createBathsSounds(mixer: Mixer): BathsSounds {
  const voices = createMurmur(mixer, [
    ['ambPark', 0.5],
    ['wade', 0.25],
  ]);
  let leftS = 0;
  let bar = 0;
  let nextS = 3;
  return {
    step(deltaS, x, z, isInside): void {
      if (isInside) voices.start();
      else voices.stop();
      leftS -= deltaS;
      nextS -= deltaS;
      const away = Math.hypot(x - BAND.x, z - BAND.z);
      const near = (isInside ? 1 : 0.45) / (1 + (away / 26) ** 2);
      if (leftS <= 0) {
        leftS = Math.max(0, leftS + BAR_S);
        // The tune twice, and a bar or two to breathe.
        const at = bar % (BARS * 2 + 2);
        bar += 1;
        if (at < BARS * 2 && near > 0.03) playSound(mixer, waltzBar(at % BARS), near * 0.5);
      }
      if (nextS <= 0 && isInside) {
        nextS = 2.2 + ((bar * 7) % 5) * 0.7;
        mixer.cue('splash', { strength: 0.22, rate: 0.9 + (bar % 4) * 0.08 });
        if (bar % 3 === 0) mixer.cue('laugh', { strength: 0.25 });
      }
    },
    stop(): void {
      voices.stop();
      leftS = 0;
      bar = 0;
    },
  };
}
