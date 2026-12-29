/**
 * What the far shore is painted with: flat inks, the light of the hour in two tones, and air.
 *
 * It is not lit by three's lights but by what they come to on open ground (`SKY_INK.ground`), so
 * the far water has the colour of the near water and the two meet without a line.
 */

import {
  CustomBlending,
  DoubleSide,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SrcAlphaFactor,
} from 'three';

import { AIR_MOST, SKY_INK, SKY_OVER } from '../render/sky-paint.js';
import { BAY_DRIFT, BAY_FOG_GLSL } from './fog.js';

/** Hills sink into the ground on the way there: by then there is a ground of the game's own. */
const NEAR_FROM_M = 500;
const NEAR_TO_M = 1150;
/**
 * In the headlands of Marin and behind the Sunset there is none, and they stay up. South of the city the game's own coast
 * wanders, and the triangles beside it are so long that one with a corner a kilometre off is a slope
 * right in front of whoever stands there: those go down sooner.
 */
const WILD = Object.freeze({ fromX: -3150, toX: -3500, southZ: 2500, northZ: -4500, overM: 300 });
const COAST = Object.freeze({ fromZ: 4500, minX: -3900, maxX: -2500, nearM: 1200, toM: 2300 });

/**
 * How much of the camera's depth the far land takes, of what the world has at the same distance.
 * More would come through the last streets before they have faded, and less leaves too few steps to
 * tell two ridges apart.
 */
const FOLD = 0.09;

export const FAR_UNIFORMS = {
  /** What a pixel spans, a metre away. */
  pixel: { value: 0.001 },
  night: { value: 0 },
};

const VERTEX = /* glsl */ `
#include <common>
attribute vec4 far;
attribute vec3 run;
attribute vec3 color;
uniform float farPixel, farNight, farNow;
varying vec3 vPaint, vAt;
varying vec4 vFar;

float farWave(float s, float now) {
  return 0.5 * sin(s * 0.0061 + now * 0.0733) + 0.3 * sin(s * 0.0173 - now * 0.1222) + 0.2 * sin(s * 0.043 + now * 0.2094);
}

void main() {
  vec3 at = position;
  vPaint = color;
  // Ten more is the same thing, but standing in the world and not behind it.
  bool isBehind = far.x < 9.5;
  float kind = isBehind ? far.x : far.x - 10.0;
  vFar = vec4(kind, far.yzw);
  if (kind > 0.5 && kind < 1.5) at.xz += cameraPosition.xz;
  vec3 away = at - cameraPosition;
  float flatM = length(away.xz);
  float stand = isBehind ? smoothstep(${NEAR_FROM_M.toFixed(1)}, ${NEAR_TO_M.toFixed(1)}, flatM) : 1.0;
  if (kind < 0.5 && at.z < ${COAST.fromZ.toFixed(1)}) {
    stand = max(stand, smoothstep(${(-WILD.fromX).toFixed(1)}, ${(-WILD.toX).toFixed(1)}, -at.x)
      * smoothstep(0.0, ${WILD.overM.toFixed(1)}, max(at.z - ${WILD.southZ.toFixed(1)}, ${WILD.northZ.toFixed(1)} - at.z)));
  } else if (kind < 0.5 && at.x > ${COAST.minX.toFixed(1)} && at.x < ${COAST.maxX.toFixed(1)}) {
    stand = smoothstep(${COAST.nearM.toFixed(1)}, ${COAST.toM.toFixed(1)}, flatM);
  }
  if (kind > 1.5 && kind < 2.5 && far.z > 0.5) stand = smoothstep(far.z, far.z + 120.0, flatM);
  if (kind < 0.5) {
    at.y *= stand;
  } else if (kind > 1.5 && kind < 2.5) {
    vec3 across = normalize(cross(run, away) + 1e-5);
    float wide = max(abs(far.y), 0.62 * farPixel * length(away));
    at += across * sign(far.y) * wide;
    at.y *= stand;
  } else if (kind > 3.5 && kind < 4.5) {
    at.y += far.y * far.z * farWave(far.w, farNow);
    at.y *= stand;
  }
  vAt = at;
  vec4 clip = projectionMatrix * viewMatrix * vec4(at, 1.0);
  if ((kind > 2.5 && kind < 3.5) || kind > 4.5) {
    // One triangle round the lamp, of a size on the screen. By day there is none.
    float beat = kind > 4.5 ? smoothstep(0.2, 0.5, sin(6.2831853 * farNow / far.w)) : 0.75 + 0.25 * sin(at.x * 3.1 + farNow * 1.7);
    float size = far.z * farNight * beat * stand * farPixel * 1.25;
    float turn = far.y * 2.0943951 + 0.5236;
    clip.xy += vec2(cos(turn) * projectionMatrix[0][0], sin(turn) * projectionMatrix[1][1]) * size * clip.w;
    if (farNight < 0.02) clip = vec4(2.0, 2.0, 2.0, 1.0);
  }
  // The camera draws nothing past three and a half kilometres. A hundred more are folded into the
  // last sliver of depth, behind every house that has not faded yet and in order among themselves,
  // and the sea is behind all of it.
  float folded = clip.w + ${FOLD} * projectionMatrix[3][2];
  if (!isBehind) clip.z = min(clip.z, folded);
  else clip.z = kind > 0.5 && kind < 1.5 ? clip.w * 0.9999999 : folded;
  gl_Position = clip;
}
`;

