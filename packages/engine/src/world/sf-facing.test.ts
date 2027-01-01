import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { profileFor } from '../render/device-profile.js';
import { CitySquare, LEVELS_M, RINGS_M, SIDES, facingIndex, furtherFrom, viewOf } from './sf-facing.js'; // prettier-ignore
import { AWAY_M, FAR_SLACK } from './sf-squares.js';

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

  it('leaves out the same ones however the corners are kept', () => {
    // The city comes in whole numbers from a file and with its axes stretched; this is one house.
    const size = 30;
    const plain = house.getAttribute('position');
    const packed = new BufferGeometry().setIndex(house.getIndex());
    const woven = new BufferGeometry().setIndex(house.getIndex());
    const shares = new Int16Array(plain.count * 4);
    const strands = new Float32Array(plain.count * 5);
    for (let i = 0; i < plain.count; i += 1) {
      const at = [plain.getX(i), plain.getY(i), plain.getZ(i)];
      shares.set(
        at.map((one) => Math.round((one / size) * 32767)),
        i * 4,
      );
      strands.set(at, i * 5 + 2);
    }
    packed.setAttribute('position', new BufferAttribute(shares, 4, true));
    woven.setAttribute(
      'position',
      new InterleavedBufferAttribute(new InterleavedBuffer(strands, 5), 3, 2),
    );
    const grown = stands.clone().scale(new Vector3(size, size, size));
    const mirror = new Matrix4().makeScale(-1, 1, 1);
    const flipped = house.clone().applyMatrix4(mirror);
    for (let view = 0; view < SIDES * RINGS_M.length * (LEVELS_M.length - 1); view += 1) {
      const list = [...facingIndex(house, stands, middle, view)];
      expect([...facingIndex(packed, grown, middle, view)]).toEqual(list);
      expect([...facingIndex(woven, stands, middle, view)]).toEqual(list);
      expect([...facingIndex(flipped, stands.clone().multiply(mirror), middle, view)]).toEqual(
        list,
      );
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

  it('keeps the parts of a square apart', () => {
    const square = house.clone();
    square.clearGroups();
    square.addGroup(0, 12, 0);
    square.addGroup(12, 24, 2);
    const mesh = new Mesh(square);
    const lod = new CitySquare();
    lod.addLevel(mesh, 0);
    lod.updateMatrixWorld(true);
    lod.settle([mesh]);
    const camera = new PerspectiveCamera();
    camera.position.set(2000, 100, 10);
    camera.updateMatrixWorld(true);
    vi.spyOn(performance, 'now').mockReturnValue(1e9);
    lod.update(camera);
    const { groups } = mesh.geometry;
    expect(mesh.geometry).not.toBe(square);
    expect(groups.map(({ materialIndex }) => materialIndex)).toEqual([0, 2]);
    expect(groups[1]?.start).toBe(groups[0]?.count);
    expect((groups[0]?.count ?? 0) + (groups[1]?.count ?? 0)).toBe(mesh.geometry.getIndex()?.count);
  });

  it('picks a simpler copy sooner from a hill, and not from a street', () => {
    const [close, simple] = [new Mesh(house), new Mesh(house)];
    const lod = new CitySquare();
    lod.addLevel(close, 0);
    lod.addLevel(simple, 780);
    lod.updateMatrixWorld(true);
    lod.settle([close, simple]);
    const camera = new PerspectiveCamera();
    const isSimpleFrom = (y: number, z: number): boolean => {
      camera.position.set(0, y, z);
      camera.updateMatrixWorld(true);
      lod.update(camera);
      return simple.visible && !close.visible;
    };
    expect(isSimpleFrom(8, 650)).toBe(false);
    expect(isSimpleFrom(120, 330)).toBe(false);
    expect(isSimpleFrom(120, 650)).toBe(true);
    expect(isSimpleFrom(8, 650)).toBe(false);
    expect(camera.zoom).toBe(1);
  });
});

describe('the simple copy of a square seen from above its roofs', () => {
  const corner = Math.hypot(250, 250);

  it('is never the one somebody stands on, on any device', () => {
    for (const shortSide of [375, 393, 744, 1024]) {
      const { farCopyM } = profileFor({ isTouch: true, shortSide, memoryGb: undefined });
      const takesOverM = farCopyM ?? Infinity;
      for (const aboveM of [0, 40, 60, 80, 300]) {
        expect((takesOverM * (1 - FAR_SLACK)) / furtherFrom(aboveM, takesOverM)).toBeGreaterThan(corner); // prettier-ignore
      }
    }
  });

  it('comes at half the distance where there is room for it, as on a computer', () => {
    expect(furtherFrom(20, AWAY_M[1])).toBe(1);
    expect(furtherFrom(100, AWAY_M[1])).toBe(2);
    expect(furtherFrom(100)).toBe(2);
  });
});
