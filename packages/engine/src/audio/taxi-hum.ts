/** The electric one. An engine recording played fast is still an engine; this is a motor. */

import type { CueLoop } from './cue-player.js';
import type { Mixer } from './mixer.js';

export interface TaxiHum {
  /** @param robot The nearest robotaxi, or `null` for none in earshot. */
  update(robot: { readonly x: number; readonly z: number; readonly speedMps: number } | null): void;
  silence(): void;
}

export function createTaxiHum(mixer: Mixer): TaxiHum {
  let hum: CueLoop | null = null;
  function silence(): void {
    hum?.stop(0.4);
    hum = null;
  }
  return {
    update(robot) {
      if (robot === null) {
        silence();
        return;
      }
      hum ??= mixer.cueLoop('taxiHum', { at: robot, strength: 0.4, fadeInS: 0.3 });
      hum.setAt(robot.x, robot.z);
      hum.setGain(0.35 + Math.min(1, robot.speedMps / 11) * 0.65);
      hum.setRate(0.8 + Math.min(1, robot.speedMps / 13) * 0.6, 0.2);
    },
    silence,
  };
}
