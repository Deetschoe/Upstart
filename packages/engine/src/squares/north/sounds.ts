/** What the northern places sound like, each worked out the first time it is wanted. */

import { noise, sound } from '../../sights/sounds.js';

/** A barrel drum as wide as a door: a thump that is felt, and its long low ring. */
export const taiko = (): Float32Array =>
  sound('taiko', 1.7, () => {
    const skin = noise(0.6);
    let phase = 0;
    return (t) => {
      phase += (62 + 48 * Math.exp(-t * 26)) / 22050;
      const body = Math.sin(phase * Math.PI * 2) * Math.exp(-t * 3.4);
      const over = Math.sin(phase * Math.PI * 2 * 1.59) * Math.exp(-t * 9) * 0.35;
      return (body + over + skin() * Math.exp(-t * 70) * 0.9) * 0.85;
    };
  });

/** Eight hundred nozzles let go at once. */
export const hiss = (): Float32Array =>
  sound('fog-hiss', 5.2, () => {
    const air = noise(0.15);
    return (t) => air() * 0.3 * Math.min(1, t * 1.6, (5.2 - t) * 0.5);
  });

/** Everybody in the flock has something to say. */
export const squawks = (): Float32Array =>
  sound('parrots', 1.9, () => {
    let phase = 0;
    const rasp = noise(0.2);
    return (t) => {
      const [one, which] = [t % 0.19, Math.floor(t / 0.19)];
      const loud = Math.sin(Math.min(1, one / 0.13) * Math.PI) ** 0.6 * (which % 4 === 3 ? 0 : 1);
      const pitch = 2100 + ((which * 733) % 900) - one * 4200;
      phase += pitch / 22050;
      const saw = 2 * (phase % 1) - 1;
      return loud * (saw * 0.3 + rasp() * 0.22) * (1 - t * 0.35);
    };
  });

/** Two dogs who were known all over town: a deep one, and then his friend. */
export const woofs = (): Float32Array =>
  sound('two-dogs', 1.5, () => {
    const throat = noise(0.45);
    let phase = 0;
    return (t) => {
      let out = 0;
      for (const [at, pitch, loud] of [[0, 210, 1], [0.3, 200, 0.9], [0.86, 370, 0.7], [1.08, 390, 0.7]] as const) {
        const s = t - at;
        if (s < 0 || s > 0.19) continue;
        phase += (pitch * (1.35 - s * 3.4)) / 22050;
        const saw = 2 * (phase % 1) - 1;
        out += (saw * 0.45 + throat() * 0.5) * loud * Math.sin((s / 0.19) * Math.PI) ** 0.5;
      }
      return out * 0.7;
    };
  }); // prettier-ignore
