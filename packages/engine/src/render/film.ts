/**
 * The picture's last step: glow round what is bright, and one colour grade over everything.
 *
 * The world is drawn into a target of the canvas's own size instead of the canvas, what is bright
 * in it is spread at a quarter, an eighth and a sixteenth of the size, and one triangle puts the
 * two together. Six triangles on top of the frame, and nothing at all is drawn twice.
 *
 * It is not three's `EffectComposer` with `UnrealBloomPass`: that is eleven blurs in half floats,
 * at twice the bytes a pixel, for a look that is meant to be noticed. Everything here is ordinary
 * three materials and targets; there is no second renderer in it.
 *
 * `enabled` is the adaptive quality's to turn off. Without it the picture is put on the canvas as
 * it is and the streets are dry, exactly as it was before either. See `plain-copy.ts` for why the
 * world is not drawn straight to the canvas then.
 */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  LinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from 'three';

import { CITY_UNIFORMS } from './city-shader.js';
import { deviceProfile } from './device-profile.js';
import { createPlainCopy } from './plain-copy.js';
import { SLOW_GLSL, SLOW_LOOK } from './slow-look.js';

/** Each level of the glow, as a fraction of the picture. The last is some 60 pixels wide. */
const LEVELS = Object.freeze([4, 8, 16]);

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Four taps between pixels are sixteen pixels averaged, which is what stops a far lamp blinking. */
const FOUR_TAPS = /* glsl */ `
varying vec2 vUv;
uniform sampler2D source;
uniform vec2 texel;
vec3 around(float reach) {
  vec4 d = texel.xyxy * vec4(-reach, -reach, reach, reach);
  return 0.25 * (texture2D(source, vUv + d.xy).rgb + texture2D(source, vUv + d.zy).rgb
    + texture2D(source, vUv + d.xw).rgb + texture2D(source, vUv + d.zw).rgb);
}`;

const BRIGHT = /* glsl */ `${FOUR_TAPS}
uniform float night;
void main() {
  vec3 seen = around(1.0);
  float peak = max(seen.r, max(seen.g, seen.b));
  // By day a white wall in the sun is nearly as bright as the sun, so only the very top glows.
  float knee = mix(0.86, 0.34, night);
  gl_FragColor = vec4(seen * smoothstep(knee, knee + 0.4, peak), 1.0);
}`;

const SPREAD = /* glsl */ `${FOUR_TAPS}
void main() {
  gl_FragColor = vec4(around(1.0), 1.0);
}`;

const FINISH = /* glsl */ `${SLOW_GLSL}
varying vec2 vUv;
uniform sampler2D picture;
uniform sampler2D glow;
uniform float night;
void main() {
  vec2 at = slowAt(vUv);
  vec3 seen = texture2D(picture, at).rgb;
  seen += texture2D(glow, at).rgb * mix(0.05, 0.24, night);
  // The last stop rolls off: a white wall in the sun keeps its courses, and a lamp its colour.
  seen = mix(seen, 1.0 - 0.2 * exp((0.8 - seen) / 0.2), step(0.8, seen));
  vec3 shown = sRGBTransferOETF(vec4(seen, 1.0)).rgb;
  // The rest is done to what the eye gets, where a step is the same size at either end.
  float light = dot(shown, vec3(0.2126, 0.7152, 0.0722));
  shown = mix(vec3(light), shown, mix(1.06, 1.08, night));
  // Shade is lit by a blue sky and the rest by a warm sun or a sodium lamp.
  shown += mix(vec3(-0.006, 0.0, 0.008), vec3(0.016, 0.006, -0.012), smoothstep(0.1, 0.8, light));
  // A gentle S: deeper shade, and highlights that roll off instead of stopping.
  shown = clamp(shown, 0.0, 1.0);
  shown = mix(shown, shown * shown * (3.0 - 2.0 * shown), mix(0.3, 0.2, night));
  vec2 off = vUv - 0.5;
  shown *= 1.0 - 0.12 * dot(off, off);
  shown = slowed(shown, vUv);
  // Less than one step of the screen's, so a dusk sky has no rings in it.
  shown += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  gl_FragColor = vec4(shown, 1.0);
}`;

/** Another way to draw the whole picture, see `look-switch.ts`. */
export interface FilmLook {
  /** What the world is drawn into, which three writes its programs for. */
  readonly target: WebGLRenderTarget;
  /** How many of its effects can be given up one by one, and how many are. */
  readonly parts: number;
  spared: number;
  /** The world alone, into {@link FilmLook.target}. */
  world(scene: Scene, camera: Camera): void;
  /** The finished picture, onto the canvas. `isRich` is `Film.enabled`. */
  render(scene: Scene, camera: Camera, width: number, height: number, isRich: boolean): void;
}

export interface Film {
  /** Off, there is no glow and no grade, and the streets are dry. */
  enabled: boolean;
  /** Draws instead of the film, if there is one. */
  look: FilmLook | null;
  /** What the film itself has the world drawn into, `look` or not. */
  readonly target: WebGLRenderTarget;
  /** The world alone, into {@link Film.target}: how the card is made to compile what is in it. */
  world(scene: Scene, camera: Camera): void;
  render(scene: Scene, camera: Camera): void;
  /**
   * How sharp the world is drawn, in pixels to a point. The canvas keeps its own ratio and the
   * picture is stretched over it: a canvas that changes size stops the page until the graphics
   * card has finished everything it was given, 70 to 350 ms at the moment that it is behind.
   */
  getPixelRatio(): number;
  setPixelRatio(ratio: number): void;
  /** Links every program `scene` needs, for the target the world is drawn into. */
  compile(scene: Scene, camera: Camera): Promise<void>;
  dispose(): void;
}

