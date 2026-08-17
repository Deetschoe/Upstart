import { describe, expect, it } from 'vitest';

import {
  MAX_SHARED_VEHICLES,
  VEHICLE_EVENT_KINDS,
  isVehicleDenyEvent,
  isVehicleDespawnEvent,
  isVehicleEnterRequest,
  isVehicleSeatEvent,
  isVehicleSpawnEvent,
  isVehicleSpawnRequest,
  isVehicleStateEntry,
  isVehicleUnseatEvent,
  isVehicleUnseatRequest,
} from './vehicle-events.js';
import { isWorldMessage } from './world-events.js';
import { NET_NO_VEHICLE } from './net.js';

describe('vehicle event guards', () => {
  it('accepts a spawn request and ignores nothing it needs', () => {
    expect(
      isVehicleSpawnRequest({ kind: 'vehicle_spawn', x: 1, y: 0, z: -2, headingRad: 0.5 }),
    ).toBe(true);
    expect(isVehicleSpawnRequest({ kind: 'vehicle_spawn', x: 1, y: 0, z: -2 })).toBe(false);
    expect(
      isVehicleSpawnRequest({ kind: 'vehicle_spawn', x: Number.NaN, y: 0, z: 0, headingRad: 0 }),
    ).toBe(false);
  });

  it('tells the spawn fact from the request by the server-assigned id', () => {
    const fact = { kind: 'vehicle_spawn', vehicleId: 3, x: 1, y: 0, z: -2, headingRad: 0.5 };
    expect(isVehicleSpawnEvent(fact)).toBe(true);
    // A request is not a fact — the id is the server's to assign.
    expect(isVehicleSpawnEvent({ kind: 'vehicle_spawn', x: 1, y: 0, z: -2, headingRad: 0 })).toBe(
      false,
    );
    // 0 is the unset-field tripwire and 255 is NET_NO_VEHICLE; neither names a car.
    expect(isVehicleSpawnEvent({ ...fact, vehicleId: 0 })).toBe(false);
    expect(isVehicleSpawnEvent({ ...fact, vehicleId: NET_NO_VEHICLE })).toBe(false);
  });

  it('bounds the enter request to the two seats that exist', () => {
    expect(
      isVehicleEnterRequest({ kind: 'vehicle_enter_request', vehicleId: 1, seat: 'driver' }),
    ).toBe(true);
    expect(
      isVehicleEnterRequest({ kind: 'vehicle_enter_request', vehicleId: 1, seat: 'passenger' }),
    ).toBe(true);
    expect(
      isVehicleEnterRequest({ kind: 'vehicle_enter_request', vehicleId: 1, seat: 'boot' }),
    ).toBe(false);
  });

  it('accepts seat, unseat and despawn facts, and the unseat request without a playerId', () => {
    expect(
      isVehicleSeatEvent({ kind: 'vehicle_seat', vehicleId: 2, seat: 'driver', playerId: 0 }),
    ).toBe(true);
    expect(isVehicleSeatEvent({ kind: 'vehicle_seat', vehicleId: 2, seat: 'driver' })).toBe(false);
    expect(isVehicleUnseatRequest({ kind: 'vehicle_unseat', vehicleId: 2 })).toBe(true);
    expect(isVehicleUnseatEvent({ kind: 'vehicle_unseat', vehicleId: 2 })).toBe(false);
    expect(isVehicleUnseatEvent({ kind: 'vehicle_unseat', vehicleId: 2, playerId: 7 })).toBe(true);
    expect(isVehicleDespawnEvent({ kind: 'vehicle_despawn', vehicleId: 254 })).toBe(true);
    expect(isVehicleDespawnEvent({ kind: 'vehicle_despawn', vehicleId: 255 })).toBe(false);
  });

  it('lets a deny name no car at all, but never an empty reason', () => {
    expect(
      isVehicleDenyEvent({ kind: 'vehicle_deny', vehicleId: 0, reason: 'Too many cars.' }),
    ).toBe(true);
    expect(isVehicleDenyEvent({ kind: 'vehicle_deny', vehicleId: 3, reason: 'Seat taken.' })).toBe(
      true,
    );
    expect(isVehicleDenyEvent({ kind: 'vehicle_deny', vehicleId: 3, reason: '' })).toBe(false);
  });

  it('validates a catch-up entry, seats nullable and independent', () => {
    const entry = {
      vehicleId: 1,
      x: 0,
      y: 0,
      z: 0,
      headingRad: 0,
      driverId: null,
      passengerId: null,
    };
    expect(isVehicleStateEntry(entry)).toBe(true);
    expect(isVehicleStateEntry({ ...entry, driverId: 4 })).toBe(true);
    expect(isVehicleStateEntry({ ...entry, passengerId: 0 })).toBe(true);
    // Missing keys are not null — the isNullOr rule, kept deliberately.
    const { driverId: _dropped, ...missing } = entry;
    expect(isVehicleStateEntry(missing)).toBe(false);
  });

  it('rides the world catch-up: a message with vehicle entries passes, garbage fails', () => {
    const base = { type: 'world', seq: 0, objects: [] };
    expect(isWorldMessage({ ...base, vehicles: [] })).toBe(true);
    expect(
      isWorldMessage({
        ...base,
        vehicles: [
          { vehicleId: 1, x: 0, y: 0, z: 0, headingRad: 0, driverId: 2, passengerId: null },
        ],
      }),
    ).toBe(true);
    expect(isWorldMessage({ ...base, vehicles: [{ vehicleId: 'one' }] })).toBe(false);
  });

  it('keeps the kind list and the cap stable', () => {
    expect(VEHICLE_EVENT_KINDS).toEqual([
      'vehicle_spawn',
      'vehicle_enter_request',
      'vehicle_seat',
      'vehicle_unseat',
      'vehicle_despawn',
      'vehicle_deny',
    ]);
    // 8 cars × 3 draw calls each = 24 of the 150-call budget. Moving this number is a
    // budget decision, not a refactor.
    expect(MAX_SHARED_VEHICLES).toBe(8);
  });
});
