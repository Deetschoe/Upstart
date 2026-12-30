/**
 * Windows, shopfronts, lane lines and paving, drawn inside the materials the city already has.
 *
 * The alternatives were geometry and textures. A window as geometry is ten triangles and there
 * are tens of thousands of windows in view, against a budget of 350,000 for everything; a
 * texture is a download, a sampler and a repeat that shows. A wall already knows how far along
 * and how high every fragment is (`stream/city-surface.ts`), and a window is a rectangle in
 * those two numbers, so it is worked out per fragment and costs no draw call, no triangle, no
 * material and no byte of download.
 *
 * ## Why it does not shimmer
 *
 * Every edge goes through `band()`, which integrates over the width of a pixel rather than
 * testing its centre, so an edge is never sharper than the screen can show. That handles edges
 * but not a pattern whose whole period is under a pixel, so each pattern also fades to its own
 * average colour as its period approaches two pixels. A distant street settles into the tone the
 * windows average to instead of crawling.
 *
 * ## What a material without the attributes gets
 *
 * WebGL reads a missing attribute as `(0, 0, 0, 1)`, and kind 0 is "plain". So the bench scene,
 * the editor's objects and anything else on these materials are untouched, with no branch at the
 * call site.
 */

import {
  CustomBlending,
  OneFactor,
  Vector4,
  ZeroFactor,
  type Material,
  type Vector3Like,
  type WebGLProgramParametersWithUniforms,
} from 'three';

import { BIKEWAY_GLSL, DIVISION, MARK } from './bikeway.js';
import { MAX_LAMPS } from './city-lamps.js';
import { BAY_DRIFT, BAY_NOW_GLSL } from '../bay/fog.js';
import { AIR_WASH, SKY_OVER } from './sky-paint.js';
import { STREET_GLSL } from './street-shader.js';
import { KEPT_DOOR_UNIFORM, STREET_ART_GLSL } from './street-art.js';
import { WALL_GLSL } from './wall-shader.js';
import { wetStreetGlsl } from './wet-street-shader.js';

export { MAX_LAMPS };

/**
 * Shared by reference with every patched material.
 *
 * Module level because the sky writes them and three materials read them, and there is one sky.
 * `night` is 0 by day and 1 once the sun has set; `timeS` only ever drives the wind.
 */
export const CITY_UNIFORMS = {
  night: { value: 0 },
  /** How wet the streets are, 0 to 1, see `streetWetness`. */
  wet: { value: 0 },
  timeS: { value: 0 },
  /** The clocks on towers: the way the long hand points, up and to the right, and the short one. */
  hands: { value: new Vector4(0.866, 0.5, -0.82, 0.572) },
  /** Whoever the camera is following, about chest high, in world metres. `w` is half their width. */
  followed: { value: new Vector4() },
  /** Lanterns of the standing street lamps in world metres. `w` is 1 where there is one. */
  lamps: { value: Array.from({ length: MAX_LAMPS }, () => new Vector4()) },
};

/** Tells the ground where the street lamps are. Any past the first {@link MAX_LAMPS} stay dark. */
export function setStreetLamps(lamps: readonly Readonly<Vector3Like>[]): void {
  CITY_UNIFORMS.lamps.value.forEach((slot, index) => {
    const lamp = lamps[index];
    slot.set(lamp?.x ?? 0, lamp?.y ?? 0, lamp?.z ?? 0, lamp === undefined ? 0 : 1);
  });
}

/** Puts the clocks on towers right. @param minutes Past midnight, by the clocks of the city. */
export function setTowerClocks(minutes: number): void {
  const long = (minutes / 60) * Math.PI * 2;
  const short = (minutes / 720) * Math.PI * 2;
  CITY_UNIFORMS.hands.value.set(Math.sin(long), Math.cos(long), Math.sin(short), Math.cos(short));
}

const CHEST_HEIGHT_M = 1.1;

/** How far either side of what is followed has to stay clear, in metres. */
const CLEAR_ON_FOOT_M = 0.5;
const CLEAR_IN_CAR_M = 2.5;

/** Clears trees and poles from between the camera and `feet`. Call once a frame. */
export function keepInView(feet: Readonly<Vector3Like>, driving: boolean): void {
  CITY_UNIFORMS.followed.value.set(
    feet.x,
    feet.y + CHEST_HEIGHT_M,
    feet.z,
    driving ? CLEAR_IN_CAR_M : CLEAR_ON_FOOT_M,
  );
}

/**
 * How much of a thin upright thing standing at `root` to draw.
 *
 * What has to be clear is a wedge, from the lens out to the width of whoever is followed, and it
 * stops at them: a pole on the far side hides nothing.
 */
const VIEW_WEDGE = /* glsl */ `
uniform vec4 cityFollowed;
varying float vShown;
float uprightShown(vec3 root) {
  vec2 line = cityFollowed.xz - cameraPosition.xz;
  float span = max(length(line), 0.1);
  vec2 ahead = line / span;
  vec2 away = root.xz - cameraPosition.xz;
  float along = dot(away, ahead);
  float reach = mix(0.7, cityFollowed.w, clamp(along / span, 0.0, 1.0));
  float beside = distance(away, ahead * clamp(along, 0.0, span));
  return max(smoothstep(reach, reach + 0.6, beside), smoothstep(0.0, 0.6, along - span));
}`;

/**
 * Lets a material fade by its alpha while it stays opaque.
 *
 * The alpha goes to the multisample mask, so nothing is blended and nothing has to be sorted. The
 * mask leaves its alpha in the canvas, and the page would show through there: this keeps the
 * canvas's own alpha and replaces the colour, exactly as an opaque material does.
 */
function fadeByCoverage(material: Material): void {
  material.alphaToCoverage = true;
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = ZeroFactor;
  material.blendSrcAlpha = ZeroFactor;
  material.blendDstAlpha = OneFactor;
}

/** Long enough that the wrap is never seen in a sitting, short enough to keep `sin` precise. */
const WIND_WRAP_S = 1200 * Math.PI;

export function advanceWind(deltaS: number): void {
  CITY_UNIFORMS.timeS.value = (CITY_UNIFORMS.timeS.value + deltaS) % WIND_WRAP_S;
}

/**
 * Pools of lamplight, worked out from where the lamps really stand.
 *
 * World metres and not a surface's own coordinates: the baked road is short overlapping pieces
 * that each restart their distance along, and a pool laid out by that shows every join. No light
 * is added to the scene, which would shade every fragment in the city by day as well.
 */
const LAMP_VERTEX = /* glsl */ `
// The view matrix only turns and moves, so its transpose undoes the turn. This lands in the world
// whether the vertex got here by a batch, an instance or a plain matrix.
vCityWorld = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;
`;

const LAMP_FRAGMENT_HEAD = /* glsl */ `
uniform vec4 cityLamps[${String(MAX_LAMPS)}];
varying vec3 vCityWorld;
const vec3 LAMP_COLOUR = vec3(1.0, 0.72, 0.42);
// What reaches the ground where no lamp does: a city's glow come back off the fog.
const vec3 NIGHT_AIR = vec3(0.1, 0.125, 0.19);

float cityLamplight() {
  if (cityNight <= 0.0) return 0.0;
  float sum = 0.0;
  for (int i = 0; i < ${String(MAX_LAMPS)}; i++) {
    vec3 away = vCityWorld - cityLamps[i].xyz;
    // Nothing above the lantern is lit by it, so a tall front fades out as it climbs.
    float below = 1.0 - smoothstep(-3.0, 0.5, away.y);
    float d = dot(away.xz, away.xz);
    sum += cityLamps[i].w * below * (0.7 * exp(-d / 14.0) + 0.3 * exp(-d / 70.0));
  }
  return min(sum, 1.2) * cityNight;
}
`;

/**
 * How far everything is from the feet of whoever is followed. Worked out at the corners: the same
 * sum at every pixel cost over a millisecond on Valencia Street. Far away for a driver, a car
 * brings a shade of its own, see `car-finish.ts`. Needs `vCityRay`.
 */
export const UNDERFOOT_VERTEX = {
  head: /* glsl */ `uniform vec4 cityFollowed;
varying vec3 vUnder;
`,
  body: /* glsl */ `
vUnder = cameraPosition + vCityRay - cityFollowed.xyz + vec3(0.0, ${CHEST_HEIGHT_M.toFixed(1)}, 0.0);
if (cityFollowed.w > 1.0) vUnder.y += 100.0;
`,
} as const;

