/** What a kitchen sounds like when somebody plays with it. */

import { noise, sound } from '../../sights/sounds.js';

const TURN = Math.PI * 2;

/** Something wet meets something hot. */
export const sizzle = (): Float32Array =>
  sound('eats-sizzle', 1.5, () => {
    const hiss = noise(0.1);
    const spit = noise(0.96);
    return (t) => hiss() * (0.16 + Math.max(0, spit()) * 3) * Math.exp(-t * 1.7);
  });

/** Dough, a hand, a hot wall. */
export const slap = (): Float32Array =>
  sound('eats-slap', 0.22, () => {
    const skin = noise(0.55);
    return (t) => skin() * Math.exp(-t * 38) * 1.4 + Math.sin(TURN * 120 * t) * Math.exp(-t * 26) * 0.5; // prettier-ignore
  });

/** Struck metal: a bell when it is high and long, a pan when it is neither. */
export const clang = (hz: number, lastsS: number): Float32Array =>
  sound(`eats-clang-${String(hz)}-${String(lastsS)}`, lastsS, () => {
    return (t) => [1, 2.76, 5.4].reduce((all, by, i) => all + (Math.sin(TURN * hz * by * t) * Math.exp(-t * (4 + i * 5) / lastsS)) / (i + 2.2), 0); // prettier-ignore
  });

/** A blade through something with a crust, onto a board. */
export const chop = (): Float32Array =>
  sound('eats-chop', 0.18, () => {
    const crust = noise(0.35);
    return (t) => crust() * Math.exp(-t * 60) + Math.sin(TURN * 210 * t) * Math.exp(-t * 42) * 0.6;
  });

/** Out of a tap, a pot or a jug. */
export const pour = (): Float32Array =>
  sound('eats-pour', 1.3, () => {
    const water = noise(0.4);
    return (t) => water() * 0.4 * Math.sin(Math.PI * Math.min(1, t / 1.3)) * (0.7 + 0.3 * Math.sin(TURN * (9 + t * 6) * t)); // prettier-ignore
  });

/** Three tunes nobody has the rights to but us: half steps above low C, and how fast they go. */
const TUNES = [
  { beatsPerS: 3, notes: [12, 16, 19, 21, 24, 21, 19, 16, 17, 21, 24, 26, 24, 21, 19, 14], bass: [0, 0, 5, 7] }, // prettier-ignore
  { beatsPerS: 6.4, notes: [12, 12, 15, 16, 19, 16, 21, 19, 17, 17, 21, 24, 22, 21, 19, 16], bass: [0, 5, 0, 7] }, // prettier-ignore
  { beatsPerS: 5, notes: [24, 23, 24, 19, 16, 19, 12, 12, 21, 20, 21, 17, 14, 17, 7, 11], bass: [0, 9, 5, 7] }, // prettier-ignore
] as const;

/** Plucked, with a bass under it, through a loudspeaker that was good in 1962. */
export const jukebox = (which: number): Float32Array => {
  const { beatsPerS, notes, bass } = TUNES[which % TUNES.length] ?? TUNES[0];
  return sound(`eats-jukebox-${String(which)}`, 8.2, () => {
    const hz = (half: number): number => 130.8 * 2 ** (half / 12);
    const brush = noise(0.2);
    return (t) => {
      const beat = t * beatsPerS;
      const inBeat = (beat % 1) / beatsPerS;
      const lead = hz(notes[Math.floor(beat) % notes.length] ?? 12) * 2;
      const low = hz(bass[Math.floor(beat / 4) % bass.length] ?? 0);
      const inBar = (beat % 2) / beatsPerS;
      return (
        (Math.sin(TURN * lead * t) + Math.sin(TURN * lead * 2 * t) * 0.35) * Math.exp(-inBeat * 5) * 0.3 + // prettier-ignore
        Math.sin(TURN * low * t) * Math.exp(-inBar * 3) * 0.42 +
        brush() * Math.exp(-inBeat * 40) * (Math.floor(beat) % 2 === 1 ? 0.5 : 0.15)
      );
    };
  });
};
