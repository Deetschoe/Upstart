/** A dog's opinion of a horn: two short barks, worked out once. */

import { noise, sound } from '../sights/sounds.js';

const AFTER_S = 0.3;
const BARKS = [
  { atS: AFTER_S, lastsS: 0.15, hz: 390 },
  { atS: AFTER_S + 0.27, lastsS: 0.19, hz: 345 },
] as const;

/** It takes a moment to think of it, so the beginning is silence. */
export const woof = (): Float32Array =>
  sound('dog-woof', 0.85, () => {
    const breath = noise(0.45);
    let phase = 0;
    let round = 0;
    return (t) => {
      const one = BARKS.find(({ atS, lastsS }) => t >= atS && t < atS + lastsS);
      if (one === undefined) return 0;
      const share = (t - one.atS) / one.lastsS;
      // Up into it and down out of it: that jump in the pitch is what makes it a bark.
      phase += (one.hz * (0.8 + 0.75 * Math.sin(Math.min(1, share * 1.25) * Math.PI))) / 22050;
      const throat = 2 * (phase % 1) - 1;
      round += (Math.tanh(throat * 1.8 + breath() * 1.5) - round) * 0.34;
      return round * Math.min(1, share / 0.07) * (1 - share) ** 0.8 * 0.8;
    };
  });
