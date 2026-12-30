/**
 * A road that is never quiet: the roar of all of it together, louder the more of it is close, and
 * a rush of air for each one that goes by at arm's length. The engines are in `sounds.ts`.
 */

import type { CueLoop } from '../audio/cue-player.js';
import type { Mixer } from '../audio/mixer.js';
import { clamp } from '../core/math.js';
import { noise, playSound, sound } from '../sights/sounds.js';
import type { FlowCar, HighwayFlow } from './highway.js';
import { isLarge } from './vehicles.js';

const HEARD_M = 150;
/** Within this one feels it. */
const RUSH_M = 13;
const RUSH_MPS = 9;
const RUSH_EVERY_S = 0.32;
const RUSH_S = 0.85;
const LOUDEST = 1.1;
const EVERY_S = 0.1;

const rush = (): Float32Array =>
  sound('highway-rush', RUSH_S, () => {
    const [low, high] = [noise(0.93), noise(0.6)];
    return (t) => {
      // It comes quickly, and goes with a longer and darker tail.
      const near = t < 0.26 ? (t / 0.26) ** 2 : Math.exp(-(t - 0.26) * 6.5);
      return (low() * 3.2 + high() * 0.5 * near) * near;
    };
  });

export interface HighwaySounds {
  update(deltaS: number, flow: HighwayFlow | null, x: number, z: number, headingRad: number): void;
  silence(): void;
}

export function createHighwaySounds(mixer: Mixer): HighwaySounds {
  let roar: CueLoop | null = null;
  let isOdd = false;
  let waitS = 0;
  let quietS = 0;
  const before = [new Map<FlowCar, number>(), new Map<FlowCar, number>()] as const;

  function silence(): void {
    roar?.stop(0.4);
    roar = null;
    before[0].clear();
    before[1].clear();
  }

  return {
    silence,
    update(deltaS, flow, x, z, headingRad): void {
      if (flow === null) {
        if (roar !== null) silence();
        return;
      }
      waitS -= deltaS;
      quietS -= deltaS;
      if (deltaS <= 0 || waitS > 0) return;
      waitS = EVERY_S;
      isOdd = !isOdd;
      const [were, are] = isOdd ? before : ([before[1], before[0]] as const);
      are.clear();
      let loud = 0;
      flow.each((car) => {
        const [dx, dz] = [car.x - x, car.z - z];
        const awayM = Math.hypot(dx, dz);
        if (awayM > HEARD_M) return;
        loud += (1 - awayM / HEARD_M) ** 2 * Math.min(1, car.speedMps / 18);
        if (awayM > RUSH_M) return;
        are.set(car, awayM);
        const wasM = were.get(car);
        // Past the nearest point, and only just.
        const parting = wasM === undefined ? 0 : (awayM - wasM) / EVERY_S;
        if (parting < RUSH_MPS || quietS > 0) return;
        quietS = RUSH_EVERY_S;
        const right = (-dx * Math.cos(headingRad) + dz * Math.sin(headingRad)) / Math.max(1, awayM);
        const size = isLarge(car.kind) ? 1.6 : 1;
        const gain = 0.13 * size * (1 - awayM / (RUSH_M * 1.25)) * Math.min(1.4, parting / 18);
        playSound(mixer, rush(), gain, clamp(right * 0.7, -0.7, 0.7));
      });
      const level = LOUDEST * (1 - Math.exp(-loud / 9));
      if (level < 0.02) {
        if (roar !== null) silence();
        return;
      }
      roar ??= mixer.cueLoop('ambTraffic', { strength: 1, fadeInS: 1 });
      roar.setGain(level, 0.4);
    },
  };
}
