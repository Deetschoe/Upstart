import { BoxGeometry, type BufferGeometry, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CitySquare } from './sf-facing.js';
import { NearList } from './sf-near.js';

/** A square of houses on a slope, its axes stretched and its walls turned like the streets. */
const HOUSES = 8;
const houses: BufferGeometry[] = [];
for (let row = 0; row < HOUSES; row += 1) {
  for (let col = 0; col < HOUSES; col += 1) {
    const house = new BoxGeometry(12, 9 + ((row * col) % 5), 25);
    house.rotateY(0.15 + 0.4 * (col % 3)).translate(col * 60 - 210, row * 6, row * 60 - 210);
    houses.push(house);
  }
}
const slab = new BoxGeometry(520, 2, 520).translate(0, -8, 0);
const square = mergeGeometries([...houses, slab]);
square.clearGroups();
const HALF = HOUSES * HOUSES * 36;
square.addGroup(0, HALF, 0);
square.addGroup(HALF, 36, 3);
const stands = new Matrix4()
  .makeRotationY(0.3)
  .setPosition(1000, 40, -2000)
  .scale(new Vector3(1.1, 1, 1.1));
const mirrored = stands.clone().multiply(new Matrix4().makeScale(-1, 1, 1));

const drawn = (geometry: BufferGeometry): string[] =>
  geometry.groups.flatMap(({ start, count, materialIndex }) => {
    const index = geometry.getIndex();
    return Array.from({ length: count / 3 }, (_, n) =>
      [materialIndex, ...[0, 1, 2].map((k) => index?.getX(start + n * 3 + k))].join(),
    );
  });

/** The triangles that face the camera and have a corner in the picture. */
function visible(whole: BufferGeometry, at: Matrix4, camera: PerspectiveCamera): string[] {
  const position = whole.getAttribute('position');
  const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld);
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  return drawn(whole).filter((name) => {
    const ids = name.split(',').map(Number).slice(1);
    [a, b, c].forEach((into, n) => into.fromBufferAttribute(position, ids[n]!).applyMatrix4(at));
    const inPicture = [a, b, c].some((corner) => {
      const { x, y, z } = corner.clone().project(camera);
      return Math.abs(x) <= 1 && Math.abs(y) <= 1 && Math.abs(z) <= 1;
    });
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    const facing = normal.dot(eye.clone().sub(a)) * Math.sign(at.determinant());
    return inPicture && facing > 0;
  });
}

function cameraAt(x: number, y: number, z: number, turn: number, nod: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 3500);
  camera.position.set(1000 + x, 40 + y, -2000 + z);
  camera.rotation.set(nod, turn, 0, 'YXZ');
  camera.updateMatrixWorld(true);
  return camera;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a square close by', () => {
  it('leaves out nothing that can be seen, from inside it and from beside it', () => {
    for (const at of [stands, mirrored]) {
      const near = new NearList(square, at);
      for (const [x, y, z] of [
        [0, 3, 0],
        [120, 45, -90],
        [-300, 12, 200],
        [600, 90, 40],
        [30, 400, 10],
      ] as const) {
        // prettier-ignore
        for (let turn = 0; turn < 6.2; turn += 0.7) {
          for (const nod of [-0.9, -0.1, 0.3]) {
            const camera = cameraAt(x, y, z, turn, nod);
            near.look(camera);
            const list = new Set(drawn(near.geometry));
            for (const triangle of visible(square, at, camera)) {
              expect(list.has(triangle)).toBe(true);
            }
          }
        }
      }
    }
  });

  it('leaves out most of it in a street', () => {
    const near = new NearList(square, stands);
    near.look(cameraAt(0, 3, 0, 0.4, 0));
    expect(drawn(near.geometry).length).toBeLessThan(drawn(square).length * 0.4);
    expect(near.geometry.drawRange.count).toBe(drawn(near.geometry).length * 3);
  });

  it('is put together again only when something else comes into view', () => {
    const near = new NearList(square, stands);
    near.look(cameraAt(0, 3, 0, 0.4, 0));
    const before = near.geometry.getIndex()?.version;
    near.look(cameraAt(0.01, 3, 0, 0.4, 0));
    expect(near.geometry.getIndex()?.version).toBe(before);
    near.look(cameraAt(0, 3, 0, 2.4, 0));
    expect(near.geometry.getIndex()?.version).toBe((before ?? 0) + 1);
  });

  it('goes with the copy it belongs to, which stays whole for everybody else', () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 20));
    const [close, far] = [new Mesh(square), new Mesh(slab)];
    const lod = new CitySquare();
    lod.addLevel(close, 0);
    lod.addLevel(far, 800);
    lod.updateMatrixWorld(true);
    lod.settle([close, far], close);
    const camera = new PerspectiveCamera();
    const lookFrom = (z: number): void => {
      camera.position.set(0, 3, z);
      camera.updateMatrixWorld(true);
      lod.update(camera);
    };
    lookFrom(10);
    expect(close.geometry).not.toBe(square);
    expect(lod.wholeOf(close)).toBe(square);
    const list = close.geometry;
    lookFrom(2000);
    expect(close.geometry).toBe(square);
    expect(list.getAttribute('position')).toBeUndefined();
    expect(square.getAttribute('position')).toBeDefined();
    lookFrom(10);
    lod.dispose();
    expect(close.geometry).toBe(square);
  });
});
