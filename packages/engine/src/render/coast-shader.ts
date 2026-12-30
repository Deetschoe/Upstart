/**
 * What the coast is made of, drawn into the plain paint of its parts: concrete the sea has been at,
 * bare ground and what grows over it, rock in its layers, scrub.
 *
 * It is no material of its own. A part that wants it brings a fourth number with the colour of each
 * corner ({@link coastCode}); three then builds the plain paint of `materials.ts` a second time with
 * `USE_COLOR_ALPHA` set, and only that one has any of this in it. Bridges, wheels and parcels
 * have three numbers and are drawn as they always were.
 *
 * Everything is worked out from where a place is in the world, so that nothing shows from which
 * triangles it is put together, and the grass goes on from that of the hill without a seam. As in
 * `street-shader.ts` there is no loop, and what is finer than a pixel fades to its own average.
 */

import { Color, type Material } from 'three';

import { CITY_UNIFORMS, NOISE_GLSL, TURF_GLSL } from './city-shader.js';
import { DISC_GLSL, SPRAY_GLSL } from './wall-shader.js';

/** What a face is made of. The number beside it, `0`–`1`, says something different for each. */
export const COAST_SURFACE = Object.freeze({
  /** As it is painted. */
  plain: 0,
  /** Old concrete. How wet and overgrown with algae. */
  concrete: 1,
  /** The flat ground round the pools. How much grows on it. */
  ground: 2,
  /** How much turf has got a hold on it. */
  rock: 3,
  /** Low bushes. How much of it is in flower. */
  scrub: 4,
  /** Rendered and painted, and looked after. How weathered. */
  wall: 5,
  /** The same rock, inside. How much daylight gets to it. */
  cave: 6,
});
export type CoastSurface = (typeof COAST_SURFACE)[keyof typeof COAST_SURFACE];

/** Both in one number: the kind before the point, and behind it how much, short of the next one. */
export function coastCode(surface: CoastSurface, much = 0): number {
  return surface + 0.02 + 0.96 * Math.min(1, Math.max(0, much));
}

const ink = (hex: number): string => {
  const { r, g, b } = new Color(hex);
  return `vec3(${[r, g, b].map((part) => part.toFixed(4)).join(', ')})`;
};

/** The hill's own grass: 'grass' in `world/sf-cut.ts`. */
const TURF = ink(0x7c8a4e);