const CITY_VERTEX_HEAD = /* glsl */ `
varying vec3 vCityWorld;
varying vec3 vCityRay;
attribute vec4 surfaceA;
attribute vec4 surfaceB;
varying vec4 vSurfaceA;
varying vec4 vSurfaceB;
varying vec3 vCityPosition;
${UNDERFOOT_VERTEX.head}`;

const CITY_VERTEX_BODY = /* glsl */ `
vSurfaceA = surfaceA;
vSurfaceB = surfaceB;
// Tile-relative, which is all the paving noise needs, and small enough to stay precise.
vCityPosition = position;
${LAMP_VERTEX}vCityRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;${UNDERFOOT_VERTEX.body}// Footpaths are baked at exactly the road's height, so where one crosses the other they would
// fight. The road wins: it has its crossings where its junctions are.
if (surfaceB.x > 7.5 && surfaceB.x < 8.5) {
  gl_Position.z += 0.00004 * gl_Position.w;
}
// The land is coarser than the streets laid on it, and here and there a hump of it lies across one.
// So it is drawn where it is and tested as if it were a little further off along the line of sight.
if (surfaceB.x > 8.5 && surfaceB.x < 9.5) {
  float away = length(mvPosition.xyz);
  gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 + min(0.06 * away, 1.5) / max(away, 1.0)), 1.0);
}
`;

/** Noise, and edges a pixel wide. */
export const NOISE_GLSL = /* glsl */ `
float cityHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float cityNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(cityHash(i), cityHash(i + vec2(1.0, 0.0)), f.x),
    mix(cityHash(i + vec2(0.0, 1.0)), cityHash(i + vec2(1.0, 1.0)), f.x),
    f.y);
}

// How much of a pixel 'w' wide, centred on x, lies between lo and hi.
float band(float x, float lo, float hi, float w) {
  return clamp((min(x + 0.5 * w, hi) - max(x - 0.5 * w, lo)) / w, 0.0, 1.0);
}

float box(vec2 p, vec2 lo, vec2 hi, vec2 w) {
  return band(p.x, lo.x, hi.x, w.x) * band(p.y, lo.y, hi.y, w.y);
}

// A line of width 'on' every 'period', and its own average once the period is too fine to see.
float stripes(float x, float period, float on, float w) {
  float c = abs(fract(x / period) - 0.5) * period;
  return mix(band(c, 0.0, on * 0.5, w) , on / period, smoothstep(0.35, 0.8, w / period));
}
`;

/** Needs {@link NOISE_GLSL} and a disc. */
export const TURF_GLSL = /* glsl */ `
// Grass that is watered in places. 'colour' is what it is on average.
void cityTurf(inout vec3 colour, vec2 at, float px) {
  float mid = 1.0 - smoothstep(0.1, 0.6, px);
  float near = 1.0 - smoothstep(0.02, 0.09, px);
  float broad = cityNoise(at * 0.13);
  colour *= 0.82 + 0.34 * broad;
  // Dry, not bare: any browner and from a roof a lawn was a map of puddles.
  colour = mix(colour, vec3(0.27, 0.32, 0.13), 0.3 * smoothstep(0.5, 0.95, cityNoise(at * 0.31 + 8.0)));
  if (mid <= 0.0) return;
  colour *= 1.0 + 0.3 * mid * (cityNoise(at * 1.7) - 0.5);
  if (near <= 0.0) return;
  // Tufts, and blades within them. Stretching the noise to suggest a lie makes it look woven.
  float blades = cityNoise(at * 7.0 + 4.0) + 0.9 * cityNoise(mat2(0.8, 0.6, -0.6, 0.8) * at * 29.0) - 0.95;
  colour *= 1.0 + 0.28 * near * blades;
  vec2 cell = floor(at / 0.55);
  float bloom = cityHash(cell + 71.0);
  if (bloom < 0.1 * smoothstep(0.4, 0.7, broad)) {
    vec2 q = at - (cell + 0.3 + 0.4 * vec2(fract(bloom * 170.0), fract(bloom * 290.0))) * 0.55;
    colour = mix(colour, bloom < 0.03 ? vec3(0.8, 0.6, 0.08) : vec3(0.8), near * disc(q, 0.035, px * 0.6));
  }
}
`;

