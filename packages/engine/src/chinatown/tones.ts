/** What Chinatown sounds like, all of it worked out here: a drum, a cymbal, two strings, a crack. */

import { noise, sound } from '../sights/sounds.js';

const TURN = Math.PI * 2;

/** The big drum of a lion dance. `rim` is the stick on the wood of it. */
export const drum = (rim = false): Float32Array =>
  sound(rim ? 'ct-rim' : 'ct-drum', rim ? 0.12 : 0.55, () => {
    const skin = noise(0.5);
    if (rim) return (t) => (Math.sin(TURN * 740 * t) * 0.6 + skin()) * Math.exp(-t * 60);
    let phase = 0;
    let last = 0;
    return (t) => {
      phase += TURN * (62 + 90 * Math.exp(-t * 26)) * (t - last);
      last = t;
      return Math.sin(phase) * Math.exp(-t * 8) + skin() * Math.exp(-t * 70) * 0.7;
    };
  });

/** Two plates of brass, clapped and choked. */
export const cymbal = (): Float32Array =>
  sound('ct-cymbal', 0.7, () => {
    const hiss = noise(0.02);
    const parts = [521, 843, 1187, 1733, 2411, 3527];
    return (t) => {
      const ring = parts.reduce((all, hz, i) => all + Math.sin(TURN * hz * t + i) / (i + 2), 0);
      return (ring * 0.5 + hiss() * 0.6) * Math.exp(-t * 6);
    };
  });

/** A phrase on two strings and a snake skin: half steps above D, and how many beats each. */
const PHRASES = [
  [[7, 2], [9, 1], [12, 1], [14, 3], [12, 1], [9, 1], [7, 1], [4, 2], [2, 4]], // prettier-ignore
  [[14, 1], [16, 1], [14, 1], [12, 1], [9, 2], [12, 2], [7, 3], [9, 1], [7, 4]], // prettier-ignore
  [[0, 2], [2, 1], [4, 1], [7, 4], [9, 1], [7, 1], [4, 1], [2, 1], [0, 4]], // prettier-ignore
] as const;
export const PHRASE_S = 9.6;

/** Nobody's tune, on the five notes everybody's tune is made of. */
export const erhu = (which: number): Float32Array => {
  const notes = PHRASES[which % PHRASES.length] ?? PHRASES[0];
  const beat = PHRASE_S / 16.6;
  return sound(`ct-erhu-${String(which % PHRASES.length)}`, PHRASE_S, () => {
    const bow = noise(0.3);
    let phase = 0;
    let last = 0;
    let pitch: number = notes[0][0];
    return (t) => {
      let from = 0;
      let index = 0;
      while (index < notes.length - 1 && t >= from + (notes[index]?.[1] ?? 1) * beat) {
        from += (notes[index]?.[1] ?? 1) * beat;
        index += 1;
      }
      const [note, beats] = notes[index] ?? notes[0];
      const [inNote, long] = [t - from, beats * beat];
      // Slides into every note, and trembles once it is there.
      pitch += (note - pitch) * Math.min(1, (t - last) * 26);
      const shake = Math.sin(TURN * 5.6 * t) * 0.22 * Math.min(1, inNote * 2.2);
      phase += TURN * 293.7 * 2 ** ((pitch + shake) / 12) * (t - last);
      last = t;
      const press = Math.min(1, inNote * 9) * Math.min(1, Math.max(0, long - inNote) * 7) * 0.72 + 0.2; // prettier-ignore
      const end = Math.min(1, Math.max(0, PHRASE_S - t) * 2);
      const string = [1, 0.62, 0.5, 0.2, 0.24, 0.1].reduce((all, much, i) => all + Math.sin(phase * (i + 1)) * much, 0); // prettier-ignore
      return (string * 0.26 + bow() * 0.05) * press * end;
    };
  });
};

/** A thin biscuit, between two thumbs. */
export const crack = (): Float32Array =>
  sound('ct-crack', 0.16, () => {
    const dry = noise(0.12);
    return (t) => dry() * (Math.exp(-t * 90) + (t > 0.035 ? Math.exp(-(t - 0.035) * 120) : 0));
  });

/** Water at a hundred degrees, under a lid. */
export const bubble = (): Float32Array =>
  sound('ct-bubble', 1.6, () => {
    const wet = noise(0.7);
    return (t) => {
      const pop = (t * 13 + Math.sin(t * 31) * 0.3) % 1;
      return (Math.sin(TURN * (190 + 240 * pop) * t) * Math.exp(-pop * 5) * 0.4 + wet() * 0.3) * Math.min(1, (1.6 - t) * 3); // prettier-ignore
    };
  });
