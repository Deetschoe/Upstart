import { BoxGeometry, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CitySquare, LEVELS_M, RINGS_M, SIDES, facingIndex, viewOf } from './sf-facing.js';

const middle = new Vector3(1000, 50, -2000);
/** A house at the corner of its square, turned a little, as the streets are. */
const stands = new Matrix4().makeRotationY(0.3).setPosition(1210, 40, -1790);
const house = new BoxGeometry(12, 11, 25);

/** The triangles that face `eye`, as the graphics card would decide it. */
function facing(eye: Vector3): Set<string> {
  const position = house.getAttribute('position');
  const index = house.getIndex();
  const seen = new Set<string>();
  for (let i = 0; i < (index?.count ?? 0); i += 3) {
    const ids = [0, 1, 2].map((n) => index?.getX(i + n) ?? 0);
    const [a, b, c] = ids.map((id) =>
      new Vector3().fromBufferAttribute(position, id).applyMatrix4(stands),
    );
    if (a === undefined || b === undefined || c === undefined) continue;
    const normal = b.sub(a).cross(c.sub(a));
    if (normal.dot(eye.clone().sub(a)) > 0) seen.add(ids.join());
  }
  return seen;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the walls of a distant square', () => {
  it('leaves out none that a camera on that side can see', () => {
    for (let turn = 0; turn < 360; turn += 3) {
      for (const metres of [601, 1099, 1500, 3500]) {
        for (const up of [-249, -29, 0, 29, 45, 99, 150, 899]) {
          const angle = (turn * Math.PI) / 180;
          const eye = new Vector3(Math.sin(angle) * metres, up, Math.cos(angle) * metres);
          eye.add(middle);
          const view = viewOf(middle, eye);
          expect(view).not.toBeNull();
          const kept = facingIndex(house, stands, middle, view ?? 0);
          const list = new Set<string>();
          for (let i = 0; i < kept.length; i += 3) list.add(kept.slice(i, i + 3).join());
          for (const triangle of facing(eye)) expect(list.has(triangle)).toBe(true);
        }
      }
    }
  });

  it('leaves out a good part of a house from every side', () => {
    const above = LEVELS_M.length - 2;
    const far = (above * RINGS_M.length + RINGS_M.length - 1) * SIDES;
    for (let side = 0; side < SIDES; side += 1) {
      const kept = facingIndex(house, stands, middle, far + side).length / 3;
      // Two walls or three, the roof and the floor, of twelve triangles in all.
      expect(kept).toBeLessThanOrEqual(10);
      expect(kept).toBeGreaterThanOrEqual(6);
    }
  });

  it('leaves out the roof as well from the street below', () => {
    const roofs = (y: number): number => {
      const view = viewOf(middle, new Vector3(3500, middle.y + y, -2000));
      const kept = facingIndex(house, stands, middle, view ?? 0);
      const normal = house.getAttribute('normal');
      return kept.filter((corner) => normal.getY(corner) > 0.9).length;
    };
    expect(roofs(-40)).toBe(0);
    expect(roofs(40)).toBe(6);
  });

  it('draws the square whole from close by and from far above', () => {
    expect(viewOf(middle, new Vector3(1100, 60, -2000))).toBeNull();
    expect(viewOf(middle, new Vector3(3000, 2000, -2000))).toBeNull();
  });

  it('swaps a copy by side and gives it back whole', () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 20));
    const near = new Mesh(house);
    const far = new Mesh(house.clone());
    const whole = far.geometry;
    const square = new CitySquare();
    square.addLevel(near, 0);
    square.addLevel(far, 1200);
    square.updateMatrixWorld(true);
    square.settle([near, far]);
    const camera = new PerspectiveCamera();
    const look = (x: number, z: number): number => {
      camera.position.set(x, 100, z);
      camera.updateMatrixWorld(true);
      square.update(camera);
      return far.geometry.getIndex()?.count ?? 0;
    };
    const all = whole.getIndex()?.count ?? 0;
    expect(look(2000, 10)).toBeLessThan(all);
    const east = far.geometry;
    look(-2000, 10);
    expect(far.geometry).not.toBe(east);
    look(2000, 10);
    expect(far.geometry).toBe(east);
    // Round the square and round again: old lists go, and the corners they shared stay.
    let freed = 0;
    whole.addEventListener('dispose', () => (freed += 1));
    for (let turn = 0; turn < 60; turn += 1) {
      look(Math.sin(turn / 5) * 2000, Math.cos(turn / 5) * 2000);
    }
    expect(far.geometry.getAttribute('position')).toBe(whole.getAttribute('position'));
    expect(east.getAttribute('position')).toBeUndefined();
    square.dispose();
    expect(far.geometry).toBe(whole);
    expect(whole.getAttribute('position')).toBeDefined();
    expect(freed).toBe(0);
  });
});
