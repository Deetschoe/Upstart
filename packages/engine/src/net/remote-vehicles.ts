/**
 * Other people's cars, drawn — and the rigid assembly that keeps a driver in one.
 *
 * A shared vehicle has one authoritative stream: its driver's ordinary snapshot. The
 * driver's wire transform is the *seated character's* world transform, so the car's pose
 * is that transform minus {@link DRIVER_SEAT_OFFSET} — one stream, one derived assembly.
 * Interpolating the car separately from the driver would be the double-interpolation bug
 * wearing a seatbelt: two buffers 100 ms apart swimming against each other. So this
 * module holds no interpolation of its own. `remote-players.ts` samples its buffer once
 * per driver per frame and hands the seat pose in through {@link RemoteSeatAnchors};
 * passengers — remote and local alike — are placed *from the car* via {@link
 * RemoteVehicles.seatWorld}, which is what keeps fist-to-glass alignment exact.
 *
 * A vehicle with no driver is parked at the last pose anyone stated for it — the spawn
 * fact, the catch-up entry, or the final frame of the last driver's stream — and is
 * re-seated on the caller's ground probe as tiles arrive under it.
 *
 * ## Budget
 *
 * Each car reuses {@link createCarMesh}: merged shell, glazing, instanced wheels — **3
 * draw calls and 2,046 triangles**, zero new materials because every car draws from the
 * same registry entries. The pool is capped at the shared {@link MAX_SHARED_VEHICLES}
 * (8), so a full street of shared cars is 24 draw calls and 3,712 triangles;
 * `remote-vehicles.test.ts` asserts the per-car numbers against the real geometry so a
 * remodel cannot move them silently. Remote cars cast no shadow — the budget is exactly
 * one realtime caster and the local car is it.
 */

import type { PlayerId, VehicleId, VehicleSeat, VehicleStateEntry } from '@upstart/shared';
import { MAX_SHARED_VEHICLES } from '@upstart/shared';
import { Mesh, type Object3D } from 'three';

import { wrapAngle } from '../core/math.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import { triangleCount } from '../render/scene-budget.js';
import { createCarMesh, type CarMesh } from '../vehicle/car-mesh.js';
import { DRIVER_SEAT_OFFSET, PASSENGER_SEAT_OFFSET } from '../vehicle/vehicle.js';

/**
 * How often a parked car re-checks the ground under itself, in ms.
 *
 * A parked car only moves when a tile streams in beneath it, which happens on the scale
 * of seconds; probing eight cars every frame would spend eight raycasts a frame on a
 * question whose answer changes twice a session.
 */
const PARKED_PROBE_INTERVAL_MS = 500;

export interface RemoteVehiclePose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
}

export interface SeatWorldPose extends RemoteVehiclePose {
  /** The seat's facing — the car's heading; a seated body has no heading of its own. */
  readonly yawRad: number;
}

export interface VehicleSeats {
  readonly driverId: PlayerId | null;
  readonly passengerId: PlayerId | null;
}

/**
 * The sliver `remote-players.ts` needs: publish a driver's seat pose, read a passenger's.
 * Structural, so its tests fake it with two functions.
 */
export interface RemoteSeatAnchors {
  driveFromSeat(vehicleId: VehicleId, x: number, y: number, z: number, yawRad: number): void;
  seatWorld(vehicleId: VehicleId, seat: VehicleSeat): SeatWorldPose | null;
}

export interface RemoteVehiclesOptions {
  readonly budget: SceneBudget;
  readonly materials: MaterialRegistry;
  /** Car roots are parented here. The runtime passes the scene. */
  readonly parent: Object3D;
  /** The street-only probe — a parked car belongs on the road, never on a roof. */
  readonly groundHeightAt: (x: number, z: number, nearY: number) => number;
}

export interface RemoteVehicles extends RemoteSeatAnchors {
  /** A spawn fact or catch-up entry: create the car, or move an existing one. */
  upsert(vehicleId: VehicleId, x: number, y: number, z: number, headingRad: number): void;
  /** A despawn fact. Unknown ids are ignored — the fact may predate our catch-up. */
  remove(vehicleId: VehicleId): void;
  /** Forget every vehicle and seat. The reconnect path, before a fresh catch-up. */
  clear(): void;
  /** Replace the world with the catch-up's vehicles and seats, in one call. */
  applyCatchUp(entries: readonly VehicleStateEntry[]): void;
  setSeat(vehicleId: VehicleId, seat: VehicleSeat, playerId: PlayerId): void;
  clearSeat(vehicleId: VehicleId, playerId: PlayerId): void;
  seatsOf(vehicleId: VehicleId): VehicleSeats | null;
  /** The shared vehicle this player is seated in, or `null`. */
  seatedIn(playerId: PlayerId): VehicleId | null;
  poseOf(vehicleId: VehicleId): RemoteVehiclePose | null;
  /** Live ids, for the boarding key's reach scan. Reused between calls. */
  ids(): readonly VehicleId[];
  /**
   * Hide or show one car's mesh without forgetting it. The runtime hides the vehicle the
   * *local* player drives: the drivable local `Vehicle` is its body on this screen, and
   * two meshes on one id is a ghost car.
   */
  setHidden(vehicleId: VehicleId, hidden: boolean): void;
  /** Ground housekeeping for parked cars. Called once a frame with the relay clock. */
  update(nowMs: number): void;
  count(): number;
  dispose(): void;
}

