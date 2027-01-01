/**
 * The Mission's walls, drawn on the full-size San Francisco model.
 *
 * The model is boxes: no windows, no floors, nothing to say how big anything is. Every wall in it
 * is an upright face with a level top, though, and that is all `cityWall` needs to know, so the
 * city in free roam gets the same storeys, windows, doors and shopfronts as the streamed one.
 * `world/sf-surface.ts` writes where each fragment is on its wall; this reads it.
 *
 * It costs no triangle and no texture, and a draw call for each kind of face in a square: see {@link SfPart}.
 * The distance fade is `cityWall`'s own.
 */

import type { Material, WebGLProgramParametersWithUniforms } from 'three';

import { SF_SHEET_Y, SF_SUNK_BRIDGE } from '../world/sf-sea.js';
import {
  CITY_FRAGMENT_HEAD,
  CITY_UNIFORMS,
  PRINTED_UNDERFOOT,
  UNDERFOOT_VERTEX,
} from './city-shader.js';
import { FOOT_Z, MODEL_BOX } from '../outer/ground.js';
import { VICTORIAN_GLSL, VICTORIAN_UNIFORMS, VICTORIAN_VERTEX } from './victorian-shader.js';
import { BAY_DRIFT, BAY_NOW_GLSL } from '../bay/fog.js';
import { AIR_MOST, AIR_WASH, SKY_OVER } from './sky-paint.js';
import {
  FRAME_SPARE_M,
  SF_GROUND_GLSL,
  SF_GROUND_SURFACE,
  SF_YARDS_GLSL,
  YARDS_MARK,
} from './sf-ground-shader.js';
import { KEPT_DOOR_UNIFORM } from './street-art.js';
import { SF_LAB_GLSL, isLabSurface } from './sf-lab-shader.js';
import { SF_STONE_GLSL } from './sf-stone-shader.js';
import { wetStreetGlsl } from './wet-street-shader.js';

/** What a face of the model is. The first three are `cityWall`'s own numbers. */
export const SF_SURFACE = Object.freeze({
  home: 2,
  shop: 3,
  roof: 4,
  road: 5,
  /** Land the map has nothing to say of. */
  ground: 9,
  ...SF_GROUND_SURFACE,
});

/** How a low building in a quarter of sheds says that it is one: a share of all the seeds. */
export const SF_SHED = Object.freeze({ spread: 61, share: 0.62 });

/**
 * What a face of a landmark is, see `world/sf-landmarks.ts`. Above every other kind, so that one
 * comparison tells the few walls that are drawn here from the city's.
 */
export const SF_LANDMARK_SURFACE = Object.freeze({
  /** Stone, concrete or painted steel, in upright panels if it has a pitch. See `SF_DRESS` too. */
  plain: 10,
  /** Glass two storeys tall with the hall behind it. */
  lobby: 11,
  /** Salesforce: glass behind sunshades, a screen at the top. */
  finned: 12,
  /** Transamerica: rows of small windows in white panels, louvres at the top. */
  precast: 13,
  /** 555 California. */
  granite: 14,
  /** 181 Fremont. */
  folded: 15,
  /** Arches in stone, a pitch apart. */
  arcade: 16,
  /** Coit. */
  fluted: 17,
  clock: 18,
  /** Rows of seats going up from a field, with stairs between the blocks. */
  seats: 19,
});

const VERTEX_HEAD = /* glsl */ `
attribute vec4 facade;
attribute vec4 surface;
varying vec3 vCityWorld;
varying vec3 vCityRay;
varying vec4 vSurfaceA;
varying vec4 vSurfaceB;
varying vec3 vCityPosition;
${UNDERFOOT_VERTEX.head}`;

// The freeway's bit travels apart from the other flags: not every corner of a street has it.
const VERTEX_BODY = /* glsl */ `
// Centimetres: along the wall, its length, down from its top, and its height off the pavement.
vSurfaceA = vec4(facade.x, facade.w - facade.z, facade.y, facade.w) * 0.01;
vSurfaceB = vec4(surface.x, surface.y / 255.0, 0.0, 0.0);
if (surface.x > 9.5) {
  // Decimetres between openings, and how plain stone is dressed.
  vSurfaceB.zw = vec2(surface.z * 0.1, surface.w);
} else if (surface.x > 4.5 && facade.w > 5.0) {
  // A street or a pavement, as world/sf-roads.ts lays them: across from the middle, the distance to
  // the junction at either end, and the kerb, with what the kerb does at those ends above it.
  float flags = floor(facade.w / 1024.0);
  vSurfaceA = vec4(facade.x * 0.01 - 100.0, facade.y * 0.01 - 60.0, facade.z * 0.01 - 60.0, (facade.w - flags * 1024.0) * 0.01);
  bool tar = surface.x < 5.5;
  float freeway = mod(floor(flags / (tar ? 2.0 : 4.0)), 2.0);
  if (tar) flags -= 2.0 * freeway;
  vSurfaceB = vec4(tar ? 5.0 : mod(floor(flags / 2.0), 2.0) > 0.5 ? 7.0 : 8.0, freeway, flags, 1.0);
  // A hand above the land is too little a few streets away, for the depth buffer and for a hill the
  // ribbon only follows roughly. So it is drawn where it is and tested as if it were a little
  // nearer: moved along the line of sight, which is the one way that does not show.
  float away = length(mvPosition.xyz);
  float nearer = tar ? min(0.012 * away, 0.9) : min(0.005 * away, 0.4);
  gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - nearer / max(away, 1.0)), 1.0);
}
vCityPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
if (vCityPosition.y < -0.6 && cameraPosition.x < -3500.0) {
  // The side of the model goes on down under the water, and the painted sea outside of it covers
  // nothing: from the bridge one looked in at it. So there it ends where the water does.
  gl_Position += projectionMatrix * (viewMatrix * vec4(0.0, -0.6 - vCityPosition.y, 0.0, 0.0));
  vCityPosition.y = -0.6;
}
vCityWorld = vCityPosition;
vCityRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;${UNDERFOOT_VERTEX.body}`;

/**
 * A freeway: yellow along the median, white along the shoulder, dashes between its lanes and nothing
 * else. Beyond the tar is a low wall and then whatever grows there by itself. Its concrete is paler
 * than the tar of the streets, and than that beyond the county line, so there it darkens.
 */
