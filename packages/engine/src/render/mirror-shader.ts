/**
 * Still water that shows what stands round it. The picture in it is taken by `sights/mirror.ts`,
 * from under the water with the camera turned over; here it is laid on the water where it belongs,
 * with a slow ripple through it, stronger the flatter one looks across.
 */

import { Color, Matrix4, type IUniform, type Material, type Texture, Vector2 } from 'three';

export const MIRROR_UNIFORMS = Object.freeze({
  mirrorMap: { value: null } as IUniform<Texture | null>,
  /** From the world to where that is in the picture. */
  mirrorFrom: { value: new Matrix4() } as IUniform<Matrix4>,
  /** The height of the sheet it was taken in. */
  mirrorLevel: { value: 0 } as IUniform<number>,
  /** The water itself, in the light of the moment. */
  mirrorDeep: { value: new Color(0.03, 0.12, 0.14) } as IUniform<Color>,
  mirrorTime: { value: 0 } as IUniform<number>,
  /** Rings from where something fell in: how long ago at each, below nought for none. */
  mirrorRing: { value: new Vector2() } as IUniform<Vector2>,
  mirrorRingAge: { value: -1 } as IUniform<number>,
});

const HEAD = /* glsl */ `
uniform sampler2D mirrorMap;
uniform vec3 mirrorDeep;
uniform float mirrorTime, mirrorRingAge, mirrorLevel;
uniform mat4 mirrorFrom;
uniform vec2 mirrorRing;
varying vec3 vWater;
vec3 mirrored(vec2 place) {
  return texture2D(mirrorMap, clamp(place, 0.002, 0.998)).rgb;
}`;

const BODY = /* glsl */ `
  vec2 at = vWater.xz;
  float t = mirrorTime;
  vec2 lean = vec2(
    sin(at.x * 1.9 + t * 1.1) + sin(at.x * 0.7 - at.y * 1.5 + t * 0.8),
    sin(at.y * 2.3 - t * 0.9) + sin(at.y * 0.8 + at.x * 1.2 + t * 1.2));
  vec2 off = at - mirrorRing;
  float away = length(off);
  float front = mirrorRingAge * 1.6;
  float ring = mirrorRingAge < 0.0 ? 0.0
    : sin((away - front) * 9.0) * smoothstep(1.1, 0.0, abs(away - front)) * exp(-mirrorRingAge * 0.9);
  lean += off / max(away, 0.05) * ring * 5.0;
  vec3 look = normalize(cameraPosition - vWater);
  float flatness = 1.0 - abs(look.y);
  // Water that lies higher than the sheet is looked through, on to the sheet: straight from where
  // it lies, it would ask for something past the edge of the picture.
  vec3 onSheet = vWater - look * (vWater.y - mirrorLevel) / max(0.02, look.y);
  vec4 there = mirrorFrom * vec4(onSheet, 1.0);
  vec2 place = there.xy / there.w + lean * vec2(0.0012, 0.0024);
  // Never quite sharp, and drawn out downwards, more the farther off it is.
  float far = clamp(length(cameraPosition - vWater) / 60.0, 0.15, 1.0);
  vec2 soft = vec2(0.0009, 0.0034) * far;
  vec3 seen = 0.32 * mirrored(place)
    + 0.2 * (mirrored(place + soft) + mirrored(place - soft))
    + 0.14 * (mirrored(place + soft * vec2(-1.0, 2.1)) + mirrored(place - soft * vec2(-1.0, 2.1)));
  float shows = (0.3 + 0.5 * flatness * flatness) * vColor.r;
  diffuseColor.rgb = mix(mirrorDeep * (1.0 + 0.1 * lean.x), seen, shows);`;

/** The red of a corner is how much is mirrored there. */
export function withMirror<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader): void => {
    Object.assign(shader.uniforms, MIRROR_UNIFORMS);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWater;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  vWater = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${HEAD}`)
      .replace('#include <color_fragment>', BODY);
  };
  material.customProgramCacheKey = (): string => 'mirror';
  return material;
}
