/**
 * A second, tiny render of one object, put into a rectangle of the same canvas.
 *
 * The inventory screen shows the player their own character, live and turning. There was no
 * machinery for that: the engine renders exactly one scene through exactly one camera, and
 * `ui/map.ts` explicitly refused to add a second camera pass because "a second pass draws the
 * scene again, and the draw-call budget is 150 for the *whole frame*".
 *
 * That objection is about drawing the *scene* again, and this does not. Three things keep it
 * honest:
 *
 * - **It draws one object, not the world.** The subject is moved into a private scene holding
 *   nothing but two lights, rendered, and moved back. A character is a handful of draw calls,
 *   not a city.
 * - **It only runs while the screen is open**, which is a moment when the player is standing
 *   still reading a menu rather than driving through the Mission.
 * - **Its light casts no shadow**, so it adds no shadow pass and the "exactly one realtime
 *   shadow caster" budget row is untouched.
 *
 * Reparenting rather than cloning is deliberate. A `SkeletonUtils.clone` of the rig would need
 * its own `AnimationMixer` and its own copy of every clip, and it would then be a *second*
 * character to keep in sync with the first — where the whole point is to show the player the
 * body they are actually wearing, in the pose it is actually in. The move is a pointer swap
 * between two parents that both sit at the origin, so the subject's world transform is
 * unchanged by it, and it is undone before the frame ends.
 */

import {
  AmbientLight,
  Color,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Object3D,
  type WebGLRenderer,
} from 'three';

import { createPlainCopy } from './plain-copy.js';

/** Where on the canvas to draw, in CSS pixels with the origin at the top left. */
export interface PreviewRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface PreviewPass {
  /**
   * Draws `subject` into `rect`. Call after the main render — it borrows the subject from
   * whatever scene owns it and gives it straight back.
   */
  render(subject: Object3D, rect: PreviewRect, timeS: number): void;
  dispose(): void;
}

/** How far the camera sits from the subject, and what it aims at. Framed for a 1.8 m body. */
const CAMERA_DISTANCE_M = 3.1;
const CAMERA_HEIGHT_M = 1.35;
const LOOK_HEIGHT_M = 0.95;
/**
 * A full turn every twenty seconds.
 *
 * Slow enough to read as "this is a live model" rather than as a spinning trophy, and slow
 * enough that a player reading slot labels is not being distracted by motion beside them.
 */
const TURN_RAD_PER_S = (Math.PI * 2) / 20;

export function createPreviewPass(renderer: WebGLRenderer, background: number): PreviewPass {
  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.1, 40);

  // Bright and flat, matching the unlit-ish look everywhere else. The key light is off-axis
  // so the body has a lit and a shaded side and does not read as a silhouette.
  const ambient = new AmbientLight(0xffffff, 1.9);
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(2.5, 4, 3);
  key.castShadow = false;
  scene.add(ambient, key);

  // The canvas has no antialiasing of its own, nor any depth. See `plain-copy.ts`.
  const portrait = new WebGLRenderTarget(1, 1, { samples: 4, colorSpace: SRGBColorSpace });
  const copy = createPlainCopy(renderer);

  const focus = new Vector3();
  const size = new Vector2();
  // The renderer's clear colour belongs to the main pass; this borrows it and hands it back.
  const previousClearColour = new Color();

  return {
    render(subject: Object3D, rect: PreviewRect, timeS: number): void {
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const parent = subject.parent;
      if (parent === null) {
        return;
      }

      const previousAutoClear = renderer.autoClear;
      const previousScissorTest = renderer.getScissorTest();
      const previousClearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(previousClearColour);

      // Adopted *before* the camera is aimed. The subject's world position is whatever its
      // new parent makes it — the rig hangs off a `player` group out in the city, and framing
      // it at the position it had a moment ago would point the camera at empty street.
      scene.add(subject);
      subject.updateMatrixWorld(true);
      subject.getWorldPosition(focus);

      const angle = timeS * TURN_RAD_PER_S;
      camera.position.set(
        focus.x + Math.sin(angle) * CAMERA_DISTANCE_M,
        focus.y + CAMERA_HEIGHT_M,
        focus.z + Math.cos(angle) * CAMERA_DISTANCE_M,
      );
      camera.lookAt(focus.x, focus.y + LOOK_HEIGHT_M, focus.z);
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();

      const ratio = renderer.getPixelRatio();
      const width = Math.max(1, Math.round(rect.width * ratio));
      const height = Math.max(1, Math.round(rect.height * ratio));
      if (portrait.width !== width || portrait.height !== height) {
        portrait.setSize(width, height);
      }
      renderer.setClearColor(background, 1);
      renderer.setRenderTarget(portrait);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);

      renderer.getSize(size);
      // WebGL's viewport origin is the bottom left; the DOM's is the top left.
      const bottom = size.y - rect.top - rect.height;
      renderer.autoClear = false;
      renderer.setScissorTest(true);
      renderer.setScissor(rect.left, bottom, rect.width, rect.height);
      renderer.setViewport(rect.left, bottom, rect.width, rect.height);
      copy.draw(portrait.texture);

      // Given back before anything else can observe the swap. `add` never touches a local
      // transform, so returning the rig to the group it came from restores it exactly; the
      // next frame's `updateMatrixWorld` puts it back out in the city where it belongs.
      parent.add(subject);
      renderer.setScissorTest(previousScissorTest);
      renderer.setViewport(0, 0, size.x, size.y);
      renderer.setScissor(0, 0, size.x, size.y);
      renderer.setClearColor(previousClearColour, previousClearAlpha);
      renderer.autoClear = previousAutoClear;
    },

    dispose(): void {
      portrait.dispose();
      copy.dispose();
      ambient.dispose();
      key.dispose();
      scene.clear();
    },
  };
}
