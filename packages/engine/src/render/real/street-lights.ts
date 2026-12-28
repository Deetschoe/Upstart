/**
 * What the lamps and the cars throw on the street by night, as one map of light seen from above.
 *
 * A light for every lantern and every headlamp would be a hundred lights in every shader. Instead
 * each one is stamped into a square of 256 m round the camera: a round pool under a lantern, two
 * beams ahead of a car, a red patch behind it. Then any number of them cost one tap where they are
 * needed, which is on every surface and at every step through the mist.
 *
 * Nobody has to say where they stand. The lanterns and the shade under each car are in batches that
 * the world draws anyway, and are read from there.
 */

import {
  AddEquation,
  BatchedMesh,
  BufferAttribute,
  ClampToEdgeWrapping,
  Color,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Matrix4,
  Mesh,
  OneFactor,
  OrthographicCamera,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';

import { CITY_UNIFORMS } from '../city-shader.js';
import { createDrivenCars } from './driven-cars.js';

const HALF_M = 128;
const TEXELS = 512;
const TEXEL_M = (HALF_M * 2) / TEXELS;
const MOST = 160;
/** From the foot of a post to its lantern, and how far over the road that hangs. */
const LANTERN_UP_M = 6.57;
const LANTERN_OUT_M = 1.5;
/** From the middle of a car that is not in the batch to its lamps. */
const CAR_HALF_M = 2.1;

const VERTEX = /* glsl */ `
attribute vec4 place; // x, height over the eye, z, what it is: 0 a lantern, 1 a car
attribute vec4 way;   // its forward on the plan, half its length, how strong
varying vec2 vOn;
varying vec4 vWhat;
uniform vec3 middle; // x and z, and half the width
void main() {
  vec2 half_ = place.w < 0.5 ? vec2(15.0) : vec2(9.0, 21.0);
  vec2 ahead = place.w < 0.5 ? vec2(0.0) : way.xy * 13.0;
  vec2 on = position.xy * half_;
  vOn = on + vec2(0.0, place.w < 0.5 ? 0.0 : 13.0);
  vec2 at = place.xz + ahead + vec2(-way.y, way.x) * on.x + way.xy * on.y;
  vWhat = vec4(place.y, place.w, way.z, way.w);
  vec2 p = (at - middle.xy) / middle.z;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vOn;
varying vec4 vWhat;
void main() {
  vec4 light = vec4(0.0);
  if (vWhat.y < 0.5) {
    float d = dot(vOn, vOn);
    light.r = (0.78 * exp(-d / 30.0) + 0.22 * exp(-d / 90.0)) * smoothstep(225.0, 120.0, d);
  } else {
    float ahead = vOn.y - vWhat.z;
    float wide = 0.42 + 0.155 * max(ahead, 0.0);
    float side = (abs(vOn.x) - 0.62) / wide;
    float centre = vOn.x / wide;
    float beam = 0.6 * exp(-side * side) + 0.4 * exp(-centre * centre);
    beam *= smoothstep(-0.2, 2.4, ahead) * (1.0 - smoothstep(9.0, 20.0, ahead)) / (0.55 + 0.05 * ahead);
    light.g = beam;
    vec2 back = vec2(vOn.x, vOn.y + vWhat.z + 0.7);
    light.a = 0.5 * exp(-dot(back, back) / 1.6);
  }
  light *= vWhat.w;
  // How high the ground is that is lit, weighed by the light, so that where two overlap the
  // brighter one is believed.
  light.b = (light.r + light.g) * vWhat.x;
  gl_FragColor = light;
}`;

export interface StreetLights {
  readonly field: IUniform<Texture | null>;
  /** The middle of the square, its half width, and the height of the eye that B is measured from. */
  readonly at: IUniform<Vector4>;
  /** Stamps them anew. By day there is nothing to stamp and nothing is drawn. */
  update(scene: Object3D, eye: Vector3, night: number): void;
  /** Has its program linked, and does not wait for it. */
  ask(): void;
  dispose(): void;
}

export function createStreetLights(renderer: WebGLRenderer): StreetLights {
  const target = new WebGLRenderTarget(TEXELS, TEXELS, {
    format: RGBAFormat,
    type: HalfFloatType,
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
  });
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  const way = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  place.setUsage(DynamicDrawUsage);
  way.setUsage(DynamicDrawUsage);
  geometry.setAttribute('place', place);
  geometry.setAttribute('way', way);
  const middle = { value: new Vector3() };
  const material = new ShaderMaterial({
    name: 'real-street-lights',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { middle },
    depthTest: false,
    depthWrite: false,
    // The plan is looked at from above, where north is up, so the quads are the other way round.
    side: DoubleSide,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  const stamps = new Mesh(geometry, material);
  stamps.frustumCulled = false;
  const plan = new Scene();
  plan.add(stamps);
  const lens = new OrthographicCamera();
  const cleared = new Color();
  const matrix = new Matrix4();
  const at = { value: new Vector4(0, 0, HALF_M, 0) };
  const field: IUniform<Texture | null> = { value: target.texture };
  let lanterns: BatchedMesh | null = null;
  let cars: BatchedMesh | null = null;
  const driven = createDrivenCars();
  let lookedMs = -Infinity;
  let count = 0;
  let isClear = false;

  function find(scene: Object3D): void {
    const nowMs = performance.now();
    if (nowMs - lookedMs < 1500) return;
    lookedMs = nowMs;
    const named = (name: string): BatchedMesh | null => {
      const found = scene.getObjectByName(name);
      return found instanceof BatchedMesh ? found : null;
    };
    lanterns = named('sf-fittings');
    cars = named('traffic-glass');
    driven.find(scene);
  }

  function add(
    x: number,
    y: number,
    z: number,
    kind: number,
    ahead: readonly [number, number],
    long: number,
    strength: number,
    eye: Vector3,
  ): void {
    if (count >= MOST) return;
    if (Math.abs(x - eye.x) > HALF_M + 16 || Math.abs(z - eye.z) > HALF_M + 16) return;
    place.setXYZW(count, x, y - eye.y, z, kind);
    way.setXYZW(count, ahead[0], ahead[1], long, strength);
    count += 1;
  }

  /** Each part of a batch that is shown and has the first of its shapes. */
  function eachOf(batch: BatchedMesh | null, visit: () => void): void {
    if (batch === null || !batch.visible) return;
    for (let id = 0; id < batch.instanceCount; id += 1) {
      if (!batch.getVisibleAt(id) || batch.getGeometryIdAt(id) !== 0) continue;
      batch.getMatrixAt(id, matrix);
      visit();
    }
  }

  return {
    field,
    at,

    update(scene, eye, night): void {
      // On a grid of its own texels, or the pools would swim as the camera moves.
      const x = Math.round(eye.x / TEXEL_M) * TEXEL_M;
      const z = Math.round(eye.z / TEXEL_M) * TEXEL_M;
      at.value.set(x, z, HALF_M, eye.y);
      if (night <= 0 && isClear) return;
      count = 0;
      if (night > 0) {
        find(scene);
        const { elements: m } = matrix;
        // Before the rest, or on a full street it would be the player's own that go without.
        driven.each(performance.now(), ({ position, rotation }, strength) => {
          const ahead = [Math.sin(rotation.y), Math.cos(rotation.y)] as const;
          add(position.x, position.y, position.z, 1, ahead, CAR_HALF_M, strength, eye);
        });
        eachOf(cars, () => {
          const long = Math.hypot(m[8] ?? 0, m[10] ?? 0) || 1;
          const ahead = [(m[8] ?? 0) / long, (m[10] ?? 0) / long] as const;
          add(m[12] ?? 0, m[13] ?? 0, m[14] ?? 0, 1, ahead, long * 0.5, 1, eye);
        });
        eachOf(lanterns, () => {
          const out = LANTERN_OUT_M;
          const lx = (m[8] ?? 0) * out + (m[12] ?? 0);
          const lz = (m[10] ?? 0) * out + (m[14] ?? 0);
          add(lx, m[13] ?? 0, lz, 0, [0, 1], 0, 1, eye);
        });
        for (const lamp of CITY_UNIFORMS.lamps.value) {
          if (lamp.w > 0) add(lamp.x, lamp.y - LANTERN_UP_M, lamp.z, 0, [0, 1], 0, lamp.w, eye);
        }
      }
      geometry.instanceCount = count;
      place.needsUpdate = true;
      way.needsUpdate = true;
      middle.value.set(x, z, HALF_M);
      renderer.getClearColor(cleared);
      const alpha = renderer.getClearAlpha();
      const clears = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      if (count > 0) renderer.render(plan, lens);
      renderer.setClearColor(cleared, alpha);
      renderer.autoClear = clears;
      isClear = count === 0;
    },

    ask(): void {
      renderer.setRenderTarget(target);
      renderer.compile(plan, lens);
    },

    dispose(): void {
      target.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
