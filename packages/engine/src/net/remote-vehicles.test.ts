import { MAX_SHARED_VEHICLES } from '@grandfun/shared';
import { Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';
import { createCarMesh } from '../vehicle/car-mesh.js';
import { DRIVER_SEAT_OFFSET, PASSENGER_SEAT_OFFSET } from '../vehicle/vehicle.js';

import { createRemoteVehicles, remoteCarCost } from './remote-vehicles.js';
import type { RemoteVehicles } from './remote-vehicles.js';

interface Harness {
  readonly vehicles: RemoteVehicles;
  readonly scene: Scene;
  groundY: number;
}

function harness(): Harness {
  const scene = new Scene();
  const state: Harness = {
    scene,
    groundY: 0,
    vehicles: createRemoteVehicles({
      budget: new SceneBudget(scene),
      materials: createMaterialRegistry(),
      parent: scene,
      groundHeightAt: () => state.groundY,
    }),
  };
  return state;
}

/**
 * The seat's world pose for a car at `(carX, carZ, heading)` — the same rotation the
 * runtime applies when it seats the local driver. Restated here on purpose: the module
 * under test implements the *inverse*, and a test that imported the same forward
 * function would agree with any bug both shared.
 */
function seatWorldOf(
  offset: { readonly x: number; readonly y: number; readonly z: number },
  carX: number,
  carY: number,
  carZ: number,
  headingRad: number,
): { x: number; y: number; z: number } {
  const sin = Math.sin(headingRad);
  const cos = Math.cos(headingRad);
  return {
    x: carX + offset.x * cos + offset.z * sin,
    y: carY + offset.y,
    z: carZ - offset.x * sin + offset.z * cos,
  };
}

describe('createRemoteVehicles', () => {
  it('parks a spawned car on the probed ground, ignoring the advisory y', () => {
    const state = harness();
    state.groundY = 11.5;
    state.vehicles.upsert(2, 40, -3, 60, 1.2);

    const pose = state.vehicles.poseOf(2);
    expect(pose).toEqual({ x: 40, y: 11.5, z: 60, headingRad: 1.2 });
    expect(state.vehicles.count()).toBe(1);
    expect(state.vehicles.ids()).toEqual([2]);
  });

  it('derives the car pose from the driver seat exactly — the rigid-assembly inverse', () => {
    const state = harness();
    state.vehicles.upsert(1, 0, 0, 0, 0);

    // A car mid-corner at an awkward pose; the driver's wire transform is the seat.
    const carX = 123.4;
    const carY = 9.25;
    const carZ = -55.7;
    const heading = 2.31;
    const seat = seatWorldOf(DRIVER_SEAT_OFFSET, carX, carY, carZ, heading);
    state.vehicles.driveFromSeat(1, seat.x, seat.y, seat.z, heading);

    const pose = state.vehicles.poseOf(1);
    expect(pose?.x).toBeCloseTo(carX, 10);
    expect(pose?.y).toBeCloseTo(carY, 10);
    expect(pose?.z).toBeCloseTo(carZ, 10);
    expect(pose?.headingRad).toBe(heading);

    // Round trip: the driver seat computed back off the car is the pose that was fed in.
    const driverSeat = state.vehicles.seatWorld(1, 'driver');
    expect(driverSeat?.x).toBeCloseTo(seat.x, 10);
    expect(driverSeat?.y).toBeCloseTo(seat.y, 10);
    expect(driverSeat?.z).toBeCloseTo(seat.z, 10);
    expect(driverSeat?.yawRad).toBe(heading);
  });

  it('mirrors the passenger seat across the centreline of the same car', () => {
    const state = harness();
    state.groundY = 4;
    state.vehicles.upsert(1, 10, 0, 20, 0.7);

    const expected = seatWorldOf(PASSENGER_SEAT_OFFSET, 10, 4, 20, 0.7);
    const seat = state.vehicles.seatWorld(1, 'passenger');
    expect(seat?.x).toBeCloseTo(expected.x, 10);
    expect(seat?.y).toBeCloseTo(expected.y, 10);
    expect(seat?.z).toBeCloseTo(expected.z, 10);
    // Both seats hang off one pose: their midpoint is the car's centreline.
    const driver = seatWorldOf(DRIVER_SEAT_OFFSET, 10, 4, 20, 0.7);
    expect((driver.x + expected.x) / 2).toBeCloseTo(10 + Math.sin(0.7) * DRIVER_SEAT_OFFSET.z, 10);
  });

  it('keeps the seat table: set, clear, and who sits where', () => {
    const state = harness();
    state.vehicles.upsert(3, 0, 0, 0, 0);
    state.vehicles.setSeat(3, 'driver', 7);
    state.vehicles.setSeat(3, 'passenger', 9);

    expect(state.vehicles.seatsOf(3)).toEqual({ driverId: 7, passengerId: 9 });
    expect(state.vehicles.seatedIn(7)).toBe(3);
    expect(state.vehicles.seatedIn(9)).toBe(3);
    expect(state.vehicles.seatedIn(4)).toBeNull();

    state.vehicles.clearSeat(3, 7);
    expect(state.vehicles.seatsOf(3)).toEqual({ driverId: null, passengerId: 9 });
    // Clearing by player, not by seat: a leave fact does not say which seat it empties.
    state.vehicles.clearSeat(3, 9);
    expect(state.vehicles.seatsOf(3)).toEqual({ driverId: null, passengerId: null });
  });

  it('replaces the world on catch-up, seats included', () => {
    const state = harness();
    state.vehicles.upsert(5, 1, 0, 1, 0);
    state.vehicles.applyCatchUp([
      { vehicleId: 1, x: 6, y: 0, z: 4, headingRad: 0, driverId: 2, passengerId: null },
      { vehicleId: 2, x: 9, y: 0, z: 9, headingRad: 1, driverId: null, passengerId: 0 },
    ]);

    expect(state.vehicles.count()).toBe(2);
    expect(state.vehicles.poseOf(5)).toBeNull();
    expect(state.vehicles.seatsOf(1)).toEqual({ driverId: 2, passengerId: null });
    expect(state.vehicles.seatsOf(2)).toEqual({ driverId: null, passengerId: 0 });
  });

  it('recycles a despawned car mesh instead of building a new one', () => {
    const state = harness();
    state.vehicles.upsert(1, 0, 0, 0, 0);
    const rootsAfterFirst = state.scene.children.length;
    state.vehicles.remove(1);
    state.vehicles.upsert(2, 5, 0, 5, 0);

    // Same scene population: the pool reuses the hidden mesh, so a session of summons
    // and despawns never grows the scene graph or the budget's ledger.
    expect(state.scene.children.length).toBe(rootsAfterFirst);
    expect(state.vehicles.poseOf(2)?.x).toBe(5);
  });

  it('caps the pool at MAX_SHARED_VEHICLES and refuses the ninth id', () => {
    const state = harness();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (let vehicleId = 1; vehicleId <= MAX_SHARED_VEHICLES; vehicleId += 1) {
      state.vehicles.upsert(vehicleId, vehicleId, 0, 0, 0);
    }
    expect(state.vehicles.count()).toBe(MAX_SHARED_VEHICLES);

    state.vehicles.upsert(MAX_SHARED_VEHICLES + 1, 99, 0, 0, 0);
    expect(state.vehicles.count()).toBe(MAX_SHARED_VEHICLES);
    expect(state.vehicles.poseOf(MAX_SHARED_VEHICLES + 1)).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('hides a car without forgetting it, and keeps it hidden across a re-park', () => {
    const state = harness();
    state.vehicles.upsert(1, 0, 0, 0, 0);
    state.vehicles.setHidden(1, true);
    state.vehicles.upsert(1, 5, 0, 5, 0);

    // Still tracked — the local player is driving it and its pose still matters — but
    // never drawn twice: the drivable rig is its body on this screen.
    expect(state.vehicles.poseOf(1)?.x).toBe(5);
    const root = state.scene.children.find((child) => child.visible === false);
    expect(root).toBeDefined();
  });

  it('re-seats a parked car when the ground arrives under it, on the probe cadence', () => {
    const state = harness();
    state.vehicles.upsert(1, 10, 0, 10, 0);
    expect(state.vehicles.poseOf(1)?.y).toBe(0);
    // Arm the cadence with a first probe that finds nothing new.
    state.vehicles.update(100);

    // The tile streams in: the street is 12 m up. Within the probe interval nothing
    // moves; past it the car settles onto the road.
    state.groundY = 12;
    state.vehicles.update(400);
    expect(state.vehicles.poseOf(1)?.y).toBe(0);
    state.vehicles.update(700);
    expect(state.vehicles.poseOf(1)?.y).toBe(12);

    // A driven car never probes: its height is its driver's stream.
    state.vehicles.setSeat(1, 'driver', 4);
    state.groundY = 30;
    state.vehicles.update(2000);
    expect(state.vehicles.poseOf(1)?.y).toBe(12);
  });
});

describe('remoteCarCost', () => {
  it('costs 3 draw calls and 2,046 triangles per shared car, capped within budget', () => {
    // Measured off the real geometry, so a remodel cannot move the budget silently:
    // shell and glazing at one call each (1,254 triangles between them) plus one
    // instanced call of four 198-triangle wheels. Eight cars — the MAX_SHARED_VEHICLES
    // cap — are 24 draw calls and 16,368 triangles against budgets of 150 and 350,000.
    const mesh = createCarMesh(new SceneBudget(new Scene()), createMaterialRegistry());
    const cost = remoteCarCost(mesh);
    expect(cost.drawCalls).toBe(3);
    expect(cost.triangles).toBe(2046);
    expect(cost.drawCalls * MAX_SHARED_VEHICLES).toBe(24);
    expect(cost.triangles * MAX_SHARED_VEHICLES).toBe(16_368);
  });
});