export const COAST_GLSL = /* glsl */ `
uniform float cityNight;
varying vec3 vCoastAt;
${NOISE_GLSL}
${DISC_GLSL}
${TURF_GLSL}
${SPRAY_GLSL}
// How far it stands out here, in metres, and how much of the hill's grass is in it.
float coastRise = 0.0;
float coastLawn = 0.0;
// How little of the face it is on shows in it: a bush has no flat sides.
float coastRound = 0.0;

// A crack: where the noise crosses its middle. 'f' is how fast p runs in it.
float coastCrack(vec2 p, float f, float wide, float px) {
  vec2 q = p * f;
  q += 0.3 * (cityNoise(q * 2.7) - 0.5) + 0.07 * (cityNoise(q * 11.0) - 0.5);
  float n = cityNoise(q);
  // By how fast it changes here, or a crack would be a pond wherever that is slow.
  float runs = length(vec2(cityNoise(q + vec2(0.06, 0.0)), cityNoise(q + vec2(0.0, 0.06))) - n) / 0.06;
  float off = abs(n - 0.5) / max(runs, 0.25) / f;
  return (1.0 - smoothstep(wide, wide + px, off)) * smoothstep(0.5, 1.1, runs) * min(1.0, wide * 3.0 / px);
}

// Hottentot fig: fingers in green and red, and flowers like small suns.
vec3 coastIcePlant(vec2 at, float px) {
  float near = 1.0 - smoothstep(0.015, 0.07, px);
  float red = smoothstep(0.35, 0.75, cityNoise(at * 0.45 + 17.0) + 0.25 * (cityNoise(at * 2.3) - 0.5));
  vec3 c = mix(${ink(0x7a8a45)}, ${ink(0x9a5a38)}, 0.75 * red);
  c *= 0.72 + 0.5 * cityNoise(at * 1.6 + 3.0);
  float fingers = cityNoise(mat2(0.8, 0.6, -0.6, 0.8) * at * vec2(26.0, 11.0));
  c *= 1.0 + near * (1.1 * fingers - 0.6);
  coastRise += 0.022 * near * fingers;
  vec2 cell = floor(at / 0.42);
  float bloom = cityHash(cell + 23.0);
  float bed = smoothstep(0.45, 0.7, cityNoise(at * 0.33 + 40.0));
  vec3 petal = cityNoise(at * 0.12 + 9.0) > 0.5 ? ${ink(0xd9559b)} : ${ink(0xe9d66a)};
  if (bloom < 0.42 * bed) {
    vec2 q = at - (cell + 0.25 + 0.5 * vec2(fract(bloom * 170.0), fract(bloom * 290.0))) * 0.42;
    float flower = disc(q, 0.055, max(px * 0.6, 0.004));
    c = mix(c, petal * (0.85 + 0.3 * fract(bloom * 77.0)), flower * (1.0 - smoothstep(0.05, 0.14, px)));
    c = mix(c, ${ink(0xf0d060)}, disc(q, 0.018, max(px * 0.6, 0.004)) * near);
  }
  // From further off the flowers are only a breath of their colour.
  return mix(c, petal, 0.07 * bed * smoothstep(0.05, 0.14, px));
}

/*
 * Concrete poured in 1896 between boards. p is metres along it and up, or both along the ground on
 * top of it. 'wet' runs to one where the water stands.
 */
void coastConcrete(inout vec3 c, vec2 p, float up, float whose, float wet, float px) {
  float mid = 1.0 - smoothstep(0.05, 0.3, px);
  float near = 1.0 - smoothstep(0.008, 0.05, px);
  float broad = cityNoise(p * 0.31 + whose * 7.0);
  float rough = cityNoise(p * 1.7 + 5.0);
  c *= 0.78 + 0.3 * broad + 0.2 * mid * (rough - 0.5);
  float fine = 1.0 - smoothstep(0.004, 0.016, px);
  vec2 turned = mat2(0.8, 0.6, -0.6, 0.8) * p;
  float grit = cityNoise(p * 19.0) + 0.7 * cityNoise(turned * 43.0) - 0.85;
  c *= 1.0 + 0.15 * near * grit;
  coastRise += 0.0025 * fine * grit + 0.012 * mid * rough;
  if (up < 0.5) {
    // The marks of the boards, a joint where one day's work ended, and the holes of the ties.
    float board = floor(p.y / 0.21);
    c *= 1.0 + 0.13 * mid * (cityHash(vec2(board, floor(p.x / 3.4 + 0.37 * board))) - 0.5);
    float seam = stripes(p.y, 0.21, 0.014, px) * step(0.35, cityNoise(vec2(p.x * 0.6, board * 3.1)));
    float pour = stripes(p.y + 0.12 * cityNoise(vec2(p.x * 0.5, 2.0)), 1.05, 0.03, px);
    c *= 1.0 - 0.3 * mid * max(seam, pour);
    coastRise -= 0.006 * fine * max(seam, pour);
    vec2 tie = (fract(p / vec2(1.2, 0.63) + vec2(0.3, 0.1)) - 0.5) * vec2(1.2, 0.63);
    c *= 1.0 - 0.6 * near * disc(tie, 0.022, max(px, 0.004));
    // Black where the rain runs down, white where it brings the lime out.
    float run = cityNoise(vec2(p.x * 2.1 + whose * 3.0, p.y * 0.16));
    c *= 1.0 - 0.42 * smoothstep(0.52, 0.86, run) * (0.35 + 0.65 * mid);
    float lime = cityNoise(vec2(p.x * 3.3 + 31.0, p.y * 0.3 + whose));
    c = mix(c, vec3(0.56, 0.54, 0.49), 0.4 * mid * smoothstep(0.7, 0.92, lime));
  }
  // Where the skin has come off one sees the pebbles in it, darker and rounder.
  float open_ = smoothstep(0.66, 0.72, cityNoise(p * 0.8 + 60.0) + 0.3 * (cityNoise(p * 4.3) - 0.5));
  // Two layers of them that do not line up, so that nobody sees the squares they are dealt into.
  vec2 stone = turned / 0.085;
  float pebble = cityHash(floor(stone) + 3.0);
  vec2 off = fract(stone) - 0.35 - 0.3 * vec2(fract(pebble * 91.0), fract(pebble * 37.0));
  float round_ = disc(off * 0.085, 0.011 + 0.018 * fract(pebble * 7.0), max(px, 0.005));
  vec2 other = p / 0.061 + 0.4;
  float small = cityHash(floor(other) + 8.0);
  vec2 by = fract(other) - 0.35 - 0.3 * vec2(fract(small * 53.0), fract(small * 71.0));
  round_ = max(round_, 0.8 * disc(by * 0.061, 0.006 + 0.014 * fract(small * 11.0), max(px, 0.005)));
  c *= 1.0 - 0.2 * open_ * mid;
  c = mix(c, mix(${ink(0x7a7061)}, ${ink(0xb3a68e)}, pebble), 0.6 * open_ * near * round_);
  coastRise += open_ * (0.006 * fine * round_ - 0.012 * near);
  float crack = coastCrack(p + whose * 13.0, 0.3, 0.005, px) * smoothstep(0.46, 0.5, cityNoise(p * 0.23 + 19.0));
  c *= 1.0 - 0.75 * mid * crack;
  coastRise -= 0.006 * fine * crack;
  // The iron in it: a stain that begins at a bar and runs.
  vec2 cell = floor(p / vec2(1.3, 1.1));
  float iron = cityHash(cell + whose * 5.0 + 80.0);
  if (iron < 0.3) {
    vec2 q = p - (cell + vec2(0.3 + 0.4 * fract(iron * 91.0), 0.85)) * vec2(1.3, 1.1);
    float wide = 0.05 + 0.11 * fract(iron * 37.0) - 0.06 * q.y;
    float down = up > 0.5 ? 1.0 - smoothstep(0.05, 0.3, length(q)) : smoothstep(-0.8, -0.05, q.y) * (1.0 - smoothstep(0.0, 0.05, q.y));
    float stain = down * (up > 0.5 ? 1.0 : 1.0 - smoothstep(wide * 0.3, wide, abs(q.x + 0.05 * (cityNoise(p * vec2(9.0, 2.0)) - 0.5))));
    c = mix(c, ${ink(0x8a4a24)}, 0.72 * mid * stain * (0.6 + 0.4 * rough));
    c = mix(c, ${ink(0x4a2716)}, near * band(abs(q.x), 0.0, 0.012, px) * band(q.y, -0.16, 0.02, px));
  }
  // Green to where the tide of the pool has been, and black under that.
  float line = wet + 0.35 * (cityNoise(p * vec2(1.3, 2.4)) - 0.5) + 0.12 * mid * (cityNoise(p * 7.0) - 0.5);
  c = mix(c, c * 0.35 + ${ink(0x3f4a24)} * 0.6, 0.85 * smoothstep(0.35, 0.7, line));
  c = mix(c, ${ink(0x23251c)} * (0.7 + 0.6 * rough), 0.85 * smoothstep(0.7, 1.0, line));
}

// Everybody who has been here with a can. 'whose' is the wall.
void coastPaint(inout vec3 c, vec2 p, float whose, float px) {
  if (px > 0.4) return;
  vec2 w = vec2(px);
  // Here and there: some walls are full of it, and others nobody has got to.
  float busy = cityNoise(vec2(p.x * 0.085, whose * 40.0));
  if (busy < 0.46) return;
  float wide = 2.9 + 1.3 * fract(whose * 7.0);
  float cell = floor(p.x / wide);
  float pick = cityHash(vec2(cell, whose * 17.0));
  p.y += 0.7 * (fract(pick * 43.0) - 0.6);
  float worn = 0.62 + 0.38 * smoothstep(0.3, 0.55, cityNoise(p * 3.1) + 0.3 * cityNoise(p * 11.0));
  vec3 was = c;
  // An old one that has nearly gone, a tag or two, then the letters somebody did last summer.
  vec2 q = vec2(p.x - (cell + 0.36 + 0.28 * fract(pick * 19.0)) * wide, p.y);
  if (pick > 0.55) cityThrowUp(c, (q - vec2(0.3 - 0.6 * pick, 0.25)) / 0.52, fract(pick * 7.3), w / 0.52);
  c = mix(was, c, 0.34);
  float other = floor(p.x / 1.45 + 0.4);
  float tag = cityHash(vec2(other, whose * 29.0 + 3.0));
  if (tag < 0.5) cityScrawl(c, vec2(p.x - (other + 0.1) * 1.45, p.y - 0.8 * tag + 0.1) / 0.8, fract(tag * 9.1), w / 0.8);
  float big = 0.36 + 0.34 * fract(pick * 31.0);
  if (pick < 0.4) cityThrowUp(c, q / big, fract(pick * 3.7), w / big);
  c = mix(was, c, worn);
}

/*
 * Round the pools: slabs of the old floor, with sand and earth over them, and the green that
 * comes in from the hill. 'grown' is how much of that there is.
 */
void coastGround(inout vec3 c, vec2 at, float grown, float px) {
  float mid = 1.0 - smoothstep(0.06, 0.4, px);
  float near = 1.0 - smoothstep(0.01, 0.07, px);
  float n1 = cityNoise(at * 0.19 + 2.0);
  float n2 = cityNoise(at * 0.83 + 9.0);
  float n3 = cityNoise(at * 3.4);
  float fine = 1.0 - smoothstep(0.005, 0.02, px);
  float grain = cityNoise(at * 17.0) + 0.8 * cityNoise(mat2(0.8, 0.6, -0.6, 0.8) * at * 41.0) - 0.9;
  // Trodden earth, and sand where the wind has dropped it.
  vec3 earth = c * (0.78 + 0.34 * n1 + 0.2 * mid * (n3 - 0.5));
  float sand = smoothstep(0.42, 0.62, cityNoise(at * 0.13 + 70.0) + 0.3 * (n2 - 0.5));
  earth = mix(earth, ${ink(0xc0a97d)} * (0.86 + 0.24 * n2), 0.75 * sand);
  // It lies in small ridges across the wind.
  float ridge = sin((at.x * 0.9 + at.y * 0.35) * 26.0 + 5.0 * n2 + 3.0 * n3);
  earth *= 1.0 + 0.07 * near * sand * ridge;
  earth *= 1.0 + 0.1 * near * grain;
  coastRise += 0.004 * near * sand * ridge + 0.004 * fine * grain;
  float damp = smoothstep(0.55, 0.75, cityNoise(at * 0.27 + 33.0) + 0.2 * (n3 - 0.5)) * (1.0 - sand);
  earth *= 1.0 - 0.34 * damp;
  // Pebbles and broken bits lie about on it.
  vec2 cell = floor(at / 0.31);
  float bit = cityHash(cell + 11.0);
  vec2 q = at - (cell + 0.3 + 0.4 * vec2(fract(bit * 131.0), fract(bit * 257.0))) * 0.31;
  float stone = step(bit, 0.34) * disc(q * vec2(1.0, 1.3), (0.012 + 0.03 * fract(bit * 17.0)) * (0.6 + 0.8 * cityNoise(at * 41.0)), max(px * 0.7, 0.005));
  earth = mix(earth, mix(${ink(0x6b6255)}, ${ink(0xb8ae9c)}, fract(bit * 53.0)), near * stone);
  coastRise += 0.012 * fine * stone;
  // The floor of 1896 where nothing has covered it yet, in slabs, cracked and with weeds between.
  vec2 lay = mat2(0.9994, 0.035, -0.035, 0.9994) * at;
  float bare = smoothstep(0.5, 0.56, cityNoise(at * 0.12 + 14.0) + 0.3 * (n2 - 0.5) + 0.14 * (n3 - 0.5));
  vec3 slab = ${ink(0x9d978a)};
  float laid = cityHash(floor(lay / 3.1));
  slab *= 0.88 + 0.22 * laid;
  float before = coastRise;
  coastConcrete(slab, at, 1.0, laid, 0.0, px);
  float joint = max(stripes(lay.x, 3.1, 0.05, px), stripes(lay.y, 3.1, 0.05, px));
  slab = mix(slab, mix(${ink(0x4b4636)}, ${TURF} * 0.7, step(0.5, n2)), 0.8 * joint);
  coastRise = mix(before, coastRise + 0.02 - 0.02 * fine * joint, bare);
  c = mix(earth, slab, bare);
  // Its edge has a little shade under it.
  c *= 1.0 - 0.25 * mid * smoothstep(0.0, 0.5, bare) * smoothstep(1.0, 0.5, bare);

  float reach = grown * 1.5 - 0.25 + 0.62 * (n1 - 0.5) + 0.46 * (n2 - 0.5) + 0.2 * mid * (n3 - 0.5) - 0.12 * bare * (1.0 - grown);
  float soft = 0.05 + 0.4 * px;
  float green = smoothstep(0.5 - soft, 0.5 + soft, reach);
  // Thin and yellow before it is grass.
  float thin = smoothstep(0.22, 0.5, reach);
  float blades = cityNoise(at * vec2(31.0, 19.0));
  c = mix(c, ${ink(0xa59a5e)} * (0.7 + 0.5 * blades), 0.55 * thin * smoothstep(0.35, 0.6, mix(0.5, blades, near)));
  c *= 1.0 - 0.3 * mid * thin * (1.0 - green);
  vec3 turf = ${TURF};
  cityTurf(turf, at, px);
  turf *= mix(1.0, 0.9 + 0.25 * n2, 1.0 - smoothstep(0.85, 1.0, grown));
  // Mats of ice plant keep to the edge of the green, where there is sand for them.
  float mats = smoothstep(0.5, 0.56, cityNoise(at * 0.16 + 51.0) + 0.25 * (n2 - 0.5) + 0.1 * mid * (n3 - 0.5));
  mats *= 1.0 - smoothstep(0.78, 0.95, grown);
  float flat_ = coastRise;
  vec3 fig = coastIcePlant(at, px);
  coastRise = mix(flat_, coastRise + 0.05, green * mats);
  turf = mix(turf, fig, mats);
  c = mix(c, turf, green);
  // As flat as the hill's where the one goes over into the other.
  coastRise = mix(coastRise, 0.03 * near * cityNoise(at * 9.0) * (1.0 - smoothstep(0.7, 0.95, grown)), green * (1.0 - mats));
  coastLawn = green * (1.0 - mats);
}

/*
 * The rock of the point: sandstone nearly black, ribbons of red chert folded into it, and rust.
 * p is one way of looking at it from the side that has no seam where a face turns.
 */
void coastRock(inout vec3 c, vec3 at, vec2 p, float grown, float up, float px) {
  float mid = 1.0 - smoothstep(0.1, 0.6, px);
  float near = 1.0 - smoothstep(0.012, 0.09, px);
  // The layers lie at a slant and are folded.
  float fold = 2.6 * cityNoise(at.xz * 0.075 + 4.0) + 0.9 * cityNoise(vec2(at.x + at.z, at.y) * 0.21);
  float deep = at.y + 0.22 * at.x - 0.1 * at.z + fold;
  float bed = cityNoise(vec2(deep * 0.55, 3.0));
  float layer = cityNoise(vec2(deep * 2.3, 7.0 + 0.05 * at.x));
  float ribbon = cityNoise(vec2(deep * 8.5, 0.12 * (at.x - at.z)));
  float chert = smoothstep(0.52, 0.66, bed + 0.16 * (cityNoise(p * 0.4) - 0.5));
  float block_ = cityNoise(p * 0.62 + 21.0);
  c *= 0.62 + 0.5 * layer + 0.34 * (block_ - 0.5);
  vec3 red = mix(${ink(0x8a5238)}, ${ink(0xb07a52)}, layer);
  c = mix(c, red * (0.75 + 0.45 * mix(0.5, ribbon, mid)), 0.62 * chert);
  float rust = smoothstep(0.62, 0.85, cityNoise(p * vec2(0.5, 0.22) + 44.0));
  c = mix(c, ${ink(0xa5673a)} * (0.7 + 0.5 * layer), 0.4 * rust);
  float grit = cityNoise(p * 9.0) + 0.8 * cityNoise(p * 23.0) - 0.9;
  c *= 1.0 + 0.24 * near * grit;
  float edge = mix(smoothstep(0.3, 0.12, abs(layer - 0.5)), smoothstep(0.35, 0.1, ribbon), 0.6 * chert * mid);
  c *= 1.0 - 0.3 * mid * edge;
  float crack = max(0.8 * coastCrack(p, 0.2, 0.014, px) * smoothstep(0.42, 0.5, block_), 0.7 * coastCrack(p.yx + 9.0, 0.55, 0.008, px));
  c *= 1.0 - 0.6 * mid * crack;
  coastRise += mid * (0.3 * layer + 0.22 * block_ - 0.09 * crack) + near * (0.05 * grit * 0.4 + 0.05 * ribbon * chert);
  // Black and green to where the swell reaches, with a line of barnacles over it.
  float tide = at.y + 1.1 * (cityNoise(p * 0.7) - 0.5) + 0.4 * mid * (cityNoise(p * 3.0) - 0.5);
  c = mix(c, ${ink(0x9a9484)}, 0.35 * mid * smoothstep(1.3, 1.9, tide) * smoothstep(2.7, 2.1, tide) * step(0.45, cityNoise(p * 6.0)));
  c = mix(c, c * 0.42 + ${ink(0x2c3420)} * 0.3, smoothstep(2.0, 1.1, tide));

  float n = cityNoise(at.xz * 0.31 + 6.0) + 0.5 * cityNoise(p * 1.3);
  float reach = grown * 1.6 - 0.3 + 0.5 * (n - 0.75) + 0.3 * mid * (cityNoise(p * 4.1) - 0.5);
  float soft = 0.08 + 0.3 * px;
  float green = smoothstep(0.5 - soft, 0.5 + soft, reach);
  vec3 turf = ${TURF};
  cityTurf(turf, at.xz, px);
  // On a face it hangs in tufts, drier than on the top.
  vec3 hung = mix(${TURF}, ${ink(0x8f8a50)}, 0.3) * (0.6 + 0.4 * cityNoise(p * vec2(5.0, 2.2)) + 0.3 * cityNoise(p * 0.45 + 3.0));
  turf = mix(hung, turf, smoothstep(0.55, 1.0, grown) * up);
  float mats = smoothstep(0.54, 0.6, cityNoise(at.xz * 0.14 + 80.0) + 0.24 * (cityNoise(at.xz * 0.9) - 0.5)) * (1.0 - smoothstep(0.75, 0.92, grown));
  float was = coastRise;
  vec3 fig = coastIcePlant(at.xz + 0.7 * at.y, px);
  coastRise = mix(was, 0.05 + 0.04 * cityNoise(p * 8.0), green);
  c *= 1.0 - 0.35 * mid * smoothstep(0.2, 0.5, reach) * (1.0 - green);
  c = mix(c, mix(turf, fig, mats), green);
  coastLawn = green * (1.0 - mats) * smoothstep(0.5, 1.0, grown);
}

// Coyote brush and sage: small leaves in clumps, light where they stand out and black between.
void coastScrub(inout vec3 c, vec2 p, float bloom_, float px) {
  float mid = 1.0 - smoothstep(0.08, 0.5, px);
  float near = 1.0 - smoothstep(0.012, 0.08, px);
  vec2 turned = mat2(0.8, 0.6, -0.6, 0.8) * p;
  float clump = cityNoise(p * 3.1);
  float twig = cityNoise(turned * 8.7 + 7.0);
  float leaf = 0.55 * cityNoise(p * 23.0) + 0.45 * cityNoise(turned * 41.0);
  float lit_ = 0.3 * clump + 0.35 * mix(0.5, twig, mid) + 0.35 * mix(0.5, leaf, near);
  // Grey sage among the green.
  c = mix(c, ${ink(0x74825c)}, 0.3 + 0.5 * smoothstep(0.4, 0.65, cityNoise(p * 0.23 + 12.0)));
  c *= mix(1.0, 0.5 + 1.0 * smoothstep(0.28, 0.72, lit_), 0.35 + 0.65 * mid);
  c = mix(c, c * vec3(1.25, 1.22, 0.9), mid * smoothstep(0.55, 0.8, lit_));
  c *= 1.0 - 0.45 * near * smoothstep(0.36, 0.22, leaf);
  coastRise += 0.05 * mid * clump + 0.03 * near * twig + 0.01 * near * leaf;
  coastRound = 0.62;
  vec2 cell = floor(p / 0.17);
  float bloom = cityHash(cell + 5.0);
  if (bloom < 0.16 * bloom_) {
    vec2 q = p - (cell + 0.5) * 0.17;
    c = mix(c, ${ink(0xe2c84a)}, near * disc(q, 0.022 + 0.05 * bloom, max(px * 0.6, 0.004)));
  }
}

// Render with paint on it, some winters old.
void coastWall(inout vec3 c, vec2 p, float up, float worn, float px) {
  float mid = 1.0 - smoothstep(0.05, 0.35, px);
  float near = 1.0 - smoothstep(0.008, 0.05, px);
  c *= 0.93 + 0.12 * cityNoise(p * 0.4) + 0.06 * near * (cityNoise(p * 23.0) - 0.5);
  if (up < 0.5) {
    float run = cityNoise(vec2(p.x * 1.9, p.y * 0.14 + 4.0));
    c *= 1.0 - (0.06 + 0.32 * worn) * mid * smoothstep(0.55, 0.9, run);
  }
  float crack = coastCrack(p, 0.22, 0.004, px) * step(0.62, cityNoise(p * 0.17 + 9.0));
  c *= 1.0 - 0.5 * worn * mid * crack;
  coastRise += 0.004 * near * cityNoise(p * 19.0);
}
`;

