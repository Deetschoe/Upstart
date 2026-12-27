/**
 * The Mission's walls, drawn on the full-size San Francisco model.
 *
 * The model is boxes: no windows, no floors, nothing to say how big anything is. Every wall in it
 * is an upright face with a level top, though, and that is all `cityWall` needs to know, so the
 * city in free roam gets the same storeys, windows, doors and shopfronts as the streamed one.
 * `world/sf-surface.ts` writes where each fragment is on its wall; this reads it.
 *
 * It costs what the Mission's does: no draw call, no triangle, no texture, and the one material
 * the model already had. The distance fade is `cityWall`'s own.
 */

import type { Material, WebGLProgramParametersWithUniforms } from 'three';

import { SF_SHEET_Y } from '../world/sf-sea.js';
import { CITY_FRAGMENT_HEAD, CITY_UNIFORMS } from './city-shader.js';

/** What a face of the model is. The first three are `cityWall`'s own numbers. */
export const SF_SURFACE = Object.freeze({ home: 2, shop: 3, roof: 4, road: 5, ground: 9 });

const VERTEX_HEAD = /* glsl */ `
attribute vec4 facade;
attribute vec4 surface;
varying vec3 vCityWorld;
varying vec3 vCityRay;
varying vec4 vSurfaceA;
varying vec4 vSurfaceB;
varying vec3 vCityPosition;
`;

const VERTEX_BODY = /* glsl */ `
// Centimetres: along the wall, its length, down from its top, and its height off the pavement.
vSurfaceA = vec4(facade.x, facade.w - facade.z, facade.y, facade.w) * 0.01;
vSurfaceB = vec4(surface.x, surface.y / 255.0, 0.0, 0.0);
if (surface.x > 4.5 && facade.w > 5.0) {
  // A street or a pavement, as world/sf-roads.ts lays them: across from the middle, the distance to
  // the junction at either end, and the kerb, with what the kerb does at those ends above it.
  float flags = floor(facade.w / 1024.0);
  vSurfaceA = vec4(facade.x * 0.01 - 100.0, facade.y * 0.01 - 60.0, facade.z * 0.01 - 60.0, (facade.w - flags * 1024.0) * 0.01);
  vSurfaceB = vec4(surface.x < 5.5 ? 5.0 : mod(floor(flags / 2.0), 2.0) > 0.5 ? 7.0 : 8.0, 0.0, flags, 1.0);
  // A hand above the land is too little a few streets away, for the depth buffer and for a hill the
  // ribbon only follows roughly. So it is drawn where it is and tested as if it were a little
  // nearer: moved along the line of sight, which is the one way that does not show.
  float away = length(mvPosition.xyz);
  float nearer = surface.x < 5.5 ? min(0.012 * away, 0.9) : min(0.005 * away, 0.4);
  gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - nearer / max(away, 1.0)), 1.0);
}
vCityPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
vCityWorld = vCityPosition;
vCityRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;
`;

