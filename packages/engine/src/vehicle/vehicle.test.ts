import { Scene } from 'three';
import { describe, expect, it } from 'vitest';

import { createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';

import { createVehicle, type Vehicle } from './vehicle.js';

function build(): Vehicle {
  return createVehicle(new SceneBudget(new Scene()), createMaterialRegistry());
}

/** Full throttle, wheels straight — the cheapest way to make `update` do something. */
const DRIVE = Object.freeze({ throttle: 1, brake: 0, steer: 0, handbrake: 0 });

/**
 * The road height is the caller's, and every one of these is the "car spawns under the map"
 * bug in a different disguise. It was a hard `0` inside `applyPose`, which runs on `update`,
 * `reset` and `park` — so the runtime's assignment survived exactly until the car next moved,
 * and the seat pose and the camera focus read the zero rather than the street.
 */
describe('vehicle ground height', () => {
  it('starts on zero, which is the ground plane', () => {
    expect(build().groundY).toBe(0);
  });

  it('places the car at the height it is given', () => {
    const car = build();
    car.groundY = 12.5;
    expect(car.root.position.y).toBe(12.5);
  });

  it('keeps the height across a step, rather than driving back to zero', () => {
    const car = build();
    car.groundY = 84;
    car.update(DRIVE, 1 / 60);
    expect(car.root.position.y).toBe(84);
    expect(car.state.z).not.toBe(0);
  });

  it('keeps the height across a park, so a summoned car is not left underground', () => {
    const car = build();
    car.groundY = 9.4;
    car.park(120, -40, 1);
    expect(car.root.position.y).toBe(9.4);
  });

  it('keeps the height across a reset', () => {
    const car = build();
    car.groundY = 9.4;
    car.reset();
    expect(car.root.position.y).toBe(9.4);
  });

  it('accepts the height before the car has ever been stepped', () => {
    // The `/car` command parks first and probes second, so the setter has to write through
    // to the transform on its own rather than wait for the next `applyPose`.
    const car = build();
    car.park(10, 20, 0);
    car.groundY = 77;
    expect(car.root.position.y).toBe(77);
    expect(car.root.position.x).toBe(10);
  });
});
