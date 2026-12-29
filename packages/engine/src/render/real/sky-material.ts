/**
 * The sky of the realistic look, on the dome that the other look paints its bands on.
 *
 * Out of the same lines that a window and a car roof reflect, so that what is over the street and
 * what is in the glass are one sky.
 */

import { BackSide, ShaderMaterial, type IUniform } from 'three';

import { SKY_GLSL } from './glsl.js';

export function createSkyMaterial(uniforms: Readonly<Record<string, IUniform>>): ShaderMaterial {
  return new ShaderMaterial({
    name: 'real-sky',
    vertexShader: /* glsl */ `
varying vec3 vTo;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vTo = at.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    fragmentShader: /* glsl */ `
varying vec3 vTo;
uniform vec3 realDisc;
${SKY_GLSL}
void main() {
  vec3 to = normalize(vTo);
  vec3 sky = realSky(to);
  // The sun itself, half a degree wide and as bright as the format holds before it is print. Low
  // down it looks twice as large, as it does to everybody who watches it set.
  float wide = mix(4.0, 1.0, smoothstep(0.02, 0.3, realDisc.y));
  float disc = smoothstep(6.0 * wide, 3.0 * wide, (1.0 - dot(to, realDisc)) * 1.0e5);
  sky += realSun * disc * 6.0 * (1.0 - realCloud(to).x);
  gl_FragColor = vec4(sky, 1.0);
}`,
    uniforms: { ...uniforms },
    side: BackSide,
    depthWrite: false,
    toneMapped: false,
  });
}
