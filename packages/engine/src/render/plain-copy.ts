/**
 * Puts a finished picture on the canvas as it is.
 *
 * Everything in the world is drawn into a target and never straight onto the canvas, even with
 * every effect off. Three writes a different shader for each of the two, so a machine that turned
 * the effects off because it was slow used to stop for a third of a second to link all of them
 * again. It also means the canvas itself needs neither depth nor four samples a pixel.
 */

import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  NoBlending,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from 'three';

import { SLOW_GLSL, SLOW_LOOK } from './slow-look.js';

export interface PlainCopy {
  /** Fills whatever the renderer is set to draw into: the canvas, or a rectangle of it. */
  draw(from: Texture): void;
  dispose(): void;
}

export interface PlainCopyOptions {
  /** It is the street that is shown, which loses its colour while time is slowed. */
  readonly slows?: boolean;
}

export function createPlainCopy(
  renderer: WebGLRenderer,
  { slows = false }: PlainCopyOptions = {},
): PlainCopy {
  const picture: IUniform<Texture | null> = { value: null };
  const material = new ShaderMaterial({
    name: 'plain-copy',
    vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`,
    fragmentShader: slows
      ? /* glsl */ `${SLOW_GLSL}
varying vec2 vUv;
uniform sampler2D picture;
void main() {
  vec3 shown = sRGBTransferOETF(vec4(texture2D(picture, slowAt(vUv)).rgb, 1.0)).rgb;
  gl_FragColor = vec4(slowed(shown, vUv), 1.0);
}`
      : /* glsl */ `
varying vec2 vUv;
uniform sampler2D picture;
void main() {
  gl_FragColor = sRGBTransferOETF(vec4(texture2D(picture, vUv).rgb, 1.0));
}`,
    uniforms: slows ? { picture, slow: SLOW_LOOK.slow } : { picture },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: NoBlending,
  });
  // One triangle over the whole screen. Two would shade the pixels along their seam twice.
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  const triangle = new Mesh(geometry, material);
  triangle.frustumCulled = false;
  const stage = new Scene();
  stage.add(triangle);
  const lens = new OrthographicCamera();

  return {
    draw(from): void {
      picture.value = from;
      renderer.render(stage, lens);
    },
    dispose(): void {
      material.dispose();
      geometry.dispose();
    },
  };
}
