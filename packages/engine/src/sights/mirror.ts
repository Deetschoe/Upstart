/**
 * The world upside down in a sheet of still water.
 *
 * Just before the water is drawn, what is round it is drawn once more, small, by a camera under
 * the surface that looks up the way the real one looks down. Only the sky, the clouds and the
 * blocks named here are in it: a whole second city would cost as much as the first.
 */

import {
  Color,
  HalfFloatType,
  Light,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Plane,
  type Scene,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type BufferGeometry,
} from 'three';

import { deviceProfile } from '../render/device-profile.js';
import { MIRROR_UNIFORMS } from '../render/mirror-shader.js';
import type { WorldHost } from '../runtime/world-layer.js';

/** A layer of three's own that nothing else in the game uses. */
const LAYER = 7;
/** Smaller than the screen, but with smooth edges: what is thin, like reeds, came out in steps. */
const WIDE_PX = 1024;
const HIGH_PX = 576;
/** The colour the city paints its own ponds. */
const WATER = new Color(0.0497, 0.2423, 0.2961);
const SKY = Object.freeze(['sky-dome', 'clouds', 'sun-disc', 'stars']);

export interface Mirror {
  readonly mesh: Mesh;
  /** `seen` are shown in it, with the sky and the lights. */
  step(elapsedS: number, scene: Scene, seen: readonly Object3D[]): void;
  /** Something falls in: rings run out from there. */
  ring(x: number, z: number): void;
  dispose(): void;
}

/** `whole`, standing where `like` stands, that no camera but the one under the water sees. */
export function onlyInMirror(whole: BufferGeometry, like: Mesh): Mesh {
  const mesh = new Mesh(whole, like.material);
  mesh.name = 'in-mirror';
  mesh.receiveShadow = like.receiveShadow;
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(like.matrixWorld);
  mesh.layers.set(LAYER);
  return mesh;
}

export function createMirror(
  host: WorldHost,
  name: string,
  water: BufferGeometry,
  waterY: number,
): Mirror {
  const material: Material = host.materials.get('mirror');
  const mesh = new Mesh(water, material);
  mesh.name = name;
  const target = new WebGLRenderTarget(WIDE_PX, HIGH_PX, { type: HalfFloatType, samples: deviceProfile().samples }); // prettier-ignore
  const eye = new PerspectiveCamera();
  eye.layers.set(LAYER);
  const surface = new Plane();
  const up = new Vector3(0, 1, 0);
  const at = new Vector3();
  const clip = new Vector4();
  const corner = new Vector4();
  const flip = new Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * waterY, 0, 0, 1, 0, 0, 0, 0, 1);
  const half = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const marked = new Set<Object3D>();
  let ringS = -1;
  let before = 0;

  const mark = (one: Object3D): void => {
    if (marked.has(one)) return;
    one.layers.enable(LAYER);
    marked.add(one);
  };

  mesh.onBeforeRender = (renderer, scene, camera): void => {
    if (camera === eye || !(camera instanceof PerspectiveCamera)) return;
    at.setFromMatrixPosition(camera.matrixWorld);
    if (at.y <= waterY + 0.02) return;
    eye.matrixAutoUpdate = false;
    eye.matrixWorldAutoUpdate = false;
    // Turned over in the plane, and left and right changed back so that faces stay faces.
    eye.matrixWorld.multiplyMatrices(flip, camera.matrixWorld);
    eye.matrixWorld.scale(at.set(1, -1, 1));
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    // Nothing under the water may be in it, so that is where the near plane is put.
    surface.setFromNormalAndCoplanarPoint(up, at.set(0, waterY - 0.03, 0));
    surface.applyMatrix4(eye.matrixWorldInverse);
    clip.set(surface.normal.x, surface.normal.y, surface.normal.z, surface.constant);
    const p = eye.projectionMatrix.elements;
    corner.set(
      (Math.sign(clip.x) + p[8]) / p[0],
      (Math.sign(clip.y) + p[9]) / p[5],
      -1,
      (1 + p[10]) / p[14],
    );
    clip.multiplyScalar(2 / clip.dot(corner));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    MIRROR_UNIFORMS.mirrorFrom.value
      .copy(half)
      .multiply(eye.projectionMatrix)
      .multiply(eye.matrixWorldInverse);

    const into = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    const moves = scene.matrixWorldAutoUpdate;
    renderer.shadowMap.autoUpdate = false;
    scene.matrixWorldAutoUpdate = false;
    mesh.visible = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(into);
    mesh.visible = true;
    scene.matrixWorldAutoUpdate = moves;
    renderer.shadowMap.autoUpdate = shadows;
    MIRROR_UNIFORMS.mirrorMap.value = target.texture;
  };

  const lights: Light[] = [];
  return {
    mesh,
    step(elapsedS, scene, seen): void {
      if (lights.length === 0) {
        scene.traverse((one) => {
          if (one instanceof Light) lights.push(one);
          if (one instanceof Light || SKY.includes(one.name)) mark(one);
        });
      }
      for (const one of seen) mark(one);
      const deep = MIRROR_UNIFORMS.mirrorDeep.value.setRGB(0, 0, 0);
      for (const { color, intensity, name: which } of lights) {
        // The sun comes in at a slant.
        const share = (intensity * (which === 'sun' ? 0.6 : 1)) / Math.PI;
        deep.r += color.r * share;
        deep.g += color.g * share;
        deep.b += color.b * share;
      }
      deep.multiply(WATER);
      const passed = Math.min(0.1, Math.max(0, elapsedS - before));
      before = elapsedS;
      if (ringS >= 0) ringS = ringS > 5 ? -1 : ringS + passed;
      MIRROR_UNIFORMS.mirrorRingAge.value = ringS;
      MIRROR_UNIFORMS.mirrorLevel.value = waterY;
      MIRROR_UNIFORMS.mirrorTime.value = elapsedS % 1000;
    },
    ring(x, z): void {
      ringS = 0;
      MIRROR_UNIFORMS.mirrorRing.value.set(x, z);
    },
    dispose(): void {
      for (const one of marked) one.layers.disable(LAYER);
      marked.clear();
      // Only put away: the next step finds the sky and its lights again.
      lights.length = 0;
      target.dispose();
      MIRROR_UNIFORMS.mirrorMap.value = null;
    },
  };
}