const FREEWAY_GLSL = /* glsl */ `
void sfFreeway(inout vec3 colour, float across, float along, float half_, vec2 w, vec2 at, float px) {
  if (vSurfaceB.x > 6.5) {
    float out_ = abs(across) - half_;
    vec3 wild = mix(vec3(0.17, 0.2, 0.09), vec3(0.3, 0.25, 0.15), cityNoise(at * 0.35)) * (0.8 + 0.4 * cityNoise(at * 3.1));
    vec3 wall = vec3(0.42, 0.41, 0.385) * (1.0 - 0.3 * stripes(along, 6.0, 0.05, w.y)) * (0.85 + 0.3 * cityNoise(at * 0.5));
    colour = mix(wild, wall, band(out_, -1.0, 0.45, w.x));
    return;
  }
  float ribbed = 0.6 * smoothstep(0.0, 120.0, ${FOOT_Z.toFixed(1)} - at.y);
  colour = mix(cityAsphalt(at, px), vec3(0.205, 0.2, 0.19), ribbed);
  float inner = half_ - (half_ > 5.0 ? 2.3 : 0.25);
  float lane = 2.0 * inner / max(1.0, floor(inner / 1.7 + 0.05));
  float worn = 0.75 + 0.25 * cityNoise(at * 4.0);
  float dashes = stripes(across + inner + lane * 0.5, lane, 0.14, w.x) * band(abs(across), 0.0, inner - 0.5 * lane, w.x);
  float edge = band(abs(across), inner - 0.07, inner + 0.09, w.x);
  colour = mix(colour, CITY_PAINT, 0.9 * worn * max(dashes * stripes(along, 12.0, 3.0, w.y), across > 0.0 ? 0.0 : edge));
  colour = mix(colour, CITY_YELLOW, 0.9 * worn * (across > 0.0 ? edge : 0.0));
}
`;

const FRAGMENT_HEAD = /* glsl */ `
// The water round the model, airport/peninsula.ts's own colour, in the light's terms.
const vec3 SF_WATER = vec3(0.0497, 0.2423, 0.2961);
const float SF_SHEET_Y = ${SF_SHEET_Y.toFixed(3)};
// See SF_SUNK_BRIDGE in world/sf-sea.ts.
bool sfSunk(vec3 at) {
  return at.x > ${SF_SUNK_BRIDGE.minX.toFixed(1)} && at.y < ${SF_SUNK_BRIDGE.topM.toFixed(1)}
    && abs(dot(at.xz - vec2(${SF_SUNK_BRIDGE.x.toFixed(1)}, ${SF_SUNK_BRIDGE.z.toFixed(1)}), vec2(${String(SF_SUNK_BRIDGE.acrossX)}, ${String(SF_SUNK_BRIDGE.acrossZ)}))) < ${SF_SUNK_BRIDGE.halfM.toFixed(1)};
}
float sfFlag(float flags, float bit) {
  return step(0.5, mod(floor(flags / bit), 2.0));
}

// Downtown is a place and a height, the sheds south of Market a place and a shape. Everything else
// is houses. In the metres of the engine's world, which are the same for every player.
float sfDistrict(float run, float top, float seed) {
  vec2 at = vCityPosition.xz;
  if (top > 26.0 && (distance(at, vec2(1650.0, -1200.0)) < 1100.0 || top > 60.0)) return 1.0;
  // Round the model the seeds were dealt out by what each building is. See outer/districts.ts.
  bool dealt = at.y > ${MODEL_BOX.maxZ.toFixed(1)} || at.y < ${MODEL_BOX.minZ.toFixed(1)} || at.x < ${MODEL_BOX.minX.toFixed(1)};
  return top < 22.0 && fract(seed * ${SF_SHED.spread.toFixed(2)}) < ${SF_SHED.share.toFixed(2)} && (dealt || distance(at, vec2(1150.0, 200.0)) < 950.0) ? 2.0 : 0.0;
}

${FREEWAY_GLSL}
// Streets and pavements. A mesh without the ribbon's numbers reads as open road, and is only tar.
void sfStreet(inout vec3 colour, vec2 at, float px) {
  float across = vSurfaceA.x;
  float behind = vSurfaceA.y;
  float ahead = vSurfaceA.z;
  float half_ = vSurfaceA.w;
  float flags = floor(vSurfaceB.z + 0.5);
  vec2 w = max(vec2(fwidth(across), fwidth(behind)), vec2(1e-4));
  if (vSurfaceB.y > 0.5) {
    sfFreeway(colour, across, behind, half_, w, at, px);
    return;
  }
  if (vSurfaceB.x > 6.5) {
    float out_ = vSurfaceB.x < 7.5 ? abs(across) - half_ : across;
    vec2 p = vec2(behind, out_);
    colour = cityConcrete(colour, p, at, w.yx, 1.5, px);
    if (vSurfaceB.x < 7.5) cityCover(colour, p, w.yx);
    return;
  }
  if (vSurfaceB.w < 0.5) {
    colour = cityAsphalt(at, px);
    return;
  }
  bool left = across > 0.0;
  bool starts = behind < ahead;
  // Travelling towards the end, the left is the far side; towards the start, it is one's own.
  float turned = max(
    sfFlag(flags, left ? 4.0 : 8.0) * band(behind, -1e4, CITY_CORNER_M, w.y),
    sfFlag(flags, left ? 16.0 : 32.0) * band(ahead, -1e4, CITY_CORNER_M, w.y));
  // Too short a street has no room to paint a crossing at both ends.
  float mouth = min(behind, ahead);
  if (behind + ahead < 16.0) mouth = min(mouth, 0.0);
  cityCarriageway(colour, across, behind, half_, mouth, starts ? across : -across, 1.0 - turned,
    sfFlag(flags, 1.0), 2.3, w, at, px);
}

// The model has no lamp posts, and a street lit evenly from end to end looks like it is indoors. So
// the light comes in pools along the kerbs, first one side and then the other.
float sfPools() {
  if (cityNight <= 0.0 || vSurfaceB.w < 0.5) return 0.3;
  float along = mod(vSurfaceA.y, 60.0);
  vec2 left = vec2(along - 15.0, vSurfaceA.x - vSurfaceA.w);
  vec2 right = vec2(along - 45.0, vSurfaceA.x + vSurfaceA.w);
  float d = min(dot(left, left), dot(right, right));
  return 0.16 + 0.7 * exp(-d / 26.0) + 0.3 * exp(-d / 150.0);
}
`;

/** What the walls that are drawn here and the ones of `sf-lab-shader.ts` have in common. */
const FRONT_GLSL = /* glsl */ `
// What glass gives back of the sky, more of it the higher it stands over the street.
vec3 sfSky(float v) {
#ifdef USE_FOG
  return 1.25 * ${SKY_OVER} * (0.5 + 0.5 * clamp(v / 150.0, 0.0, 1.0)) * (1.0 - cityNight);
#else
  return vec3(0.0);
#endif
}

// Which windows are lit, and how many are once they are too small to tell apart.
float sfLit(vec2 cell, vec2 size, float seed, float share) {
  float on = step(1.0 - share, cityHash(floor(cell) + seed * 97.0));
  return mix(on, share, smoothstep(0.4, 0.9, max(size.x, size.y)));
}

// A bar that stands off the wall hides the more of it the steeper it is looked at. It starts at
// every multiple of the period and reaches the way the sight goes.
float sfProud(float x, float period, float wide, float deep, float slope, float w) {
  float on = min(wide + deep * abs(slope), 0.8 * period);
  return stripes(x + 0.5 * period - 0.5 * on * sign(slope), period, on, w);
}
`;