function pass(
  fragmentShader: string,
  uniforms: Record<string, IUniform>,
  added = false,
): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: added ? AdditiveBlending : NoBlending,
  });
}

export function createFilm(renderer: WebGLRenderer): Film {
  // sRGB in eight bits: what the canvas holds, so it bands no more than the canvas does, and the
  // glow is still added up in linear light because the hardware converts on the way in and out.
  // The only antialiasing there is: the canvas has none, being given one finished triangle.
  const { samples } = deviceProfile();
  const picture = new WebGLRenderTarget(1, 1, { samples, colorSpace: SRGBColorSpace });
  const levels = LEVELS.map(
    () => new WebGLRenderTarget(1, 1, { depthBuffer: false, colorSpace: SRGBColorSpace }),
  );
  for (const target of [picture, ...levels]) {
    target.texture.minFilter = LinearFilter;
    target.texture.magFilter = LinearFilter;
    target.texture.generateMipmaps = false;
  }

  const source: IUniform<Texture | null> = { value: null };
  const texel = { value: new Vector2() };
  const night = CITY_UNIFORMS.night;
  const bright = pass(BRIGHT, { source, texel, night });
  const spread = pass(SPREAD, { source, texel });
  const gather = pass(SPREAD, { source, texel }, true);
  const finish = pass(FINISH, {
    picture: { value: picture.texture },
    glow: { value: levels[0]?.texture ?? null },
    night,
    slow: SLOW_LOOK.slow,
  });

  const plain = createPlainCopy(renderer, { slows: true });

  // One triangle over the whole screen. Two would shade the pixels along their seam twice.
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  const triangle = new Mesh(geometry, bright);
  triangle.frustumCulled = false;
  const stage = new Scene();
  stage.add(triangle);
  const lens = new OrthographicCamera();
  const size = new Vector2();
  /** The canvas's own until somebody asks for less. */
  let ratio: number | null = null;

  let look: FilmLook | null = null;

  function measure(): void {
    renderer.getDrawingBufferSize(size);
    if (ratio !== null) size.multiplyScalar(ratio / renderer.getPixelRatio()).floor();
  }

  function fit(): void {
    measure();
    const width = Math.max(1, size.x);
    const height = Math.max(1, size.y);
    if (picture.width === width && picture.height === height) {
      return;
    }
    picture.setSize(width, height);
    levels.forEach((level, index) => {
      const by = LEVELS[index] ?? 1;
      level.setSize(Math.max(1, Math.round(width / by)), Math.max(1, Math.round(height / by)));
    });
  }

  function draw(
    material: ShaderMaterial,
    from: WebGLRenderTarget | null,
    to: WebGLRenderTarget | null,
  ): void {
    if (from !== null) {
      source.value = from.texture;
      texel.value.set(1 / from.width, 1 / from.height);
    }
    triangle.material = material;
    renderer.setRenderTarget(to);
    renderer.render(stage, lens);
  }

  return {
    enabled: true,

    get look(): FilmLook | null {
      return look;
    },
    set look(next: FilmLook | null) {
      look = next;
      // Four samples a pixel that nothing is drawn into. Three makes them again when they are asked for.
      if (next !== null) picture.dispose();
    },

    getPixelRatio: () => ratio ?? renderer.getPixelRatio(),
    setPixelRatio(next: number): void {
      // More than the canvas can show would only be thrown away again.
      ratio = next < renderer.getPixelRatio() ? next : null;
    },

    target: picture,

    world(scene: Scene, camera: Camera): void {
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
    },

    render(scene: Scene, camera: Camera): void {
      if (look === null) fit();
      else measure();
      // Every `render` starts the counters again. The overlay has to see the whole frame, not the
      // one triangle at the end of it.
      const { info } = renderer;
      const resetsItself = info.autoReset;
      info.autoReset = false;
      info.reset();
      if (look !== null) {
        look.render(scene, camera, Math.max(1, size.x), Math.max(1, size.y), this.enabled);
        info.autoReset = resetsItself;
        return;
      }
      renderer.setRenderTarget(picture);
      if (!this.enabled) {
        const wet = CITY_UNIFORMS.wet.value;
        CITY_UNIFORMS.wet.value = 0;
        renderer.render(scene, camera);
        CITY_UNIFORMS.wet.value = wet;
        renderer.setRenderTarget(null);
        plain.draw(picture.texture);
        info.autoReset = resetsItself;
        return;
      }
      renderer.render(scene, camera);

      const clears = renderer.autoClear;
      renderer.autoClear = false;
      let from = picture;
      levels.forEach((level, index) => {
        draw(index === 0 ? bright : spread, from, level);
        from = level;
      });
      // Back up, each level added to the one above it, so the glow is tight and wide at once.
      for (let index = levels.length - 2; index >= 0; index -= 1) {
        draw(gather, from, levels[index] ?? null);
        from = levels[index] ?? from;
      }
      draw(finish, null, null);
      renderer.autoClear = clears;
      info.autoReset = resetsItself;
    },

    async compile(scene: Scene, camera: Camera): Promise<void> {
      // Only what is asked for now depends on the target, not the waiting that comes after.
      renderer.setRenderTarget(look?.target ?? picture);
      const linked = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      await linked;
    },

    dispose(): void {
      plain.dispose();
      picture.dispose();
      for (const level of levels) level.dispose();
      for (const material of [bright, spread, gather, finish]) material.dispose();
      geometry.dispose();
    },
  };
}
