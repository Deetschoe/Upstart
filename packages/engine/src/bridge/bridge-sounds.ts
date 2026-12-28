/** What one hears on the bridge: joints under the tyres, wind in the ropes, horns in the fog. */

import type { Mixer } from '../audio/mixer.js';
import { createMurmur, noise, playSound, sound } from '../sights/sounds.js';
import type { Step } from '../sights/scene.js';
import { ROPE_M } from './bridge-plan.js';

/** The front wheels go over a joint, and the back ones a moment later. */
const joint = (): Float32Array =>
  sound('bridge-joint', 0.3, () => {
    const rough = noise(0.75);
    const knock = (t: number, from: number): number =>
      t < from
        ? 0
        : (Math.sin((t - from) * 2 * Math.PI * 74) * 0.8 + rough() * 0.9) *
          Math.exp(-(t - from) * 38);
    return (t) => knock(t, 0) + knock(t, 0.115) * 0.8;
  });

const FOGHORN_S = 26;

export interface BridgeSounds {
  /**
   * `s` on the bridge, `null` off it. `wheelsMps` is how fast the player drives, 0 on foot, `fog` as
   * `wispsAt` has it and `shipAwayM` along its lane.
   */
  step(
    now: Readonly<Step>,
    s: number | null,
    wheelsMps: number,
    fog: number,
    shipAwayM: number,
  ): void;
  stop(): void;
}

export function createBridgeSounds(mixer: Mixer): BridgeSounds {
  const wind = createMurmur(mixer, [['ambWind', 0.55]]);
  let jointBefore = 0;
  let hornS = 4;
  let hasShipCalled = false;
  return {
    step(now, s, wheelsMps, fog, shipAwayM): void {
      if (s === null) {
        wind.stop();
        return;
      }
      wind.start();
      if (now.held) return;
      const at = Math.floor(s / ROPE_M);
      if (at !== jointBefore && wheelsMps > 3) {
        playSound(mixer, joint(), Math.min(0.42, 0.12 + wheelsMps * 0.011));
      }
      jointBefore = at;
      hornS -= now.deltaS;
      if (fog > 0.3 && hornS <= 0) {
        hornS = FOGHORN_S;
        // The one on the pier of the tower, and the higher one in the middle of the span.
        mixer.cue('foghorn', { strength: 0.6 * fog, rate: 0.78 });
        mixer.cue('foghorn', { strength: 0.35 * fog, rate: 1.05, delayS: 5.5 });
      }
      const isUnder = shipAwayM < 160;
      if (isUnder && !hasShipCalled) mixer.cue('foghorn', { strength: 0.7, rate: 0.6 });
      hasShipCalled = isUnder;
    },
    stop: wind.stop,
  };
}
