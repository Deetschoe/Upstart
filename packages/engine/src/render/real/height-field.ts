/**
 * The shadows of the buildings, without a second shadow map.
 *
 * The city is looked at once from straight above and written down as a map of heights, a texel every
 * metre. That map is then drawn out along the sun: each texel ends up with the height below which
 * the sun does not get there, and beside it the height it had, by which one knows a roof overhead. Doubling the reach each time, that is ten small passes
 * for half a kilometre. Afterwards one tap answers "is this in the shade of a building?" for any point in the
 * air, which is what the picture and the beams in the mist both ask, sixteen times a pixel.
 *
 * Nothing of it is done in one frame. The field is made a little a frame beside the one in use, and
 * the two change places when it is finished. It is made again when the camera has gone some way or
 * the sun has moved, which it does by a degree in four minutes.
 */

import {
  ClampToEdgeWrapping,
  Color,
  DoubleSide,
  HalfFloatType,
  LinearFilter,
  LOD,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  RGFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type BufferGeometry,
  type IUniform,
  type Object3D,
  type Texture,
  type Vector3,
  type WebGLRenderer,
} from 'three';

import { CitySquare } from '../../world/sf-facing.js';
import { isFarthest } from '../../world/sf-squares.js';
import { openPacked } from '../../world/sf-packed.js';
import { screenMaterial, type ScreenPass } from './screen-pass.js';

const HALF_M = 512;
const TEXELS = 1024;
const TEXEL_M = (HALF_M * 2) / TEXELS;
/** Passes along the sun: 2^10 texels. */
const SWEEPS = 10;
const OPEN_TEXELS = 128;
/** How far the camera goes before the field is moved after it. */
const MOVED_M = 90;
/** Where there was no field before, its shade comes in over this share of itself a frame. */
const COMES_IN = 0.04;
const TURNED = Math.cos((0.6 * Math.PI) / 180);

const DRAW_OUT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D source;
uniform vec2 step_;
uniform float fall;
void main() {
  vec2 here = texture2D(source, vUv).rg;
  gl_FragColor = vec4(max(here.r, texture2D(source, vUv + step_).r - fall), here.g, 0.0, 1.0);
}`;

/** The mean height of what stands within some twenty metres. */
const OPEN = /* glsl */ `
varying vec2 vUv;
uniform sampler2D source;
uniform vec2 step_;
void main() {
  float sum = 0.0;
${[...Array(16).keys()]
  .map((i) => {
    const turn = i * 2.39996;
    const far = Math.sqrt((i + 0.5) / 16);
    return `  sum += max(texture2D(source, vUv + step_ * vec2(${(Math.cos(turn) * far).toFixed(4)}, ${(Math.sin(turn) * far).toFixed(4)})).r, -5.0);`;
  })
  .join('\n')}
  gl_FragColor = vec4(sum / 16.0);
}`;

export interface HeightField {
  readonly shade: IUniform<Texture | null>;
  readonly open: IUniform<Texture | null>;
  /** The middle, the half width and how far it is to be believed. */
  readonly at: IUniform<Vector4>;
  /**
   * One frame's work, if there is any. `all` does the whole of it, behind a loading screen.
   * @returns Whether there is more to do.
   */
  update(scene: Scene, camera: Vector3, sunward: Vector3, all: boolean): boolean;
  /** Has its programs linked, and does not wait for them. */
  ask(): void;
  /** Gives the memory back until the next `update`. */
  rest(): void;
  dispose(): void;
}

/** The geometry that stands for one square or one landmark at full detail. */
function standing(scene: Object3D): { mesh: Mesh; geometry: BufferGeometry }[] {
  const found: { mesh: Mesh; geometry: BufferGeometry }[] = [];
  let city: Object3D | null = null;
  scene.traverse((node) => {
    if (city === null && node instanceof CitySquare) city = node.parent;
  });
  (city as Object3D | null)?.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const { parent } = node;
    if (parent instanceof CitySquare) {
      // A simple copy may have given its corners away, and its square is then on its way.
      if (parent.levels[0]?.object === node && !isFarthest(node)) {
        found.push({ mesh: node, geometry: parent.wholeOf(node) });
      }
    } else if (!(parent instanceof LOD) || parent.levels[0]?.object === node) {
      found.push({ mesh: node, geometry: node.geometry as BufferGeometry });
    }
  });
  return found;
}

export function createHeightField(renderer: WebGLRenderer, screen: ScreenPass): HeightField {
  const field = (texels: number, depthBuffer = false): WebGLRenderTarget => {
    const target = new WebGLRenderTarget(texels, texels, {
      format: RGFormat,
      type: HalfFloatType,
      depthBuffer,
      generateMipmaps: false,
      minFilter: depthBuffer ? NearestFilter : LinearFilter,
      magFilter: depthBuffer ? NearestFilter : LinearFilter,
      wrapS: ClampToEdgeWrapping,
      wrapT: ClampToEdgeWrapping,
    });
    return target;
  };
  const heights = field(TEXELS, true);
  // One in use, and two to make the next one in by turns.
  const fields: [WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget] = [
    field(TEXELS),
    field(TEXELS),
    field(TEXELS),
  ];
  const opens: [WebGLRenderTarget, WebGLRenderTarget] = [field(OPEN_TEXELS), field(OPEN_TEXELS)];

  const cleared = new Color();
  const plan = new Scene();
  const lens = new OrthographicCamera(-HALF_M, HALF_M, HALF_M, -HALF_M, 1, 2000);
  const heightOf = new ShaderMaterial({
    name: 'real-heights',
    vertexShader: /* glsl */ `
