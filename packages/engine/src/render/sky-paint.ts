/**
 * The look of the sky and of the air: a printed travel poster, not a photograph.
 *
 * `sun.ts` decides one colour, the horizon, and the fog and the light follow it. This module says
 * what the rest of the sky is painted with at that hour ({@link mixInks}) and holds the few lines
 * of GLSL that lay it on: flat bands with a dry-brush edge, the sheets of fog that lie on the hills
 * to the west, clouds cut out of paper with a lit side and a shaded one, and distance as steps of
 * colour. No picture to load, no extra pass, no light: it all happens where the pixel is drawn anyway.
 *
 * ## The one rule
 *
 * The lowest band of the sky is the horizon colour itself, untouched, because that is the colour
 * the fog fades the far city into. Every effect in here starts above it.
 */

import {
  Color,
  DataTexture,
  LinearFilter,
  RepeatWrapping,
  Vector3,
  type IUniform,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';

import { inverseLerpClamped, lerp } from '../core/math.js';
import { sunDirection, type SkyState } from './sky-state.js';

const DEG_TO_RAD = Math.PI / 180;

/** What an hour is printed with, as fractions of its horizon or as plain colours. */
interface Inks {
  /** The sky halfway up and overhead, against the horizon: a second palette would drift from it. */
  readonly middle: readonly [number, number, number];
  readonly zenith: readonly [number, number, number];
  /** The top of a fog sheet, where the light catches it. */
  readonly mist: Color;
  /** What a cloud is multiplied with, on the side to the sun and on the other. */
  readonly lit: Color;
  readonly shade: Color;
}

const DAY: Inks = Object.freeze<Inks>({
  middle: [0.13, 0.55, 0.86],
  zenith: [0.02, 0.2, 0.56],
  mist: new Color(0xfff0dc),
  lit: new Color(1, 1, 1),
  shade: new Color(0xa9b4ec),
});
const DUSK: Inks = Object.freeze<Inks>({
  middle: [0.42, 0.26, 1.15],
  zenith: [0.06, 0.09, 0.72],
  mist: new Color(0xffd2a6),
  lit: new Color(1.3, 0.98, 1),
  shade: new Color(0.62, 0.3, 0.85),
});
const NIGHT: Inks = Object.freeze<Inks>({
  middle: [0.5, 0.42, 0.62],
  zenith: [0.22, 0.13, 0.24],
  mist: new Color(0x27466e),
  lit: new Color(0.9, 1.25, 2),
  shade: new Color(0.5, 0.68, 1.35),
});

/**
 * Shape of the horizon-to-zenith ramp: `(elevation / 90 degrees) ^ SKY_RAMP`. The dome's gradient
 * and the bands laid over it both read it, since the one is subtracted from the other.
 *
 * Below 1 it spends most of the colour in the first thirty degrees over the horizon. A linear ramp
 * puts it overhead, where nobody playing a third-person game is looking.
 */
export const SKY_RAMP = 0.6;

/** Shared by every material the sky and the air are painted in. Written by {@link mixInks}. */
export const SKY_INK = Object.freeze({
  horizon: { value: new Color() },
  middle: { value: new Color() },
  zenith: { value: new Color() },
  mist: { value: new Color() },
  lit: { value: new Color() },
  shade: { value: new Color() },
  sunward: { value: new Vector3(0, 1, 0) },
  sunColour: { value: new Color() },
  /** What white paper lying on open ground looks like. For what no light of three's reaches. */
  ground: { value: new Color() },
  /** How strongly the rings round the sun show. 0 once it has set. */
  rings: { value: 0 },
  /** How far the low sky is lost in fog, `0`–`1`. Written by whoever knows the camera is in some. */
  haze: { value: 0 },
});

/** The sun stands this high when its rings are at their faintest. */
const RINGS_DAY_RAD = 20 * DEG_TO_RAD;

function mixRatio(
  target: Color,
  horizon: Color,
  name: 'middle' | 'zenith',
  day: number,
  night: number,
): void {
  const at = (channel: 0 | 1 | 2): number =>
    lerp(lerp(DUSK[name][channel], DAY[name][channel], day), NIGHT[name][channel], night);
  target.setRGB(horizon.r * at(0), horizon.g * at(1), horizon.b * at(2));
}

/**
 * Mixes the inks for `state` into {@link SKY_INK}. Allocates nothing.
 *
 * The hour is read off the horizon and not off the clock: a dark one is night, one with more
 * red than green in it is dusk. So the rest of the sky cannot be at another time of day than the fog is.
 */
export function mixInks(state: SkyState): void {
  const { horizon } = state;
  const light = 0.2126 * horizon.r + 0.7152 * horizon.g + 0.0722 * horizon.b;
  const night = 1 - inverseLerpClamped(0.024, 0.4, light);
  const day = inverseLerpClamped(0.45, 1.3, horizon.g / Math.max(horizon.r, 1e-4));
  SKY_INK.horizon.value.copy(horizon);
  mixRatio(SKY_INK.middle.value, horizon, 'middle', day, night);
  mixRatio(SKY_INK.zenith.value, horizon, 'zenith', day, night);
  SKY_INK.mist.value.lerpColors(DUSK.mist, DAY.mist, day).lerp(NIGHT.mist, night);
  SKY_INK.lit.value.lerpColors(DUSK.lit, DAY.lit, day).lerp(NIGHT.lit, night);
  SKY_INK.shade.value.lerpColors(DUSK.shade, DAY.shade, day).lerp(NIGHT.shade, night);
  sunDirection(state.azimuthRad, state.altitudeRad, SKY_INK.sunward.value);
  SKY_INK.sunColour.value.copy(state.sunColour);
  SKY_INK.rings.value =
    inverseLerpClamped(-4 * DEG_TO_RAD, 1 * DEG_TO_RAD, state.altitudeRad) *
    (0.8 - 0.55 * inverseLerpClamped(0, RINGS_DAY_RAD, state.altitudeRad));
}

function uniformsOf(names: Readonly<Record<string, IUniform>>) {
  return (shader: WebGLProgramParametersWithUniforms): void => {
    Object.assign(shader.uniforms, names);
  };
}

/** The brush's marks, once round the compass and a few bristles high. */
const BRUSH_W = 1024;
const BRUSH_H = 64;

/** Drawn once: it is the same for every sky. */
let marks: DataTexture | null = null;

/** Noise on a grid of `cols` by `rows` cells that closes on itself both ways, in 0 to 1. */
function cells(x: number, y: number, cols: number, rows: number, seed: number): number {
  const at = (i: number, j: number): number => {
    const h = Math.imul(((i % cols) + (j % rows) * 977 + seed * 7919) ^ 0x9e3779b9, 0x85ebca6b);
    return (Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 16) / 65_535;
  };
  const u = (x / BRUSH_W) * cols;
  const v = (y / BRUSH_H) * rows;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const ease = (f: number): number => f * f * (3 - 2 * f);
  return lerp(
    lerp(at(i, j), at(i + 1, j), ease(u - i)),
    lerp(at(i, j + 1), at(i + 1, j + 1), ease(u - i)),
    ease(v - j),
  );
}

/**
 * The marks as a picture made in code: bristles, the long wave under them, and how far the tops of
 * two sheets of fog have come. Worked out in the shader instead, it was a millisecond a frame on
 * an M2 Pro, because the dome is drawn under everything and not only where the sky shows.
 */
function brush(): DataTexture {
  if (marks !== null) return marks;
  const data = new Uint8Array(BRUSH_W * BRUSH_H * 4);
  const tongue = (x: number, count: number, seed: number): number => {
    const t = inverseLerpClamped(0.38, 0.62, cells(x, 0, count, 1, seed));
    return 0.94 * t * t * (3 - 2 * t) + 0.06 * cells(x, 0, 70, 1, seed + 1);
  };
  for (let x = 0; x < BRUSH_W; x += 1) {
    const far = tongue(x, 9, 3) * 255;
    const nearer = tongue(x, 17, 5) * 255;
    for (let y = 0; y < BRUSH_H; y += 1) {
      const at = (y * BRUSH_W + x) * 4;
      data[at] = cells(x, y, 90, BRUSH_H, 1) * 255;
      data[at + 1] = cells(x, y, 11, 9, 2) * 255;
      data[at + 2] = far;
      data[at + 3] = nearer;
    }
  }
  const texture = new DataTexture(data, BRUSH_W, BRUSH_H);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  marks = texture;
  return texture;
}

/** The bands the sky is printed in, the horizon's own one included. */
const BANDS = 7;

const SKY_HEAD = /* glsl */ `
varying vec3 vSky;
uniform vec3 inkHorizon, inkMiddle, inkZenith, inkMist, inkSun, inkSunward;
uniform float inkRings, inkHaze;
uniform sampler2D inkBrush;
vec3 inkSky(float t) {
  return t < 0.5 ? mix(inkHorizon, inkMiddle, t * 2.0) : mix(inkMiddle, inkZenith, t * 2.0 - 1.0);
}
`;

const SKY_BODY = /* glsl */ `
#include <color_fragment>
{
  vec3 d = normalize(vSky);
  float up = max(asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.0);
  float crisp = max(fwidth(up) * 90.0, 0.04);
  if (up > 0.0) {
    float turn = atan(d.x, -d.z) / 6.2831853 + 0.5;
    // A brush that was pulled sideways: long soft waves, and bristles that ran dry.
    float wave = textureLod(inkBrush, vec2(turn, up), 0.0).g - 0.5;
    float dry = textureLod(inkBrush, vec2(turn, up * ${(520 / BRUSH_H).toFixed(3)}), 0.0).r - 0.5;
    float t = pow(up, ${SKY_RAMP.toFixed(2)});
    float k = t * ${BANDS.toFixed(1)} + (wave * 0.9 + dry * 0.22) * smoothstep(0.02, 0.09, up);
    float step_ = floor(k);
    float soft = max(crisp * 0.1, 0.03);
    // Mostly flat, with a little of the wash left in it.
    float flat_ = (step_ - 1.0 + smoothstep(0.0, soft, k - step_) + 0.22 * (k - step_)) / ${(BANDS - 1).toFixed(1)};
    vec3 ink = diffuseColor.rgb + inkSky(clamp(flat_, 0.0, 1.0)) - inkSky(t);
    ink *= 1.0 + 0.035 * dry;
    ink = mix(inkHorizon, max(ink, vec3(0.0)), smoothstep(0.012, 0.03, up));
    // Fog lies on the hills to the west in sheets of paper, one behind another: the farthest is the
    // tallest and the palest, and each nearer one is closer to the horizon it stands on.
    // The dome is drawn before the world and so under all of it: what a pixel does not need, it skips.
    float deg = up * 90.0;
    if (deg < 5.0) {
      float west = 0.5 - 0.5 * d.x;
      west *= west;
      // Where each top stands, from 0 to 1. The third is the first again, twice as tight.
      vec4 near = textureLod(inkBrush, vec2(turn, 0.5), 0.0);
      vec3 roll = vec3(near.ba, textureLod(inkBrush, vec2(turn * 2.0, 0.5), 0.0).b);
      vec3 top = vec3(3.7, 2.65, 1.6) * (0.25 + 0.95 * west) * (0.62 + 0.38 * roll);
      vec3 under = 1.0 - smoothstep(top - crisp, top, vec3(deg));
      ink = mix(ink, mix(inkHorizon, inkMist, 0.72), under.x);
      ink = mix(ink, mix(inkHorizon, inkMist, 0.48), under.y);
      ink = mix(ink, mix(inkHorizon, inkMist, 0.24), under.z);
    }
    // The sun's rings, cut out of the same paper and seen through the fog.
    if (inkRings > 0.0) {
      float off = acos(clamp(dot(d, inkSunward), -1.0, 1.0)) * 57.29578;
      vec3 cut = smoothstep(vec3(5.0, 9.5, 17.0), vec3(5.06, 9.56, 17.06), vec3(off));
      ink = mix(ink, inkSun, (1.0 - dot(cut, vec3(0.5, 0.3, 0.2))) * inkRings);
    }
    // The foot of the nearest sheet is the horizon itself.
    ink = mix(inkHorizon, ink, smoothstep(0.0, 1.1, deg));
    // In a bank of fog there is no sky for a faded roof to be cut out of.
    ink = mix(ink, inkHorizon, inkHaze * (1.0 - smoothstep(34.0, 88.0, deg)));
    diffuseColor.rgb = ink;
  }
}
`;

/** Paints `render/sky-dome.ts`'s gradient over in bands. Returns the same object. */
export function withPaintedSky<T extends Material>(material: T): T {
  const bind = uniformsOf({
    inkBrush: { value: brush() },
    inkHorizon: SKY_INK.horizon,
    inkMiddle: SKY_INK.middle,
    inkZenith: SKY_INK.zenith,
    inkMist: SKY_INK.mist,
    inkSun: SKY_INK.sunColour,
    inkSunward: SKY_INK.sunward,
    inkRings: SKY_INK.rings,
    inkHaze: SKY_INK.haze,
  });
  material.onBeforeCompile = (shader): void => {
    bind(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSky;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSky = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${SKY_HEAD}`)
      .replace('#include <color_fragment>', SKY_BODY);
  };
  material.customProgramCacheKey = (): string => 'painted-sky';
  return material;
}

/**
 * The sky a little way up, for a shader that only knows the fog. The horizon itself is mint by day,
 * which turns a window that reflects it, or a far wall washed with it, a murky green.
 */
export const SKY_OVER = 'fogColor * vec3(0.6, 0.72, 0.98)';

/**
 * How distance is painted: a wash of the sky's colour, cooler than the sky, so that hills and
 * streets step back from ink to paper. It goes under three's own fog, which still ends on the
 * horizon exactly. Every material a far building can have needs it, or that building stands out.
 */
export const AIR_WASH = /* glsl */ `
  float airWash = smoothstep(180.0, 2600.0, vFogDepth) * (0.62 - 0.3 * cityNight);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, ${SKY_OVER}, airWash);
`;

/**
 * The most the air ever takes of a street or a tower, however far off. What it took all of was
 * paper cut-outs before the hills, and a tower behind them hung in the sky without a foot. The real
 * ones and those painted behind them (`bay/far-shader.ts`) stop at the same.
 */
export const AIR_MOST = 0.72;

/** Gives each cloud one lit side and one shaded one with a clean line between. Same object back. */
export function withPaperClouds<T extends Material>(material: T): T {
  const bind = uniformsOf({
    inkLit: SKY_INK.lit,
    inkShade: SKY_INK.shade,
    inkSunward: SKY_INK.sunward,
    inkHaze: SKY_INK.haze,
    inkHorizon: SKY_INK.horizon,
  });
  material.onBeforeCompile = (shader): void => {
    bind(shader);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vLit;\nuniform vec3 inkSunward;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  // Where in the puff this is, and not which way its facet looks: the eight lumps are drawn over
  // each other, and shaded one by one they would be eight balls.
  // Nor how near it is: the lumps are not sorted, and a far one must match the one it shows through.
  vec3 arm = mat3(instanceMatrix) * vec3(position.x, 0.0, position.z);
  vec2 look = normalize((modelMatrix * instanceMatrix[3]).xz - cameraPosition.xz + 1e-4);
  arm.xz -= look * dot(arm.xz, look);
  vLit = position.y + 0.8 * dot(arm.xz, inkSunward.xz) / length(instanceMatrix[0].xyz);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vLit;\nuniform vec3 inkLit, inkShade, inkHorizon;\nuniform float inkHaze;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float litEdge = max(fwidth(vLit), 0.004);
  diffuseColor.rgb *= mix(inkShade, inkLit, 0.45 * smoothstep(0.24, 0.24 + litEdge, vLit) + 0.55 * smoothstep(0.42, 0.42 + litEdge, vLit));
  // From inside a bank of fog there are none. They pale before they thin, or in half a fog one
  // would look through the near side of them at the far one.
  diffuseColor.rgb = mix(diffuseColor.rgb, inkHorizon, smoothstep(0.0, 0.7, inkHaze));
  diffuseColor.a *= 1.0 - smoothstep(0.6, 1.0, inkHaze);`,
      );
  };
  material.customProgramCacheKey = (): string => 'paper-clouds';
  return material;
}