/** Everything the walls and ground are drawn with. `sf-shader.ts` draws the full city with it too. */
export const CITY_FRAGMENT_HEAD = /* glsl */ `
uniform float cityNight;
${LAMP_FRAGMENT_HEAD}varying vec4 vSurfaceA;
varying vec4 vSurfaceB;
varying vec3 vCityPosition;
varying vec3 vCityRay;

${NOISE_GLSL}
${STREET_GLSL}
${BIKEWAY_GLSL}
${WALL_GLSL}
// What light does not get between a pair of shoes and the ground, or under whoever is in the air
// for as long as they are near it.
varying vec3 vUnder;
float cityUnderfoot() {
  return 1.0 - 0.6 * exp(-dot(vUnder * vUnder, vec3(9.0, 1.6, 9.0)));
}

// The windows of one storey: x across the bay, y above the floor.
void cityWindow(
  vec2 p, vec2 w, vec2 half_, float sill, vec3 trim, vec2 id, float lights, float fade,
  inout vec3 colour, inout vec3 glow
) {
  float top = sill + half_.y * 2.0;
  float surround = box(p, vec2(-half_.x - 0.13, sill - 0.12), vec2(half_.x + 0.13, top + 0.16), w);
  float ledge = box(p, vec2(-half_.x - 0.22, sill - 0.2), vec2(half_.x + 0.22, sill - 0.08), w);
  float hood = box(p, vec2(-half_.x - 0.2, top + 0.12), vec2(half_.x + 0.2, top + 0.26), w);
  float under = box(p, vec2(-half_.x - 0.2, sill - 0.34), vec2(half_.x + 0.2, sill - 0.2), w);
  float pane = box(p, vec2(-half_.x, sill), vec2(half_.x, top), w);
  float bar = max(
    band(p.y, sill + half_.y - 0.035, sill + half_.y + 0.035, w.y),
    half_.x > 0.75 ? band(p.x, -0.035, 0.035, w.x) : 0.0);

  float pick = cityHash(id);
  float up = clamp((p.y - sill) / (half_.y * 2.0), 0.0, 1.0);
  // Darker at the top, where the reveal shades it, and lighter towards the sill.
  vec3 glass = mix(vec3(0.075, 0.105, 0.14), vec3(0.03, 0.042, 0.06), up);
  // A blind part of the way down in some, so a wall of windows is lived in rather than stamped.
  float blind = step(0.45, pick) * step(1.0 - fract(pick * 7.13) * 0.6, up);
  glass = mix(glass, vec3(0.46, 0.43, 0.36), blind * 0.75);

  float lit = step(1.0 - lights, fract(pick * 13.7)) * cityNight;
  float hue = fract(pick * 31.0);
  vec3 lamp = hue < 0.8 ? mix(vec3(1.0, 0.56, 0.2), vec3(1.0, 0.76, 0.44), hue * 1.25)
    : hue < 0.9 ? vec3(0.42, 0.62, 1.0) : hue < 0.95 ? vec3(1.0, 0.5, 0.36) : vec3(0.85, 0.92, 1.0);
  lamp *= (0.55 + 0.45 * fract(pick * 53.0)) * (0.75 + 0.35 * up) * (1.0 - 0.45 * blind);

  // Near enough to see in, there is a room to see. Curtains hang in front of half of them.
  float close = 1.0 - smoothstep(0.03, 0.07, max(w.x, w.y));
  if (close > 0.0 && pane > 0.0) {
    vec3 room = cityParlour(vec2(p.x, max(p.y, 0.05)), max(half_.x + 0.5, 1.35), pick);
    vec3 seen = mix(room * 0.13, vec3(0.46, 0.43, 0.36) * (1.0 - 0.2 * stripes(p.y, 0.07, 0.02, w.y)), blind * 0.8);
    vec3 shine = room * lamp * 1.55 * (1.0 - 0.55 * blind);
    if (pick < 0.3) {
      float hem = half_.x * (0.42 + 0.3 * fract(pick * 61.0)) + 0.1 * (1.0 - up);
      float drape = band(abs(p.x), hem, 9.0, w.x);
      vec3 cloth = 0.6 + 0.22 * cos(6.2831 * (fract(pick * 83.0) + vec3(0.0, 0.2, 0.42)));
      cloth *= 0.78 + 0.22 * sin(p.x * 46.0 + sin(up * 3.0));
      seen = mix(seen, cloth * 0.5, drape);
      shine = mix(shine, cloth * lamp * 0.5, drape);
    }
    glass = mix(glass, seen, close);
    lamp = mix(lamp, shine, close);
  }

  colour = mix(colour, colour * 0.72, under * fade);
  colour = mix(colour, trim, max(surround, max(ledge, hood)) * fade);
  colour = mix(colour, mix(glass, trim * 0.85, bar), pane * fade);
  // Glass picks up the sky it faces, which is what separates a window from a dark square.
  glow = mix(glow, lamp * lit * (1.0 - bar * 0.85), pane * fade);
#ifdef USE_FOG
  glow += 1.25 * ${SKY_OVER} * cityPane(pick) * (1.0 - lit) * (1.0 - bar) * (1.0 - blind) * pane * fade;
#endif
}

// What stands behind one bay of a shop's glass: x from the middle of the bay, v off the pavement.
// 'trade' is TRADE in facade-models.ts. 'lamps' is what shines by itself once it is dark.
vec3 cityRoom(float trade, float x, float v, vec2 w, float half_, float column, out vec3 lamps) {
  vec2 p = vec2(x, v);
  vec2 m = vec2(abs(x), v);
  float pick = cityHash(vec2(column, trade * 7.0));
  float hang = 0.0;
  vec3 room;
  if (trade < 1.5) {
    // A barber: a mirror, a shelf of bottles under it, and a red chair with its back to the street.
    room = mix(vec3(0.62, 0.76, 0.73), vec3(0.2, 0.3, 0.31), 1.0 - band(v, 1.02, 9.0, w.y));
    room = mix(room, vec3(0.16, 0.1, 0.07), box(m, vec2(0.0, 1.2), vec2(0.62, 2.12), w));
    vec3 mirror = mix(vec3(0.6, 0.72, 0.78), vec3(0.95), stripes(x * 0.8 - v * 0.5 + 0.3, 0.9, 0.16, w.x));
    room = mix(room, mirror, box(m, vec2(0.0, 1.26), vec2(0.56, 2.06), w));
    float slot = floor(x / 0.13);
    vec3 bottle = 0.55 + 0.4 * cos(6.2831 * (cityHash(vec2(slot, column)) + vec3(0.0, 0.33, 0.6)));
    room = mix(room, bottle, band(x - slot * 0.13, 0.03, 0.1, w.x) * band(m.x, 0.0, 0.62, w.x)
      * band(v, 1.12, 1.24 + 0.08 * cityHash(vec2(slot, 4.0)), w.y));
    room = mix(room, vec3(0.75, 0.72, 0.66), box(m, vec2(0.0, 1.07), vec2(0.68, 1.12), w));
    vec3 leather = vec3(0.62, 0.08, 0.07);
    room = mix(room, vec3(0.7), box(m, vec2(0.0, 0.0), vec2(0.06, 0.72), w));
    room = mix(room, vec3(0.7), box(m, vec2(0.33, 0.8), vec2(0.4, 1.02), w));
    room = mix(room, leather * 0.7, box(m, vec2(0.0, 0.68), vec2(0.36, 0.84), w));
    room = mix(room, leather, box(m, vec2(0.0, 0.8), vec2(0.27, 1.38), w));
    room = mix(room, leather, box(m, vec2(0.0, 1.43), vec2(0.14, 1.56), w));
    lamps = vec3(1.0, 0.9, 0.72) * 0.35 * box(m, vec2(0.64, 1.26), vec2(0.7, 2.06), w);
    return room;
  }
  if (trade < 2.5) {
    // A counter: slatted front, pale top, cups along it and on the shelf behind.
    room = mix(vec3(0.5, 0.56, 0.38), vec3(0.72, 0.64, 0.5), step(0.5, pick));
    if (pick > 0.55) {
      room = mix(room, vec3(0.07, 0.08, 0.08), box(m, vec2(0.0, 1.4), vec2(0.55, 2.0), w));
      float lines = stripes(v, 0.12, 0.035, w.y) * band(v, 1.48, 1.94, w.y);
      room = mix(room, vec3(0.8, 0.78, 0.68), lines * band(m.x, 0.08, 0.46, w.x));
    } else {
      float slot = floor(x / 0.21);
      float cup = band(x - slot * 0.21, 0.04, 0.17, w.x) * band(v, 1.6, 1.74, w.y);
      vec3 glaze = cityHash(vec2(slot, column + 2.0)) < 0.4 ? vec3(0.42, 0.56, 0.22) : vec3(0.9, 0.87, 0.78);
      room = mix(room, glaze, cup * band(m.x, 0.0, 0.92, w.x));
      room = mix(room, vec3(0.3, 0.18, 0.1), box(m, vec2(0.0, 1.55), vec2(1.0, 1.6), w));
    }
    if (pick < 0.3) {
      room = mix(room, vec3(0.62, 0.64, 0.66), box(m, vec2(0.0, 1.17), vec2(0.34, 1.5), w));
      room = mix(room, vec3(0.14), box(m, vec2(0.0, 1.22), vec2(0.26, 1.36), w));
    }
    float place = floor(x / 0.44);
    float mug = band(x - place * 0.44, 0.15, 0.27, w.x) * band(v, 1.16, 1.28, w.y);
    mug = max(mug, band(x - place * 0.44, 0.27, 0.31, w.x) * band(v, 1.19, 1.25, w.y));
    room = mix(room, vec3(0.94, 0.92, 0.85), mug * step(0.25, cityHash(vec2(place, column + 9.0))));
    vec3 slats = vec3(0.5, 0.31, 0.17) * (1.0 - 0.35 * stripes(x, 0.16, 0.025, w.x));
    room = mix(room, slats, band(v, -1.0, 1.1, w.y));
    room = mix(room, vec3(0.88, 0.84, 0.76), band(v, 1.1, 1.17, w.y));
    hang = half_ * 0.5;
  } else {
    // Somewhere to eat: a picture on the wall, and a laid table between two chairs.
    room = mix(vec3(0.83, 0.62, 0.36), vec3(0.72, 0.4, 0.3), step(0.5, pick));
    room = mix(room, vec3(0.33, 0.2, 0.13), band(v, -1.0, 0.98, w.y));
    vec3 art = 0.5 + 0.35 * cos(6.2831 * (pick * 3.0 + vec3(0.0, 0.3, 0.6)));
    art = mix(art, vec3(0.92, 0.84, 0.62), 1.0 - smoothstep(0.1, 0.1 + w.x, length(m - vec2(0.0, 1.72))));
    float aside = abs(x - half_ * 0.62);
    room = mix(room, vec3(0.16, 0.1, 0.07), box(vec2(aside, v), vec2(0.0, 1.48), vec2(0.27, 1.98), w));
    room = mix(room, art, box(vec2(aside, v), vec2(0.0, 1.52), vec2(0.23, 1.94), w));
    vec3 chair = vec3(0.2, 0.12, 0.08);
    room = mix(room, chair, box(m, vec2(0.84, 0.0), vec2(0.9, 1.36), w));
    room = mix(room, chair, box(m, vec2(0.58, 0.74), vec2(0.9, 0.8), w));
    room = mix(room, chair, box(m, vec2(0.6, 0.0), vec2(0.64, 0.76), w));
    room = mix(room, chair, box(m, vec2(0.0, 0.0), vec2(0.05, 0.9), w));
    float check = abs(stripes(x, 0.18, 0.09, w.x) - stripes(v, 0.18, 0.09, w.y));
    room = mix(room, mix(vec3(0.92, 0.89, 0.82), vec3(0.68, 0.12, 0.1), check),
      box(m, vec2(0.0, 0.8), vec2(0.52, 1.0), w));
    room = mix(room, vec3(0.95), box(m, vec2(0.2, 1.0), vec2(0.42, 1.03), w));
    room = mix(room, vec3(0.13, 0.3, 0.17), box(p, vec2(-0.05, 1.0), vec2(0.04, 1.22), w));
    room = mix(room, vec3(0.13, 0.3, 0.17), box(p, vec2(-0.025, 1.22), vec2(0.015, 1.32), w));
  }
  // Lamps on cords: a pair over a counter, one over a table.
  vec2 q = vec2(abs(m.x - hang), v);
  room = mix(room, vec3(0.05), box(q, vec2(0.0, 2.02), vec2(0.012, 3.0), w));
  float shade = band(q.x, 0.0, 0.05 + (2.06 - v) * 0.8, w.x) * band(v, 1.9, 2.06, w.y);
  room = mix(room, vec3(0.1, 0.12, 0.12), shade);
  float bulb = box(q, vec2(0.0, 1.86), vec2(0.1, 1.9), w);
  room = mix(room, vec3(1.0, 0.93, 0.75), bulb);
  vec2 fall = q - vec2(0.0, 1.86);
  lamps = vec3(1.0, 0.7, 0.36) * (bulb * 1.4 + 0.4 * exp(-dot(fall, fall) * 9.0) * (1.0 - shade));
  return room;
}

// The ground floor nobody was meant to look at: meters, a barred window, a steel door, pipes.
void citySideDoor(
  inout vec3 colour, inout vec3 glow, vec2 p, float id, float bay, vec3 trim, vec2 w, float fade
) {
  float pick = cityHash(vec2(id, 6.0));
  float pipe = band(abs(p.x - bay * 0.5 + 0.3), 0.0, 0.055, w.x);
  colour *= 1.0 - 0.25 * band(p.x - bay * 0.5 + 0.3, 0.05, 0.14, w.x) * fade * step(0.4, pick);
  colour = mix(colour, colour * 0.6 + 0.06, pipe * fade * step(0.4, pick));
  if (pick < 0.22) {
    float leaf = box(p, vec2(-0.48, 0.1), vec2(0.48, 2.15), w);
    colour = mix(colour, vec3(0.1), box(p, vec2(-0.58, 0.0), vec2(0.58, 2.26), w) * fade);
    colour = mix(colour, vec3(0.2, 0.23, 0.24) * (1.0 - 0.3 * box(p, vec2(0.3, 1.0), vec2(0.4, 1.16), w)), leaf * fade);
    vec2 q = p - vec2(0.0, 2.5);
    colour = mix(colour, vec3(0.75), box(q, vec2(-0.14, -0.05), vec2(0.14, 0.07), w) * fade);
    glow += vec3(1.0, 0.72, 0.4) * (0.32 * exp(-dot(q, q) * 1.3)
      + 0.8 * box(q, vec2(-0.14, -0.05), vec2(0.14, 0.07), w)) * cityNight * fade;
  } else if (pick < 0.55) {
    vec2 half_ = vec2(0.55, 0.42);
    vec2 q = p - vec2(0.0, 2.0);
    float pane = box(q, -half_, half_, w);
    colour = mix(colour, trim, box(q, -half_ - 0.1, half_ + 0.1, w) * fade);
    float bars = max(stripes(q.x, 0.16, 0.03, w.x), band(abs(q.y), 0.0, 0.02, w.y));
    colour = mix(colour, mix(vec3(0.08, 0.1, 0.12), vec3(0.02), bars), pane * fade);
    glow += vec3(1.0, 0.7, 0.36) * 0.4 * step(0.42, pick) * pane * (1.0 - bars) * cityNight * fade;
  } else if (pick < 0.78) {
    // Gas meters on their manifold.
    vec2 q = vec2(p.x + 0.6, p.y);
    float slot = clamp(floor(q.x / 0.42), 0.0, 2.0);
    vec2 m = vec2(q.x - (slot + 0.5) * 0.42, p.y - 0.92);
    colour = mix(colour, vec3(0.3), box(q, vec2(0.0, 1.28), vec2(1.3, 1.33), w) * fade);
    colour = mix(colour, vec3(0.4, 0.41, 0.4), box(m, vec2(-0.13, -0.2), vec2(0.13, 0.2), w) * fade);
    colour = mix(colour, vec3(0.3), box(m, vec2(-0.02, 0.2), vec2(0.02, 0.38), w) * fade);
    colour = mix(colour, vec3(0.85), disc(m - vec2(0.0, 0.05), 0.065, w.x) * fade);
  } else {
    vec2 q = p - vec2(-0.2, 2.35);
    float grille = box(q, vec2(-0.3, -0.2), vec2(0.3, 0.2), w);
    colour = mix(colour, mix(vec3(0.42), vec3(0.08), stripes(q.y, 0.08, 0.04, w.y)), grille * fade);
  }
}

${STREET_ART_GLSL}
void cityWall(inout vec3 colour, inout vec3 glow) {
  float u = vSurfaceA.x;
  float v = vSurfaceA.y;
  float run = vSurfaceA.z;
  float top = vSurfaceA.w;
  float kind = floor(vSurfaceB.x + 0.5);
  float seed = vSurfaceB.y;
  float r1 = fract(seed * 17.31);
  float r2 = fract(seed * 41.77);
  float r3 = fract(seed * 71.93);
  vec2 w = max(vec2(fwidth(u), fwidth(v)), vec2(1e-4));

  vec3 body = colour;
  vec3 trim = r1 < 0.62 ? vec3(0.82, 0.78, 0.68) : r1 < 0.8 ? body * 1.35 : body * 0.42;
  trim = min(trim, vec3(0.9));
  vec3 accent = r2 < 0.2 ? vec3(0.36, 0.05, 0.04) : r2 < 0.4 ? vec3(0.03, 0.14, 0.11)
    : r2 < 0.6 ? vec3(0.04, 0.08, 0.2) : r2 < 0.8 ? vec3(0.5, 0.22, 0.03) : vec3(0.13, 0.04, 0.12);
  bool side = kind < 1.5;
  bool shop = kind > 2.5;
  if (v < -0.35) {
    colour = cityFooting(body, u, v, seed, w);
    return;
  }
  citySlope = citySight(u);
  if (cityDistrict > 0.5) {
    if (cityDistrict > 1.5) cityShed(colour, glow, u, v, run, top, seed, w);
    else cityTower(colour, glow, u, v, run, top, seed, w);
    return;
  }
  // One number for this wall and no other of the same building. Runs are whole centimetres in one
  // of the two cities, and the odd offset keeps those off the rounding.
  float own = cityHash(vec2(floor(run * 10.0 + 0.53), seed * 173.0));
  // Whole walls given over to a picture: party walls mostly, and now and then a house front.
  // A side wall that was built to be painted says so with a trade no shop has, see district/mesh.ts.
  bool mural = (side && vSurfaceB.z > 8.5) || (run > 8.0 && run < 26.0 && top > 5.0
    && own < (side ? 0.3 + 0.08 * cityPaint() : top < 14.0 && !shop ? 0.02 : 0.0));

  float parapet = min(side ? 0.35 : 0.95, top * 0.2);
  float walls = max(2.2, top - parapet);
  float ground = shop ? min(4.1, walls) : min(3.3, walls);
  float upper = walls - ground;
  float floors = floor(upper / 2.7);
  float storey = floors > 0.5 ? upper / floors : 1.0;

  // Bays: as many whole ones as fit. A wall too short for one is a jog, and stays plain.
  float pitch = side ? 3.9 + r2 : 2.7 + r2 * 0.8;
  float bays = max(1.0, floor(run / pitch + 0.25));
  float bay = run / bays;
  float column = clamp(floor(u / bay), 0.0, bays - 1.0);
  float x = u - (column + 0.5) * bay;
  bool plain = run < 1.3;
  // Past the point where a bay is a few pixels, everything below is its average instead.
  float fade = 1.0 - smoothstep(0.1, 0.32, max(w.x / bay, w.y / 3.0));

  // Brick where the paint is brick's colour, clapboard on some, stucco on the rest.
  if (body.r > body.g * 1.9 && r3 >= 0.05) {
    colour = cityBrick(colour, vec2(u, v), w);
  } else if (r3 < 0.5) {
    colour *= 1.0 - 0.13 * stripes(v, 0.22, 0.035, w.y);
  } else {
    colour *= 0.97 + 0.06 * cityNoise(vec2(u, v) * 1.7) * fade;
  }

  colour = cityWeather(colour, u, v, top, seed, w);

  // Projecting bays on a home's street front, suggested by how their three faces catch the light.
  bool bayed = kind > 1.5 && !mural && r3 < 0.72 && bay > 2.2 && floors > 0.5
    && (bays < 2.5 || mod(column + floor(seed * 9.0), 2.0) < 0.5);
  float halfBay = min(bay * 0.5 - 0.12, 1.45);
  if (bayed && v > ground - 0.5) {
    float inBay = band(x, -halfBay, halfBay, w.x) * band(v, ground - 0.1, walls + 0.2, w.y) * fade;
    float left = band(x, -halfBay, -halfBay * 0.62, w.x);
    float right = band(x, halfBay * 0.62, halfBay, w.x);
    colour = mix(colour, colour * (1.0 + 0.12 * left - 0.26 * right + 0.05), inBay);
    colour *= 1.0 - 0.3 * band(x, halfBay, halfBay + 0.28, w.x)
      * band(v, ground - 0.1, walls, w.y) * fade;
    colour *= 1.0 - 0.42 * band(x, -halfBay, halfBay, w.x)
      * band(v, ground - 0.5, ground - 0.1, w.y) * fade;
  }

  vec3 flat_ = colour;
  if (mural) {
    vec2 size = vec2(run - 0.9, min(walls - 0.9, 10.5));
    vec2 p = vec2(u - run * 0.5, v - 0.55);
    float on = box(p, vec2(-size.x * 0.5, 0.0), size * vec2(0.5, 1.0), w);
    if (on > 0.0) colour = mix(colour, cityMural(p, size, fract(own * 173.0), w), on);
  } else if (!plain) {
    if (v >= ground && floors > 0.5) {
      float level = clamp(floor((v - ground) / storey), 0.0, floors - 1.0);
      vec2 p = vec2(x, v - ground - level * storey);
      float tall = min(0.88, storey * 0.29);
      float wide = min(bay * 0.27, side ? 0.55 : 0.68);
      float lights = side ? 0.3 : 0.46;
      vec2 id = vec2(column + seed * 311.0, level + seed * 97.0);
      bool blank = side && cityHash(id + 7.0) < 0.3;
      if (!blank) {
        cityWindow(p, w, vec2(wide, tall), storey * 0.24, trim, id, lights, fade, colour, glow);
      }
      float share = (side ? 0.5 : 0.85) * wide * tall * 4.0 / (bay * storey);
      colour = mix(mix(flat_, vec3(0.07, 0.09, 0.12), share), colour, fade);
      glow += vec3(1.0, 0.64, 0.3) * 0.72 * lights * share * cityNight * (1.0 - fade);
    } else if (v < ground && shop) {
      // A shopfront: dark plinth, tall glass between mullions, transom, awning, sign board.
      float glassTop = ground - 1.35;
      vec2 id = vec2(column + seed * 211.0, 3.0);
      bool door = column == floor(fract(seed * 5.3) * bays);
      vec3 frame = mix(accent, vec3(0.05), 0.3);
      vec3 front = frame;
      float half_ = bay * 0.5 - 0.12;
      float pane = box(vec2(x, v), vec2(-half_, door ? 0.12 : 0.55), vec2(half_, glassTop), w);
      if (door) {
        pane *= 1.0 - band(abs(x), 0.55, 0.68, w.x);
      }
      pane *= 1.0 - band(v, 2.18, 2.28, w.y);
      // Two shelves of goods, each its own width, height and colour, under a plain back wall. After
      // dark the same picture is lit from the ceiling, so a shop has something in it to look at.
      vec3 inside = mix(vec3(0.1, 0.11, 0.12), vec3(0.2, 0.17, 0.13), cityHash(id));
      float shelf = v < 1.38 ? 0.62 : 1.42;
      float item = floor(u / 0.34);
      vec3 pick = vec3(cityHash(vec2(item, shelf) + seed * 50.0),
        cityHash(vec2(item, shelf + 3.0) + seed * 50.0),
        cityHash(vec2(item, shelf + 5.0) + seed * 50.0));
      float goods = step(0.22, pick.x) * band(u - item * 0.34, 0.03, 0.31, w.x)
        * band(v, shelf, shelf + 0.2 + 0.36 * pick.y, w.y);
      goods *= 1.0 - smoothstep(0.12, 0.3, w.x);
      vec3 ware = 0.5 + 0.45 * cos(6.2831 * (pick.z + vec3(0.02, 0.3, 0.55)));
      ware = mix(ware, vec3(dot(ware, vec3(0.333))), 0.35);
      inside = mix(inside, ware * 0.42, goods);
      float board_ = max(band(v, 0.57, 0.62, w.y), band(v, 1.37, 1.42, w.y));
      inside = mix(inside, vec3(0.12, 0.08, 0.05), board_);
      float trade = floor(vSurfaceB.z + 0.5);
      vec3 roomLamps = vec3(0.0);
      vec3 room = vec3(0.0);
      if (trade > 0.5) {
        room = cityRoom(trade, x, v, w, half_, column + seed * 50.0, roomLamps);
        inside = room * 0.62;
      }
      front = mix(front, inside, pane);
      float open = step(0.25, fract(seed * 23.0));
      vec3 shine = vec3(1.0, 0.7, 0.38) * (0.2 + 0.34 * clamp(v / glassTop, 0.0, 1.0));
      shine = mix(shine, ware * vec3(1.0, 0.8, 0.55) * 0.42, goods) * (1.0 - 0.7 * board_);
      if (trade > 0.5) {
        shine = room * vec3(1.0, 0.76, 0.48) * (0.3 + 0.26 * clamp(v / glassTop, 0.0, 1.0)) + roomLamps;
      }
      vec3 frontGlow = shine * pane * open * cityNight;
#ifdef USE_FOG
      frontGlow += 1.25 * ${SKY_OVER} * 0.5 * cityPane(0.5) * pane * (1.0 - cityNight);
#endif
      if (trade > 0.5 && trade < 1.5 && mod(column, 3.0) < 0.5) {
        // The barber's pole, out in front of the glass and lit from within.
        float px = x + half_ - 0.2;
        float pole = box(vec2(abs(px), v), vec2(0.0, 1.05), vec2(0.09, 2.05), w);
        float turn = fract((v + px * 0.9) / 0.42);
        vec3 band_ = turn < 0.25 ? vec3(0.7, 0.05, 0.05) : turn > 0.5 && turn < 0.75
          ? vec3(0.05, 0.13, 0.5) : vec3(0.9);
        band_ *= 1.0 - 45.0 * px * px;
        float caps = box(vec2(abs(px), v), vec2(0.0, 0.95), vec2(0.12, 1.06), w)
          + box(vec2(abs(px), v), vec2(0.0, 2.04), vec2(0.12, 2.15), w);
        front = mix(mix(front, band_, pole), vec3(0.55), caps);
        frontGlow = mix(mix(frontGlow, band_ * 0.6 * open * cityNight, pole), vec3(0.03), caps);
      }
      // The awning hangs over the top of the glass, scalloped along its lower edge.
      float hem = glassTop - 0.35 + 0.1 * abs(sin(u * 5.2)) * fade;
      float awning = band(v, hem, glassTop + 0.5, w.y);
      float striped = r1 < 0.5 ? stripes(u, 0.8, 0.4, w.x) : 0.0;
      vec3 cloth = mix(accent * 1.9 + 0.015, vec3(0.78, 0.74, 0.65), striped);
      cloth *= 0.7 + 0.5 * clamp((v - hem) / 0.85, 0.0, 1.0);
      front = mix(front, cloth, awning);
      front *= 1.0 - 0.45 * band(v, hem - 0.3, hem, w.y);
      frontGlow *= 1.0 - awning;
      float board = band(v, glassTop + 0.5, ground - 0.12, w.y);
      front = mix(front, r2 < 0.5 ? trim : body * 0.55, board);
      if (trade < 0.5 && fract(seed * 23.0) < 0.17 && v < glassTop - 0.35 && cityPaint() > 0.3 && !cityKeptClean()) {
        front = cityShutter(u, v, run, glassTop - 0.35, own, w);
        frontGlow = vec3(0.0);
      }
      vec3 far = mix(accent, vec3(0.08, 0.09, 0.1), 0.6);
      colour = mix(far, front, fade);
      glow += mix(vec3(0.2, 0.14, 0.076) * open * cityNight, frontGlow, fade);
    } else if (v < ground && !side) {
      // A home's ground floor: a garage, a front door up a step, and a window if there is room.
      float role = mod(column + floor(seed * 13.0), max(2.0, min(3.0, bays)));
      vec2 p = vec2(x, v);
      if (role < 0.5) {
        float half_ = min(bay * 0.5 - 0.25, 1.3);
        float surround = box(p, vec2(-half_ - 0.14, 0.0), vec2(half_ + 0.14, 2.44), w);
        float leaf = box(p, vec2(-half_, 0.0), vec2(half_, 2.3), w);
        // Rolled up in sections, planked like a stable's, or with a row of small panes along the top.
        float make = fract(seed * 83.0 + column * 0.37);
        vec3 door = (make < 0.4 ? mix(trim, body, 0.25) * 0.8 : make < 0.7 ? mix(accent, vec3(0.2), 0.35) : body * 0.5) + 0.02;
        if (make > 0.55 && make < 0.85) {
          door *= 1.0 - 0.3 * stripes(x, 0.21, 0.03, w.x);
          door *= 1.0 - 0.3 * box(vec2(abs(x), v), vec2(-1.0, 1.62), vec2(half_, 1.72), w);
          door *= 1.0 - 0.6 * band(abs(x), 0.0, 0.02, w.x);
        } else {
          door *= 1.0 - 0.3 * stripes(v, 0.575, 0.05, w.y);
          door *= 1.0 - 0.14 * stripes(x + half_, half_ * 0.5, 0.05, w.x);
        }
        // What a home has to give a painter is the garage door, and in the model, whose houses have
        // no bare side, it is all there is.
        #ifdef CITY_FRONTS_ONLY
          float share = 0.3;
        #else
          float share = 0.03;
        #endif
        bool painted = cityHash(vec2(column + 0.5, own * 219.0)) < 0.01 + share * cityPaint() && !cityKeptClean();
        if (!painted && fract(make * 5.0) < 0.55) {
          float panes = box(vec2(abs(x), v), vec2(-1.0, 1.78), vec2(half_ - 0.16, 2.1), w)
            * (1.0 - stripes(x + half_, half_ * 0.5, 0.12, w.x));
          door = mix(door, vec3(0.07, 0.1, 0.13), panes);
          glow += vec3(1.0, 0.68, 0.34) * 0.35 * panes * fade * step(0.6, fract(make * 17.0)) * cityNight;
        }
        if (painted && leaf > 0.0) door = cityShutter(x + half_, v, half_ * 2.0, 2.3, fract(own * 31.0 + column * 0.37), w);
        door *= 0.78 + 0.09 * v;
        door *= 1.0 - 0.45 * band(v, 2.14, 9.0, w.y);
        door = mix(door, vec3(0.3), box(vec2(abs(x), v), vec2(-1.0, 0.86), vec2(0.12, 0.91), w));
        colour = mix(colour, trim, surround * fade);
        colour = mix(colour, door, leaf * fade);
      } else if (role < 1.5) {
        float surround = box(p, vec2(-0.78, 0.0), vec2(0.78, 2.95), w);
        float leaf = box(p, vec2(-0.5, 0.34), vec2(0.5, 2.38), w);
        float light = box(p, vec2(-0.5, 2.47), vec2(0.5, 2.78), w);
        float panels = box(vec2(abs(x), v), vec2(0.1, 0.55), vec2(0.38, 1.15), w)
          + box(vec2(abs(x), v), vec2(0.1, 1.32), vec2(0.38, 2.2), w);
        float steps = box(p, vec2(-0.95, 0.0), vec2(0.95, 0.34), w);
        colour = mix(colour, trim, surround * fade);
        colour = mix(colour, accent * (1.15 - 0.4 * panels), leaf * fade);
        colour = mix(colour, vec3(0.05, 0.07, 0.09), light * fade);
        colour = mix(colour, vec3(0.42, 0.4, 0.37) * (1.0 - 0.35 * stripes(v, 0.17, 0.04, w.y)), steps * fade);
        glow += vec3(1.0, 0.66, 0.32) * light * fade * cityNight;
        // The porch lamp: a soft pool on the wall round the door once it is dark.
        glow += body * vec3(1.0, 0.6, 0.28) * 0.5 * cityNight * exp(-dot(p - vec2(0.0, 2.3), p - vec2(0.0, 2.3)) * 0.9)
          * (1.0 - smoothstep(0.35, 0.5, abs(x) / bay)) * (1.0 - smoothstep(ground - 0.5, ground, v));
      } else {
        cityWindow(p, w, vec2(min(bay * 0.27, 0.68), 0.75), 0.95, trim,
          vec2(column + seed * 131.0, 9.0), 0.4, fade, colour, glow);
      }
      colour = mix(mix(flat_, vec3(0.2), 0.22), colour, fade);
    } else if (side && v < ground && fade > 0.0) {
      citySideDoor(colour, glow, vec2(x, v), column + seed * 57.0, bay, trim, w, fade);
    }
  }
  if (side && !mural) cityStreetArt(colour, u, v, run, bay, own, w);
  if (kind > 1.5 && !mural && floors > 2.5 && floors < 7.5 && run > 6.5 && own > 0.62) {
    float middle = (floor(bays * 0.5) + (mod(bays, 2.0) > 0.5 ? 0.5 : 0.0)) * bay;
    vec2 p = vec2(u - middle, v - ground - storey * 0.1);
    if (abs(p.x) < 4.0 && p.y > -3.5 && p.y < floors * storey + 1.0 && w.x < 0.3) {
      float shade;
      float iron = cityEscape(p, storey, floors, w, shade);
      float seen = 1.0 - smoothstep(0.12, 0.3, w.x);
      colour *= 1.0 - 0.28 * shade * seen;
      vec3 metal = own > 0.85 ? body * 0.3 : vec3(0.045, 0.05, 0.052);
      colour = mix(colour, metal, iron * seen);
      glow *= 1.0 - iron * seen;
    }
  }

  // Belt course over the ground floor, then the cornice with its brackets and its shadow.
  if (!side && floors > 0.5) {
    float belt = band(v, ground - 0.1, ground + 0.12, w.y);
    colour = mix(colour, trim, belt);
    glow *= 1.0 - belt;
  }
  if (!side) {
    float brackets = stripes(u, 0.62, 0.24, w.x) * band(v, walls - 0.02, walls + parapet * 0.45, w.y);
    colour *= 1.0 - 0.35 * band(v, walls - 0.3, walls, w.y);
    vec3 crown = trim * (0.66 + 0.5 * clamp((v - walls) / parapet, 0.0, 1.0));
    colour = mix(colour, crown, band(v, walls, top + 1.0, w.y));
    colour *= 1.0 - 0.38 * brackets;
    colour *= 1.0 - 0.3 * band(v, top - parapet * 0.42, top - parapet * 0.34, w.y);
    glow *= 1.0 - band(v, walls, top + 1.0, w.y);
  } else {
    colour = mix(colour, body * 0.72, band(v, top - 0.28, top + 1.0, w.y));
  }

  // The plinth, which on a slope is however much wall there is below the front door, and the
  // grime and shade a wall collects where it meets the pavement.
  colour = mix(colour, body * 0.3 + 0.07, band(v, -50.0, shop ? 0.0 : 0.16, w.y) * step(v, 0.6));
  colour *= (0.8 + 0.2 * smoothstep(-0.2, 2.6, v)) * cityFoot(v);
}

void cityStreet(inout vec3 colour) {
  float kind = floor(vSurfaceB.x + 0.5);
  float across = vSurfaceA.x;
  float along = vSurfaceA.y;
  float width = vSurfaceA.z;
  float other = vSurfaceB.w;
  // With no street crossing within reach the junction is nowhere near.
  float mouth = other > 0.0 ? abs(vSurfaceB.z) - other : 100.0;
  vec2 w = max(vec2(fwidth(across), fwidth(along)), vec2(1e-4));
  float cw = max(fwidth(vSurfaceB.z), 1e-4);
  vec2 at = vCityPosition.xz;
  float px = max(length(fwidth(at)) * 0.7, 1e-4);
  // Seen from above, which is the only way to see a street, this says which side is on the right.
  float hand = sign(dFdx(mouth) * dFdy(across) - dFdy(mouth) * dFdx(across));

  bool divided = kind < 6.5 && vSurfaceB.y > ${(MARK - 0.05).toFixed(2)};

  if (kind < 5.5) {
    cityCarriageway(colour, across, along, width, mouth, across * hand, step(0.0, mouth), 0.0,
      divided ? ${(DIVISION.kerbM - DIVISION.bikeM).toFixed(2)} : 2.3, w, at, px);
    if (divided) cityBikeway(colour, across, along, mouth, sign(across) * sign(vSurfaceB.z), w, at, px);
  } else if (kind < 6.5 || (kind > 7.5 && mouth < 0.0 && other > 2.9)) {
    // Including a footpath that was mapped straight over a junction.
    colour = cityAsphalt(at, px);
    if (divided) cityBikeway(colour, across, along, -1.0, 1.0, w, at, px);
  } else if (kind < 7.5 && mouth < 0.0) {
    // Where a pavement runs on across the mouth of a side street it is that street's crossing.
    cityCarriageway(colour, vSurfaceB.z, along, other, max(across, 0.01), 0.0, 0.0, 0.0, 2.3, vec2(cw, w.x), at, px);
  } else {
    vec2 p = vec2(along, across);
    colour = cityConcrete(colour, p, at, w.yx, 1.5, px);
    if (kind < 7.5) {
      cityCover(colour, p, w.yx);
      // The kerbstone: pale on top, with a dark line where it drops to the gutter.
      vec3 stone = cityKerbPaint(CITY_KERB, along, fract(width * 7.3), mouth, w.y);
      colour = mix(colour, stone, band(across, 0.05, 0.24, w.x));
      colour = mix(colour, stone * 0.3, 0.8 * band(across, -1.0, 0.05, w.x));
    }
  }
}

${TURF_GLSL}
void cityGround(inout vec3 colour) {
  vec2 at = vCityPosition.xz;
  float px = max(length(fwidth(at)) * 0.7, 1e-4);
  if (colour.g > colour.r) {
    cityTurf(colour, at, px);
    return;
  }
  float near = 1.0 - smoothstep(0.07, 0.35, px);
  colour *= 0.86 + 0.28 * cityNoise(at * 0.11);
  colour *= 1.0 + (cityNoise(at * 1.9) - 0.5) * 0.16 * near;
}

void cityRoof(inout vec3 colour, inout vec3 glow) {
  vec2 at = vCityPosition.xz;
  cityDeck(colour, glow, at, vSurfaceB.y, max(length(fwidth(at)) * 0.7, 1e-4));
}
`;

