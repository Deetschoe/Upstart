/** Traffic you can hear: the two nearest engines, and horns. All of it quieter than the player. */

import type { Mixer, Sound } from '../audio/mixer.js';
import { createTaxiHum } from '../audio/taxi-hum.js';
import type { Car } from './driving.js';
import { isLarge, type VehicleKind } from './vehicles.js';

const HEARD_M = 42;
const VOICES = 2;
const LOUDEST = 0.2;

/** How the one engine recording is pitched for each of them. Electric ones whirr. */
const PITCH: Readonly<Record<VehicleKind, number>> = Object.freeze({
  waymore: 1.55,
  sedan: 1,
  hatch: 1.12,
  pickup: 0.82,
  van: 0.86,
  truck: 0.62,
  bus: 0.56,
  cyclist: 0,
  police: 1.06,
  tourbus: 0.58,
  motorbike: 1.42,
});
const HORN_HZ: Readonly<Record<VehicleKind, number>> = Object.freeze({
  waymore: 523,
  sedan: 415,
  hatch: 466,
  pickup: 349,
  van: 370,
  truck: 220,
  bus: 233,
  cyclist: 1568,
  police: 415,
  tourbus: 247,
  motorbike: 494,
});

/** 1 beside it, 0 at the edge of earshot. */
export function loudness(awayM: number, heardM = HEARD_M): number {
  const near = Math.max(0, 1 - awayM / heardM);
  return near * near;
}

interface Voice {
  readonly sound: Sound;
  car: Car | null;
  gain: number;
}

export interface TrafficSounds {
  update(cars: readonly Car[], x: number, z: number, boarded: Car | null): void;
  honk(car: Car, awayM: number): void;
  silence(): void;
  dispose(): void;
}

export function createTrafficSounds(mixer: Mixer): TrafficSounds {
  const voices: Voice[] = [];
  const nearest: (Car | null)[] = Array<Car | null>(VOICES).fill(null);
  const away: number[] = Array<number>(VOICES).fill(Infinity);

  const hum = createTaxiHum(mixer);
  /** Trucks and buses under way, which let their air out when they stop. */
  const rolling = new WeakSet<Car>();

  function airBrake(car: Car): void {
    if (!isLarge(car.kind)) return;
    if (car.speedMps > 4) rolling.add(car);
    else if (car.speedMps < 0.5 && rolling.delete(car)) mixer.cue('airBrake', { at: car });
  }

  function drop(): void {
    hum.silence();
    for (const voice of voices) voice.sound.stop(0.2);
    voices.length = 0;
  }

  return {
    update(cars, x, z, boarded): void {
      nearest.fill(null);
      away.fill(HEARD_M);
      let robot: Car | null = null;
      let robotM = 30;
      for (const car of cars) {
        if (PITCH[car.kind] === 0) continue;
        const awayM = car === boarded ? 0 : Math.hypot(car.x - x, car.z - z);
        if (car.kind === 'waymore' && awayM < robotM) {
          robot = car;
          robotM = awayM;
        }
        airBrake(car);
        let worse: Car | null = car;
        let worseM = awayM;
        for (let i = 0; i < VOICES && worse !== null; i += 1) {
          const thereM = away[i] ?? HEARD_M;
          if (worseM >= thereM) continue;
          const there = nearest[i] ?? null;
          nearest[i] = worse;
          away[i] = worseM;
          worse = there;
          worseM = thereM;
        }
      }
      hum.update(robot);
      if (nearest[0] === null && voices.length === 0) return;
      while (voices.length < VOICES) {
        voices.push({
          sound: mixer.loop('carDriving', { gain: 0, rate: 1, fadeInS: 0.1 }),
          car: null,
          gain: 0,
        });
      }
      for (const voice of voices) {
        const index = voice.car === null ? -1 : nearest.indexOf(voice.car);
        if (index < 0) voice.car = null;
        else nearest[index] = null;
      }
      for (const voice of voices) {
        if (voice.car === null) {
          const index = nearest.findIndex((car) => car !== null);
          if (index >= 0) {
            voice.car = nearest[index] ?? null;
            nearest[index] = null;
          }
        }
        const { car } = voice;
        let gain = 0;
        if (car !== null) {
          const awayM = car === boarded ? 7 : Math.hypot(car.x - x, car.z - z);
          const work = 0.25 + Math.min(1, car.speedMps / 11) * 0.75;
          gain =
            loudness(awayM) *
            work *
            LOUDEST *
            (car.kind === 'waymore' ? (mixer.cuesReady('car') ? 0.2 : 0.55) : 1);
          voice.sound.setRate(PITCH[car.kind] * (0.72 + car.speedMps * 0.034), 0.15);
        }
        // Ramps are not free, and nobody can hear a hundredth.
        if (Math.abs(gain - voice.gain) > 0.004 || (gain === 0 && voice.gain !== 0)) {
          voice.gain = gain;
          voice.sound.setGain(gain, 0.12);
        }
      }
    },

    honk(car, awayM): void {
      const gain = loudness(awayM, 70) * 0.16;
      if (gain < 0.004) return;
      const isBell = car.kind === 'cyclist';
      if (isBell && mixer.cue(Math.random() < 0.75 ? 'bikeBell' : 'bikeHorn', { at: car })) return;
      mixer.horn({
        hz: HORN_HZ[car.kind],
        gain: isBell ? gain * 0.7 : gain,
        // Two small apologetic ones from the robot, one long one from everybody else.
        beeps: car.kind === 'waymore' || isBell ? 2 : 1,
        lengthS: isBell ? 0.12 : car.kind === 'waymore' ? 0.09 : 0.42,
      });
    },

    silence: drop,
    dispose: drop,
  };
}