/** The landmarks. `u` and `v` are metres along the wall and up it from the pavement. */
const LANDMARK_GLSL = /* glsl */ `
${FRONT_GLSL}
// Tall panes on thin steel, a rail over the doors, and a warm hall with a back wall.
void sfLobby(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, vec2 w) {
  float pane = run / max(1.0, floor(run / 3.0 + 0.5));
  float down = top - v;
  float frame = max(stripes(u + 0.5 * pane, pane, 0.14, w.x), stripes(down + 0.7, 3.1, 0.1, w.y));
  frame = max(frame, band(down, -1.0, 0.9, w.y));
  vec2 s = clamp(citySight(u), -4.0, 4.0);
  vec2 back = vec2(u, v) + s * 7.0;
  float soft = max(0.15, fwidth(back.x));
  vec3 hall = mix(vec3(0.3, 0.24, 0.17), vec3(0.17, 0.15, 0.13), step(back.y, 0.0));
  hall *= 0.7 + 0.5 * stripes(back.x, 2.6, 1.7, soft) * step(0.0, back.y);
  hall = mix(hall, vec3(0.5, 0.45, 0.36), step(top - 0.6, back.y));
  float lamps = step(top - 0.6, back.y) * stripes(back.x, 2.0, 0.5, soft);
  vec3 steel = colour * (0.85 + 0.15 * cityNoise(vec2(u, v) * 0.4));
  colour = mix(hall * 0.4, steel, frame);
  glow = (sfSky(20.0) * 0.16 + hall * vec3(1.0, 0.84, 0.6) * (0.12 + 0.75 * cityNight) + 0.35 * lamps) * (1.0 - frame);
}

// Salesforce Tower. A pale sunshade at every floor and a thinner rail between, uprights every two
// metres, and blue glass a forearm behind them. Seen from the street the shades close up over the
// glass, which is why the building is silver from below and blue from across the water.
void sfFinned(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float seed, vec2 w) {
  float side = run * 0.25;
  float bay = side / 26.0;
  const float storey = 4.3;
  vec2 s = clamp(citySight(u), -4.0, 4.0);
  float crown = top * 0.895;
  float up = max(s.y, 0.0);
  float shade = sfProud(v, storey, 0.34, 0.6, s.y, w.y);
  float rail = sfProud(v - storey * 0.3, storey, 0.12, 0.22, s.y, w.y);
  float fin = sfProud(u, bay, 0.17, 0.3, s.x, w.x);
  float cover = 1.0 - (1.0 - shade) * (1.0 - rail) * (1.0 - fin);
  vec2 cell = vec2(u / bay, v / storey);
  vec2 size = w / vec2(bay, storey);
  float fade = 1.0 - smoothstep(0.3, 0.9, max(size.x, size.y));
  float pick = cityHash(floor(cell) + seed * 31.0);
  // Blinds down here and there, and a cloud or two on the glass.
  float blind = step(0.8, pick) * step(fract(cell.y), 0.98) * fade;
  vec3 glass = mix(vec3(0.045, 0.1, 0.16), vec3(0.26, 0.28, 0.29), 0.5 * blind);
  float cloud = 0.75 + 0.5 * cityNoise(vec2(u * 0.05, v * 0.022 + seed));
  vec3 metal = colour * (1.0 - 0.3 * smoothstep(0.0, 2.0, up) * max(shade, rail));
  float lit = sfLit(vec2(u / (bay * 2.0), v / storey), w / vec2(bay * 2.0, storey), seed, 0.27);
  vec3 lamps = vec3(1.0, 0.8, 0.55) * lit * (0.3 + 0.4 * pick * fade) * cityNight;
  vec3 seen = sfSky(v) * vec3(0.62, 0.82, 1.0) * 0.34 * cloud + lamps;
  if (v > crown - 0.5) {
    // The screen: perforated panels on a frame, and the evening through the holes in them.
    float on = smoothstep(crown - 0.5, crown + 0.5, v);
    float panel = max(stripes(u + 0.5 * bay, bay * 2.0, 0.55, w.x), stripes(v, storey * 0.5, 0.5, w.y));
    float mesh_ = max(panel, 0.24);
    cover = mix(cover, mesh_, on);
    metal = mix(metal, colour * (0.88 + 0.12 * panel), on);
    glass = mix(glass, vec3(0.2, 0.22, 0.24), on);
    vec3 show = mix(vec3(0.3, 0.42, 1.0), vec3(1.0, 0.42, 0.62), 0.5 + 0.5 * sin(u * 6.2831 / run * 2.0 + v * 0.09));
    seen = mix(seen, sfSky(200.0) * 0.6 + show * cityNight * 0.8, on);
  }
  // Nine floors of slot up the middle of each side, with the steel of the crown behind it.
  float slot = abs(fract(u / side + 0.5) - 0.5) * side;
  float tall = step(top * 0.86, v);
  float open = band(slot, 0.0, 1.15, w.x) * tall;
  float brace = stripes(slot * 1.4 + v, 4.3, 0.5, w.x + w.y);
  cover = mix(cover, brace * 0.8, open);
  cover = max(cover, band(slot, 1.15, 1.6, w.x) * tall);
  seen = mix(seen, sfSky(100.0) * 0.12, open);
  colour = mix(glass, metal, cover);
  glow = seen * (1.0 - cover);
}

// The Pyramid. Windows in rows, whose ends step in as the sides do, and never closer to the corner
// than a panel. Over the last of them it is louvres, and at the very tip a lamp.
void sfPrecast(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float seed, vec2 w) {
  const float storey = 4.05;
  const float bay = 2.9;
  float x = u - 0.5 * run;
  float edge = 0.5 * run * (1.0 - v / top) - abs(x);
  float crown = top * 0.775;
  vec2 cell = vec2(x / bay, (v - 10.0) / storey);
  vec2 p = (fract(cell) - 0.5) * vec2(bay, storey);
  vec2 size = w / vec2(bay, storey);
  float fade = 1.0 - smoothstep(0.35, 0.9, max(size.x, size.y));
  float room = smoothstep(1.2, 1.7, edge) * step(10.5, v) * step(v, crown - 1.0);
  float pane = mix(0.29, box(p, vec2(-0.85, -1.0), vec2(0.85, 1.0), w), fade) * room;
  // The reveal is deep enough to put the top of every window in shadow.
  float reveal = box(p, vec2(-0.85, 0.62), vec2(0.85, 1.0), w) * fade * room;
  float pick = cityHash(floor(cell) + seed * 31.0);
  float joint = max(stripes(v - 10.0, storey, 0.07, w.y), stripes(x, bay, 0.06, w.x)) * room;
  vec3 stone = colour * (0.93 + 0.1 * cityNoise(vec2(u * 0.3, v * 0.05))) * (1.0 - 0.22 * joint);
  float slats = step(crown, v) * stripes(v, 0.9, 0.34, w.y);
  stone = mix(stone, stone * vec3(0.62, 0.65, 0.68), slats);
  vec3 glass = vec3(0.075, 0.085, 0.095) * (1.0 - 0.5 * reveal);
  colour = mix(stone, glass, pane);
  float lit = sfLit(cell * vec2(0.34, 1.0), size, seed, 0.38);
  glow = pane * (sfSky(v) * 0.12 * (0.7 + 0.6 * pick) + vec3(1.0, 0.8, 0.54) * lit * 0.6 * cityNight);
  glow += vec3(1.0, 0.86, 0.66) * smoothstep(top - 5.0, top - 1.0, v) * 1.4 * cityNight;
}

// 555 California. Bronze glass between brown granite, and twice on the way up a floor of machines
// behind tall slots.
void sfGranite(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float seed, vec2 w) {
  const float storey = 3.95;
  vec2 cell = vec2(floor(u / 1.6), (v - 9.0) / storey);
  float y = fract(cell.y) * storey;
  float size = max(w.x / 1.6, w.y / storey);
  float fade = 1.0 - smoothstep(0.35, 0.9, size);
  float level = floor(cell.y);
  float plant = max(1.0 - step(0.5, abs(level - 20.0)), 1.0 - step(0.5, abs(level - 42.0)));
  float edge = min(u, run - u);
  float open = mix(0.9, band(edge, 0.24, 1e3, w.x), fade);
  float pane = mix(0.52, band(y, 1.35, 3.6, w.y), fade) * open;
  pane = mix(pane, stripes(u, 1.05, 0.5, w.x) * band(y, 0.2, storey - 0.2, w.y), plant);
  float bars = stripes(u, 1.6, 0.07, w.x) * fade;
  float pick = cityHash(vec2(cell.x, level) + seed * 31.0);
  vec3 stone = colour * (0.9 + 0.2 * cityNoise(vec2(u * 0.7, v * 0.3)));
  stone *= 1.0 - 0.3 * fade * band(y, 1.2, 1.35, w.y);
  colour = mix(stone, mix(vec3(0.045, 0.036, 0.03), vec3(0.12, 0.085, 0.06), bars), pane);
  float lit = sfLit(vec2(u / 3.2 + floor(run), cell.y), vec2(w.x / 3.2, w.y / storey), seed, 0.36) * (1.0 - plant);
  glow = pane * (sfSky(v) * vec3(1.0, 0.86, 0.74) * 0.1 * (0.6 + 0.8 * pick) + vec3(1.0, 0.74, 0.44) * lit * 0.6 * cityNight);
}

// 181 Fremont. Blue-green glass in tall panes, and two floors left open where the frame crosses.
void sfFolded(inout vec3 colour, inout vec3 glow, float u, float v, float seed, vec2 w) {
  const float storey = 4.1;
  const float bay = 1.52;
  vec2 cell = vec2(u / bay, v / storey);
  float fade = 1.0 - smoothstep(0.35, 0.9, max(w.x / bay, w.y / storey));
  float pick = cityHash(floor(cell) + seed * 31.0);
  float lines = max(stripes(u, bay, 0.07, w.x), stripes(v, storey, 0.34, w.y));
  float belt = max(band(v, 78.5, 85.5, w.y), band(v, 147.5, 156.5, w.y));
  vec3 glass = colour * (0.6 + 0.25 * (pick - 0.5) * fade);
  glass = mix(glass, vec3(0.028, 0.032, 0.036), belt);
  lines = mix(lines, stripes(u + v, 6.0, 0.7, w.x + w.y) * 0.8, belt);
  float cloud = 0.7 + 0.6 * cityNoise(vec2(u * 0.06, v * 0.03 + seed));
  float lit = sfLit(cell * vec2(0.5, 1.0), w / vec2(bay * 2.0, storey), seed, 0.28);
  colour = mix(glass, vec3(0.44, 0.48, 0.49), lines);
  glow = (sfSky(v) * vec3(0.55, 0.85, 0.92) * 0.32 * cloud + vec3(1.0, 0.82, 0.58) * lit * (0.35 + 0.4 * pick * fade) * cityNight) * (1.0 - lines) * (1.0 - belt);
}

// Arches on piers with a cornice over them. In the long hall there is a row of windows above.
void sfArcade(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float pitch, float seed, vec2 w) {
  float bay = run / max(1.0, floor(run / pitch + 0.5));
  float x = abs(fract(u / bay) - 0.5) * bay;
  // A gallery up the tower measures from its own cornice and not from the street.
  float hall = step(3.5, pitch);
  float high = mix(top - 1.4, 8.6, hall);
  float half_ = bay * 0.34;
  float spring = high - half_;
  float soft = max(w.x, w.y);
  float reach = v > spring ? length(vec2(x, v - spring)) : x;
  float arch = band(reach, -1.0, half_, soft) * step(mix(top - 7.6, -20.0, hall), v);
  float rim = band(reach, half_, half_ + 0.35, soft) * step(spring, v);
  float upper = hall * box(vec2(x, v), vec2(-1.0, 10.1), vec2(bay * 0.27, 12.0), w);
  float bars = max(stripes(u, bay * 0.17, 0.09, w.x), stripes(v, 1.5, 0.09, w.y)) * hall;
  vec3 stone = colour * (0.9 + 0.2 * cityNoise(vec2(u * 0.35, v * 0.2)));
  stone *= 1.0 - 0.16 * max(stripes(v, 0.8, 0.05, w.y), rim);
  stone *= 1.0 - 0.4 * max(band(v, top - 1.15, top - 0.95, w.y), hall * band(v, 9.1, 9.3, w.y));
  float hole = max(arch, upper);
  colour = mix(stone, mix(vec3(0.07, 0.075, 0.075), stone * 0.45, bars), hole);
  float pick = sfLit(vec2(u / bay, v / 9.5), w / vec2(bay, 9.5), seed, 0.6);
  glow = hole * (1.0 - bars) * (sfSky(v) * 0.1 + vec3(1.0, 0.74, 0.42) * cityNight * (0.25 + 0.5 * pick));
}

// Columns, and what is floodlit at night as they are: Coit Tower and the Palace of Fine Arts. With
// a pitch it is the same stone without the flutes.
void sfFluted(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float pitch, vec2 w) {
  float flute = run / 24.0;
  float round_ = mix(1.0, 0.72 + 0.28 * sin(fract(u / flute) * 3.14159), 1.0 - smoothstep(0.3, 0.8, w.x / flute));
  round_ = mix(round_, 1.0, step(0.01, pitch));
  colour *= round_ * (0.88 + 0.2 * cityNoise(vec2(u * 0.6, v * 0.08)));
  colour *= 1.0 - 0.1 * stripes(v, 1.9, 0.06, w.y);
  glow = colour * vec3(1.0, 0.88, 0.7) * cityNight * (0.25 + 0.45 * smoothstep(0.0, top, v));
}

// A clock on each side of the tower, at the hour it is: where its long hand points and its short one.
uniform vec4 cityHands;
void sfClock(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, vec2 w) {
  vec2 p = vec2(u - 0.5 * run, v - (top - 0.5 * run));
  float soft = max(w.x, w.y);
  float r = length(p);
  float face = band(r, -1.0, 3.35, soft);
  float rim = band(r, 3.35, 3.8, soft);
  float hour = abs(fract(atan(p.y, p.x) / 6.2831 * 12.0 + 0.5) - 0.5) / 12.0 * 6.2831 * r;
  float ink = band(hour, 0.0, 0.13, soft) * band(r, 2.45, 3.05, soft);
  vec2 long_ = cityHands.xy;
  vec2 short_ = cityHands.zw;
  ink = max(ink, band(abs(p.x * long_.y - p.y * long_.x), 0.0, 0.11, soft) * band(dot(p, long_), -0.5, 2.7, soft));
  ink = max(ink, band(abs(p.x * short_.y - p.y * short_.x), 0.0, 0.16, soft) * band(dot(p, short_), -0.4, 1.8, soft));
  vec3 stone = colour * (0.9 + 0.2 * cityNoise(vec2(u, v) * 0.4)) * (1.0 - 0.14 * stripes(v, 0.8, 0.05, w.y));
  colour = mix(mix(stone, stone * 0.5, rim), mix(vec3(0.78, 0.76, 0.68), vec3(0.03), ink), face);
  glow = vec3(1.0, 0.88, 0.62) * face * (1.0 - ink) * 0.9 * cityNight;
}

// Rows of folding seats half a metre above each other, blocks of them parted by concrete stairs, and
// a seat here and there that somebody left a coat on. run is one bay of the stand.
void sfSeats(inout vec3 colour, inout vec3 glow, float u, float v, float run, float seed, vec2 w) {
  float block = run / max(1.0, floor(run / 9.0 + 0.5));
  float row = v / 0.5;
  vec2 size = w / vec2(0.55, 0.5);
  float fade = 1.0 - smoothstep(0.3, 0.9, max(size.x, size.y));
  float stairs = stripes(u + 0.5 * block, block, 1.3, w.x);
  float step_ = stripes(v, 0.5, 0.15, w.y);
  float pick = cityHash(floor(vec2(u / 0.55, row)) + seed * 31.0);
  vec3 seat = colour * (1.0 + 0.35 * (pick - 0.5) * fade) * (0.86 + 0.28 * cityNoise(vec2(u, v) * 0.35));
  vec3 poured = vec3(0.46, 0.44, 0.4);
  colour = mix(mix(seat, poured * 0.7, step_), poured, stairs);
  glow = colour * vec3(1.0, 0.95, 0.85) * cityNight * 0.12;
}

${SF_STONE_GLSL}
void sfLandmark(inout vec3 colour, inout vec3 glow, float gleam) {
  float kind = vSurfaceB.x;
  float seed = vSurfaceB.y;
  float u = vSurfaceA.x;
  float v = vSurfaceA.y;
  float run = max(vSurfaceA.z, 0.01);
  float top = vSurfaceA.w;
  vec2 w = max(vec2(fwidth(u), fwidth(v)), vec2(1e-4));
  vec3 bare = colour;
  if (kind < 10.5 && vSurfaceB.w > 0.5) {
    sfStone(colour, glow, vSurfaceB.w, u, v, run, top, vSurfaceB.z, seed, w, gleam);
  } else if (kind < 10.5) {
    float pitch = vSurfaceB.z;
    colour *= 0.92 + 0.14 * cityNoise(vec2(u * 0.3 + seed * 9.0, v * 0.09));
    if (pitch > 0.0) {
      // A slit of window up the middle of every panel.
      float slit = band(abs(fract(u / pitch) - 0.5) * pitch, 0.0, pitch * 0.13, w.x) * stripes(v + 1.0, 4.2, 2.6, w.y);
      colour = mix(colour, vec3(0.06, 0.065, 0.07), slit);
    }
  } else if (kind < 11.5) {
    sfLobby(colour, glow, u, v, run, top, w);
  } else if (kind < 12.5) {
    sfFinned(colour, glow, u, v, run, top, seed, w);
  } else if (kind < 13.5) {
    sfPrecast(colour, glow, u, v, run, top, seed, w);
  } else if (kind < 14.5) {
    sfGranite(colour, glow, u, v, run, top, seed, w);
  } else if (kind < 15.5) {
    sfFolded(colour, glow, u, v, seed, w);
  } else if (kind < 16.5) {
    sfArcade(colour, glow, u, v, run, top, vSurfaceB.z, seed, w);
  } else if (kind < 17.5) {
    sfFluted(colour, glow, u, v, run, top, vSurfaceB.z, w);
  } else if (kind < 18.5) {
    sfClock(colour, glow, u, v, run, top, w);
  } else {
    sfSeats(colour, glow, u, v, run, seed, w);
  }
  // Pale walls this tall take the blue of the sky as well as the warmth of the street.
  glow += bare * sfSky(v) * 0.12;
  // Night: what the sky and the streets leave on a wall that has no lamp of its own.
  glow += bare * cityNight * (NIGHT_AIR * 0.45 + LAMP_COLOUR * 0.16 * (1.0 - smoothstep(0.0, 11.0, v)));
  colour *= 1.0 - 0.74 * cityNight;
}
`;

