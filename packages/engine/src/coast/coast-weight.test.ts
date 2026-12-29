import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { Steel } from '../bridge/steel.js';
import type { Building } from '../sights/scene.js';
import { beachFront } from './beach-front.js';
import { buildCliffHouse } from './cliff-house.js';
import { farCoast } from './far-coast.js';
import { buildHall, hallGlass } from './hall-1896.js';
import { buildHeadland } from './headland.js';
import { buildMileRock } from './mile-rock.js';
import { buildRuin } from './ruin.js';
import { facesOf, slicesOf } from './slices.js';

const ORIGIN = [-8330, 0, -130] as const;

function run<T>(building: Building<T>): T {
  for (;;) {
    const { done, value } = building.next();
    if (done === true) return value;
  }
}

/** A triangle every ten metres from `0` to `990`. */
function row(): BufferGeometry {
  const geometry = new BufferGeometry();
  const at = Array.from({ length: 100 }, (_, n) => [n * 10, 0, 0, n * 10, 1, 0, n * 10, 0, 1]);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at.flat()), 3));
  geometry.setIndex(Array.from({ length: 300 }, (_, n) => n));
  return geometry;
}

describe('a long mesh in pieces', () => {
  it('has every face in exactly one of them, and they share their corners', () => {
    const whole = new Mesh(row(), new MeshBasicMaterial());
    whole.position.x = 5000;
    const { meshes } = slicesOf(whole, 'x', [5000, 5300, 5700, 6000], 100);
    const faces = meshes.map(({ geometry }) => geometry.index!.count / 3);
    expect(faces).toEqual([30, 40, 30]);
    for (const { geometry } of meshes) {
      expect(geometry.getAttribute('position')).toBe(whole.geometry.getAttribute('position'));
      // Its sphere is that of its own faces, or none of them would ever be out of the picture.
      expect(geometry.boundingSphere!.radius).toBeLessThan(210);
    }
  });

  it('shows what is within reach, and nothing once it is put away', () => {
    const slices = slicesOf(new Mesh(row(), new MeshBasicMaterial()), 'x', [0, 300, 700, 1000], 50);
    const shown = (): boolean[] => slices.meshes.map(({ visible }) => visible);
    slices.near(270, true);
    expect(shown()).toEqual([true, true, false]);
    slices.near(1040, true);
    expect(shown()).toEqual([false, false, true]);
    slices.near(500, false);
    expect(shown()).toEqual([false, false, false]);
  });

  it('can be only what lies over a height', () => {
    expect(facesOf(row(), (x) => x >= 900).index!.count).toBe(30);
  });
});

describe('the triangles of the coast', () => {
  const count = (build: (steel: Steel) => void): number => {
    const steel = new Steel(ORIGIN);
    build(steel);
    return steel.triangles;
  };

  it('are no more than there is room for at the baths, then and now', () => {
    const rocks = count((steel) => {
      buildHeadland(steel);
      buildMileRock(steel);
      buildCliffHouse(steel);
    });
    const ruin = count((steel) => {
      buildRuin(steel);
    });
    const hall =
      count((steel) => {
        run(buildHall(steel));
      }) +
      hallGlass(ORIGIN).getAttribute('position').count / 3;
    expect(rocks).toBeLessThan(9000);
    expect(ruin).toBeLessThan(7000);
    // Never both at once.
    expect(hall).toBeGreaterThan(15_000);
    expect(hall).toBeLessThan(25_000);
  });

  it('are spread along the beach', () => {
    const steel = new Steel([-8120, 0, 1400]);
    run(beachFront(steel, () => 8));
    expect(steel.triangles).toBeLessThan(21_000);
  });

  it('are next to nothing from the Golden Gate', () => {
    expect(farCoast().triangles).toBeLessThan(1000);
  });
});