varying float vHigh;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vHigh = at.y;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    fragmentShader: /* glsl */ `
varying float vHigh;
void main() { gl_FragColor = vec4(vHigh); }`,
    side: DoubleSide,
    blending: NoBlending,
  });

  const source: IUniform<Texture | null> = { value: null };
  const stepBy = { value: new Vector2() };
  const fall = { value: 0 };
  const drawOut = screenMaterial('real-shade', DRAW_OUT, { source, step_: stepBy, fall });
  const openness = screenMaterial('real-open', OPEN, { source, step_: stepBy });

  const shade: IUniform<Texture | null> = { value: null };
  const open: IUniform<Texture | null> = { value: null };
  const at = { value: new Vector4(0, 0, HALF_M, 0) };
  const middle = new Vector2(Infinity, 0);
  let sunX = 0;
  let sunY = 1;
  let sunZ = 0;
  let stage = -1;
  let doneX = Infinity;
  let doneZ = 0;
  const doneSun = { x: 0, y: 0, z: 0 };
  /** What is still to be drawn into the plan. Copies share the geometry and nothing else. */
  let waiting: Mesh<BufferGeometry, ShaderMaterial | ShaderMaterial[]>[] = [];
  let squares: ReturnType<typeof standing> | null = null;
  let lookedMs = -Infinity;

  function begin(camera: Vector3): void {
    middle.set(
      Math.round(camera.x / (TEXEL_M * 32)) * TEXEL_M * 32,
      Math.round(camera.z / (TEXEL_M * 32)) * TEXEL_M * 32,
    );
    lens.position.set(middle.x, 1200, middle.y);
    lens.rotation.set(-Math.PI / 2, 0, 0);
    lens.updateMatrixWorld();
    waiting = [];
    for (const { mesh, geometry } of squares ?? []) {
      if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
      const ball = geometry.boundingSphere;
      if (ball === null) continue;
      const centre = ball.center.clone().applyMatrix4(mesh.matrixWorld);
      const reach = ball.radius * mesh.matrixWorld.getMaxScaleOnAxis() + HALF_M;
      if (Math.abs(centre.x - middle.x) > reach || Math.abs(centre.z - middle.y) > reach) continue;
      // Its groups name six materials, and here it has only the one.
      const { groups } = geometry;
      const copy = new Mesh<BufferGeometry, ShaderMaterial | ShaderMaterial[]>(
        geometry,
        groups.length === 0 ? heightOf : groups.map(() => heightOf),
      );
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(mesh.matrixWorld);
      copy.frustumCulled = false;
      waiting.push(copy);
    }
    stage = 0;
  }

  /** @returns Whether there is more to do. */
  function work(): boolean {
    if (stage === 0) {
      renderer.setRenderTarget(heights);
      // Zero is the level of the Bay, and what the model has no land for is water.
      renderer.getClearColor(cleared);
      const alpha = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.setClearColor(cleared, alpha);
      stage = 1;
    }
    if (stage === 1) {
      const some = waiting.splice(0, 2);
      if (some.length > 0) {
        for (const mesh of some) {
          openPacked(mesh.geometry);
          plan.add(mesh);
        }
        renderer.setRenderTarget(heights);
        renderer.render(plan, lens);
        for (const mesh of some) plan.remove(mesh);
        return true;
      }
      stage = 2;
      return true;
    }
    if (stage < 2 + SWEEPS) {
      const by = stage - 2;
      const flat = Math.max(1e-3, Math.hypot(sunX, sunZ));
      const texels = 2 ** by;
      stepBy.value.set(((sunX / flat) * texels) / TEXELS, ((-sunZ / flat) * texels) / TEXELS);
      fall.value = (texels * TEXEL_M * sunY) / flat;
      source.value = by === 0 ? heights.texture : (fields[1 + (by % 2)]?.texture ?? null);
      screen.draw(drawOut, fields[2 - (by % 2)] ?? null);
      stage += 1;
      return true;
    }
    source.value = heights.texture;
    stepBy.value.set(30 / (HALF_M * 2), 30 / (HALF_M * 2));
    screen.draw(openness, opens[1]);
    // The last pass was an odd one, so the finished field is the second of the three.
    const made = fields[2 - ((SWEEPS - 1) % 2)];
    if (made !== undefined) {
      fields[fields.indexOf(made)] = fields[0];
      fields[0] = made;
    }
    opens.reverse();
    shade.value = fields[0].texture;
    open.value = opens[0].texture;
    at.value.set(middle.x, middle.y, HALF_M, at.value.w);
    doneX = middle.x;
    doneZ = middle.y;
    Object.assign(doneSun, { x: sunX, y: sunY, z: sunZ });
    stage = -1;
    return false;
  }

  return {
    shade,
    open,
    at,

    update(scene, camera, sunward, all): boolean {
      if (stage < 0) {
        const nowMs = performance.now();
        if (squares === null || nowMs - lookedMs > 2000 || all) {
          lookedMs = nowMs;
          squares = standing(scene);
        }
        if (squares.length === 0) {
          at.value.w = 0;
          return false;
        }
        const isFar = Math.max(Math.abs(camera.x - doneX), Math.abs(camera.z - doneZ)) > MOVED_M;
        const cos = sunward.x * doneSun.x + sunward.y * doneSun.y + sunward.z * doneSun.z;
        if (!isFar && cos > TURNED) {
          at.value.w = Math.min(1, at.value.w + (all ? 1 : COMES_IN));
          return false;
        }
        if (Math.max(Math.abs(camera.x - doneX), Math.abs(camera.z - doneZ)) > HALF_M * 0.8) {
          // A leap across the city. What there is belongs to another place.
          at.value.w = 0;
        }
        sunX = sunward.x;
        sunY = sunward.y;
        sunZ = sunward.z;
        begin(camera);
      }
      const clears = renderer.autoClear;
      renderer.autoClear = false;
      let more = true;
      while (more) {
        more = work();
        if (!all) break;
      }
      renderer.autoClear = clears;
      if (all) at.value.w = 1;
      return more;
    },

    ask(): void {
      screen.ask(heightOf, heights);
      screen.ask(drawOut, fields[0]);
      screen.ask(openness, opens[0]);
    },

    rest(): void {
      for (const target of [heights, ...fields, ...opens]) target.dispose();
      stage = -1;
      doneX = Infinity;
      at.value.w = 0;
    },

    dispose(): void {
      for (const target of [heights, ...fields, ...opens]) target.dispose();
      for (const material of [heightOf, drawOut, openness]) material.dispose();
    },
  };
}