/**
 * three's own fog, but reaching as far as the city can be seen however thick it lies over the land
 * to the south. That one comes down to two kilometres (`airport/peninsula.ts`), and from the south
 * Mission it stood across Market Street like a wall, with whatever was let off it hanging above.
 * Here every storey of a house and every house of a street is as far gone as its distance says, so
 * nothing is ever cut in two. Further south the city goes with the land in front of it.
 */
const FRAGMENT_FOG = /* glsl */ `
#ifdef USE_FOG
  vec3 bare = gl_FragColor.rgb;
  float seenM = mix(max(fogFar, 3500.0), fogFar, smoothstep(${(FOOT_Z - 100).toFixed(1)}, ${(FOOT_Z + 700).toFixed(1)}, cameraPosition.z));
  // The land beside it keeps the thicker air, and seen from the hills the one would end in a line.
  float beside = smoothstep(${(FOOT_Z - 900).toFixed(1)}, ${FOOT_Z.toFixed(1)}, vCityPosition.z);
  beside *= 1.0 - smoothstep(${FOOT_Z.toFixed(1)}, ${(FOOT_Z + 450).toFixed(1)}, cameraPosition.z);
  seenM = mix(seenM, fogFar, beside);
  float fogFactor = ${AIR_MOST.toFixed(2)} * smoothstep(fogNear, seenM, vFogDepth);
  fogFactor *= mix(1.0, ${(1 / AIR_MOST).toFixed(4)}, beside);${AIR_WASH}  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
  // Out on the bridge the air is clear, and the town painted behind this one (bay/far-shader.ts)
  // has little of it. The nearer shore must not be the paler of the two.
  // As far as it really is, and not only into the picture: that one paints by the same measure.
  float away = length(vCityPosition - cameraPosition);
  float clear = gateClear();
  if (clear > 0.0) {
    float airWash = (0.86 - 0.12 * cityNight) * (1.0 - exp(-max(away - 600.0, 0.0) / 9500.0));
    vec3 hazy = gl_FragColor.rgb;
    gl_FragColor.rgb = bare;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, ${SKY_OVER}, airWash);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.94 * (1.0 - exp(-away / 42000.0)));
    gl_FragColor.rgb = mix(hazy, gl_FragColor.rgb, clear);
  }
  // The sheet of water in the model runs on into the one round it.
  if ((abs(vCityPosition.y - SF_SHEET_Y * 0.5) < 0.022 && vSurfaceB.x > 8.5 && vSurfaceB.x < 9.5) || sfSunk(vCityPosition)) {
    gl_FragColor.rgb = bayWater(bare, away, fogColor, cityNight);
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, overIt.rgb, overIt.a);
#endif
`;

