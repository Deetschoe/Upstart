/**
 * The GrandFun local coordinate frame.
 *
 * ## The rule
 *
 * **Runtime rendering, physics, netcode and gameplay code never sees latitude or
 * longitude.** Geodetic coordinates exist in exactly two places: the offline bake
 * (`pipeline/`, stage 1) and the address-geocoding path on the server. Everything
 * downstream is metres in the local frame defined here. `eslint.config.js` enforces
 * this by banning the identifiers `lat`/`lon`/`latitude`/`longitude` in browser code.
 *
 * Degrees are not a unit of distance, they are not isotropic, and a float32 latitude
 * near San Francisco has roughly 1 m of precision — which is why this frame exists.
 *
 * ## The frame
 *
 * A local ENU (East / North / Up) tangent plane with its origin at San Francisco City
 * Hall, remapped to the Y-up right-handed convention Three.js uses:
 *
 * ```
 *   x  =  metres East of the origin
 *   y  =  metres Up from the origin's ellipsoid height  (this is the vertical axis)
 *   z  =  metres South of the origin                    (z = -North)
 * ```
 *
 * The `z = -North` flip is what makes the frame right-handed with Y up. A camera with
 * default Three.js orientation looking down -Z is therefore looking North.
 *
 * San Francisco is ~12 km across. Tangent-plane error over that extent is a few
 * centimetres — far below anything this game can render — so no projection beyond a
 * single ENU frame is needed anywhere in the city.
 */

import { isFiniteNumber, isRecord } from './internal/guards.js';

// ---------------------------------------------------------------------------
// Vector primitives
// ---------------------------------------------------------------------------

/** A vector in the local frame. Components are metres unless documented otherwise. */
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A point in the local frame, in metres. */
export type LocalPosition = Vec3;

/** A velocity in the local frame, in metres per second. */
export type LocalVelocity = Vec3;

/** A non-uniform scale factor. Dimensionless. */
export type Scale3 = Vec3;

/** A rotation in the local frame. Must be unit length. */
export interface Quaternion {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}

/**
 * A rigid placement in the local frame.
 *
 * Stored as translation / rotation / scale rather than a 4×4 matrix. TRS is exactly
 * what a transform gizmo produces, it round-trips losslessly through JSON, and it
 * cannot represent the shear and mirroring that a free 4×4 can — none of which the
 * bake or the editor should ever emit.
 */
export interface LocalTransform {
  readonly position: LocalPosition;
  readonly rotation: Quaternion;
  readonly scale: Scale3;
}

export const ZERO_VEC3: Vec3 = Object.freeze({ x: 0, y: 0, z: 0 });
export const UNIT_SCALE: Scale3 = Object.freeze({ x: 1, y: 1, z: 1 });
export const IDENTITY_QUATERNION: Quaternion = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });
export const IDENTITY_TRANSFORM: LocalTransform = Object.freeze({
  position: ZERO_VEC3,
  rotation: IDENTITY_QUATERNION,
  scale: UNIT_SCALE,
});

export function isVec3(value: unknown): value is Vec3 {
  return (
    isRecord(value) &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isFiniteNumber(value['z'])
  );
}

/** Tolerance for the unit-length check on serialised quaternions. */
const QUATERNION_LENGTH_EPSILON = 1e-4;

export function isQuaternion(value: unknown): value is Quaternion {
  if (
    !isRecord(value) ||
    !isFiniteNumber(value['x']) ||
    !isFiniteNumber(value['y']) ||
    !isFiniteNumber(value['z']) ||
    !isFiniteNumber(value['w'])
  ) {
    return false;
  }
  const lengthSq =
    value['x'] * value['x'] +
    value['y'] * value['y'] +
    value['z'] * value['z'] +
    value['w'] * value['w'];
  return Math.abs(lengthSq - 1) <= QUATERNION_LENGTH_EPSILON;
}

export function isLocalTransform(value: unknown): value is LocalTransform {
  return (
    isRecord(value) &&
    isVec3(value['position']) &&
    isQuaternion(value['rotation']) &&
    isVec3(value['scale'])
  );
}

// ---------------------------------------------------------------------------
// Geodetic coordinates — pipeline and geocoding only
// ---------------------------------------------------------------------------

/**
 * A WGS84 geodetic coordinate.
 *
 * Fields are suffixed with their unit on purpose: an unlabelled `{ x, y }` pair of
 * degrees passed into a function expecting metres is the single most expensive silent
 * bug this coordinate system can produce.
 *
 * **This type must not appear in `@grandfun/engine`, `@grandfun/game`,
 * `@grandfun/editor` or `@grandfun/net`.**
 */
export interface GeodeticCoordinate {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  /** Height above the WGS84 ellipsoid, in metres. Not height above sea level. */
  readonly ellipsoidHeightM: number;
}

export function isGeodeticCoordinate(value: unknown): value is GeodeticCoordinate {
  return (
    isRecord(value) &&
    isFiniteNumber(value['latitudeDeg']) &&
    Math.abs(value['latitudeDeg']) <= 90 &&
    isFiniteNumber(value['longitudeDeg']) &&
    Math.abs(value['longitudeDeg']) <= 180 &&
    isFiniteNumber(value['ellipsoidHeightM'])
  );
}

/**
 * The origin of the local frame: San Francisco City Hall.
 *
 * Changing this value invalidates every baked tile, every edit delta and every stored
 * spawn point in the game. It is a one-way decision and is versioned with the tile
 * schema; a change requires a full re-bake and a `TILE_SCHEMA_VERSION` bump.
 */