/** Triangles and draw calls one shared car submits per frame. Measured, not asserted. */
export interface RemoteCarCost {
  readonly triangles: number;
  readonly drawCalls: number;
}

/**
 * The per-car cost, predicted from the geometry the way `remoteAvatarCost` predicts an
 * avatar's: the two merged meshes at one call each, and the wheels at one instanced call
 * carrying four copies of the cylinder.
 */
export function remoteCarCost(car: CarMesh): RemoteCarCost {
  return {
    drawCalls: 3,
    triangles:
      triangleCount(car.body.geometry) +
      triangleCount(car.glass.geometry) +
      triangleCount(car.wheels.geometry) * car.wheels.count,
  };
}

interface VehicleRecord {
  readonly mesh: CarMesh;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  driverId: PlayerId | null;
  passengerId: PlayerId | null;
  hidden: boolean;
  wheelRollRad: number;
  nextProbeAtMs: number;
}

export function createRemoteVehicles(options: RemoteVehiclesOptions): RemoteVehicles {
  const { budget, materials, parent, groundHeightAt } = options;
  const records = new Map<VehicleId, VehicleRecord>();
  /** Meshes outlive the vehicles they drew: geometry belongs to the budget, so a
   * despawned car's mesh is hidden and reused rather than torn down. */
  const freeMeshes: CarMesh[] = [];
  /** Rebuilt by {@link RemoteVehicles.ids}; reused so the F-key scan allocates nothing. */
  const idScratch: VehicleId[] = [];
  /** One pose object per lookup path, reused — poseOf runs on the frame loop. */
  const poseScratch = { x: 0, y: 0, z: 0, headingRad: 0 };
  const seatScratch = { x: 0, y: 0, z: 0, headingRad: 0, yawRad: 0 };
  const seatsScratch = { driverId: null as PlayerId | null, passengerId: null as PlayerId | null };

  const applyPose = (record: VehicleRecord): void => {
    record.mesh.root.position.set(record.x, record.y, record.z);
    record.mesh.root.rotation.y = record.headingRad;
    record.mesh.setWheelPose(0, record.wheelRollRad);
  };

  const acquireMesh = (): CarMesh | null => {
    const free = freeMeshes.pop();
    if (free !== undefined) return free;
    if (records.size >= MAX_SHARED_VEHICLES) return null;
    const mesh = createCarMesh(budget, materials);
    // Remote cars cast nothing: the budget is exactly one realtime shadow caster and the
    // local car already spends it.
    mesh.root.traverse((node) => {
      if (node instanceof Mesh) node.castShadow = false;
    });
    parent.add(mesh.root);
    return mesh;
  };

  const releaseRecord = (vehicleId: VehicleId, record: VehicleRecord): void => {
    records.delete(vehicleId);
    record.mesh.root.visible = false;
    freeMeshes.push(record.mesh);
  };

  const seatOffset = (seat: VehicleSeat): { x: number; y: number; z: number } =>
    seat === 'driver' ? DRIVER_SEAT_OFFSET : PASSENGER_SEAT_OFFSET;

  const upsert = (
    vehicleId: VehicleId,
    x: number,
    y: number,
    z: number,
    headingRad: number,
  ): void => {
    let record = records.get(vehicleId);
    if (record === undefined) {
      const mesh = acquireMesh();
      if (mesh === null) {
        // The server caps the world at MAX_SHARED_VEHICLES, so this is a defence, not
        // a path: a ninth id means the two ends disagree, which is worth a line.
        console.warn(`[upstart] shared vehicle ${String(vehicleId)} exceeds the mesh pool.`);
        return;
      }
      record = {
        mesh,
        x,
        y,
        z,
        headingRad,
        driverId: null,
        passengerId: null,
        hidden: false,
        wheelRollRad: 0,
        nextProbeAtMs: 0,
      };
      records.set(vehicleId, record);
    }
    record.x = x;
    // The stated `y` is advisory everywhere in this game; the street under the car wins.
    // When no tile is resident yet the probe answers 0 and the next sweep corrects it.
    record.y = groundHeightAt(x, z, y);
    record.z = z;
    record.headingRad = headingRad;
    record.nextProbeAtMs = 0;
    record.mesh.root.visible = !record.hidden;
    applyPose(record);
  };

  const clear = (): void => {
    for (const [vehicleId, record] of records) releaseRecord(vehicleId, record);
  };

  return {
    upsert,
    clear,

    remove(vehicleId): void {
      const record = records.get(vehicleId);
      if (record !== undefined) releaseRecord(vehicleId, record);
    },

    applyCatchUp(entries): void {
      clear();
      for (const entry of entries) {
        upsert(entry.vehicleId, entry.x, entry.y, entry.z, entry.headingRad);
        const record = records.get(entry.vehicleId);
        if (record !== undefined) {
          record.driverId = entry.driverId;
          record.passengerId = entry.passengerId;
        }
      }
    },

    setSeat(vehicleId, seat, playerId): void {
      const record = records.get(vehicleId);
      if (record === undefined) return;
      if (seat === 'driver') record.driverId = playerId;
      else record.passengerId = playerId;
    },

    clearSeat(vehicleId, playerId): void {
      const record = records.get(vehicleId);
      if (record === undefined) return;
      if (record.driverId === playerId) record.driverId = null;
      if (record.passengerId === playerId) record.passengerId = null;
    },

    seatsOf(vehicleId): VehicleSeats | null {
      const record = records.get(vehicleId);
      if (record === undefined) return null;
      seatsScratch.driverId = record.driverId;
      seatsScratch.passengerId = record.passengerId;
      return seatsScratch;
    },

    seatedIn(playerId): VehicleId | null {
      for (const [vehicleId, record] of records) {
        if (record.driverId === playerId || record.passengerId === playerId) return vehicleId;
      }
      return null;
    },

    poseOf(vehicleId): RemoteVehiclePose | null {
      const record = records.get(vehicleId);
      if (record === undefined) return null;
      poseScratch.x = record.x;
      poseScratch.y = record.y;
      poseScratch.z = record.z;
      poseScratch.headingRad = record.headingRad;
      return poseScratch;
    },

    ids(): readonly VehicleId[] {
      idScratch.length = 0;
      for (const vehicleId of records.keys()) idScratch.push(vehicleId);
      return idScratch;
    },

    setHidden(vehicleId, hidden): void {
      const record = records.get(vehicleId);
      if (record === undefined) return;
      record.hidden = hidden;
      record.mesh.root.visible = !hidden;
    },

    driveFromSeat(vehicleId, x, y, z, yawRad): void {
      const record = records.get(vehicleId);
      if (record === undefined) return;
      // The inverse of the seat transform the driver's own runtime applied: car pose =
      // seat pose minus the rotated driver offset. Same constant, so the assembly closes
      // to the millimetre — the drift is baked into the heading the driver sends, and a
      // handbrake slide replays here without this file knowing the tyre model exists.
      const sin = Math.sin(yawRad);
      const cos = Math.cos(yawRad);
      const carX = x - DRIVER_SEAT_OFFSET.x * cos - DRIVER_SEAT_OFFSET.z * sin;
      const carZ = z + DRIVER_SEAT_OFFSET.x * sin - DRIVER_SEAT_OFFSET.z * cos;
      const carY = y - DRIVER_SEAT_OFFSET.y;
      // Rolling without slipping, signed by travel along the nose, so wheels spin at road
      // speed and reverse backwards — derived from the pose stream, no speed byte needed.
      const distance =
        (carX - record.x) * Math.sin(record.headingRad) +
        (carZ - record.z) * Math.cos(record.headingRad);
      record.wheelRollRad = wrapAngle(record.wheelRollRad + distance / record.mesh.wheelRadiusM);
      record.x = carX;
      record.y = carY;
      record.z = carZ;
      record.headingRad = yawRad;
      applyPose(record);
    },

    seatWorld(vehicleId, seat): SeatWorldPose | null {
      const record = records.get(vehicleId);
      if (record === undefined) return null;
      const offset = seatOffset(seat);
      const sin = Math.sin(record.headingRad);
      const cos = Math.cos(record.headingRad);
      seatScratch.x = record.x + offset.x * cos + offset.z * sin;
      seatScratch.y = record.y + offset.y;
      seatScratch.z = record.z - offset.x * sin + offset.z * cos;
      seatScratch.headingRad = record.headingRad;
      seatScratch.yawRad = record.headingRad;
      return seatScratch;
    },

    update(nowMs): void {
      for (const record of records.values()) {
        record.mesh.setLamps(record.driverId !== null);
        // Driven cars ride their driver's stream; only parked ones consult the ground.
        if (record.driverId !== null || nowMs < record.nextProbeAtMs) continue;
        record.nextProbeAtMs = nowMs + PARKED_PROBE_INTERVAL_MS;
        const groundY = groundHeightAt(record.x, record.z, record.y);
        if (groundY !== record.y) {
          record.y = groundY;
          applyPose(record);
        }
      }
    },

    count(): number {
      return records.size;
    },

    dispose(): void {
      // Geometries and materials belong to the budget and the registry, exactly as the
      // local car's do; detaching the roots is the whole teardown.
      for (const record of records.values()) record.mesh.root.removeFromParent();
      for (const mesh of freeMeshes) mesh.root.removeFromParent();
      records.clear();
      freeMeshes.length = 0;
    },
  };
}