const COLOUR_HEAD = /* glsl */ `
#include <color_fragment>
vec3 cityGlow = vec3(0.0);
{
  // This city has no lamp posts to measure from, so its streets are lit evenly: brightest on the
  // ground and gone by the third floor, which leaves the windows to light whatever is above.
  vec3 lamp = LAMP_COLOUR * cityNight;
`;

const LABS_GLSL = `${FRONT_GLSL}${SF_LAB_GLSL}`;
const LABS_COLOUR = '  sfLabs(diffuseColor.rgb, cityGlow);\n';

const HOUSES_COLOUR = /* glsl */ `
  if (vSurfaceB.x > 3.5) {
    cityRoof(diffuseColor.rgb, cityGlow);
    cityGlow += diffuseColor.rgb * NIGHT_AIR * 0.7 * cityNight;
    diffuseColor.rgb *= 1.0 - 0.8 * cityNight;
  } else {
    cityDistrict = sfDistrict(vSurfaceA.z, vSurfaceA.w, vSurfaceB.y);
    cityWall(diffuseColor.rgb, cityGlow);
    // From across the city a wall of windows is under a pixel each, and their average alone makes
    // a tower look like cardboard under a floodlight. Lights two storeys apart stand in for them.
    vec2 on = vSurfaceA.xy / 6.0;
    vec2 grid = max(fwidth(on), vec2(1e-4));
    float size = max(grid.x, grid.y);
    float away = smoothstep(0.05, 0.16, size);
    float pick = cityHash(floor(on) + vSurfaceB.y * 97.0);
    vec2 cell = fract(on);
    float spark = box(cell, vec2(0.28), vec2(0.72), grid) * step(0.6, pick);
    spark = mix(spark, 0.08, smoothstep(0.35, 0.7, size)) * step(3.3, vSurfaceA.y);
    cityGlow = mix(cityGlow, cityGlow * 0.25 + vec3(1.0, 0.68, 0.34) * spark * (0.4 + pick * 0.5) * cityNight, away);
    vec3 paint = diffuseColor.rgb;
    diffuseColor.rgb *= 1.0 - cityNight * mix(0.4, 0.78, smoothstep(2.5, 13.0, vSurfaceA.y));
    cityGlow += paint * lamp * 0.2 * (1.0 - smoothstep(0.0, 9.0, vSurfaceA.y));
  }
`;