const FRAGMENT_HEAD = /* glsl */ `
// The water round the model, airport/peninsula.ts's own colour, in the light's terms.
const vec3 SF_WATER = vec3(0.0782, 0.1589, 0.2159);
const float SF_SHEET_Y = ${SF_SHEET_Y.toFixed(3)};
float sfFlag(float flags, float bit) {
  return step(0.5, mod(floor(flags / bit), 2.0));
}

// Downtown is a place and a height, the sheds south of Market a place and a shape. Everything else
// is houses. In the metres of the engine's world, which are the same for every player.
float sfDistrict(float run, float top, float seed) {
  vec2 at = vCityPosition.xz;
  if (top > 26.0 && (distance(at, vec2(1650.0, -1200.0)) < 1100.0 || top > 60.0)) return 1.0;
  return top < 22.0 && fract(seed * 61.0) < 0.62 && distance(at, vec2(1150.0, 200.0)) < 950.0 ? 2.0 : 0.0;
}

// Streets and pavements. A mesh without the ribbon's numbers reads as open road, and is only tar.
void sfStreet(inout vec3 colour, vec2 at, float px) {
  float across = vSurfaceA.x;
  float behind = vSurfaceA.y;
  float ahead = vSurfaceA.z;
  float half_ = vSurfaceA.w;
  float flags = floor(vSurfaceB.z + 0.5);
  vec2 w = max(vec2(fwidth(across), fwidth(behind)), vec2(1e-4));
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
    sfFlag(flags, 1.0), w, at, px);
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

const FRAGMENT_COLOUR = /* glsl */ `
#include <color_fragment>
vec3 cityGlow = vec3(0.0);
{
  // This city has no lamp posts to measure from, so its streets are lit evenly: brightest on the
  // ground and gone by the third floor, which leaves the windows to light whatever is above.
  vec3 lamp = LAMP_COLOUR * cityNight;
  vec2 at = vCityPosition.xz;
  float px = max(length(fwidth(at)) * 0.7, 1e-4);
  float near = 1.0 - smoothstep(0.1, 0.5, px);
  if (vSurfaceB.x < 3.5) {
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
  } else if (vSurfaceB.x < 4.5) {
    cityRoof(diffuseColor.rgb, cityGlow);
    cityGlow += diffuseColor.rgb * NIGHT_AIR * 0.7 * cityNight;
    diffuseColor.rgb *= 1.0 - 0.8 * cityNight;
  } else if (vSurfaceB.x < 8.5) {
    sfStreet(diffuseColor.rgb, at, px);
    cityGlow = diffuseColor.rgb * (lamp * 0.62 * sfPools() + NIGHT_AIR * cityNight);
    diffuseColor.rgb *= 1.0 - 0.5 * cityNight;
  } else if (abs(vCityPosition.y - SF_SHEET_Y * 0.5) < 0.022) {
    // The dead flat sheet the export has where the Bay is, see world/sf-sea.ts. The near copy of
    // a square stores it at -0.031 and the far one at 0.
    diffuseColor.rgb = SF_WATER;
    cityGlow = SF_WATER * NIGHT_AIR * 0.6 * cityNight;
    diffuseColor.rgb *= 1.0 - 0.6 * cityNight;
  } else {
    // Concrete in slabs, squared to the blocks, with a broad mottle that lasts into the distance.
    vec2 slab = mat2(0.997, -0.078, 0.078, 0.997) * at;
    vec2 w = max(fwidth(slab), vec2(1e-4));
    vec3 face = normalize(cross(dFdx(vCityPosition), dFdy(vCityPosition)));
    diffuseColor.rgb *= 0.88 + 0.24 * cityNoise(at * 0.07);
    if (abs(face.y) < 0.5) {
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
      if (distance(at, vec2(1650.0, -1200.0)) > 1100.0 && distance(at, vec2(1150.0, 200.0)) > 950.0) {
        vec2 lot = (slab + 0.5 * (cityNoise(at * 0.45) - 0.5)) / vec2(7.6, 11.0);
        vec2 cell = floor(lot);
        float yard = cityNoise(cell * 0.29 + 7.3) + 0.16 * (cityHash(cell + 0.5) - 0.5);
        vec2 edge = max(w / vec2(7.6, 11.0), vec2(0.004));
        // The paths between them end where the lawns do: across a park they would be graph paper.
        float open = step(yard, 0.47) * step(cityNoise((cell + 0.5) * 0.29 + 7.3), 0.43);
        float on = step(yard, 0.55) * max(open, box(fract(lot), vec2(0.03), vec2(0.97), edge));
        on = mix(on, 0.45, smoothstep(0.25, 0.7, max(edge.x, edge.y)));
        if (on > 0.0) {
          vec3 turf = yard < 0.47 ? vec3(0.19, 0.225, 0.095) : yard < 0.51 ? vec3(0.245, 0.225, 0.125) : vec3(0.36, 0.34, 0.29);
          if (yard < 0.47) {
            cityTurf(turf, at, px);
          } else {
            turf *= 0.72 + 0.5 * cityNoise(at * 0.8) + 0.3 * near * (cityNoise(at * 9.0) - 0.5);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, turf, on);
        }
        near *= 1.0 - on;
      }
      diffuseColor.rgb *= 1.0 + (cityNoise(at * 1.9) - 0.5) * 0.12 * near;
      diffuseColor.rgb *= 1.0 - 0.12 * near * max(stripes(slab.x, 3.0, 0.04, w.x), stripes(slab.y, 3.0, 0.04, w.y));
    }
    cityGlow = diffuseColor.rgb * (lamp * 0.04 + NIGHT_AIR * 0.6 * cityNight);
    diffuseColor.rgb *= 1.0 - 0.6 * cityNight;
  }
}
`;

/** Adds the surface detail to the model's one Lambert material. Returns the same object. */
export function withSfDetail<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    shader.uniforms['cityNight'] = CITY_UNIFORMS.night;
    shader.uniforms['cityLamps'] = CITY_UNIFORMS.lamps;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX_HEAD}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${VERTEX_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <fog_pars_fragment>',
        `#include <fog_pars_fragment>${CITY_FRAGMENT_HEAD}${FRAGMENT_HEAD}`,
      )
      .replace('#include <color_fragment>', FRAGMENT_COLOUR)
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cityGlow;',
      );
  };
  material.customProgramCacheKey = (): string => 'sf-detail';
  return material;
}
