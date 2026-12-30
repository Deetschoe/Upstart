/**
 * What the faces of a car are made of: lacquer, chrome, lamp glass, rubber, dust.
 *
 * All of it is worked out per fragment from where on the car the fragment is, inside the two
 * materials cars already have. A face says what it is with one number, `finish`; what has none
 * (street furniture and people share the material) reads 0 and is left alone. There is no texture,
 * so nothing is downloaded and no texture unit is spent on a phone that has only sixteen.
 *
 * Every pattern settles into its own average before its lines are as thin as a pixel, so that a
 * street full of cars does not shimmer.
 */

import {
  type Color,
  type Material,
  type Vector4,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';

import { CITY_UNIFORMS } from './city-shader.js';
import { SKY_INK } from './sky-paint.js';

export const FINISH = Object.freeze({
  none: 0,
  /** Lacquer over colour. */
  paint: 1,
  chrome: 2,
  /** The ribbed glass of a headlamp. */
  lens: 3,
  /** Red or orange plastic full of small prisms. */
  prisms: 4,
  /** Rubber, in the space of a wheel that turns about x. What is after the point is its radius in metres, unless that is one. */
  tyre: 5,
  grille: 6,
  /** Bumpers, sills, mirrors. */
  plastic: 7,
  /** What is behind the spokes, in the same space as `tyre`. */
  brake: 8,
  /** A window that nobody can look through, because there is nothing behind it. */
  pane: 9,
});

/** How far a car of `look` is from new: 0 is washed on Sundays, 1 never. */
export function wearOf(look: number): number {
  const h = Math.imul(look ^ (look >>> 3) ^ 0x5bd1, 0x9e3779b1) >>> 0;
  const u = h / 0xffff_ffff;
  // Most are looked after. One in six or so has given up.
  return u * u * u * 0.98;
}

/**
 * The colour of a part of a car, with its age where the opacity would be: the bodywork is solid, so
 * that number is free, and it is the only one a batch keeps for each car.
 */
export function wornColour(colour: Color, age: number, into: Vector4): Vector4 {
  return into.set(colour.r, colour.g, colour.b, 1 - age);
}

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute float finish;
varying float vFinish;
varying vec3 vCarAt;
varying vec3 vCarFace;`;

const VERTEX_BODY = /* glsl */ `#include <begin_vertex>
vFinish = finish;
vCarAt = position;
vCarFace = normal;`;

/** The sky, the houses across the street and the street, as smooth lacquer has them. */
const MIRROR = /* glsl */ `
uniform vec3 inkHorizon, inkMiddle, inkZenith, inkGround, inkSunward, inkSunColour;

float carHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// What is seen along \`to\`, with edges \`soft\` wide.
vec3 carMirror(vec3 to, float soft) {
  float up = max(to.y, 0.0);
  vec3 sky = mix(inkHorizon, inkMiddle, smoothstep(0.0, 0.35, up));
  sky = mix(sky, inkZenith, smoothstep(0.3, 0.95, up));
  // Roofs of different heights round the compass. Two sizes of step, so that they are no comb.
  float round_ = atan(to.z, to.x) * 2.86479;
  float at = fract(round_);
  float one = carHash(vec2(floor(round_), 7.0));
  float next = carHash(vec2(floor(round_) + 1.0, 7.0));
  float roof = 0.13 + 0.13 * mix(one, next, smoothstep(0.5 - soft, 0.5 + soft, at));
  vec3 house = inkHorizon * vec3(0.3, 0.28, 0.32) + cityNight * vec3(0.05, 0.034, 0.018);
  vec3 street = inkGround * vec3(0.2, 0.19, 0.22);
  vec3 seen = mix(house, sky, smoothstep(roof - soft, roof + soft, to.y));
  return mix(street, seen, smoothstep(-0.02 - soft, 0.02 + soft, to.y));
}
`;

const HEAD = /* glsl */ `#include <common>
varying float vFinish;
varying vec3 vCarAt;
varying vec3 vCarFace;
${MIRROR}
// How much this gives back of what is round it. 1 is new lacquer.
float carShine = 1.0;
// The size of a pixel on the car, in metres.
float carPixel = 0.01;

float carNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = p - cell;
  f *= f * (3.0 - 2.0 * f);
  return mix(
    mix(carHash(cell), carHash(cell + vec2(1.0, 0.0)), f.x),
    mix(carHash(cell + vec2(0.0, 1.0)), carHash(cell + 1.0), f.x), f.y);
}