/** Light and dark tufts of leaves at `at`. Sines and no noise: there are a lot of leaves. */
function leafTufts(at: string): string {
  const bent = `(${at} * 3.1 + 1.3 * sin(${at}.yzx * 2.3))`;
  return `(sin(${bent}) + 0.6 * sin(${bent}.zxy * 2.7))`;
}

/**
 * The trees of Valencia Street and Dolores Park are in one mesh with the houses. Nothing else that is
 * plain paint has the green of a leaf: an awning or a bin has far less red in it.
 */
export const PRINTED_STREET_TREES = /* glsl */ `} else if (
  diffuseColor.g > 1.6 * diffuseColor.r && diffuseColor.g < 3.0 * diffuseColor.r
    && diffuseColor.g > 2.0 * diffuseColor.b
) {
  vec3 cityTuft = ${leafTufts('vCityPosition')};
  diffuseColor.rgb *= 1.0 + 0.4 * (1.0 - smoothstep(25.0, 90.0, length(vCityRay)))
    * clamp(cityTuft.x * cityTuft.y + cityTuft.z * 0.5, -1.0, 1.0);
`;

/** The other look finds the corner between shoe and ground in its own depth, `real/passes.ts`. */
export const PRINTED_UNDERFOOT = 'diffuseColor.rgb *= cityUnderfoot();';

