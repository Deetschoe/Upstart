import { describe, expect, it } from 'vitest';
import {
  IDENTITY_TRANSFORM,
  SF_LOCAL_ORIGIN,
  geodeticToLocal,
  isGeodeticCoordinate,
  isLocalTransform,
  isQuaternion,
  isVec3,
  localToGeodetic,
} from './coords.js';

describe('the local ENU frame', () => {
  it('places the origin at exactly zero', () => {
    const local = geodeticToLocal(SF_LOCAL_ORIGIN);
    expect(local.x).toBeCloseTo(0, 9);
    expect(local.y).toBeCloseTo(0, 9);
    expect(local.z).toBeCloseTo(0, 9);
  });

  it('maps North to -z and East to +x', () => {
    // ~1 km North of City Hall. One degree of latitude is ~111.1 km.
    const north = geodeticToLocal({
      latitudeDeg: SF_LOCAL_ORIGIN.latitudeDeg + 1 / 111.132,
      longitudeDeg: SF_LOCAL_ORIGIN.longitudeDeg,
      ellipsoidHeightM: 0,
    });
    expect(north.z).toBeLessThan(-990);
    expect(north.z).toBeGreaterThan(-1010);
    expect(Math.abs(north.x)).toBeLessThan(1);

    const east = geodeticToLocal({
      latitudeDeg: SF_LOCAL_ORIGIN.latitudeDeg,
      longitudeDeg: SF_LOCAL_ORIGIN.longitudeDeg + 0.01,
      ellipsoidHeightM: 0,
    });
    expect(east.x).toBeGreaterThan(0);
    expect(Math.abs(east.z)).toBeLessThan(1);
  });

  it('maps altitude to +y', () => {
    const up = geodeticToLocal({ ...SF_LOCAL_ORIGIN, ellipsoidHeightM: 600 });
    expect(up.y).toBeCloseTo(600, 3);
  });

  it('round-trips every corner of San Francisco to sub-millimetre accuracy', () => {
    const corners = [
      { latitudeDeg: 37.708, longitudeDeg: -122.514, ellipsoidHeightM: 0 }, // SW
      { latitudeDeg: 37.833, longitudeDeg: -122.514, ellipsoidHeightM: 0 }, // NW
      { latitudeDeg: 37.708, longitudeDeg: -122.357, ellipsoidHeightM: 0 }, // SE
      { latitudeDeg: 37.833, longitudeDeg: -122.357, ellipsoidHeightM: 0 }, // NE
      { latitudeDeg: 37.7544, longitudeDeg: -122.4477, ellipsoidHeightM: 280 }, // Twin Peaks
    ];

    for (const corner of corners) {
      const restored = localToGeodetic(geodeticToLocal(corner));
      // 1e-8 degrees is about a millimetre.
      expect(restored.latitudeDeg).toBeCloseTo(corner.latitudeDeg, 8);
      expect(restored.longitudeDeg).toBeCloseTo(corner.longitudeDeg, 8);
      expect(restored.ellipsoidHeightM).toBeCloseTo(corner.ellipsoidHeightM, 3);
    }
  });

  it('agrees with an independent great-circle distance across the city', () => {
    // City Hall to the Ferry Building. Checked against haversine on a sphere rather
    // than a hand-written constant, so the test cannot drift with the projection.
    const target = { latitudeDeg: 37.7955, longitudeDeg: -122.3937, ellipsoidHeightM: 0 };
    const ferryBuilding = geodeticToLocal(target);
    const planar = Math.hypot(ferryBuilding.x, ferryBuilding.z);

    const toRad = (deg: number): number => (deg * Math.PI) / 180;
    const meanRadiusM = 6371008.8;
    const dLat = toRad(target.latitudeDeg - SF_LOCAL_ORIGIN.latitudeDeg);
    const dLon = toRad(target.longitudeDeg - SF_LOCAL_ORIGIN.longitudeDeg);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(SF_LOCAL_ORIGIN.latitudeDeg)) *
        Math.cos(toRad(target.latitudeDeg)) *
        Math.sin(dLon / 2) ** 2;
    const haversine = 2 * meanRadiusM * Math.asin(Math.sqrt(a));

    // The WGS84 ellipsoid's local radius of curvature at 37.8 degrees north differs
    // from the sphere's mean radius by roughly a tenth of a percent, so the two
    // methods legitimately disagree by a couple of metres over three kilometres.
    // A 0.5% band catches a broken projection while tolerating that difference.
    expect(Math.abs(planar - haversine) / haversine).toBeLessThan(0.005);
    // Sanity floor: this is a real cross-city distance, not a rounding artefact.
    expect(planar).toBeGreaterThan(2000);
  });
});

describe('coordinate guards', () => {
  it('accepts well-formed values', () => {
    expect(isVec3({ x: 1, y: 2, z: 3 })).toBe(true);
    expect(isQuaternion({ x: 0, y: 0, z: 0, w: 1 })).toBe(true);
    expect(isLocalTransform(IDENTITY_TRANSFORM)).toBe(true);
    expect(isGeodeticCoordinate(SF_LOCAL_ORIGIN)).toBe(true);
  });

  it('rejects non-finite components', () => {
    expect(isVec3({ x: Number.NaN, y: 0, z: 0 })).toBe(false);
    expect(isVec3({ x: Number.POSITIVE_INFINITY, y: 0, z: 0 })).toBe(false);
    expect(isVec3({ x: 1, y: 2 })).toBe(false);
    expect(isVec3(null)).toBe(false);
  });

  it('rejects a quaternion that is not unit length', () => {
    expect(isQuaternion({ x: 0, y: 0, z: 0, w: 0 })).toBe(false);
    expect(isQuaternion({ x: 1, y: 1, z: 1, w: 1 })).toBe(false);
  });

  it('rejects out-of-range geodetic coordinates', () => {
    expect(isGeodeticCoordinate({ latitudeDeg: 91, longitudeDeg: 0, ellipsoidHeightM: 0 })).toBe(
      false,
    );
    expect(isGeodeticCoordinate({ latitudeDeg: 0, longitudeDeg: 181, ellipsoidHeightM: 0 })).toBe(
      false,
    );
  });
});
