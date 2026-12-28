/**
 * Which of the cars that people drive have their lights on.
 *
 * A car of the traffic is in a batch and always lit. The player's own, and those of his friends,
 * are parked for most of the night, and would shine at a wall all through it. So they are lit from
 * the moment they move, and for as long afterwards as somebody waits at a red light.
 */

import type { Object3D } from 'three';

const STAYS_ON_MS = 45_000;
const FADES_MS = 600;
const MOVED_M = 0.05;
const NAME = /^car-\d+$/;

interface Known {
  x: number;
  z: number;
  movedMs: number;
}

export interface DrivenCars {
  /** Looks for cars that have come or gone. They hang in the scene itself. */
  find(scene: Object3D): void;
  /** Each car that is lit, and how brightly from 0 to 1. */
  each(nowMs: number, visit: (car: Object3D, strength: number) => void): void;
}

export function createDrivenCars(): DrivenCars {
  const cars = new Map<Object3D, Known>();
  return {
    find(scene): void {
      for (const car of cars.keys()) if (car.parent !== scene) cars.delete(car);
      for (const child of scene.children) {
        if (!NAME.test(child.name) || cars.has(child)) continue;
        cars.set(child, { x: child.position.x, z: child.position.z, movedMs: -Infinity });
      }
    },

    each(nowMs, visit): void {
      for (const [car, known] of cars) {
        const { x, z } = car.position;
        if (Math.hypot(x - known.x, z - known.z) > MOVED_M) {
          known.x = x;
          known.z = z;
          known.movedMs = nowMs;
        }
        const left = known.movedMs + STAYS_ON_MS - nowMs;
        if (left > 0 && car.visible) visit(car, Math.min(1, left / FADES_MS));
      }
    },
  };
}
