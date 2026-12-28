/** One triangle over the whole of a target, for every step of the realistic look. */

import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  NoBlending,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  type IUniform,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';

import { SCREEN_VERTEX } from './glsl.js';

export interface ScreenPass {
  draw(material: ShaderMaterial, to: WebGLRenderTarget | null): void;
  /** Has the program linked that `draw` will want, and does not wait for it. */
  ask(material: ShaderMaterial, to: WebGLRenderTarget | null): void;
  dispose(): void;
}

export function createScreenPass(renderer: WebGLRenderer): ScreenPass {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  const triangle = new Mesh(geometry);
  triangle.frustumCulled = false;
  const stage = new Scene();
  stage.add(triangle);
  const lens = new OrthographicCamera();
  return {
    draw(material, to): void {
      triangle.material = material;
      renderer.setRenderTarget(to);
      renderer.render(stage, lens);
    },
    ask(material, to): void {
      triangle.material = material;
      renderer.setRenderTarget(to);
      renderer.compile(stage, lens);
    },
    dispose(): void {
      geometry.dispose();
    },
  };
}

export function screenMaterial(
  name: string,
  fragmentShader: string,
  uniforms: Record<string, IUniform>,
): ShaderMaterial {
  return new ShaderMaterial({
    name,
    vertexShader: SCREEN_VERTEX,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: NoBlending,
  });
}