const ON_THE_GROUND = /* glsl */ `
  vec2 at = vCityPosition.xz;
  float px = max(length(fwidth(at)) * 0.7, 1e-4);
`;

const PLACES_COLOUR = /* glsl */ `${ON_THE_GROUND}
  sfGround(diffuseColor.rgb, at, px);
  ${PRINTED_UNDERFOOT}
  cityGlow = diffuseColor.rgb * (lamp * 0.04 + NIGHT_AIR * 0.6 * cityNight);
  diffuseColor.rgb *= 1.0 - 0.6 * cityNight;
`;

const STREETS_COLOUR = /* glsl */ `${ON_THE_GROUND}
  sfStreet(diffuseColor.rgb, at, px);
  ${PRINTED_UNDERFOOT}
  cityGlow = diffuseColor.rgb * (lamp * 0.62 * sfPools() + NIGHT_AIR * cityNight);
  diffuseColor.rgb *= 1.0 - 0.5 * cityNight;
  if (vSurfaceB.x < 6.5) {
    // The patch in the middle of a junction has no numbers of its own.
    float mouth = vSurfaceB.w > 0.5 ? min(vSurfaceA.y, vSurfaceA.z) : 0.0;
    cityWetStreet(diffuseColor.rgb, cityGlow, vSurfaceA.x, vSurfaceA.y, vSurfaceA.w, mouth);
  }
`;