export const SF_LOCAL_ORIGIN: GeodeticCoordinate = Object.freeze({
  latitudeDeg: 37.7793,
  longitudeDeg: -122.4193,
  ellipsoidHeightM: 0,
});

/** WGS84 reference ellipsoid parameters. */
export const WGS84 = Object.freeze({
  /** Semi-major axis, metres. */
  semiMajorAxisM: 6378137,
  /** Flattening. */
  flattening: 1 / 298.257223563,
  /** Semi-minor axis, metres. */
  semiMinorAxisM: 6378137 * (1 - 1 / 298.257223563),
  /** First eccentricity squared. */
  eccentricitySq: (1 / 298.257223563) * (2 - 1 / 298.257223563),
});

const ECCENTRICITY_PRIME_SQ = WGS84.eccentricitySq / (1 - WGS84.eccentricitySq);
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/** Earth-centred, earth-fixed cartesian coordinate, metres. Intermediate only. */
interface EcefCoordinate {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function geodeticToEcef(coordinate: GeodeticCoordinate): EcefCoordinate {
  const phi = coordinate.latitudeDeg * DEG_TO_RAD;
  const lambda = coordinate.longitudeDeg * DEG_TO_RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const primeVerticalRadius =
    WGS84.semiMajorAxisM / Math.sqrt(1 - WGS84.eccentricitySq * sinPhi * sinPhi);
  const heightSum = primeVerticalRadius + coordinate.ellipsoidHeightM;
  return {
    x: heightSum * cosPhi * Math.cos(lambda),
    y: heightSum * cosPhi * Math.sin(lambda),
    z: (primeVerticalRadius * (1 - WGS84.eccentricitySq) + coordinate.ellipsoidHeightM) * sinPhi,
  };
}

/** Bowring's closed-form inverse. Sub-millimetre for terrestrial heights. */
function ecefToGeodetic(ecef: EcefCoordinate): GeodeticCoordinate {
  const p = Math.hypot(ecef.x, ecef.y);
  if (p === 0) {
    // On the polar axis. Not reachable from San Francisco, but the contract is total.
    const sign = ecef.z >= 0 ? 1 : -1;
    return {
      latitudeDeg: sign * 90,
      longitudeDeg: 0,
      ellipsoidHeightM: Math.abs(ecef.z) - WGS84.semiMinorAxisM,
    };
  }
  const theta = Math.atan2(ecef.z * WGS84.semiMajorAxisM, p * WGS84.semiMinorAxisM);
  const sinTheta = Math.sin(theta);
  const cosTheta = Math.cos(theta);
  const phi = Math.atan2(
    ecef.z + ECCENTRICITY_PRIME_SQ * WGS84.semiMinorAxisM * sinTheta * sinTheta * sinTheta,
    p - WGS84.eccentricitySq * WGS84.semiMajorAxisM * cosTheta * cosTheta * cosTheta,
  );
  const sinPhi = Math.sin(phi);
  const primeVerticalRadius =
    WGS84.semiMajorAxisM / Math.sqrt(1 - WGS84.eccentricitySq * sinPhi * sinPhi);
  return {
    latitudeDeg: phi * RAD_TO_DEG,
    longitudeDeg: Math.atan2(ecef.y, ecef.x) * RAD_TO_DEG,
    ellipsoidHeightM: p / Math.cos(phi) - primeVerticalRadius,
  };
}

/**
 * Convert a WGS84 coordinate into the local frame.
 *
 * **Offline use only.** Call this in the bake or in server-side geocoding, never in a
 * frame loop — the result is what ships to the client.
 */
export function geodeticToLocal(
  coordinate: GeodeticCoordinate,
  origin: GeodeticCoordinate = SF_LOCAL_ORIGIN,
): LocalPosition {
  const originEcef = geodeticToEcef(origin);
  const pointEcef = geodeticToEcef(coordinate);
  const dx = pointEcef.x - originEcef.x;
  const dy = pointEcef.y - originEcef.y;
  const dz = pointEcef.z - originEcef.z;

  const phi = origin.latitudeDeg * DEG_TO_RAD;
  const lambda = origin.longitudeDeg * DEG_TO_RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinLambda = Math.sin(lambda);
  const cosLambda = Math.cos(lambda);

  const east = -sinLambda * dx + cosLambda * dy;
  const north = -sinPhi * cosLambda * dx - sinPhi * sinLambda * dy + cosPhi * dz;
  const up = cosPhi * cosLambda * dx + cosPhi * sinLambda * dy + sinPhi * dz;

  return { x: east, y: up, z: -north };
}

/**
 * Convert a local-frame position back to WGS84.
 *
 * **Offline and tooling use only** — for QA overlays, Mapillary lookups and debugging
 * the bake. Nothing in the shipped client should need it.
 */
export function localToGeodetic(
  position: LocalPosition,
  origin: GeodeticCoordinate = SF_LOCAL_ORIGIN,
): GeodeticCoordinate {
  const east = position.x;
  const up = position.y;
  const north = -position.z;

  const phi = origin.latitudeDeg * DEG_TO_RAD;
  const lambda = origin.longitudeDeg * DEG_TO_RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinLambda = Math.sin(lambda);
  const cosLambda = Math.cos(lambda);

  const dx = -sinLambda * east - sinPhi * cosLambda * north + cosPhi * cosLambda * up;
  const dy = cosLambda * east - sinPhi * sinLambda * north + cosPhi * sinLambda * up;
  const dz = cosPhi * north + sinPhi * up;

  const originEcef = geodeticToEcef(origin);
  return ecefToGeodetic({
    x: originEcef.x + dx,
    y: originEcef.y + dy,
    z: originEcef.z + dz,
  });
}
