import { BoxGeometry, Matrix4, PlaneGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { pushOut } from './blockers.js';
import { footprintBlocker } from './footprint.js';

/** A 30 × 12 × 20 m building with its base at y = 0. */
function house(): BoxGeometry {
  const geometry = new BoxGeometry(30, 12, 20);
  geometry.translate(0, 6, 0);
  return geometry;
}

function blockerOf(geometry: BoxGeometry | PlaneGeometry, matrix: Matrix4) {
  return footprintBlocker(
    geometry.getAttribute('position').array,
    geometry.index?.array ?? null,
    matrix.elements,
  );
}

describe('footprintBlocker', () => {
  it('finds the four walls and faces them out, wherever the building is turned', () => {
    const matrix = new Matrix4().makeRotationY(-1.495).setPosition(-210, 10, 1700);
    const blocker = blockerOf(house(), matrix);

    expect(blocker.outline).toHaveLength(16);
    expect(blocker.maxY).toBeCloseTo(22, 5);
    // Its front, which is +z before the turn: just outside it, and just inside.
    const normal = { x: Math.sin(-1.495), z: Math.cos(-1.495) };
    const out = pushOut(-210 + normal.x * 10.1, 1700 + normal.z * 10.1, 0.35, blocker);
    expect(out?.x).toBeCloseTo(normal.x * 0.25, 5);
    expect(out?.z).toBeCloseTo(normal.z * 0.25, 5);
    const back = pushOut(-210 + normal.x * 9.9, 1700 + normal.z * 9.9, 0.35, blocker);
    expect(back?.x).toBeCloseTo(normal.x * 0.45, 5);
    expect(back?.z).toBeCloseTo(normal.z * 0.45, 5);
  });

  it('leaves a building alone that has no walls to read', () => {
    const roof = new PlaneGeometry(4, 6).rotateX(-Math.PI / 2);
    const blocker = blockerOf(roof, new Matrix4().makeTranslation(100, 5, 200));

    expect(blocker.outline).toBeUndefined();
    expect(blocker.minX).toBeCloseTo(98, 5);
    expect(blocker.maxZ).toBeCloseTo(203, 5);
  });
});