// 1 on a line that takes \`share\` of every step, and that share once the steps are too fine to see.
float carLines(float at, float share, float pixel) {
  float off = abs(fract(at) - 0.5);
  float half_ = share * 0.5;
  float line = 1.0 - smoothstep(half_ - pixel * 0.5, half_ + pixel * 0.5 + 0.001, off);
  return mix(line, share, smoothstep(0.25, 0.6, pixel));
}

// Panels are a little round however flat they are drawn, and it is the round of them that runs a
// horizon along the side of a car.
vec3 carCrown(vec3 n) {
  if (vFinish < 0.5) return n;
  float lift = clamp(vCarAt.y - 0.62, -0.4, 0.5) * (1.0 - abs(n.y));
  return normalize(n + vec3(0.0, 0.62 * lift, 0.0));
}

void carSurface(inout vec3 colour, float age) {
  float kind = floor(vFinish + 0.02);
  vec3 at = vCarAt;
  const vec3 DUST = vec3(0.21, 0.175, 0.14);
  if (kind == 1.0 || kind == 7.0) {
    // Thrown up by the wheels: thick at the sill, gone at the door handles, never even.
    float low = 1.0 - smoothstep(0.2, 0.44 + 0.2 * age, at.y);
    float cloud = carNoise(vec2(at.z + at.x, at.y * 1.6) * 4.3);
    float dust = low * (0.2 + 0.4 * age) * (0.45 + 0.85 * cloud);
    if (kind == 1.0) {
      // Flakes in the paint, for whoever stands next to it.
      vec3 grain = floor(at * 190.0);
      float flake = carHash(grain.zy + grain.x * 17.0) - 0.5;
      // White has none: there it would only look like a bad photograph.
      float deep = 1.0 - smoothstep(0.1, 0.6, dot(colour, vec3(0.3, 0.55, 0.15)));
      colour *= 1.0 + 0.1 * deep * flake * (1.0 - smoothstep(0.0022, 0.006, carPixel));
      // The sun takes the lacquer off roof and bonnet first, in patches.
      float top = smoothstep(0.55, 0.95, vCarFace.y);
      float bare = age * age * (0.25 + 0.75 * top) * smoothstep(0.3, 0.75, carNoise(at.xz * 2.6 + at.y));
      float grey = dot(colour, vec3(0.3, 0.55, 0.15));
      colour = mix(colour, mix(colour, vec3(grey), 0.45) * 0.86 + 0.1, 0.7 * bare);
      carShine = (1.0 - 0.75 * bare) * (1.0 - 0.45 * age);
    } else {
      carShine = 0.32;
    }
    colour = mix(colour, DUST, clamp(dust, 0.0, 0.55));
    carShine *= 1.0 - 0.9 * min(dust * 1.4, 1.0);
  } else if (kind == 2.0) {
    colour *= 0.8;
    carShine = 4.0 * (1.0 - 0.5 * age);
  } else if (kind == 3.0) {
    // Upright ribs, and a darker bowl behind them above and below the bulb.
    float ribs = carLines(at.x * 34.0, 0.5, carPixel * 34.0);
    float rows = carLines(at.y * 21.0, 0.16, carPixel * 21.0);
    colour *= 0.74 + 0.34 * ribs - 0.2 * rows;
    carShine = 2.2;
  } else if (kind == 4.0) {
    float across = abs(vCarFace.x) > 0.6 ? at.z : at.x;
    float cells = carLines(across * 38.0, 0.7, carPixel * 38.0) * carLines(at.y * 38.0, 0.7, carPixel * 38.0);
    colour *= 1.0 + 0.75 * cells;
    carShine = 1.6;
  } else if (kind == 5.0 || kind == 8.0) {
    float scale = fract(vFinish + 0.0001);
    if (scale < 0.02) scale = 1.0;
    at /= scale;
    float pixel = carPixel / scale;
    float r = length(at.yz);
    float turn = atan(at.z, at.y) * 0.1591549;
    if (kind == 8.0) {
      // A steel disc with its own bell in the middle, and the dark of the arch round it.
      float disc = smoothstep(0.55, 0.55 - pixel - 0.01, r) * smoothstep(0.22, 0.22 + pixel + 0.01, r);
      float drilled = carLines(turn * 30.0, 0.22, pixel * 10.0) * carLines(r * 9.0, 0.3, pixel * 9.0);
      colour = mix(colour * 0.55, vec3(0.2, 0.2, 0.21) * (1.0 - 0.7 * drilled), disc);
      carShine = 0.5 * disc;
    } else if (abs(vCarFace.x) > 0.6) {
      // The wall of it: a ridge by the rim, one by the tread, and small raised lettering between.
      float ridge = smoothstep(0.02 + pixel, 0.0, abs(r - 0.76)) + smoothstep(0.02 + pixel, 0.0, abs(r - 0.945));
      float word = step(0.34, fract(turn * 2.0)) * step(fract(turn * 2.0), 0.72);
      float letters = carLines(turn * 52.0, 0.55, pixel * 10.0) * word * smoothstep(0.045 + pixel, 0.03, abs(r - 0.855));
      float lug = carLines(turn * 44.0, 0.5, pixel * 8.0) * smoothstep(0.95, 0.965 + pixel, r);
      colour = colour * (0.92 + 0.5 * ridge - 0.45 * lug) + 0.05 * letters * (1.0 - smoothstep(0.02, 0.06, pixel));
      colour = mix(colour, DUST, (0.16 + 0.4 * age) * smoothstep(0.72, 1.0, r));
      carShine = 0.1;
    } else {
      // Three grooves round it, and sipes from them to the shoulders.
      float grooves = carLines(at.x * 6.45, 0.26, pixel * 6.45);
      float sipes = carLines(turn * 44.0 + abs(at.x) * 1.6, 0.24, pixel * 7.0);
      colour = mix(colour, DUST, 0.16 + 0.3 * age) * (1.12 - 0.75 * max(grooves, 0.8 * sipes));
      carShine = 0.0;
    }
  } else if (kind == 6.0) {
    // Slats over the dark, and a mesh behind them for whoever kneels down.
    float slats = carLines(at.y * 24.0, 0.34, carPixel * 24.0);
    float mesh = carLines(at.x * 46.0, 0.24, carPixel * 46.0);
    colour = mix(colour * (0.5 + 0.8 * mesh), vec3(0.2, 0.205, 0.215), slats);
    carShine = 0.9 * slats;
  } else if (kind == 9.0) {
    carShine = 2.4;
  }
}
`;

const BODY = /* glsl */ `#include <color_fragment>
carPixel = max(length(dFdx(vCarAt)), length(dFdy(vCarAt)));
if (vFinish > 0.5) carSurface(diffuseColor.rgb, 1.0 - diffuseColor.a);
diffuseColor.a = 1.0;`;

/** The lacquer of the printed look. The other one has a mirror of its own, see `real/surfaces.ts`. */
export const PRINTED_COAT = /* glsl */ `if (vFinish > 0.5 && carShine > 0.0) {
  vec3 ray = normalize(transpose(mat3(viewMatrix)) * -vViewPosition);
  vec3 n = carCrown(inverseTransformDirection(normal, viewMatrix));
  float edge = 1.0 - clamp(-dot(ray, n), 0.0, 1.0);
  float gloss = min(carShine * (0.11 + 0.36 * edge * edge * edge), 0.6) * (1.0 - vLamp * cityNight);
  vec3 to = reflect(ray, n);
  // Paler than the sky is: a black and white under a teal sky is still black.
  vec3 seen = carMirror(to, 0.015 + carPixel);
  seen = mix(vec3(dot(seen, vec3(0.3, 0.55, 0.15))), seen, 0.45);
  outgoingLight = mix(outgoingLight, seen, gloss);
  // No disc: on a flat face that would be a hard-edged ball. A soft gleam reads as a round panel.
  float sun = smoothstep(0.95, 1.0, dot(to, inkSunward));
  outgoingLight += inkSunColour * min(carShine, 1.5) * 0.4 * sun * sun;
}
`;

export const PRINTED_GLASS = /* glsl */ `{
  vec3 ray = normalize(transpose(mat3(viewMatrix)) * -vViewPosition);
  vec3 n = inverseTransformDirection(normal, viewMatrix);
  float edge = 1.0 - clamp(-dot(ray, n), 0.0, 1.0);
  float gloss = 0.16 + 0.6 * edge * edge * edge;
  // The shade under a car is a pane of black glass lying on the road, and has nothing to shine with.
  if (max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) < 0.002) gloss = 0.0;
  vec3 to = reflect(ray, n);
  outgoingLight = mix(outgoingLight, carMirror(to, 0.03), gloss);
  float sun = smoothstep(0.96, 1.0, dot(to, inkSunward)) * step(0.001, gloss);
  outgoingLight += inkSunColour * 0.45 * sun * sun;
  // What a window shows of the sky is there however clear the glass is.
  diffuseColor.a = mix(diffuseColor.a, 1.0, gloss);
}
`;

/**
 * The shade under a car is a black pane as large as the car. It is drawn {@link SHADE_REACH_M} larger
 * all round and thins out over that, so a car stands on the road and not on a black card. `vUnder`
 * is where on it this is, in metres from its middle, and half its size: nothing on a window.
 */
const SHADE_REACH_M = 0.45;
const SHADE_SPREAD = /* glsl */ `#include <begin_vertex>
vUnder = vec4(0.0);
#ifdef USE_BATCHING_COLOR
if (max(vColor.r, max(vColor.g, vColor.b)) < 0.002) {
  vec2 size = vec2(length(batchingMatrix[0].xyz), length(batchingMatrix[2].xyz));
  transformed.xz = sign(position.xz) * (0.5 + ${SHADE_REACH_M.toFixed(2)} / size);
  vUnder = vec4(transformed.xz * size, size * 0.5);
}
#endif`;
const SHADE_EDGE = /* glsl */ `#include <color_fragment>
if (vUnder.z > 0.0) {
  vec2 past = max(abs(vUnder.xy) - vUnder.zw + 0.3, 0.0);
  diffuseColor.a = 0.62 * (1.0 - smoothstep(0.0, ${(SHADE_REACH_M + 0.3).toFixed(2)}, length(past)));
}`;