const CITY_FRAGMENT_COLOUR = /* glsl */ `
#include <color_fragment>
vec3 cityGlow = vec3(0.0);
if (vSurfaceB.x > 0.5) {
  if (vSurfaceB.x < 3.5) {
    cityWall(diffuseColor.rgb, cityGlow);
    // Lamps stand at the kerb and shine down, so a front fades out above the ground floor. That
    // keeps the night dark overhead while the street, and whoever is in it, stays readable.
    vec3 cityPaint = diffuseColor.rgb;
    diffuseColor.rgb *= 1.0 - cityNight * mix(0.4, 0.78, smoothstep(2.5, 13.0, vSurfaceA.y));
    cityGlow += cityPaint * LAMP_COLOUR * 0.5 * cityLamplight();
  } else if (vSurfaceB.x < 4.5) {
    cityRoof(diffuseColor.rgb, cityGlow);
    cityGlow += diffuseColor.rgb * NIGHT_AIR * 0.7 * cityNight;
    diffuseColor.rgb *= 1.0 - 0.8 * cityNight;
  } else if (vSurfaceB.x < 8.5) {
    cityStreet(diffuseColor.rgb);
    ${PRINTED_UNDERFOOT}
    // Street lighting. It scales the surface's own colour, so paint and kerbs stand out in it,
    // and there is a little of it everywhere, with a pool under each lamp that stands there.
    // This is on top of the street light in sun.ts, which reaches people and cars as well.
    cityGlow = diffuseColor.rgb * LAMP_COLOUR * 0.85 * cityLamplight()
      + diffuseColor.rgb * NIGHT_AIR * cityNight;
    if (vSurfaceB.x < 5.5) {
      float mouth = vSurfaceB.w > 0.0 ? abs(vSurfaceB.z) - vSurfaceB.w : 100.0;
      cityWetStreet(diffuseColor.rgb, cityGlow, vSurfaceA.x, vSurfaceA.y, vSurfaceA.z, mouth);
    }
  } else if (vSurfaceB.x < 9.5) {
    cityGround(diffuseColor.rgb);
    ${PRINTED_UNDERFOOT}
    cityGlow = diffuseColor.rgb * LAMP_COLOUR * 0.6 * cityLamplight()
      + diffuseColor.rgb * NIGHT_AIR * 0.6 * cityNight;
  } else if (vSurfaceB.x > 10.5) {
    // A ceiling hangs over its own lamps. Nothing outside ever lights the underside of a roof.
    cityGlow = diffuseColor.rgb * vec3(0.5, 0.49, 0.46);
    diffuseColor.rgb *= 0.4;
  } else {
    // A sign is lit from the shop below it, evenly enough to read from across the street.
    cityGlow = diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * 0.6 * cityNight;
  }
${PRINTED_STREET_TREES}}
`;

