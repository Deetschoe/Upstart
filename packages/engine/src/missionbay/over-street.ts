/** Lays something flat on a street that is drawn as if it were nearer than it is. */

import { Matrix4, Vector3, type Camera, type Mesh } from 'three';

/** The share of the way to the eye: a little more than `render/sf-shader.ts` takes for a street. */
const NEARER = 0.0135;

/** Everything about the eye made smaller by `share`: it looks the same, and is tested as nearer. */
export function nearerBy(share: number, eye: Vector3, out: Matrix4): Matrix4 {
  const k = 1 - share;
  return out.makeScale(k, k, k).setPosition(eye.x * share, eye.y * share, eye.z * share);
}

/** Otherwise the street covers it as soon as one looks from a little higher up. */
export function layOver(mesh: Mesh): void {
  const own = new Matrix4();
  const drawn = new Matrix4();
  const eye = new Vector3();
  mesh.onBeforeRender = (_renderer, _scene, camera: Camera): void => {
    own.copy(mesh.matrixWorld);
    mesh.matrixWorld.premultiply(
      nearerBy(NEARER, eye.setFromMatrixPosition(camera.matrixWorld), drawn),
    );
  };
  mesh.onAfterRender = (): void => {
    mesh.matrixWorld.copy(own);
  };
}
