/**
 * What is wrong with a second-hand car, once somebody drives it. All of it was in the advert, for
 * whoever read that twice.
 */

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Car } from '../traffic/driving.js';
import { playMarketSound } from './market-sounds.js';
import type { UsedFault } from './used-models.js';

/** To the left, for as long as it rolls. */
const PULL_RAD_PER_S = 0.055;
const PULL_FROM_MPS = 3;
const COUGH_EVERY_S = Object.freeze([7, 19] as const);
const COUGH_S = 0.55;
/** What is left of the speed after a second of it. */
const COUGH_KEEPS = 0.35;
const COUGH_FROM_MPS = 4;
/** Further round than this the wheel touches a wire. */
const HONK_STEER_RAD = 0.26;
const HONK_AGAIN_S = 2.5;
const HOP_RAD = 0.13;
const HOPS = 4;
const HOP_S = 0.34;

export interface Faults {
  update(frame: WorldFrame, car: Car, fault: UsedFault | undefined): void;
  /** The player has sounded their horn. */
  honked(fault: UsedFault | undefined): void;
}

export function createFaults(host: WorldHost, random: () => number = Math.random): Faults {
  const nextCough = (): number =>
    COUGH_EVERY_S[0] + random() * (COUGH_EVERY_S[1] - COUGH_EVERY_S[0]);
  let coughInS = nextCough();
  let coughingS = 0;
  let quietS = 0;
  let hopsLeft = 0;
  let hopInS = 0;

  function cough(deltaS: number, speedMps: number): void {
    if (coughingS > 0) {
      coughingS -= deltaS;
      host.slowRide?.(COUGH_KEEPS ** deltaS);
      return;
    }
    if (speedMps < COUGH_FROM_MPS) return;
    coughInS -= deltaS;
    if (coughInS > 0) return;
    coughInS = nextCough();
    coughingS = COUGH_S;
    playMarketSound('cough');
    host.push?.('ride', 0, 0, 0, 0.035);
  }

  return {
    update({ deltaS }, car, fault): void {
      if (fault === 'pulls' && car.speedMps > PULL_FROM_MPS) {
        host.push?.('ride', 0, 0, PULL_RAD_PER_S * deltaS, 0);
      }
      if (fault === 'coughs') cough(deltaS, car.speedMps);
      if (fault === 'honks') {
        quietS -= deltaS;
        if (quietS <= 0 && car.speedMps > 2 && Math.abs(car.steerRad) > HONK_STEER_RAD) {
          quietS = HONK_AGAIN_S;
          host.mixer.horn({ hz: 392, gain: 0.3, beeps: 1, lengthS: 0.4 });
        }
      }
      if (hopsLeft === 0) return;
      hopInS -= deltaS;
      if (hopInS > 0) return;
      hopInS = HOP_S;
      hopsLeft -= 1;
      playMarketSound('hop');
      host.push?.('ride', 0, 0, 0, hopsLeft % 2 === 0 ? HOP_RAD : -HOP_RAD);
    },
    honked(fault): void {
      if (fault !== 'hops' || hopsLeft > 0) return;
      hopsLeft = HOPS;
      hopInS = 0;
    },
  };
}