const LAND_COLOUR = /* glsl */ `${ON_THE_GROUND}
  float near = 1.0 - smoothstep(0.1, 0.5, px);
  if (abs(vCityPosition.y - SF_SHEET_Y * 0.5) < 0.022) {
    // The dead flat sheet the export has where the Bay is, see world/sf-sea.ts. The near copy of
    // a square stores it at -0.031 and the far one at 0.
    // It takes the light as it comes, by night too, as the sea it runs into beyond the model does.
    diffuseColor.rgb = SF_WATER;
  } else {
    // Concrete in slabs, squared to the blocks, with a broad mottle that lasts into the distance.
    vec2 slab = mat2(0.997, -0.078, 0.078, 0.997) * at;
    vec2 w = max(fwidth(slab), vec2(1e-4));
    vec3 face = normalize(cross(dFdx(vCityPosition), dFdy(vCityPosition)));
    diffuseColor.rgb *= 0.88 + 0.24 * cityNoise(at * 0.07);
    if (abs(face.y) < 0.5 && vSurfaceA.y < -0.25) {
      diffuseColor.rgb = sfFence(vSurfaceA.xz, max(fwidth(vSurfaceA.xz), vec2(1e-4)));
    } else if (abs(face.y) < 0.5) {
      // Where the land was cut for a road it stands as a wall. A pattern laid out on the plan
      // would run down it in streaks, so it is concrete, cast in lifts and stained from the top.
      vec2 on = vec2(dot(at, normalize(vec2(-face.z, face.x) + 1e-5)), vCityPosition.y);
      vec2 grid = max(fwidth(on), vec2(1e-4));
      float close = 1.0 - smoothstep(0.1, 0.5, max(grid.x, grid.y));
      vec3 poured = vec3(0.34, 0.325, 0.295) * (0.84 + 0.32 * cityNoise(on * vec2(0.6, 0.12)));
      poured *= 1.0 + 0.16 * close * (cityNoise(on * vec2(5.0, 1.1)) - 0.5);
      diffuseColor.rgb = poured * (1.0 - 0.28 * max(stripes(on.x, 4.8, 0.05, grid.x), stripes(on.y, 1.6, 0.04, grid.y)));
    } else {
      // Back yards, where people live: grass, bare earth or gravel, lot by lot between the
      // concrete. Which it is changes slowly from lot to lot, so lawns lie together in groups;
      // picked for each lot alone they are a chequerboard.
      if (vSurfaceA.y < -2.5) {
        // The city round the model has it written down, see outer/bake/yards.ts.
        float deep = (-vSurfaceA.y * 100.0 - ${YARDS_MARK.toFixed(1)}) * 0.5;
        sfGardens(diffuseColor.rgb, vSurfaceA.xz - ${FRAME_SPARE_M.toFixed(1)}, max(deep, 8.0), vSurfaceB.y, at, px);
        near = 0.0;
      } else if (vSurfaceA.y < -0.9) {
        sfLots(diffuseColor.rgb, at, px);
        near = 0.0;
      } else if (abs(at.x + 2518.0) < 88.0 && abs(at.y + 2650.0) < 100.0) {
        // Round the lagoon at the Palace of Fine Arts nobody has a garden: it is a gravel walk.
        diffuseColor.rgb = vec3(0.47, 0.39, 0.285) * (0.86 + 0.28 * cityNoise(at * 0.7));
        diffuseColor.rgb *= 1.0 + 0.35 * near * (cityNoise(at * 14.0) - 0.5);
        near = 0.0;
      } else if (sfHasYards(at)) {
        vec2 lot = (slab + 0.5 * (cityNoise(at * 0.45) - 0.5)) / vec2(7.6, 11.0);
        vec2 cell = floor(lot);
        float yard = cityNoise(cell * 0.29 + 7.3) + 0.16 * (cityHash(cell + 0.5) - 0.5);
        vec2 edge = max(w / vec2(7.6, 11.0), vec2(0.004));
        // The paths between them end where the lawns do: across a park they would be graph paper.
        float open = step(yard, 0.47) * step(cityNoise((cell + 0.5) * 0.29 + 7.3), 0.43);
        float on = step(yard, 0.55) * max(open, box(fract(lot), vec2(0.03), vec2(0.97), edge));
        on = mix(on, 0.45, smoothstep(0.25, 0.7, max(edge.x, edge.y)));
        if (on > 0.0 && !sfPavedSquare(at)) {
          // Nobody here mows: a yard is concrete with beds in it, or bare earth with a few. The houses
          // of the model stand a step back from their pavements, and that step looks like this too.
          vec3 earth = vec3(0.42, 0.36, 0.33) * (0.72 + 0.5 * cityNoise(at * 0.8) + 0.3 * near * (cityNoise(at * 9.0) - 0.5));
          vec3 turf = yard < 0.5 ? diffuseColor.rgb : earth;
          float leaf = cityNoise(at * 5.3 + 3.0);
          float bed = cityNoise(at * 0.42 + 5.0) + 0.18 * near * (leaf - 0.5) + 0.6 * (0.44 - yard);
          vec3 bush = mix(vec3(0.085, 0.19, 0.085), vec3(0.18, 0.30, 0.11), mix(0.5, smoothstep(0.3, 0.8, leaf), near));
          turf = mix(turf, bush, smoothstep(0.59, 0.62, bed));
          diffuseColor.rgb = mix(diffuseColor.rgb, turf, on);
        }
        near *= sfPavedSquare(at) || yard < 0.5 ? 1.0 : 1.0 - on;
      } else {
        sfLots(diffuseColor.rgb, at, px);
        near = 0.0;
      }
      diffuseColor.rgb *= 1.0 + (cityNoise(at * 1.9) - 0.5) * 0.12 * near;
      diffuseColor.rgb *= 1.0 - 0.12 * near * max(stripes(slab.x, 3.0, 0.04, w.x), stripes(slab.y, 3.0, 0.04, w.y));
      sfSouth(diffuseColor.rgb, at, px);
      sfMission(diffuseColor.rgb, at, px);
      ${PRINTED_UNDERFOOT}
    }
    cityGlow = diffuseColor.rgb * (lamp * 0.04 + NIGHT_AIR * 0.6 * cityNight);
    diffuseColor.rgb *= 1.0 - 0.6 * cityNight;
  }
`;

/**
 * The ground from over a kilometre away, where a pixel is wider than a kerb and than any line on
 * the road: the average of what the parts above draw, in the few lines that takes.
 */
const DISTANT_GROUND_COLOUR = /* glsl */ `
    vec2 at = vCityPosition.xz;
    float broad = cityNoise(at * 0.07);
    float air = 0.6;
    float lit = 0.04;
    float dim = 0.6;
    if (vSurfaceB.x > 28.5 && vSurfaceB.x < 29.5) {
      // A lake, as blue as it is from its shore.
      diffuseColor.rgb = SF_WATER * (0.9 + 0.25 * broad);
    } else if (vSurfaceB.x > 19.5) {
      diffuseColor.rgb *= 0.88 + 0.24 * broad;
    } else if (vSurfaceB.x < 8.5) {
      if (vSurfaceB.x < 6.5) diffuseColor.rgb = CITY_TAR * (0.9 + 0.26 * broad);
      air = 1.0;
      lit = 0.62 * sfPools();
      dim = 0.5;
    } else if (abs(vCityPosition.y - SF_SHEET_Y * 0.5) < 0.022) {
      diffuseColor.rgb = SF_WATER;
      air = 0.0;
      lit = 0.0;
      dim = 0.0;
    } else if (vSurfaceA.w > 0.05) {
      // A pavement, which has the numbers of its street.
      diffuseColor.rgb = vec3(0.36, 0.315, 0.3) * (0.88 + 0.24 * broad);
      lit = 0.3 * sfPools();
    } else {
      diffuseColor.rgb *= 0.88 + 0.24 * broad;
      vec3 face = normalize(cross(dFdx(vCityPosition), dFdy(vCityPosition)));
      if (abs(face.y) < 0.5) {
        diffuseColor.rgb = vec3(0.32, 0.31, 0.28) * (0.84 + 0.32 * broad);
      } else if (vSurfaceA.y < -2.5) {
        diffuseColor.rgb = mix(vec3(0.235, 0.245, 0.165), vec3(0.33, 0.29, 0.26), 0.4 * cityHash(floor(at / 23.0)));
      } else if (vSurfaceA.y < -0.9 && !sfCampus(at)) {
        diffuseColor.rgb = vec3(0.23, 0.205, 0.21) * (0.9 + 0.2 * cityHash(floor(at / vec2(26.0, 19.0))));
      } else if (sfPavedSquare(at)) {
        diffuseColor.rgb *= 0.96;
      } else if (sfCampus(at)) {
        diffuseColor.rgb = vec3(0.37, 0.355, 0.31) * (0.9 + 0.2 * broad);
      } else if (sfHasYards(at)) {
        float yard = cityNoise(at * vec2(0.038, 0.026) + 7.3);
        vec3 turf = mix(vec3(0.24, 0.27, 0.19), vec3(0.36, 0.33, 0.28), smoothstep(0.42, 0.52, yard));
        diffuseColor.rgb = mix(diffuseColor.rgb, turf, 0.6 * (1.0 - smoothstep(0.52, 0.58, yard)));
      } else {
        diffuseColor.rgb = vec3(0.23, 0.205, 0.21) * (0.9 + 0.2 * cityHash(floor(at / vec2(26.0, 19.0))));
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.31, 0.15), sfMeadow(at));
    }
    cityGlow = diffuseColor.rgb * (lamp * lit + NIGHT_AIR * air * cityNight);
    diffuseColor.rgb *= 1.0 - dim * cityNight;
`;

