import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { GRID_X0 } from '../airport/land.js';
import { SF_SURFACE } from '../render/sf-shader.js';
import { FOOT_Z, boxOf } from './ground.js';
import { VERGE_TO_X, createVerge } from './verge.js';

const MATERIALS = [new MeshBasicMaterial()];
const ROW = 15;
/** Land that rises to the east, with a street on it. */
const ground = (baseM: number) => ({
  field: {
    cellM: 2,
    minX: -9000,
    minZ: 0,
    cols: 1,
    rows: 1,
    bytes: 0,
    heightAt: (x: number): number => baseM + (x + 4500) / 50,
  },
  isRoad: (x: number): boolean => x > -4300 && x < -4288,
});

describe('the verge beyond the county line', () => {
  it('goes on from the edge of the ground, as steep and never above it, facing up', () => {
    const mesh = createVerge(boxOf({ col: -9, row: ROW }), ground(40), MATERIALS)!;
    const at = mesh.geometry.getAttribute('position');
    const up = mesh.geometry.getAttribute('normal');
    for (let corner = 0; corner < at.count; corner += 1) {
      const underM = 40 + (at.getX(corner) + 4500) / 50 - at.getY(corner);
      expect(underM).toBeGreaterThan(0);
      expect(underM).toBeLessThan(0.5);
      expect(at.getZ(corner)).toBeGreaterThan(FOOT_Z - 3);
      expect(up.getY(corner)).toBeGreaterThan(0.99);
    }
  });

  it('carries a street on as asphalt', () => {
    const { geometry } = createVerge(boxOf({ col: -9, row: ROW }), ground(40), MATERIALS)!;
    const at = geometry.getAttribute('position');
    const surface = geometry.getAttribute('surface');
    const paved = [...Array(at.count).keys()].filter(
      (corner) => surface.getX(corner) === SF_SURFACE.parking,
    );
    expect(paved).toHaveLength(12);
    expect(Math.min(...paved.map((corner) => at.getX(corner)))).toBe(-4300);
  });

  it('ends where the airport’s land begins', () => {
    expect(VERGE_TO_X).toBe(GRID_X0);
  });

  it('is not on the water, nor where other land begins, nor inside the city', () => {
    expect(createVerge(boxOf({ col: -9, row: ROW }), ground(-20), MATERIALS)).toBeNull();
    const east = boxOf({ col: VERGE_TO_X / 500, row: ROW });
    expect(createVerge(east, ground(40), MATERIALS)).toBeNull();
    expect(createVerge(boxOf({ col: -9, row: ROW - 1 }), ground(40), MATERIALS)).toBeNull();
  });
});