const COLOUR = /* glsl */ `#include <color_fragment>
#ifdef USE_COLOR_ALPHA
{
  float coastKind = floor(vColor.a + 0.001);
  float coastMuch = clamp((vColor.a - coastKind - 0.02) / 0.96, 0.0, 1.0);
  diffuseColor.rgb = vColor.rgb;
  diffuseColor.a = 1.0;
  vec3 across = dFdx(vCoastAt);
  vec3 along = dFdy(vCoastAt);
  float px = max(max(length(across), length(along)) * 0.8, 1e-4);
  vec3 face_ = normalize(cross(across, along) + 1e-12);
  float up = smoothstep(0.55, 0.85, abs(face_.y));
  if (coastKind > 0.5) {
    if (coastKind < 1.5 || (coastKind > 4.5 && coastKind < 5.5)) {
      // Metres along a wall. The way it faces is only looked at to choose, or it would tremble.
      bool isAlongX = abs(face_.z) > abs(face_.x);
      // To the right for whoever looks at it, or half the letters would be in a mirror.
      vec2 on = up > 0.5 ? vCoastAt.xz : vec2(isAlongX ? vCoastAt.x * sign(face_.z) : -vCoastAt.z * sign(face_.x), vCoastAt.y);
      float whose = up > 0.5 ? 0.0 : floor((isAlongX ? vCoastAt.z : vCoastAt.x) * 0.5 + 0.25);
      whose = cityHash(vec2(whose, isAlongX ? 3.0 : 8.0));
      if (coastKind > 4.5) {
        coastWall(diffuseColor.rgb, on, up, coastMuch, px);
      } else {
        coastConcrete(diffuseColor.rgb, on, up, whose, coastMuch, px);
        if (up < 0.5 && coastMuch < 0.3) coastPaint(diffuseColor.rgb, on - vec2(0.0, 5.3), whose, px);
      }
    } else if (coastKind < 2.5) {
      coastGround(diffuseColor.rgb, vCoastAt.xz, coastMuch, px);
    } else {
      vec2 on = vec2(vCoastAt.x * 0.8 + vCoastAt.z * 0.6, vCoastAt.y + (vCoastAt.x - vCoastAt.z) * 0.3);
      if (coastKind > 5.5) {
        coastRock(diffuseColor.rgb, vCoastAt, on, 0.0, up, px);
        diffuseColor.rgb *= coastMuch;
      } else if (coastKind < 3.5) {
        coastRock(diffuseColor.rgb, vCoastAt, on, coastMuch, up, px);
      } else {
        // Leaves hide where one side goes over into the next, so each may be looked at from its front.
        on = up > 0.5 ? vCoastAt.xz : vec2(abs(face_.z) > abs(face_.x) ? vCoastAt.x : vCoastAt.z, vCoastAt.y);
        coastScrub(diffuseColor.rgb, on, coastMuch, px);
      }
    }
  }
}
#endif`;

