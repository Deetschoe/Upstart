/**
 * A long stretch of coast in a few pieces, so that only what is near or in the picture is drawn.
 * They share one set of corners: whoever moves a corner or lights a lamp moves it in all of them.
 */

import { BufferGeometry, Mesh, type BufferAttribute } from 'three';

/** Those faces of `whole` whose middle `isIn` says yes to. */
export function facesOf(
  whole: BufferGeometry,
  isIn: (x: number, y: number, z: number) => boolean,
): BufferGeometry {
  const places = whole.getAttribute('position');
  const corners = (whole.index as BufferAttribute).array;
  const mine: number[] = [];
  for (let k = 0; k < corners.length; k += 3) {
    const [a, b, c] = [corners[k]!, corners[k + 1]!, corners[k + 2]!];
    const x = (places.getX(a) + places.getX(b) + places.getX(c)) / 3;
    const y = (places.getY(a) + places.getY(b) + places.getY(c)) / 3;
    const z = (places.getZ(a) + places.getZ(b) + places.getZ(c)) / 3;
    if (isIn(x, y, z)) mine.push(a, b, c);
  }
  const part = new BufferGeometry();
  for (const [name, corner] of Object.entries(whole.attributes)) part.setAttribute(name, corner);
  part.setIndex(mine);
  // The corners of the others are in the same list, so the sphere has to be measured by hand.
  part.computeBoundingBox();
  const { min, max } = part.boundingBox!;
  min.setScalar(Infinity);
  max.setScalar(-Infinity);
  for (const corner of mine) {
    min.set(
      Math.min(min.x, places.getX(corner)),
      Math.min(min.y, places.getY(corner)),
      Math.min(min.z, places.getZ(corner)),
    );
    max.set(
      Math.max(max.x, places.getX(corner)),
      Math.max(max.y, places.getY(corner)),
      Math.max(max.z, places.getZ(corner)),
    );
  }
  part.computeBoundingSphere();
  part.boundingBox!.getBoundingSphere(part.boundingSphere!);
  return part;
}

export interface Slices {
  readonly meshes: readonly Mesh[];
  /** Shows the pieces that are within reach of `at`, a place along the cut. */
  near(at: number, isShown: boolean): void;
}

/** Cuts `mesh` along an axis at places in the world, and shows each piece only within `reachM`. */
export function slicesOf(
  mesh: Mesh,
  axis: 'x' | 'z',
  cuts: readonly number[],
  reachM: number,
): Slices {
  const zero = mesh.position[axis];
  const pieces = cuts.slice(1).map((to, n) => {
    const from = cuts[n]!;
    const isIn = (x: number, _y: number, z: number): boolean => {
      const at = zero + (axis === 'x' ? x : z);
      return (n === 0 || at >= from) && (n === cuts.length - 2 || at < to);
    };
    const piece = new Mesh(facesOf(mesh.geometry, isIn), mesh.material);
    piece.name = `${mesh.name}-${String(n)}`;
    piece.position.copy(mesh.position);
    piece.updateMatrixWorld();
    piece.matrixAutoUpdate = false;
    piece.castShadow = mesh.castShadow;
    piece.receiveShadow = mesh.receiveShadow;
    return { piece, from, to };
  });
  return {
    meshes: pieces.map(({ piece }) => piece),
    near(at, isShown): void {
      for (const { piece, from, to } of pieces) {
        piece.visible = isShown && at > from - reachM && at < to + reachM;
      }
    },
  };
}