const SUNK_COLOUR = /* glsl */ `
  if (sfSunk(vCityPosition)) {
    diffuseColor.rgb = SF_WATER;
    cityGlow = vec3(0.0);
  }
`;

/**
 * What the city's faces are drawn as: a program each, not one with a branch for each.
 *
 * It was one, and it took a third of a second a frame downtown on an M2 Pro, where any one of its
 * branches alone took a few milliseconds. A program that long does not fit what the graphics chip
 * keeps to hand, and every pixel pays for that whichever branch it takes. So a square is drawn in
 * as many goes as it has kinds of face, see `world/sf-parts.ts`. Put anything new in the part it
 * belongs to.
 *
 * `distant` is for the squares over a kilometre away, some forty of them in one look: houses and
 * ground in one go, because four goes each is more draw calls than the whole game may have.
 */
/**
 * How far off a copy of a square is meant for. Half a kilometre away the houses still have windows,
 * while a kerb or a lane line is less than a pixel.
 */
export type SfAway = 'close' | 'middle' | 'far';
export type SfPart = 'houses' | 'landmarks' | 'streets' | 'land' | 'places' | 'distant' | 'labs';

/** Those, and what is built over the model in the same light: see `alamo/victorians.ts`. */
type Page = SfPart | 'victorian';

const PARTS: Readonly<
  Record<Page, { readonly page: string; readonly colour: string; readonly vertex?: string }>
> = Object.freeze({
  houses: { page: '', colour: HOUSES_COLOUR },
  landmarks: {
    page: LANDMARK_GLSL,
    // What a gilded roof throws back of the sun. Its lamp is only declared by the time main runs.
    colour: `  float gleam = 0.0;
#if NUM_DIR_LIGHTS > 0
  vec3 between = normalize(directionalLights[0].direction + normalize(vViewPosition));
  gleam = pow(max(dot(normalize(vNormal), between), 0.0), 18.0) * directionalLights[0].color.g * 0.4;
#endif
  sfLandmark(diffuseColor.rgb, cityGlow, gleam);
`,
  },
  labs: { page: LABS_GLSL, colour: LABS_COLOUR },
  streets: { page: wetStreetGlsl('spaced'), colour: STREETS_COLOUR },
  land: { page: SF_GROUND_GLSL, colour: LAND_COLOUR },
  places: { page: SF_GROUND_GLSL, colour: PLACES_COLOUR },
  victorian: {
    page: VICTORIAN_GLSL,
    colour: '  victorian(diffuseColor.rgb, cityGlow, lamp);\n',
    vertex: VICTORIAN_VERTEX,
  },
  distant: {
    page: `${SF_YARDS_GLSL}${LABS_GLSL}`,
    colour: `  if (vSurfaceB.x > 29.5) {\n${LABS_COLOUR}  } else if (vSurfaceB.x > 4.5) {\n${DISTANT_GROUND_COLOUR}  } else {\n${HOUSES_COLOUR}  }\n`,
  },
});

/** Which part a face belongs to, from the first number of its `surface`. */
export function sfPartOf(surface: number, away: SfAway = 'close'): SfPart {
  const landmark = surface >= SF_LANDMARK_SURFACE.plain && surface <= SF_LANDMARK_SURFACE.seats;
  if (!landmark && (away === 'far' || (away === 'middle' && surface >= SF_SURFACE.road))) {
    return 'distant';
  }
  if (isLabSurface(surface)) return 'labs';
  if (surface < SF_SURFACE.road) return 'houses';
  if (surface < SF_SURFACE.ground) return 'streets';
  if (surface < SF_LANDMARK_SURFACE.plain) return 'land';
  return landmark ? 'landmarks' : 'places';
}

/** Adds the surface detail of one part to a Lambert material. Returns the same object. */
export function withSfDetail<T extends Material>(material: T, part: Page): T {
  const { page, colour, vertex = '' } = PARTS[part];
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    shader.uniforms['cityNight'] = CITY_UNIFORMS.night;
    shader.uniforms['cityLamps'] = CITY_UNIFORMS.lamps;
    shader.uniforms['cityWet'] = CITY_UNIFORMS.wet;
    shader.uniforms['cityFollowed'] = CITY_UNIFORMS.followed;
    shader.uniforms['cityDoors'] = KEPT_DOOR_UNIFORM;
    if (part === 'victorian') shader.uniforms['victorianShow'] = VICTORIAN_UNIFORMS.show;
    shader.uniforms['cityHands'] = CITY_UNIFORMS.hands;
    shader.uniforms['bayNow'] = BAY_DRIFT;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX_HEAD}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${VERTEX_BODY}${vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <fog_pars_fragment>',
        `#include <fog_pars_fragment>${BAY_NOW_GLSL}\n#define CITY_FRONTS_ONLY\n${CITY_FRAGMENT_HEAD}${FRAGMENT_HEAD}${page}`,
      )
      .replace(
        '#include <color_fragment>',
        `${COLOUR_HEAD}${colour}${part === 'houses' ? '' : SUNK_COLOUR}}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cityGlow;',
      )
      .replace('#include <fog_fragment>', FRAGMENT_FOG);
  };
  material.customProgramCacheKey = (): string => `sf-${part}`;
  return material;
}