/** Stands out and lies back with what is drawn on it. */
const BUMP = /* glsl */ `#include <normal_fragment_begin>
#ifdef USE_COLOR_ALPHA
{
  vec2 rise = vec2(dFdx(coastRise), dFdy(coastRise));
  vec3 dx = dFdx(vViewPosition);
  vec3 dy = dFdy(vViewPosition);
  vec3 r1 = cross(dy, normal);
  vec3 r2 = cross(normal, dx);
  float det = dot(dx, r1);
  float close = 1.0 - smoothstep(30.0, 140.0, length(vViewPosition));
  // No steeper than one in one, or the edge of a flower would be a black line.
  vec3 lean = sign(det) * (rise.x * r1 + rise.y * r2);
  lean *= min(1.0, abs(det) / max(length(lean), 1e-9));
  normal = normalize(abs(det) * normal + close * lean);
  normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, coastRound));
}
#endif`;

/** The hill's grass is darker at night than what stands on it, and so is this where it is grass. */
const NIGHT = /* glsl */ `#include <emissivemap_fragment>
#ifdef USE_COLOR_ALPHA
totalEmissiveRadiance += diffuseColor.rgb * vec3(0.1, 0.125, 0.19) * 0.6 * cityNight * coastLawn;
diffuseColor.rgb *= 1.0 - 0.6 * cityNight * coastLawn;
#endif`;

export function withCoast<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader): void => {
    // Parts drawn in one batch, each with a colour of its own, have `USE_COLOR_ALPHA` set for them too,
    // but only in the fragment shader. Whether there is a fourth number is what three says here.
    if ((shader as { readonly vertexAlphas?: boolean }).vertexAlphas !== true) return;
    shader.uniforms['cityNight'] = CITY_UNIFORMS.night;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\n#ifdef USE_COLOR_ALPHA\nvarying vec3 vCoastAt;\n#endif',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
#ifdef USE_COLOR_ALPHA
vCoastAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#ifdef USE_COLOR_ALPHA${COAST_GLSL}#endif`)
      .replace('#include <color_fragment>', COLOUR)
      .replace('#include <normal_fragment_begin>', BUMP)
      .replace('#include <emissivemap_fragment>', NIGHT);
  };
  material.customProgramCacheKey = (): string => 'coast-paint';
  return material;
}
