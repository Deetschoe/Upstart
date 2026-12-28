/** What the passes of the realistic look share, as text. */

/** World axes throughout, measured from the camera: a float has no digits to spare at 4 km. */
export const SKY_GLSL = /* glsl */ `
uniform sampler2D realNoise;
uniform vec3 realZenith;
uniform vec3 realHorizon;
uniform vec3 realSunward;
uniform vec3 realSun;
uniform float realTimeS;
uniform float realNight;

// The light the air itself throws forward round the sun.
vec3 realGlare(vec3 to) {
  float s = max(dot(to, realSunward), 0.0);
  float s2 = s * s;
  float s8 = s2 * s2 * s2 * s2;
  return realSun * (0.03 * s2 + 0.09 * s8 + 0.12 * pow(s, 48.0));
}

vec3 realAir(vec3 to) {
  float up = clamp(to.y, 0.0, 1.0);
  // The horizon itself is exactly what the city fades into.
  return mix(realHorizon, realZenith, 1.0 - exp(-up * 3.4)) + realGlare(to);
}

// How much cloud there is in a direction, and in y how much of it the sun reaches.
vec2 realCloud(vec3 to) {
  if (to.y < 0.015) return vec2(0.0);
  vec2 at = to.xz / (to.y + 0.16);
  vec2 drift = realTimeS * vec2(0.0021, 0.0009);
  vec2 low = at * 0.071 + drift;
  float broad = texture2D(realNoise, low).r;
  // Low down the small shapes are pressed into lines as even as those of a television.
  float fine = mix(0.5, texture2D(realNoise, at * 0.31 + drift * 1.7).b, smoothstep(0.04, 0.3, to.y));
  float body = broad * 0.8 + fine * 0.32 - 0.1;
  float cover = smoothstep(0.52, 0.8, body);
  float behind = texture2D(realNoise, low + realSunward.xz * 0.012).r;
  float lit = clamp(0.62 + (broad - behind) * 3.2 - 0.45 * cover, 0.0, 1.0);
  // High ice cloud, drawn out by the wind.
  float veil = smoothstep(0.45, 0.95, texture2D(realNoise, at * vec2(0.022, 0.06) + 0.3).a) * 0.3;
  return vec2(max(cover * 0.92, veil), mix(1.0, lit, step(veil, cover * 0.92))) * smoothstep(0.015, 0.13, to.y);
}

vec3 realSky(vec3 to) {
  vec3 air = realAir(to);
  vec2 cloud = realCloud(to);
  float toward = pow(max(dot(to, realSunward), 0.0), 6.0);
  vec3 white = realHorizon * 0.55 + realSun * (0.115 + 0.1 * toward);
  vec3 grey = mix(realZenith, realHorizon, 0.62) * 0.92 + realSun * 0.02;
  float shown = min(cloud.x, 1.0);
  return mix(air, mix(grey, white, cloud.y / max(smoothstep(0.015, 0.13, to.y), 1e-3)), shown);
}
`;

export const SCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** From a pixel back to where it stands. `lens` is near, far and the half width and height at 1 m. */
export const PLACE_GLSL = /* glsl */ `
varying vec2 vUv;
uniform vec4 lens;
uniform mat3 toWorld;
uniform vec3 eye;
float metres(float d) {
  return lens.x * lens.y / (lens.y - d * (lens.y - lens.x));
}
vec3 sight(vec2 uv) {
  return vec3((uv * 2.0 - 1.0) * lens.zw, -1.0);
}
// Sixteen even steps laid out so that every four by four pixels have each of them once.
float sixteenth(vec2 pixel) {
  vec2 p = mod(floor(pixel), 4.0);
  vec2 a = mod(p, 2.0);
  vec2 b = floor(p * 0.5);
  float fine = 2.0 * a.x + 3.0 * a.y - 4.0 * a.x * a.y;
  float broad = 2.0 * b.x + 3.0 * b.y - 4.0 * b.x * b.y;
  return (fine * 4.0 + broad + 0.5) / 16.0;
}
`;

/**
 * How far away things are, at half the width, for everything that looks round itself: the whole
 * depth is five million pixels, and a pass that hops about in it waits for memory.
 */
export const DISTANCE_GLSL = /* glsl */ `
uniform highp sampler2D distances;
// Always one pixel and never the average of two, which is a place where nothing is. The tenth is
// for asking from the middle of a smaller pixel, which is a corner here: left to rounding, which of
// four is read would change from row to row, and flat ground come out in stripes.
ivec2 cellOf(vec2 uv) {
  vec2 size = vec2(textureSize(distances, 0));
  return ivec2(clamp(floor(uv * size + 0.1), vec2(0.0), size - 1.0));
}
float distanceAt(vec2 uv) {
  return texelFetch(distances, cellOf(uv), 0).r;
}
`;

/** Where that stands. Wants {@link PLACE_GLSL} and {@link DISTANCE_GLSL} before it. */
export const FOUND_GLSL = /* glsl */ `
vec3 placeOf(vec2 uv) {
  ivec2 cell = cellOf(uv);
  // Of its four pixels each holds the last one, see DISTANCES.
  vec2 on = (vec2(cell) + 0.75) / vec2(textureSize(distances, 0));
  return sight(on) * texelFetch(distances, cell, 0).r;
}
`;

/** Whether the sun gets to a place, and how open the sky is over it. See `height-field.ts`. */
export const SHADE_GLSL = /* glsl */ `
uniform sampler2D shadeField;
uniform sampler2D openField;
// The middle of the square on the ground, its half width, and how much of it is to be believed.
uniform vec4 fieldAt;
float fieldTrust(vec2 at) {
  vec2 off = abs(at - fieldAt.xy) / fieldAt.z;
  return fieldAt.w * (1.0 - smoothstep(0.72, 0.96, max(off.x, off.y)));
}
vec2 fieldUv(vec2 at) {
  vec2 p = (at - fieldAt.xy) / fieldAt.z;
  return vec2(p.x, -p.y) * 0.5 + 0.5;
}
// 1 in the sun. 'at' in world metres.
float sunAt(vec3 at, float soft) {
  float top = texture2D(shadeField, fieldUv(at.xz)).r;
  return 1.0 - fieldTrust(at.xz) * smoothstep(0.0, soft, top - at.y);
}
`;

/** What the lamps and the cars throw, see `street-lights.ts`. */
export const LIGHT_GLSL = /* glsl */ `
uniform sampler2D lightField;
uniform vec4 lightAt;
const vec3 REAL_LAMP = vec3(1.0, 0.7, 0.4);
const vec3 REAL_HEAD = vec3(1.0, 0.95, 0.86);
// Lantern, headlamp, the height of the ground that is lit, and tail lamp.
vec4 streetLight(vec2 at) {
  vec2 p = (at - lightAt.xy) / lightAt.z;
  vec4 light = texture2D(lightField, vec2(p.x, -p.y) * 0.5 + 0.5);
  float edge = 1.0 - smoothstep(0.86, 0.99, max(abs(p.x), abs(p.y)));
  light.b = lightAt.w + light.b / max(light.r + light.g, 1e-3);
  light.rga *= edge;
  return light;
}
`;