/**
 * Water goes on past the fog to the far shore, where `bay/far-land.ts` has the rest of it. The sheet
 * that `airport/peninsula.ts` lays is the only thing there is at that height.
 */
const WATER_AND_FOG = /* glsl */ `
#ifdef USE_FOG
  #ifndef FOG_EXP2
    vec3 bare = gl_FragColor.rgb;
  #endif${AIR_WASH}
#endif
#include <fog_fragment>
#if defined( USE_FOG ) && !defined( FOG_EXP2 )
  if (abs(vFogAt.y + 0.35) < 0.02) {
    gl_FragColor.rgb = mix(bayWater(bare, length(vFogAt - cameraPosition), fogColor, cityNight), overIt.rgb, overIt.a);
  }
#endif
`;

/**
 * Shade is cool by day (`sun.ts`), which suits asphalt and lawns. A wall in shade is the wall's own
 * paint with less light on it, and only a little cooler, or a lilac one comes out of it purple.
 */
const WALLS_IN_SHADE = /* glsl */ `
#include <lights_fragment_end>
if (vSurfaceB.x > 0.5 && vSurfaceB.x < 3.5) {
  reflectedLight.indirectDiffuse *= mix(vec3(1.05, 1.08, 0.9), vec3(1.0), cityNight);
}
`;

