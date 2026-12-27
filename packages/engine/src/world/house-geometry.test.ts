import { MeshLambertMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { cottageGeometry, HOUSE_VARIANTS, victorianGeometry } from './house-geometry.js';
import {
  BUILDING_KINDS,
  buildingKind,
  buildingVariant,
  createPlacedBuildings,
} from './placed-buildings.js';

const looks = Array.from({ length: HOUSE_VARIANTS }, (_, at) => at);

describe('the houses', () => {
  for (const [id, build] of [
    ['shed', cottageGeometry],
    ['house', victorianGeometry],
  ] as const) {
    const kind = buildingKind(id);
    if (kind === null) throw new Error(`no ${id}`);

    it(`keeps every part of the ${id} inside what it collides with`, () => {
      // Steps or a bay past the footprint could be walked through, and a gable past the height
      // would stand above the roof a player lands on.
      for (const look of looks) {
        const box = build(kind, look).boundingBox;
        expect(box?.min.x).toBeGreaterThanOrEqual(-kind.widthM / 2 - 1e-6);
        expect(box?.max.x).toBeLessThanOrEqual(kind.widthM / 2 + 1e-6);
        expect(box?.min.z).toBeGreaterThanOrEqual(-kind.depthM / 2 - 1e-6);
        expect(box?.max.z).toBeLessThanOrEqual(kind.depthM / 2 + 1e-6);
        expect(box?.min.y).toBeCloseTo(0, 6);
        expect(box?.max.y).toBeCloseTo(kind.heightM, 6);
        // And it fills it, so nobody bumps into air in front of the steps.
        expect(box?.min.z).toBeLessThan(-kind.depthM / 2 + 0.25);
      }
    });

    it(`builds the ${id} cheaply enough to fill the batch`, () => {
      expect((build(kind, 0).getIndex()?.count ?? 0) / 3).toBeLessThan(650);
    });

    it(`paints the ${id} differently from one look to the next`, () => {
      const walls = looks.map((look) =>
        Array.from(build(kind, look).getAttribute('color').array.slice(0, 3)).join(),
      );
      expect(new Set(walls).size).toBe(HOUSE_VARIANTS);
    });
  }
});

describe('which look a building has', () => {
  it('is the same every time for one spot, and every look turns up along a street', () => {
    const seen = new Set<number>();
    for (let x = 0; x < 200; x += 5) {
      const look = buildingVariant(x, 40, HOUSE_VARIANTS);
      expect(look).toBe(buildingVariant(x, 40, HOUSE_VARIANTS));
      expect(look).toBeGreaterThanOrEqual(0);
      expect(look).toBeLessThan(HOUSE_VARIANTS);
      seen.add(look);
    }
    expect(seen.size).toBe(HOUSE_VARIANTS);
  });

  it('gives the shader what it needs to draw windows on every kind', () => {
    // A batch takes its layout from the first geometry, and rejects any that differ.
    const field = createPlacedBuildings(new MeshLambertMaterial());
    for (const name of ['position', 'normal', 'color', 'surfaceA', 'surfaceB']) {
      expect(field.mesh.geometry.getAttribute(name), name).toBeDefined();
    }
    for (const kind of BUILDING_KINDS) expect(field.place(kind.id, 3, 0, 4, 0)).not.toBeNull();
    field.dispose();
  });
});
