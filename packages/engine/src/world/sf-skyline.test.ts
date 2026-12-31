import {
  BoxGeometry,
  BufferAttribute,
  LOD,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SkylineBlock, raiseSkyline } from './sf-skyline.js';

const GRID_M = 1 / 32;
const material = new MeshBasicMaterial();

/** A square with one house of 20 m on it, in whole steps from its middle as the files have them. */
function squareAt(x: number, z: number, copies: readonly number[] = [0, 1, 2]): LOD {
  const square = new LOD();
  square.position.set(x, 20, z);
  square.scale.setScalar(GRID_M);
  for (const copy of copies) {
    const house = new BoxGeometry(20, 20, 20);
    const corners = house.getAttribute('position');
    house.setAttribute(
      'position',
      new BufferAttribute(
        Int16Array.from(corners.array, (at) => at / GRID_M),
        3,
      ),
    );
    house.clearGroups();
    house.addGroup(0, 36, 0);
    const mesh = new Mesh(house, [material]);
    // The files say which copy it is at the end of its name.
    mesh.name = `square-${String(copy)}`;
    square.addLevel(mesh, [0, 780, 1500][copy]);
  }
  square.updateMatrixWorld(true);
  return square;
}

const eyeAt = (x: number, y: number, z: number): PerspectiveCamera => {
  const camera = new PerspectiveCamera(60, 1, 1, 9000);
  camera.position.set(x, y, z);
  camera.updateMatrixWorld();
  return camera;
};

/** What three does with every such object on its way through the scene. */
function look(root: Object3D, squares: readonly LOD[], camera: PerspectiveCamera): Mesh[] {
  for (const square of squares) square.update(camera);
  const drawn: Mesh[] = [];
  for (const block of root.children) {
    if (!(block instanceof SkylineBlock)) continue;
    block.update(camera);
    const [mesh] = block.children;
    if (mesh instanceof Mesh && mesh.visible) drawn.push(mesh);
  }
  return drawn;
}

const trianglesOf = (meshes: readonly Mesh[]): number =>
  meshes.reduce(
    (sum, { geometry }) => sum + geometry.groups.reduce((all, { count }) => all + count / 3, 0),
    0,
  );

beforeEach(() => {
  // Time stands still, so that there is always enough of it for another list.
  vi.spyOn(performance, 'now').mockReturnValue(0);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the skyline', () => {
  const nine = (): LOD[] =>
    [250, 750, 1250].flatMap((x) => [250, 750, 1250].map((z) => squareAt(x, z)));

  it('draws nine squares in one go, each where it stands', () => {
    const squares = nine();
    const root = raiseSkyline(squares, [material]);
    expect(root.children).toHaveLength(1);
    const [mesh, ...others] = look(root, squares, eyeAt(750, 300, 5000));
    expect(others).toHaveLength(0);
    expect(mesh?.geometry.groups).toHaveLength(1);
    const position = mesh!.geometry.getAttribute('position');
    const found = new Set<string>();
    for (let at = 0; at < position.count; at += 1) {
      const { x, y, z } = new Vector3()
        .fromBufferAttribute(position, at)
        .applyMatrix4(mesh!.matrixWorld);
      expect(Math.abs(y - 20)).toBeCloseTo(10, 6);
      found.add(`${String(Math.round(x / 500 - 0.5))} ${String(Math.round(z / 500 - 0.5))}`);
    }
    expect(found.size).toBe(9);
  });

  it('leaves out what faces away, and squares that show a closer copy', () => {
    const squares = nine();
    const root = raiseSkyline(squares, [material]);
    const far = trianglesOf(look(root, squares, eyeAt(750, 300, 5000)));
    expect(far).toBeLessThan(9 * 12);
    expect(far).toBeGreaterThanOrEqual(9 * 4);
    // From the middle of the block no square is far enough off.
    expect(look(root, squares, eyeAt(750, 30, 750))).toHaveLength(0);
    // From beside it only the last row is.
    const some = trianglesOf(look(root, squares, eyeAt(750, 300, 2700)));
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(far);
  });

  it('does the same where the copies in between were never unpacked, as on a phone', () => {
    const squares = [squareAt(250, 250, [0, 2]), squareAt(750, 250, [0, 2])];
    const root = raiseSkyline(squares, [material]);
    expect(look(root, squares, eyeAt(500, 300, 5000))).toHaveLength(1);
    // Nothing but a true copy, and so nothing to draw together.
    expect(raiseSkyline([squareAt(250, 250, [0])], [material]).children).toHaveLength(0);
  });

  it('leaves out what is behind the camera', () => {
    const squares = nine();
    const root = raiseSkyline(squares, [material]);
    const camera = eyeAt(750, 300, 5000);
    camera.rotation.y = Math.PI;
    camera.updateMatrixWorld();
    expect(look(root, squares, camera)).toHaveLength(0);
  });

  it('is the only one to draw those copies, until it is taken down', () => {
    const squares = nine();
    const root = raiseSkyline(squares, [material]);
    const copies = squares.map(({ levels }) => levels.at(-1)!.object);
    const camera = eyeAt(0, 0, 0);
    expect(copies.some(({ layers }) => layers.test(camera.layers))).toBe(false);
    (root.children[0] as SkylineBlock).dispose();
    expect(copies.every(({ layers }) => layers.test(camera.layers))).toBe(true);
    expect(root.children).toHaveLength(0);
  });
});