function bindSky(shader: WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, {
    cityNight: CITY_UNIFORMS.night,
    inkHorizon: SKY_INK.horizon,
    inkMiddle: SKY_INK.middle,
    inkZenith: SKY_INK.zenith,
    inkGround: SKY_INK.ground,
    inkSunward: SKY_INK.sunward,
    inkSunColour: SKY_INK.sunColour,
  });
}

/** Lays the finishes over a material that `withCarLamps` has been given already. Same object back. */
export function withCarFinish<T extends Material>(material: T): T {
  const { onBeforeCompile } = material;
  material.onBeforeCompile = (
    shader: WebGLProgramParametersWithUniforms,
    renderer: WebGLRenderer,
  ): void => {
    // Ours first: what is replaced last ends up on top, and the mirror asks for `cityNight`.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', HEAD)
      .replace('#include <color_fragment>', BODY)
      .replace('#include <opaque_fragment>', `${PRINTED_COAT}#include <opaque_fragment>`);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_HEAD)
      .replace('#include <begin_vertex>', VERTEX_BODY);
    onBeforeCompile.call(material, shader, renderer);
    bindSky(shader);
  };
  material.customProgramCacheKey = (): string => 'car-finish';
  return material;
}

/** Windows with the sky in them. */
export function withCarGlass<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    bindSky(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vUnder;')
      .replace('#include <begin_vertex>', SHADE_SPREAD);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec4 vUnder;\nuniform float cityNight;${MIRROR}`,
      )
      .replace('#include <color_fragment>', SHADE_EDGE)
      .replace('#include <opaque_fragment>', `${PRINTED_GLASS}#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = (): string => 'car-glass';
  return material;
}
