/** What one hears of the ocean: it grows on the way there, and every wave has its own fall. */

import type { CueLoop } from '../audio/cue-player.js';
import type { Mixer } from '../audio/mixer.js';
import { noise, playSound, sound } from '../sights/sounds.js';
import { GAP, SITES, burstAt } from './breakers.js';
import { chance, smooth, type CoastNow } from './part.js';
import { LINES, brokeAt, washAt } from './surf.js';

const HEARD_M = 330;
const BURST_M = 85;

/** A line falls over, and the white water runs on for a while. */
const fall = (n: number): Float32Array =>
  sound(`coast-fall-${n}`, 3.4, () => {
    const [deep, wide] = [noise(0.985 - n * 0.004), noise(0.62 + n * 0.08)];
    return (t) => {
      const rise = smooth(0, 0.45, t) * (1 - smooth(0.7, 3.3, t));
      return rise * (deep() * 5.5 + wide() * 0.34 * (0.7 + 0.3 * Math.sin(t * 23 + n)));
    };
  });
/** And bursts on rock, with the drops that come down after it. */
const burst = (): Float32Array =>
  sound('coast-burst', 1.9, () => {
    const [deep, bright] = [noise(0.97), noise(0.25)];
    return (t) => {
      const drops = t > 0.6 && t < 1.7 ? 0.09 * (0.5 + 0.5 * Math.sin(t * 90 * (1 + t))) : 0;
      return deep() * 4 * Math.exp(-t * 4) + bright() * (0.4 * Math.exp(-t * 3.2) + drops * (1.7 - t)); // prettier-ignore
    };
  });
/** Under the rock it is a drum. */
const boom = (): Float32Array =>
  sound('coast-boom', 3, () => {
    const [deep, hiss] = [noise(0.985), noise(0.75)];
    let phase = 0;
    return (t) => {
      phase += (46 - t * 5) / 22050;
      const hit = smooth(0, 0.05, t) * Math.exp(-t * 1.5);
      const back = t > 0.32 ? Math.exp(-(t - 0.32) * 2.2) * 0.5 : 0;
      return Math.sin(phase * Math.PI * 2) * (hit + back) * 0.55 + deep() * (hit + back) * 4 + hiss() * 0.3 * Math.sin(Math.min(1, t / 2.6) * Math.PI); // prettier-ignore
    };
  });

export interface CoastSounds {
  step(now: Readonly<CoastNow>): void;
  stop(): void;
}

export function createCoastSounds(
  mixer: Mixer,
  isInTunnel: (x: number, z: number) => boolean,
): CoastSounds {
  let loop: CueLoop | null = null;
  const before = SITES.map(() => 0);
  const broke = Array.from({ length: LINES }, () => 0);
  return {
    step({ elapsedS, held, x, y, z }): void {
      if (held) return;
      const away = Math.hypot(Math.max(0, x - washAt(z)), y * 0.6);
      const near = 1 - smooth(12, HEARD_M, away);
      if (near <= 0.01) {
        loop?.stop();
        loop = null;
      } else {
        loop ??= mixer.cueLoop('ambWater', { strength: 1, rate: 0.72, fadeInS: 1.5 });
        loop.setGain(near ** 1.6);
      }
      const isUnder = isInTunnel(x, z) && y < 7;
      SITES.forEach((site, n) => {
        const since = burstAt(site, elapsedS);
        const isNew = since < before[n]! && since < 0.3;
        before[n] = since;
        if (!isNew) return;
        const m = Math.hypot(site.x - x, site.z - z);
        if (site === GAP) {
          if (isUnder) playSound(mixer, boom(), 0.85);
          return;
        }
        if (m < BURST_M) playSound(mixer, burst(), 0.34 * (1 - m / BURST_M) * (isUnder ? 0.4 : 1));
      });
      for (let line = 0; line < LINES; line += 1) {
        const since = brokeAt(line, z, elapsedS);
        const isNew = since >= 0 && since < 0.3 && broke[line]! < 0;
        broke[line] = since;
        if (isNew && near > 0.08 && !isUnder)
          playSound(mixer, fall(line % 3), 0.42 * near ** 1.4 * (0.75 + 0.25 * chance(line)));
      }
    },
    stop(): void {
      loop?.stop();
      loop = null;
    },
  };
}
