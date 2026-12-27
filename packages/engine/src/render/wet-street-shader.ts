/**
 * Streets after rain, or after a night of fog: darker, and a mirror at a low angle.
 *
 * The usual ways to a reflection draw the city a second time, or search the finished picture for
 * it. Neither is needed for what a wet road really shows, which is lamps, lit windows and the sky:
 * all three are where a formula puts them. So every pixel of road bounces its line of sight off the
 * tar and works out what that ray meets: the row of fronts on that side of the street, a lamp
 * at the kerb, or nothing but sky. One ray, no loop, no texture and no second drawing of anything.
 *
 * Cars and people are not in it, and the fronts it meets are a likely row of houses and not the
 * very ones that stand there. Broken up by the tar as they are, that does not show.
 */

import { clamp } from '../core/math.js';
import { MAX_LAMPS } from './city-lamps.js';

const DAY_MS = 86_400_000;
/** San Francisco's noon in UTC, near enough, so that one night is never two numbers. */
const NOON_UTC_MS = 20 * 3_600_000;

/**
 * How wet the streets are, 0 to 1. Dry by day. After dark there is at least the damp the fog leaves
 * on them, and some nights it has rained. Worked out from the clock, so that everybody in the same
 * night has the same streets.
 */
export function streetWetness(utcMs: number, daylight: number): number {
  const night = Math.floor((utcMs - NOON_UTC_MS) / DAY_MS);
  const pick = Math.sin(night * 12.9898) * 43758.5453;
  return clamp(1 - daylight * 1.6, 0, 1) * (0.55 + 0.45 * (pick - Math.floor(pick)));
}

/** The lamps of free roam, one every sixty metres on either kerb, where `sfPools` has them too. */
const SPACED_LAMPS = /* glsl */ `
  float to = min((half_ - across * side) / over, 260.0);
  float gap = mod(along + on * to - (side > 0.0 ? 15.0 : 45.0) + 30.0, 60.0) - 30.0;
  float up = rise * to - 6.6;
  float wide = 0.3 + 0.022 * to;
  float tall = 1.4 + 0.12 * to;
  beam = exp(-gap * gap / (wide * wide)) * exp(-up * up / (tall * tall)) * (1.0 - smoothstep(120.0, 240.0, to));
`;

/** The lamps of the Mission, which stand where `cityLamps` says. */
const STANDING_LAMPS = /* glsl */ `
  float level = max(length(back.xz), 1e-4);
  vec2 way = back.xz / level;
  for (int i = 0; i < ${String(MAX_LAMPS)}; i++) {
    vec3 to = cityLamps[i].xyz - vCityWorld;
    float reach = max(length(to.xz), 0.5);
    float gap = to.x * way.y - to.z * way.x;
    float up = to.y - reach * back.y / level;
    float wide = 0.3 + 0.022 * reach;
    float tall = 1.4 + 0.12 * reach;
    beam += cityLamps[i].w * step(0.0, dot(to.xz, way)) * exp(-gap * gap / (wide * wide)) * exp(-up * up / (tall * tall));
  }
`;

/** Needs the helpers of `CITY_FRAGMENT_HEAD` before it. */
export function wetStreetGlsl(lamps: 'spaced' | 'standing'): string {
  return /* glsl */ `
uniform float cityWet;

// 'across' from the middle and 'along' the street, in metres, half its width, and how far it is to
// the nearest junction. In one there are no fronts and no lamps, so the streets that meet in it agree.
void cityWetStreet(
  inout vec3 colour, inout vec3 glow, float across, float along, float half_, float mouth
) {
  if (cityWet <= 0.0) return;
  vec2 at = vCityPosition.xz;
  float px = max(length(fwidth(at)) * 0.7, 1e-4);
  float near = 1.0 - smoothstep(0.25, 1.2, px);
  // Water lies in the hollows and along the gutters. The rest is only damp.
  float hollow = cityNoise(at * 0.23) * 0.65 + cityNoise(at * 0.9 + 7.0) * 0.35;
  float pool = smoothstep(0.52, 0.66, hollow + 0.16 * smoothstep(1.6, 0.3, half_ - abs(across)));
  pool = mix(0.3, pool, near);
  float wet = cityWet * (0.42 + 0.58 * pool);
  colour *= 1.0 - 0.5 * wet;

  vec3 dx = dFdx(vCityRay);
  vec3 dy = dFdy(vCityRay);
  vec3 n = normalize(cross(dx, dy));
  n *= sign(n.y + 1e-6);
  vec3 ray = normalize(vCityRay);
  // The grain of the tar leans the mirror a little this way and that, less under standing water.
  float rough = mix(0.075, 0.012, pool) * near;
  vec2 lean = vec2(cityNoise(at * 5.0), cityNoise(at * 5.0 + 31.0)) - 0.5;
  lean += near * (vec2(cityNoise(at * 23.0), cityNoise(at * 23.0 + 17.0)) - 0.5);
  vec3 back = reflect(ray, normalize(n + vec3(lean.x, 0.0, lean.y) * rough));
  float rise = max(dot(back, n), 0.015);
  float mirror = 0.03 + 0.97 * pow(1.0 - clamp(-dot(ray, n), 0.0, 1.0), 5.0);

  // Which way across and along the street the ray goes, from how those two change over the screen.
  vec2 a = vec2(dFdx(across), dFdy(across));
  vec2 l = vec2(dFdx(along), dFdy(along));
  float det = dx.x * dy.z - dx.z * dy.x;
  det = abs(det) < 1e-12 ? 1e-12 : det;
  vec2 u = vec2(back.x * dy.z - back.z * dy.x, dx.x * back.z - dx.z * back.x) / det;
  float over = dot(u, a);
  float on = dot(u, l);
  float side = over < 0.0 ? -1.0 : 1.0;
  over = max(abs(over), 0.012);

#ifdef USE_FOG
  vec3 sky = fogColor;
#else
  vec3 sky = NIGHT_AIR;
#endif
  // The fronts, a pavement back from the kerb.
  float reached = min((half_ + 3.6 - across * side) / over, 260.0);
  float high = rise * reached;
  float down = along + on * reached;
  float lot = floor(down / 7.6);
  float pick = cityHash(vec2(lot, side * 3.0 + floor(half_ * 10.0)));
  float roof = 8.5 + 5.0 * pick;
  float soft = 0.25 + reached * (0.012 + rough * 1.2);
  float wall = 1.0 - smoothstep(roof - soft, roof + soft, high);
  vec2 cell = vec2(down / 2.6, (high - 0.6) / 3.2);
  float lit = step(0.56, cityHash(floor(cell) + pick * 90.0));
  float window = box(fract(cell), vec2(0.24, 0.2), vec2(0.76, 0.78), vec2(soft / 2.6, soft / 3.2) + 0.02);
  float shop = (1.0 - smoothstep(3.0, 3.0 + soft, high)) * step(0.62, pick);
  vec3 front = mix(sky * 0.35, vec3(1.0, 0.66, 0.34) * 0.75, max(window * lit, shop * 0.8) * cityNight);
  float street = smoothstep(1.0, 13.0, mouth);
  vec3 seen = mix(sky, front, street * wall * step(reached, 255.0));

  // Lamps. What roughness there is smears them up and down far more than sideways.
  float beam = 0.0;
${lamps === 'spaced' ? SPACED_LAMPS : STANDING_LAMPS}  seen += LAMP_COLOUR * 3.2 * min(beam, 1.5) * street * cityNight;
  glow += seen * mirror * wet;
}
`;
}
