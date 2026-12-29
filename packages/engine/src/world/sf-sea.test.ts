import { describe, expect, it } from 'vitest';

import { resolveSfDrive } from './sf-arrival.js';
import { resolveSfWalk, type SfHeightfield } from './sf-heightfield.js';
import { isSunkBridge, SF_SEA_FLOOR_Y, SF_SHEET_Y, withSfSea } from './sf-sea.js';

/** A cliff in the west, a quay, and the flat sheet from x = 60 on. A pier runs out at z = 50. */
const land: SfHeightfield = {
  cellM: 2,
  minX: 0,
  minZ: 0,
  cols: 50,
  rows: 50,
  bytes: 0,
  heightAt: (x) => (x < 20 ? 40 : x < 60 ? 0.4 : SF_SHEET_Y),
};
const sea = withSfSea(land, (x, z) => x >= 60 && Math.abs(z - 50) < 4);

describe('the sea round San Francisco', () => {
  it('is waist deep where the model has a flat sheet, and leaves the land and the roads alone', () => {
    expect(sea.heightAt(80, 20)).toBe(SF_SEA_FLOOR_Y);
    expect(sea.heightAt(40, 20)).toBe(0.4);
    expect(sea.heightAt(80, 50)).toBe(SF_SHEET_Y);
    expect(sea.isSea?.(80, 50)).toBe(false);
  });

  it('is under you past the edge, rather than the height of the cliff you left', () => {
    expect(land.heightAt(-30, 20)).toBe(40);
    expect(sea.heightAt(-30, 20)).toBeLessThan(0);
    expect(sea.isSea?.(-30, 20)).toBe(true);
  });

  it('is up on a hill as well, where there is a lake, and the shore of it slopes', () => {
    const depthAt = (x: number): number => Math.max(0, Math.min(0.6, (10 - x) / 5));
    const lake = withSfSea(land, () => false, depthAt);
    expect(lake.heightAt(2, 20)).toBeCloseTo(39.4);
    expect(lake.isSea?.(2, 20)).toBe(true);
    expect(lake.heightAt(15, 20)).toBe(40);
    expect(lake.isSea?.(15, 20)).toBe(false);
    let at = { x: 3, z: 20 };
    for (let step = 0; step < 100; step += 1) {
      const to = { x: at.x + 0.1, z: at.z };
      at = resolveSfWalk(lake, at, to, lake.heightAt(at.x, at.z), 0.35);
    }
    expect(at.x).toBeGreaterThan(12);
  });

  it('lets a wader out over a low shore, and not up a high quay', () => {
    const wade = (field: SfHeightfield): number => {
      let at = { x: 70, z: 20 };
      for (let step = 0; step < 200; step += 1) {
        const to = { x: at.x - 0.1, z: at.z };
        at = resolveSfWalk(field, at, to, field.heightAt(at.x, at.z), 0.35);
      }
      return at.x;
    };
    const quayOf = (heightM: number): SfHeightfield =>
      withSfSea({ ...land, heightAt: (x) => (x < 60 ? heightM : SF_SHEET_Y) }, () => false);
    expect(sea.heightAt(61, 20)).toBeGreaterThan(SF_SEA_FLOOR_Y);
    expect(sea.isSea?.(61, 20)).toBe(true);
    expect(wade(quayOf(0.6))).toBeLessThan(55);
    expect(wade(quayOf(2))).toBeGreaterThan(60);
  });

  it('stops a car at the shore and lets one that is in there out', () => {
    const drive = (fromX: number, toX: number): number =>
      resolveSfDrive(
        sea,
        { x: fromX, z: 20 },
        { x: toX, z: 20, headingRad: Math.PI / 2, speedMps: 10 },
        2,
      ).x;
    expect(drive(57, 58.5)).toBe(57);
    expect(drive(40, 41)).toBe(41);
    expect(drive(70, 69)).toBe(69);
  });

  it.each([
    ['the sea', sea, 60],
    ['a house', { ...land, heightAt: (x: number) => (x < 60 ? 0.4 : 12) }, 60],
  ] as const)('keeps a car out of %s that turns into it at speed', (_, field, edge) => {
    let at = { x: 40, z: 20, headingRad: 0, speedMps: 20 };
    for (let step = 0; step < 400; step++) {
      // Round and round on full lock, drifting towards the edge, with the throttle held down.
      const headingRad = Math.PI / 2 + Math.sin(step / 25) * 1.4;
      const wanted = {
        x: at.x + Math.sin(headingRad) * 0.33,
        z: 20 + ((at.z - 20 + Math.cos(headingRad) * 0.33) % 20),
        headingRad,
        speedMps: 20,
      };
      at = resolveSfDrive(field, at, wanted, 2.1);
      expect(at.x).toBeLessThan(edge);
    }
    // And it can still back away.
    const back = { x: at.x - 0.3, z: at.z, headingRad: Math.PI / 2, speedMps: -5 };
    expect(resolveSfDrive(field, at, back, 2.1).x).toBeLessThan(at.x);
  });
});

describe('the bridge that lies on the water', () => {
  it('is water along its line, out from the shore and no farther to the sides', () => {
    expect(isSunkBridge(3300, -1753)).toBe(true);
    expect(isSunkBridge(3720, -2248)).toBe(true);
    expect(isSunkBridge(2800, -1162)).toBe(false);
    expect(isSunkBridge(3300, -1500)).toBe(false);
    const all = { ...land, minX: 2700, minZ: -2900, cellM: 1, cols: 1200, rows: 2000 };
    const wet = withSfSea({ ...all, heightAt: () => 0.4 }, () => true);
    expect(wet.isSea?.(3300, -1753)).toBe(true);
    expect(wet.isSea?.(3300, -1500)).toBe(false);
  });
});