/** Adds the surface detail to a Lambert material. Returns the same object. */
export function withCityDetail<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    shader.uniforms['cityNight'] = CITY_UNIFORMS.night;
    shader.uniforms['cityLamps'] = CITY_UNIFORMS.lamps;
    shader.uniforms['cityWet'] = CITY_UNIFORMS.wet;
    shader.uniforms['cityFollowed'] = CITY_UNIFORMS.followed;
    shader.uniforms['cityDoors'] = KEPT_DOOR_UNIFORM;
    shader.uniforms['bayNow'] = BAY_DRIFT;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${CITY_VERTEX_HEAD}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${CITY_VERTEX_BODY}`);
    // After the fog uniforms, because the glass reflects `fogColor`, which is the sky's.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <fog_pars_fragment>',
        `#include <fog_pars_fragment>${BAY_NOW_GLSL}${CITY_FRAGMENT_HEAD}${wetStreetGlsl('standing')}`,
      )
      .replace('#include <color_fragment>', CITY_FRAGMENT_COLOUR)
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cityGlow;',
      )
      .replace('#include <lights_fragment_end>', WALLS_IN_SHADE)
      .replace('#include <fog_fragment>', WATER_AND_FOG);
  };
  // Without a key of its own three would hand a patched and an unpatched Lambert one program.
  material.customProgramCacheKey = (): string => 'city-detail';
  return material;
}

