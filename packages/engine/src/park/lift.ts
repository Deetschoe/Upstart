/** Up a tower and down again: the camera is lifted along the outside of it, and he is there. */

import { Vector3 } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';
import { playSound, sound } from '../sights/sounds.js';

const RIDE_S = 3.6;

const bell = (): Float32Array =>
  sound(
    'park-lift',
    0.9,
    () => (t) =>
      (Math.sin(t * Math.PI * 2 * 1318) * 0.4 + Math.sin(t * Math.PI * 2 * 2640) * 0.12) *
      Math.exp(-t * 5),
  );
const hum = (): Float32Array =>
  sound('park-lift-hum', RIDE_S, () => (t) => {
    const env = Math.min(1, t * 2) * Math.min(1, (RIDE_S - t) * 2);
    return (Math.sin(t * Math.PI * 2 * 58) + Math.sin(t * Math.PI * 2 * 117) * 0.4) * env * 0.3;
  });

type Eye = readonly [x: number, y: number, z: number];
export interface LiftRide {
  /** Where the picture is taken from on the way, below and above, and what it looks at. */
  readonly low: Eye;
  readonly high: Eye;
  readonly aimLow: Eye;
  readonly aimHigh: Eye;
}

export interface Lift {
  readonly isOn: boolean;
  go(isUp: boolean, arrive: () => void): void;
  step(now: Readonly<Step>): void;
  stop(): void;
}

export function createLift(host: WorldHost, ride: LiftRide): Lift {
  let atS = -1;
  let isUp = true;
  let arrive: (() => void) | null = null;
  const [eye, aim, to] = [new Vector3(), new Vector3(), new Vector3()];
  const end = (): void => {
    const done = arrive;
    arrive = null;
    atS = -1;
    done?.();
  };
  return {
    get isOn() {
      return atS >= 0;
    },
    go(up, then): void {
      if (atS >= 0) return;
      [isUp, arrive, atS] = [up, then, 0];
      playSound(host.mixer, bell(), 0.35);
      playSound(host.mixer, hum(), 0.4);
    },
    step(now): void {
      if (atS < 0) return;
      atS += now.deltaS;
      const t = Math.min(1, atS / (host.lessMotion?.() === true ? 0.4 : RIDE_S));
      const s = t * t * (3 - 2 * t);
      const up = isUp ? s : 1 - s;
      eye.set(...ride.low).lerp(to.set(...ride.high), up);
      aim.set(...ride.aimLow).lerp(to.set(...ride.aimHigh), up);
      now.camera.position.copy(eye);
      now.camera.lookAt(aim);
      if (t < 1) return;
      playSound(host.mixer, bell(), 0.35);
      end();
    },
    stop: end,
  };
}
