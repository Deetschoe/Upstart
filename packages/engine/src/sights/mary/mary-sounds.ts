/** The organ of St Mary's, from a pipe worked out once and played at many heights, and a match. */

import { noise, sound } from '../sounds.js';

const TABLE = 2048;
let pipe: Float32Array | null = null;

/** One turn of a pipe's wave: a strong root, and less and less of what lies over it. */
function pipeWave(): Float32Array {
  if (pipe !== null) return pipe;
  const table = new Float32Array(TABLE);
  const share = [1, 0.62, 0.34, 0.3, 0.12, 0.14, 0.05, 0.1];
  for (let i = 0; i < TABLE; i += 1) {
    const turn = (i / TABLE) * Math.PI * 2;
    table[i] = share.reduce((sum, loud, k) => sum + loud * Math.sin(turn * (k + 1)), 0) / 2.2;
  }
  pipe = table;
  return table;
}

/** Home, away, further, and home again. */
export const CHORDS: readonly (readonly number[])[] = Object.freeze([
  [73.42, 146.83, 220, 293.66, 369.99],
  [98, 196, 246.94, 293.66, 392],
  [110, 220, 277.18, 329.63, 440],
  [73.42, 146.83, 220, 369.99, 587.33],
]);
export const CHORD_S = 5.2;
const HELD_S = 1.5;

/** A held chord, and the church giving it back for another three seconds. */
export const chord = (which: number): Float32Array =>
  sound(`mary-chord-${String(which)}`, CHORD_S, () => {
    const wave = pipeWave();
    // Two pipes to a note, a hair apart, or it sounds like a telephone.
    const notes = (CHORDS[which] ?? []).flatMap((hz) => [hz * 0.9988, hz * 1.0012]);
    const at = notes.map((_, i) => (i * 389) % TABLE);
    const by = notes.map((hz) => (hz * TABLE) / 22050);
    return (t) => {
      let sum = 0;
      for (let i = 0; i < at.length; i += 1) {
        const place = ((at[i] ?? 0) + (by[i] ?? 0)) % TABLE;
        at[i] = place;
        sum += wave[place | 0] ?? 0;
      }
      const loud = t < HELD_S ? Math.min(1, t * 9) : 0.72 * Math.exp(-(t - HELD_S) * 1.25);
      return (sum / at.length) * loud;
    };
  });

export const match = (): Float32Array =>
  sound('mary-match', 0.7, () => {
    const hiss = noise(0.25);
    return (t) => {
      const scratch = t < 0.16 ? Math.sin((t / 0.16) * Math.PI) * 0.5 : 0;
      const flare = t > 0.14 ? Math.exp(-(t - 0.14) * 7) * 0.8 : 0;
      return hiss() * (scratch + flare);
    };
  });