/**
 * The crowns of the printed look: planes still, but less of each and more of the round tree they
 * stand for, with light and dark tufts across them.
 * The other look has sprays of its own, see `real/surfaces.ts`.
 */
export const PRINTED_LEAVES = /* glsl */ `if (vSway > 0.0) {
  vec3 tuft = ${leafTufts('vLeaf')};
  float near = 1.0 - smoothstep(25.0, 90.0, length(vViewPosition));
  float leaf = tuft.x * tuft.y + tuft.z * 0.5;
  diffuseColor.rgb *= 1.0 + near * 0.3 * clamp(leaf, -1.0, 1.0);
  vec3 round_ = vLeaf / max(length(vLeaf), 0.01) + near * 0.22 * tuft;
  normal = normalize(mix(normal, (viewMatrix * vec4(round_, 0.0)).xyz, 0.6));
}
`;

/**
 * Sways and tints instanced foliage.
 *
 * `sway` is up to 1 on a leaf and below 0 on a trunk, and a model without it reads 0: it stands
 * still and is never cleared out of the view. The
 * tint comes from where the instance stands, so two trees side by side are never the same green
 * and no per-instance colour buffer is needed.
 */
export function withFoliage<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    shader.uniforms['cityTime'] = CITY_UNIFORMS.timeS;
    shader.uniforms['cityFollowed'] = CITY_UNIFORMS.followed;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
attribute float sway;
varying float vSway;
varying vec3 vLeaf;
uniform float cityTime;${VIEW_WEDGE}

// How much of a tree standing at 'root' to draw: none if it is between the camera and whoever it
// follows. The whole tree goes at once. Judged leaf by leaf, a crown half in the way was left as
// a ragged shell of dots.
float treeShown(vec3 root, float size) {
  vec3 line = cityFollowed.xyz - cameraPosition;
  float t = clamp(dot(root.xz - cameraPosition.xz, line.xz) / max(dot(line.xz, line.xz), 0.01), 0.0, 1.0);
  vec3 at = cameraPosition + line * t;
  float height = (at.y - root.y) / size;
  // The nearer the lens, the wider a crown looms. Under it only the trunk is in the way.
  float reach = mix(0.5, mix(3.1, 2.1, t), smoothstep(1.2, 1.9, height)) * size;
  float crown = max(smoothstep(reach, reach + 0.6, distance(at.xz, root.xz)), smoothstep(5.8, 7.5, height));
  return min(crown, uprightShown(root));
}`,
      )
      .replace(
        '#include <color_vertex>',
        /* glsl */ `#include <color_vertex>
#ifdef USE_INSTANCING
if (sway > 0.0) {
  float pick = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 tint = mix(vec3(0.82, 0.95, 0.8), vec3(1.28, 1.12, 0.78), pick);
  vColor.rgb *= mix(vec3(1.0), tint, min(1.0, sway * 4.0));
}
#endif`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
vSway = sway;
vShown = 1.0;
// From the middle of the crown. What is lower than any crown is a bush, and grows from the ground.
vLeaf = position - vec3(0.0, position.y > 2.0 ? 4.4 : -0.3, 0.0);
#ifdef USE_INSTANCING
vLeaf = mat3(instanceMatrix) * vLeaf;
if (sway != 0.0) {
  vShown = treeShown((modelMatrix * instanceMatrix[3]).xyz, length(instanceMatrix[1].xyz));
}
if (sway > 0.0) {
  float phase = dot(instanceMatrix[3].xz, vec2(0.13, 0.17));
  float gust = sin(cityTime * 1.1 + phase) + 0.45 * sin(cityTime * 2.7 + phase * 2.3 + position.x);
  transformed.x += gust * 0.055 * sway;
  transformed.z += gust * 0.035 * sway;
  transformed.y += 0.02 * sway * sin(cityTime * 3.3 + position.x * 2.0 + position.z * 3.0);
}
#endif`,
      );
    // Leaves let light through, so a crown is never as dark underneath as a solid would be. In
    // the fragment shader, because flat shading takes its normal from there and not the buffer.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vSway;\nvarying float vShown;\nvarying vec3 vLeaf;',
      )
      .replace(
        '#include <clipping_planes_fragment>',
        /* glsl */ `#include <clipping_planes_fragment>
// A tree on its way out of the picture: see fadeByCoverage.
if (vShown < 1.0) {
  if (vShown < 0.05) discard;
  diffuseColor.a = vShown;
}`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        /* glsl */ `#include <normal_fragment_begin>
${PRINTED_LEAVES}if (vSway > 0.0) {
  normal = normalize(normal + 0.75 * (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
}`,
      );
  };
  fadeByCoverage(material);
  material.customProgramCacheKey = (): string => 'foliage';
  return material;
}

/**
 * Lights the faces a car marks with a `lamp` weight, once it is dark.
 *
 * They glow in their own vertex colour, so head and tail lamps need no second attribute. No
 * light is cast: a real one would be a second lamp shading every fragment in the city.
 */
export function withCarLamps<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    shader.uniforms['cityNight'] = CITY_UNIFORMS.night;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float lamp;\nvarying float vLamp;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float cityNight;\nvarying float vLamp;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vLamp * cityNight;',
      );
  };
  material.customProgramCacheKey = (): string => 'car-lamps';
  return material;
}

/**
 * The same street lighting as the baked ground, for what the edit layer lays on top of it.
 *
 * A painted bike lane or a dashed line is a model, not baked road, and without this each one was
 * a black strip on a lit street. Upward faces take the ground's share. The lamps are drawn with
 * this material too, and whatever is within reach of a lantern's position is the lantern.
 *
 * `slim` is 1 on a pole, which is cleared out of the view as a tree is. A model without it reads 0.
 */
export function withStreetLight<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    shader.uniforms['cityNight'] = CITY_UNIFORMS.night;
    shader.uniforms['cityLamps'] = CITY_UNIFORMS.lamps;
    shader.uniforms['cityFollowed'] = CITY_UNIFORMS.followed;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float slim;\nvarying vec3 vCityWorld;${VIEW_WEDGE}`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
vShown = 1.0;
#ifdef USE_INSTANCING
if (slim > 0.0) {
  vShown = uprightShown((modelMatrix * instanceMatrix[3]).xyz);
}
#endif`,
      )
      .replace('#include <project_vertex>', `#include <project_vertex>${LAMP_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
if (vShown < 0.05) discard;
diffuseColor.a = vShown;`,
      )
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
varying float vShown;
uniform float cityNight;${LAMP_FRAGMENT_HEAD}
float cityLantern() {
  float glass = 0.0;
  for (int i = 0; i < ${String(MAX_LAMPS)}; i++) {
    vec3 away = vCityWorld - cityLamps[i].xyz;
    glass = max(glass, cityLamps[i].w * step(dot(away, away), 0.26) * step(away.y, 0.06));
  }
  return glass * cityNight;
}`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        /* glsl */ `#include <normal_fragment_begin>
float cityUp = max(0.0, dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
diffuseColor.rgb *= 1.0 - 0.55 * cityNight * (1.0 - cityUp);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * LAMP_COLOUR
  * (0.11 * cityUp * cityNight + (0.35 + 0.5 * cityUp) * cityLamplight());
totalEmissiveRadiance += vec3(1.0, 0.85, 0.6) * cityLantern();`,
      );
  };
  fadeByCoverage(material);
  material.customProgramCacheKey = (): string => 'street-light';
  return material;
}
