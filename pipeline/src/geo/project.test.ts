import { SF_LOCAL_ORIGIN, localToGeodetic } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import { projectLatLon, projectPosition, projectPositions } from './project.js';
import type { GeoPosition } from './geojson.js';

describe('projectPosition', () => {
  it('puts the frame origin at (0, 0)', () => {
    const origin = projectPosition([SF_LOCAL_ORIGIN.longitudeDeg, SF_LOCAL_ORIGIN.latitudeDeg]);
    expect(origin.x).toBe(0);
    expect(origin.z).toBe(0);
  });

  it('sends East to +x and North to −z', () => {
    // The axis convention the whole bake rests on: +x East, +y Up, +z SOUTH. A point north
    // of the origin therefore has negative z, which is the sign everyone gets wrong once.
    const east = projectPosition([
      SF_LOCAL_ORIGIN.longitudeDeg + 0.01,
      SF_LOCAL_ORIGIN.latitudeDeg,
    ]);
    expect(east.x).toBeGreaterThan(0);
    expect(Math.abs(east.z)).toBeLessThan(1);

    const north = projectPosition([
      SF_LOCAL_ORIGIN.longitudeDeg,
      SF_LOCAL_ORIGIN.latitudeDeg + 0.01,
    ]);
    expect(north.z).toBeLessThan(0);
    expect(Math.abs(north.x)).toBeLessThan(1);
  });

  it('scales roughly like the local metre', () => {
    // 0.01° of latitude is about 1.11 km anywhere on the ellipsoid.
    const north = projectPosition([
      SF_LOCAL_ORIGIN.longitudeDeg,
      SF_LOCAL_ORIGIN.latitudeDeg + 0.01,
    ]);
    expect(-north.z).toBeGreaterThan(1_105);
    expect(-north.z).toBeLessThan(1_115);
  });

  it('round-trips through localToGeodetic', () => {
    // The pipeline projects and the fixtures un-project; if the two disagreed, every fixture
    // coordinate would be silently wrong in a way no other test could see.
    const source: GeoPosition = [-122.4203, 37.765];
    const local = projectPosition(source);
    const back = localToGeodetic({ x: local.x, y: 0, z: local.z });
    expect(back.longitudeDeg).toBeCloseTo(source[0], 6);
    expect(back.latitudeDeg).toBeCloseTo(source[1], 6);
  });

  it('quantises to a tenth of a millimetre', () => {
    // Determinism has to be a property of the code, not of whichever libm Node linked:
    // Math.sin is not required to be correctly rounded, so the projection is snapped well
    // above that noise floor.
    const point = projectPosition([-122.4203, 37.765]);
    expect(point.x).toBe(Math.round(point.x * 1e4) / 1e4);
    expect(point.z).toBe(Math.round(point.z * 1e4) / 1e4);
  });

  it('never yields negative zero', () => {
    const point = projectPosition([SF_LOCAL_ORIGIN.longitudeDeg, SF_LOCAL_ORIGIN.latitudeDeg]);
    expect(Object.is(point.x, 0)).toBe(true);
    expect(Object.is(point.z, 0)).toBe(true);
  });
});

describe('projectPositions and projectLatLon', () => {
  it('projects a whole ring', () => {
    const ring: GeoPosition[] = [
      [-122.421, 37.765],
      [-122.42, 37.765],
      [-122.42, 37.766],
    ];
    const projected = projectPositions(ring);
    expect(projected).toHaveLength(3);
    expect(projected[0]).toEqual(projectPosition(ring[0] as GeoPosition));
  });

  it('takes OSM node order (latitude first) and GeoJSON order (longitude first) alike', () => {
    // Overpass gives `{lat, lon}` and GeoJSON gives `[lon, lat]`. Swapping them puts the
    // Mission in the Southern Ocean, so the two entry points are checked against each other.
    expect(projectLatLon(37.765, -122.4203)).toEqual(projectPosition([-122.4203, 37.765]));
  });
});
