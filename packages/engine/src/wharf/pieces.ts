/**
 * One mesh cut into several that share its corners, so that whatever is behind the camera is not
 * drawn. A pier 300 m long is never in the picture as a whole for somebody who stands on it.
 */

import { Box3, BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3 } from 'three';

/**
 * `pieceOf` says for each triangle, by the middle of it, which piece it belongs to. Whatever moves
 * or lights the corners of `whole` afterwards does so in all of them.
 */
export function inPieces(
  whole: Mesh,
  pieceOf: (x: number, y: number, z: number, triangle: number) => number,
): Mesh[] {
  const { geometry } = whole;
  const position = geometry.getAttribute('position');
  const corners = new Map<number, number[]>();
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const key = pieceOf(x, y, z, i / 3);
    const list = corners.get(key);
    if (list === undefined) corners.set(key, [i, i + 1, i + 2]);
    else list.push(i, i + 1, i + 2);
  }
  const p = new Vector3();
  return [...corners.entries()]
    .sort(([one], [two]) => one - two)
    .map(([key, list]) => {
      const piece = new BufferGeometry();
      for (const [name, attribute] of Object.entries(geometry.attributes))
        piece.setAttribute(name, attribute);
      piece.setIndex(new BufferAttribute(new Uint32Array(list), 1));
      const box = new Box3();
      for (const i of list) box.expandByPoint(p.fromBufferAttribute(position, i));
      piece.boundingSphere = box.getBoundingSphere(new Sphere());
      const mesh = new Mesh(piece, whole.material);
      mesh.name = `${whole.name}-${String(key)}`;
      mesh.position.copy(whole.position);
      mesh.castShadow = whole.castShadow;
      mesh.receiveShadow = whole.receiveShadow;
      return mesh;
    });
}
