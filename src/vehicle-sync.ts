/**
 * Shared cars, joined to the game beside the other multiplayer wiring.
 *
 * One call per (re)connection, from `startMultiplayer`'s `onClient`: the runtime's
 * vehicle seam gets the wire — intents out through the attached port, server facts back
 * in through the event stream, the seat table's catch-up off the `world` message. The
 * listeners die with the `RelayClient`, and `attach` resets the runtime's bindings for
 * the catch-up that follows, so calling this again is the reconnect story, not a leak.
 *
 * Everything here routes; nothing decides. Who sits where is the server's seat table,
 * where a car *is* is its driver's snapshot stream, and both of those live elsewhere.
 */

import type { Runtime } from '@grandfun/engine';
import type { RelayClient } from '@grandfun/net';
import {
  isVehicleDenyEvent,
  isVehicleDespawnEvent,
  isVehicleSeatEvent,
  isVehicleSpawnEvent,
  isVehicleUnseatEvent,
} from '@grandfun/shared';
import type {
  VehicleEnterRequest,
  VehicleSpawnRequest,
  VehicleUnseatRequest,
} from '@grandfun/shared';

export function wireVehicleSync(runtime: Runtime, client: RelayClient): void {
  const vehicles = runtime.vehicles;

  vehicles.attach({
    playerId: client.playerId,
    spawn: (x, y, z, headingRad) => {
      const event: VehicleSpawnRequest = { kind: 'vehicle_spawn', x, y, z, headingRad };
      client.sendEvent(event);
    },
    enter: (vehicleId, seat) => {
      const event: VehicleEnterRequest = { kind: 'vehicle_enter_request', vehicleId, seat };
      client.sendEvent(event);
    },
    unseat: (vehicleId) => {
      const event: VehicleUnseatRequest = { kind: 'vehicle_unseat', vehicleId };
      client.sendEvent(event);
    },
  });

  // The catch-up: every live car with its occupied seats, replayed by the client if we
  // subscribed after it arrived, exactly like the object half of the same message.
  client.onWorld((message) => {
    vehicles.applyCatchUp(message.vehicles);
  });

  // The facts, own echoes included — boarding happens on the echo of our own grant,
  // which is the consistency model. `vehicle_deny` is the one targeted event in the
  // game: policy, not cheating, so it is surfaced as a chat line rather than silence.
  client.onEvent(({ event }) => {
    if (isVehicleSpawnEvent(event)) {
      vehicles.applySpawn(event.vehicleId, event.x, event.y, event.z, event.headingRad);
      return;
    }
    if (isVehicleSeatEvent(event)) {
      vehicles.applySeat(event.vehicleId, event.seat, event.playerId);
      return;
    }
    if (isVehicleUnseatEvent(event)) {
      vehicles.applyUnseat(event.vehicleId, event.playerId);
      return;
    }
    if (isVehicleDespawnEvent(event)) {
      vehicles.applyDespawn(event.vehicleId);
      return;
    }
    if (isVehicleDenyEvent(event)) {
      runtime.announce(event.reason);
    }
  });
}
