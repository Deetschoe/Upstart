/**
 * The light of a room under the street: the sun and the lamps up there have nothing to do with
 * it, and nothing in it is farther away than its own walls or what is painted outside a window.
 */

import {
  Color,
  type DirectionalLight,
  type HemisphereLight,
  type Light,
  type PerspectiveCamera,
  type Scene,
} from 'three';

import type { WorldFrame } from '../runtime/world-layer.js';

const SKY = 2.55;
const SUN = 0.7;

export interface IndoorLight {
  /**
   * Every frame somebody is inside. `null` gives the street its lamps back.
   *
   * @param dim How much of the light is on, for a lamp with a loose contact.
   */
  light(frame: WorldFrame | null, dim?: number): void;
}

/** @param farM How far the camera sees. A number of its own, so that each knows what it set. */
export function createIndoorLight(scene: Scene, farM: number): IndoorLight {
  const warm = new Color(1, 0.985, 0.96);
  let farBefore: { readonly camera: PerspectiveCamera; readonly far: number } | null = null;
  let streetBefore: number | null = null;
  return {
    light(frame, dim = 1): void {
      const street = scene.getObjectByName('street-light') as Light | undefined;
      if (frame === null) {
        if (streetBefore !== null && street !== undefined) street.intensity = streetBefore;
        streetBefore = null;
        if (farBefore !== null && farBefore.camera.far === farM) {
          farBefore.camera.far = farBefore.far;
          farBefore.camera.updateProjectionMatrix();
        }
        farBefore = null;
        return;
      }
      // The sky sets these again on every frame out of doors, so there is nothing to put back.
      const sun = scene.getObjectByName('sun') as DirectionalLight | undefined;
      const sky = scene.getObjectByName('sky-fill') as HemisphereLight | undefined;
      if (sky !== undefined) {
        sky.intensity = SKY * dim;
        sky.color.copy(warm);
        sky.groundColor.setRGB(0.8, 0.74, 0.68);
      }
      if (sun !== undefined) {
        sun.intensity = SUN * dim;
        sun.color.copy(warm);
      }
      if (street !== undefined) {
        streetBefore ??= street.intensity;
        street.intensity = 0;
      }
      const { camera } = frame;
      if (!frame.detached && camera.far !== farM) {
        farBefore = { camera, far: camera.far };
        camera.far = farM;
        camera.updateProjectionMatrix();
      }
    },
  };
}