const FRAGMENT = /* glsl */ `
#include <common>
uniform float farNight, farNow;
uniform vec3 farAir, farGround, farSunward, farMist;
varying vec3 vPaint, vAt;
varying vec4 vFar;
${BAY_FOG_GLSL}

float farHash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

/**
 * Roofs and trees on the flats, where people live: the low ground is painted with them block by
 * block, and farther off than one can tell them apart it is their average again.
 */
vec3 farTown(vec3 paint, float away) {
  float low = smoothstep(1.5, 5.0, vAt.y) * (1.0 - smoothstep(60.0, 150.0, vAt.y));
  // Dry grass is yellow and woods are green. Only what is painted as roofs is a town.
  low *= 1.0 - smoothstep(0.03, 0.12, max(paint.g * 1.02, paint.r) - max(paint.b * 1.45, 0.16));
  float seen = low * (1.0 - smoothstep(5000.0, 15000.0, away));
  if (seen < 0.02) return paint;
  vec2 at = mat2(0.91, 0.41, -0.41, 0.91) * vAt.xz;
  float block = farHash(floor(at / vec2(130.0, 74.0)));
  float house = farHash(floor(at / vec2(43.0, 37.0)) + 7.0);
  vec3 roof = mix(vec3(0.27, 0.25, 0.25), vec3(0.62, 0.55, 0.47), house * house);
  vec3 made = block < 0.16 ? vec3(0.13, 0.22, 0.09) : mix(roof, vec3(0.16, 0.24, 0.12), step(0.8, house) * 0.8);
  return mix(paint, made, seen * 0.85);
}

void main() {
  float away = length(vAt - cameraPosition);
  float kind = vFar.x;
  vec3 air = farAir;
  vec3 face = normalize(cross(dFdx(vAt), dFdy(vAt)));
  // First of all, as in the city: what is lost in the fog has no roofs and no ridges to work out.
  vec4 veil = bayVeil(vAt, away, farNow, air);
  if (kind < 2.5 && veil.a > 0.996) {
    gl_FragColor = vec4(veil.rgb, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  vec3 colour;
  if (kind < 0.5) {
    vec3 paint = farTown(vPaint, away);
    face *= sign(dot(face, cameraPosition - vAt));
    // Two tones and a little of the wash between them, as the clouds have.
    float lit = dot(face, farSunward);
    float tone = 0.62 + 0.3 * smoothstep(0.02, 0.1, lit) + 0.26 * smoothstep(0.32, 0.62, lit);
    colour = paint * farGround * mix(tone, 1.0, smoothstep(26000.0, 60000.0, away));
    colour += paint * farNight * vec3(0.05, 0.045, 0.06);
  } else if (kind < 1.5) {
    colour = bayWater(vec3(0.0497, 0.2423, 0.2961) * farGround, away, air, farNight);
  } else if (kind < 2.5) {
    colour = vPaint * farGround * 0.92 + vPaint * farNight * vec3(0.06, 0.06, 0.08);
  } else if (kind > 3.5 && kind < 4.5) {
    // A sheet of fog: paper in three flat tones, palest along the top.
    float up = vFar.y;
    float worn = 0.05 * sin(vFar.w * 0.012 + farNow * 0.0524) + 0.03 * sin(vFar.w * 0.041 - farNow * 0.0942);
    float tone = smoothstep(0.52, 0.56, up + worn) * 0.45 + smoothstep(0.82, 0.85, up + worn) * 0.55;
    vec3 ink = mix(bayInk(air) * 0.96, mix(bayInk(air), farMist, 0.45) * 1.02, tone);
    ink = mix(ink, air, smoothstep(1500.0, 16000.0, away) * 0.7);
    // Its top is torn along the wind, as the wash of the sky is. With a clean edge it is a snowfield.
    float s = vFar.w + 90.0 * up;
    float torn = 0.45 * sin(s * 0.0087 - farNow * 0.0524) + 0.3 * sin(s * 0.021 + up * 38.0 + farNow * 0.0733) + 0.25 * sin(s * 0.0062 + up * 95.0 - farNow * 0.0366);
    float rim = 0.87 + 0.085 * torn;
    float solid = 1.0 - smoothstep(rim - 0.055, rim + 0.03, up);
    gl_FragColor = vec4(mix(ink, veil.rgb, veil.a), solid);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  } else {
    // Lamps come through the air better than walls do.
    colour = vPaint * 1.5;
    colour = mix(colour, air, 1.0 - exp(-away / 60000.0));
    gl_FragColor = vec4(mix(colour, veil.rgb, 0.8 * veil.a), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  if (kind > 1.5 && vFar.z > 0.5) {
    // A tower of the city, put up as the last of the real one goes: in the very same air.
    colour = mix(colour, ${SKY_OVER.replace('fogColor', 'air')}, 0.62 - 0.3 * farNight);
    colour = mix(colour, air, mix(${AIR_MOST.toFixed(2)}, 0.86, smoothstep(4000.0, 11000.0, away)));
  } else if (kind < 0.5 || kind > 1.5) {
    // Every ridge is a step paler than the one before it, and its foot is in the mist of the water.
    vec3 blue = ${SKY_OVER.replace('fogColor', 'air')};
    colour = mix(colour, blue, (0.86 - 0.12 * farNight) * (1.0 - exp(-max(away - 600.0, 0.0) / 9500.0)));
    colour = mix(colour, air, 0.94 * (1.0 - exp(-away / 42000.0)));
    // Grey steel, unlike red, was a row of dark boxes over the paler roofs before it.
    if (kind > 1.5) colour = mix(colour, air, 0.4 * smoothstep(1500.0, 3800.0, away) * (1.0 - smoothstep(0.05, 0.2, vPaint.r - vPaint.b)));
    float foot = exp(-max(vAt.y, 0.0) / (18.0 + away * 0.0026)) * smoothstep(3500.0, 15000.0, away);
    colour = mix(colour, mix(air, bayInk(air), 0.35), 0.62 * foot);
    if (kind < 0.5 && vFar.y < 0.5) {
      // Where the streets of the game fade out the land behind them lies in mist, or its last
      // roofs would be cut out of it in white.
      float vale = exp(-max(vAt.y - 25.0, 0.0) / 42.0) * smoothstep(1900.0, 2900.0, away) * (1.0 - smoothstep(4200.0, 9000.0, away));
      colour = mix(colour, air, 0.8 * vale);
    }
  }
  gl_FragColor = vec4(mix(colour, veil.rgb, veil.a), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const uniforms = (): ShaderMaterial['uniforms'] => ({
  farPixel: FAR_UNIFORMS.pixel,
  farNight: FAR_UNIFORMS.night,
  farNow: BAY_DRIFT,
  farAir: SKY_INK.horizon,
  farGround: SKY_INK.ground,
  farSunward: SKY_INK.sunward,
  farMist: SKY_INK.mist,
});

/** The land, the water and all that stands on it. */
export function farMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: uniforms(),
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: DoubleSide,
    fog: false,
  });
}

/**
 * The same program for the sheets of fog, whose tops let something through. Blending all of it would
 * have the graphics chip paint every hill behind every other one.
 */
export function farFogMaterial(): ShaderMaterial {
  const material = farMaterial();
  // Not called transparent, or three would draw it after the world and not before.
  material.blending = CustomBlending;
  material.blendSrc = SrcAlphaFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;
  return material;
}
