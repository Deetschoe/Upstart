/**
 * The game's own materials with another light on them, and with some use to show for their years.
 *
 * Nothing here is a new material: the same few Lambert programs are compiled once more with these
 * lines added. That keeps the light where the paint is known. Worked out afterwards from the
 * finished picture, shade can only be a grey veil over whatever was there, which is what a filter
 * looks like.
 *
 * A material that has been taken in keeps both of its programs, and which one it draws with is
 * {@link Surfaces.setReal}'s to say. The original comes out letter for letter as it was.
 */

import {
  MeshLambertMaterial,
  type IUniform,
  type Material,
  type Mesh,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';

import { PRINTED_COAT, PRINTED_GLASS } from '../car-finish.js';
import { PRINTED_LEAVES, PRINTED_STREET_TREES, PRINTED_UNDERFOOT } from '../city-shader.js';
import { SKY_OVER } from '../sky-paint.js';
import { LIGHT_GLSL, SHADE_GLSL, SKY_GLSL } from './glsl.js';

/** What a material is made of, as far as wear and gloss go. */
export type Stuff = 'street' | 'wall' | 'ground' | 'far' | 'leaves' | 'paint' | 'coast' | 'plain';

const STUFF: Readonly<Record<string, Stuff>> = Object.freeze({
  'sf-houses': 'wall',
  'sf-landmarks': 'wall',
  'sf-labs': 'wall',
  'sf-distant': 'far',
  'sf-streets': 'street',
  'sf-land': 'ground',
  'sf-places': 'ground',
  'city-detail': 'wall',
  foliage: 'leaves',
  'car-finish': 'paint',
  'car-glass': 'paint',
  'coast-paint': 'coast',
});

/** By the key its program goes by, which every patched material of the game has. */
export function stuffOf(programKey: string): Stuff {
  return STUFF[programKey] ?? 'plain';
}

const VERTEX_HEAD = '#include <common>\nvarying vec3 vRealRay;';
const VERTEX_BODY = /* glsl */ `#include <project_vertex>
vRealRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;
`;

/** From the middle of the crown outwards: the furniture's trees are all about 7 m high. */
const LEAF_BODY = /* glsl */ `#include <project_vertex>
// What is lower than any crown is a bush, and its middle is on the ground.
vRealLeaf = position - vec3(0.0, position.y > 2.0 ? 4.4 : -0.3, 0.0);
#ifdef USE_INSTANCING
vRealLeaf = mat3(instanceMatrix) * vRealLeaf;
#endif
`;

const HEAD = /* glsl */ `#include <fog_pars_fragment>
varying vec3 vRealRay;
uniform vec3 realGround;
${SKY_GLSL}${SHADE_GLSL}${LIGHT_GLSL}
vec3 realFace = vec3(0.0, 1.0, 0.0);
float realRough = 0.0;

// What a pane or a painted panel gives back: the sky, or the houses across the street, which are
// where the map of heights says that something stands higher than the ray goes.
vec3 realMirror(vec3 to) {
  vec3 from = cameraPosition + vRealRay;
  vec3 air = mix(realHorizon, realZenith, 1.0 - exp(-max(to.y, 0.0) * 3.4));
  float cloud = smoothstep(0.52, 0.8, texture2D(realNoise, to.xz / (max(to.y, 0.0) + 0.3) * 0.09, 1.0).r);
  air = mix(air, realHorizon * 0.7 + realSun * 0.1, 0.7 * cloud * smoothstep(0.02, 0.2, to.y));
  air += realGlare(to);
  float level = max(length(to.xz), 0.05);
  vec2 way = to.xz / level;
  float high = from.y + to.y / level * 24.0;
  vec2 there = from.xz + way * 24.0;
  vec2 cell = texture2D(shadeField, fieldUv(there)).rg;
  float trust = fieldTrust(there);
  float front = max(smoothstep(-2.0, 3.0, cell.g - high) * trust, smoothstep(0.0, -0.1, to.y));
  float lit = 1.0 - smoothstep(-1.0, 4.0, cell.r - high - 3.0);
  vec3 wall = realHorizon * 0.2 + realSun * 0.07 * lit * max(dot(-way, realSunward.xz) + 0.2, 0.0);
  return mix(air, wall, front);
}

float realShare(float pick) {
  return 0.15;
}

vec3 realPane() {
  vec3 ray = normalize(vRealRay);
  float edge = 1.0 - clamp(-dot(ray, realFace), 0.0, 1.0);
  return realMirror(reflect(ray, realFace)) * (0.8 + 3.0 * edge * edge * edge * edge);
}
`;

/** The normal of the flat face, before anything asks what its glass reflects. */
const FACE = /* glsl */ `#include <clipping_planes_fragment>
{
  vec3 across = cross(dFdx(vRealRay), dFdy(vRealRay));
  float size = length(across);
  if (size > 1e-12) realFace = across / size;
  realFace *= dot(realFace, vRealRay) > 0.0 ? -1.0 : 1.0;
}
`;

/** Where on its face this is, in metres: along a wall and up it, or on the plan. */
const PLACE = /* glsl */ `
  vec3 realAt = cameraPosition + vRealRay;
  bool isFloor = abs(realFace.y) > 0.6;
  // Along the nearest of sixteen fixed directions. The face is only known to a ten-thousandth, and two
  // kilometres from the middle of the map that much is a hand's breadth, another for every pixel.
  float turn = floor(atan(realFace.x, -realFace.z) * 2.546479 + 0.5) * 0.392699;
  vec2 on = isFloor ? realAt.xz : vec2(dot(realAt.xz, vec2(cos(turn), sin(turn))), realAt.y);
  vec4 broad = texture2D(realNoise, on * 0.071);
  vec4 fine = texture2D(realNoise, on * vec2(0.73, 0.69) + 0.37);
`;

/** Paint is less loud than a palette, and never one flat colour from end to end. */
const quieter = (saturation: number, tint: string): string => /* glsl */ `
  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), diffuseColor.rgb, ${saturation.toFixed(2)}) * ${tint};
`;

/** Printed lawns are the green of a snooker table. Grown ones are half straw, and dry in patches. */
const LAWN = /* glsl */ `{
    float lawn = smoothstep(1.12, 1.45, diffuseColor.g / max(max(diffuseColor.r, diffuseColor.b), 1e-3));
    float bright = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
    vec3 grown = mix(vec3(0.62, 0.95, 0.27), vec3(1.05, 0.92, 0.42), smoothstep(0.45, 0.8, broad.g)) * bright * 0.8;
    diffuseColor.rgb = mix(diffuseColor.rgb, grown, 0.85 * lawn);
  }`;

const WEAR: Readonly<Record<Stuff, string>> = Object.freeze({
  wall: /* glsl */ `{${PLACE}
  // The land south of the city is drawn with this, and its meadows go on from the city's.
  if (isFloor) ${LAWN}
  ${quieter(0.7, 'vec3(1.03, 1.0, 0.95)')}
  float tone = 1.0 + 0.34 * (broad.r - 0.5) + 0.26 * (fine.g - 0.5);
  if (!isFloor) {
    // Rain has run down from every ledge for years, and the street throws its dirt a metre up.
    float run = texture2D(realNoise, on * vec2(0.23, 0.011)).r;
    float drop = texture2D(realNoise, on * vec2(1.3, 0.05) + 0.5).r;
    tone -= 0.08 * smoothstep(0.35, 1.0, run) * (0.4 + drop) + 0.12 * (1.0 - smoothstep(0.0, 0.5, broad.a));
  }
  diffuseColor.rgb *= tone;
  realRough = 0.0017 * fine.g * (1.0 - smoothstep(3.0, 13.0, length(vRealRay))) + 0.008 * broad.b;
}
`,
  ground: /* glsl */ `{${PLACE}${LAWN}${quieter(0.72, 'vec3(1.04, 1.0, 0.94)')}
  diffuseColor.rgb *= 1.0 + 0.5 * (broad.r - 0.5) + 0.34 * (fine.g - 0.5) + 0.2 * (fine.a - 0.5);
  realRough = 0.006 * fine.g + 0.02 * broad.b;
}
`,
  // As quiet as the near copy of the same block, or one sees where the near ones end.
  far: /* glsl */ `{${PLACE}${LAWN}${quieter(0.72, 'vec3(1.04, 1.0, 0.94)')}}
`,
  street: /* glsl */ `{${PLACE}${LAWN}${quieter(0.7, 'vec3(1.0, 1.0, 0.99)')}
  vec4 grit = texture2D(realNoise, realAt.xz * 2.9);
  float tone = 1.0 + 0.5 * (broad.r - 0.5) + 0.3 * (fine.a - 0.5) + 0.5 * (grit.g - 0.5);
  if (vSurfaceB.x < 6.5 && vSurfaceB.w > 0.5) {
    // Two polished tracks to a lane, and a darker line of drips between them.
    float lane = abs(fract(abs(vSurfaceA.x) / 3.3) - 0.5) * 3.3;
    float track = exp(-pow((lane - 0.78) / 0.26, 2.0));
    float drips = exp(-lane * lane / 0.12);
    float worn = 0.5 + broad.a;
    tone += (0.16 * track - 0.24 * drips) * worn;
  } else if (vSurfaceB.x > 6.5) {
    // Concrete is a middle grey that only looks white, and its joints are full of dirt.
    tone = 0.47 * (1.0 + 0.24 * (broad.r - 0.5) + 0.3 * (grit.g - 0.5));
    tone *= pow(clamp(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)) / 0.5, 0.3, 1.3), 0.9);
  }
  diffuseColor.rgb *= tone;
  realRough = (0.0011 * grit.g + 0.003 * fine.g) * (vSurfaceB.x > 6.5 ? 0.6 : 1.0) + 0.014 * broad.b;
}
`,
  leaves: /* glsl */ `if (diffuseColor.g > max(diffuseColor.r, diffuseColor.b)) {
  // A crown of a few flat faces, broken up into sprays of leaves with gaps between them. Laid on from
  // three sides by where on a round crown this is, so that no spray stops at the edge of a face.
  vec3 realAt = cameraPosition + vRealRay;
  vec3 out_ = normalize(vRealLeaf);
  vec3 side = out_ * out_;
  side *= side;
  side /= side.x + side.y + side.z;
  vec4 spray = texture2D(realNoise, realAt.zy * 0.16) * side.x + texture2D(realNoise, realAt.xz * 0.16) * side.y
    + texture2D(realNoise, realAt.xy * 0.16) * side.z;
  vec4 twig = texture2D(realNoise, realAt.zy * 0.53 + 0.4) * side.x + texture2D(realNoise, realAt.xz * 0.53 + 0.4) * side.y
    + texture2D(realNoise, realAt.xy * 0.53 + 0.4) * side.z;
  float leaf = spray.b * 0.8 + twig.b * 0.4 + spray.r * 0.25;
  // And no outline is a straight line: the further round the edge, the more sky between the leaves.
  float round_ = 1.0 - abs(dot(normalize(vRealRay), out_));
  if (leaf < 0.36 + 0.3 * round_ * round_) discard;
  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), diffuseColor.rgb, 0.7) * vec3(1.08, 1.0, 0.8);
  diffuseColor.rgb *= 0.25 + 1.25 * smoothstep(0.4, 1.0, leaf);
  realRough = 0.09 * spray.b + 0.03 * twig.b;
}
`,
  // Its turf has to meet the lawn of the hill beside it. All the rest of it knows its own wear.
  coast: /* glsl */ `#ifdef USE_COLOR_ALPHA
{${PLACE}
  float turf = smoothstep(1.02, 1.2, diffuseColor.g / max(max(diffuseColor.r, diffuseColor.b), 1e-3));
  ${LAWN}
  vec3 loud = diffuseColor.rgb;
  ${quieter(0.66, 'vec3(1.04, 1.0, 0.94)')}
  diffuseColor.rgb = mix(loud, diffuseColor.rgb, turf);
}
#endif
`,
  paint: '',
  plain: '',
});

/** Leans the normal by how the roughness rises, as three's own bump map does it. */
const BUMP = /* glsl */ `#include <normal_fragment_maps>
{
  vec2 rise = vec2(dFdx(realRough), dFdy(realRough));
  vec3 dx = dFdx(vViewPosition);
  vec3 dy = dFdy(vViewPosition);
  vec3 r1 = cross(dy, normal);
  vec3 r2 = cross(normal, dx);
  float det = dot(dx, r1);
  // Gone before a pixel is as wide as the grain, or it would sparkle.
  float near = 1.0 - smoothstep(8.0, 45.0, length(vRealRay));
  vec3 lean = sign(det) * (rise.x * r1 + rise.y * r2) * near;
  normal = normalize(abs(det) * normal + lean);
}
`;

/** The planes of a crown are the model's, not the tree's: most of its shade is that of a round one. */
const CROWN = /* glsl */ `#include <normal_fragment_maps>
if (vSway > 0.0) normal = normalize(mix(normal, normalize((viewMatrix * vec4(vRealLeaf, 0.0)).xyz), 0.85));
`;

const LIT = /* glsl */ `#include <lights_fragment_end>
{
  vec3 at = cameraPosition + vRealRay;
  vec3 n = inverseTransformDirection(normal, viewMatrix);
  // Off the wall by more than a texel of the map, or a wall would stand in its own shade. By the
  // flat face and not by its grain, which would ask a texel to the left and one to the right by turns.
  vec2 off = at.xz + realFace.xz * 2.0;
  vec2 uv = fieldUv(off);
  float trust = fieldTrust(off);
  vec2 mid = texture2D(shadeField, uv).rg;
  const vec2 E = vec2(0.00115, 0.00045);
  vec4 r1 = vec4(texture2D(shadeField, uv + E).rg, texture2D(shadeField, uv - E).rg);
  vec4 r2 = vec4(texture2D(shadeField, uv + vec2(-E.y, E.x)).rg, texture2D(shadeField, uv + vec2(E.y, -E.x)).rg);
  vec4 tops = vec4(r1.xz, r2.xz);
  // Between a roof and the street the map climbs a whole house in one texel. Read as steeply as
  // that, the edge of a shade shows every step of the grid.
  vec2 most = max(tops.xy, tops.zw);
  vec2 least = min(tops.xy, tops.zw);
  float climb = max(1.4, 0.9 * (max(most.x, most.y) - min(least.x, least.y)));
  float shaded = trust * dot(smoothstep(0.0, climb, tops - at.y - 0.15), vec4(0.25));
  float above = texture2D(openField, uv).r - at.y;
  float open = mix(1.0, 1.0 / (1.0 + max(above, 0.0) * 0.03), trust);
  // Under a roof there is neither sun nor sky, and somebody has put the light on. All round, or the
  // pavement along a wall would count as indoors.
  float over = min(mid.g, min(min(r1.y, r1.w), min(r2.y, r2.w)));
  float roof = trust * smoothstep(2.2, 3.6, over - at.y);
  reflectedLight.directDiffuse *= 1.0 - max(shaded, roof);
  reflectedLight.indirectDiffuse *= mix(mix(open, 1.0, 0.55 * realNight), 1.1, roof) * REAL_ALIVE;
  if (realNight > 0.01) {
    vec4 light = streetLight(at.xz);
    float h = at.y - light.b;
    float lamp = light.r * (1.0 - smoothstep(4.6, 8.0, h)) * (0.5 + 0.5 * n.y) * REAL_LEAVES;
    float head = light.g * (1.0 - smoothstep(0.5, 2.4, h)) * (1.0 - 0.6 * max(n.y, 0.0)) * REAL_LEAVES;
    float tail = light.a * (1.0 - smoothstep(0.5, 1.6, h));
    reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * realNight * (1.0 - roof)
      * (REAL_LAMP * lamp * 7.0 + REAL_HEAD * head * 6.0 + vec3(1.0, 0.04, 0.02) * tail * 3.0);
  }
}
`;

/** Clear lacquer over paint, and glass: next to nothing seen straight on, a mirror at an edge. */
const gloss = (shine: string, normal: string): string => /* glsl */ `{
  vec3 n = ${normal};
  vec3 ray = normalize(vRealRay);
  float edge = 1.0 - clamp(-dot(ray, n), 0.0, 1.0);
  float edge2 = edge * edge;
  float gloss = min(${shine} * (0.05 + 0.6 * edge2 * edge2 * edge), 0.85);
  // The shade under a car is a pane of black glass lying on the road, and has nothing to shine with.
  if (diffuseColor.a < 1.0 && max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) < 0.002) gloss = 0.0;
  outgoingLight = mix(outgoingLight, realMirror(reflect(ray, n)), gloss);
  // What a window shows of the sky is there however clear the glass is.
  diffuseColor.a = mix(diffuseColor.a, 1.0, gloss);
}
#include <opaque_fragment>`;

function replaced(text: string, from: string, to: string): string {
  return text.split(from).join(to);
}

/** The lines of the look in a fragment shader the game has already patched. */
export function realFragment(original: string, stuff: Stuff): string {
  let text = original.replace('#include <fog_pars_fragment>', HEAD);
  text = text.replace('#include <clipping_planes_fragment>', FACE);
  // His pane knows the angle and the houses across the street without being told.
  text = replaced(text, `1.25 * ${SKY_OVER} * cityPane(`, 'realPane() * realShare(');
  text = replaced(text, ' * cityPaneTall()', '');
  // Together a millisecond here at night, and the first is what the corners pass is for.
  text = replaced(text, PRINTED_UNDERFOOT, '');
  text = replaced(text, PRINTED_STREET_TREES, '');
  text = replaced(text, `1.25 * ${SKY_OVER}`, 'realPane()');
  // What the air does to the distance is worked out by the pass that knows of the mist.
  text = replaced(text, `gl_FragColor.rgb = mix(gl_FragColor.rgb, ${SKY_OVER}, airWash);`, '');
  // The Bay by the piers and the Bay out there are two things to the game and one to him.
  text = replaced(text, 'bayWater(bare,', 'bayWater(vec3(0.0497, 0.2423, 0.2961) * realGround,');
  text = replaced(
    text,
    'const vec3 CITY_TAR = vec3(0.12, 0.118, 0.13);',
    'const vec3 CITY_TAR = vec3(0.098, 0.095, 0.093);',
  );
  text = text.replace(
    '#include <alphamap_fragment>',
    `#include <alphamap_fragment>\n${WEAR[stuff]}`,
  );
  // People have to be found at night, and what they walk past is mostly lit windows.
  const alive =
    stuff === 'plain' || stuff === 'far' || stuff === 'coast' || stuff === 'paint'
      ? '(1.0 + 1.6 * realNight)'
      : '1.0';
  // The lantern hangs under or beside a crown, and most of its leaves are in the shade of others.
  const leaves = stuff === 'leaves' ? '0.4' : '1.0';
  const lit = LIT.replace('REAL_ALIVE', alive).replaceAll('REAL_LEAVES', leaves);
  text = text.replace('#include <lights_fragment_end>', lit);
  if (WEAR[stuff].includes('realRough'))
    text = text.replace('#include <normal_fragment_maps>', BUMP);
  if (stuff === 'leaves') {
    text = replaced(text, PRINTED_LEAVES, '');
    text = text.replace('#include <normal_fragment_maps>', CROWN);
    text = text.replace(
      'varying vec3 vRealRay;',
      'varying vec3 vRealRay;\nvarying vec3 vRealLeaf;',
    );
  }
  if (stuff === 'paint') {
    // One mirror is enough, and this one knows which houses stand there.
    text = replaced(replaced(text, PRINTED_COAT, ''), PRINTED_GLASS, '');
    const flat = 'inverseTransformDirection(normal, viewMatrix)';
    const isBody = text.includes('float carShine');
    const coat = isBody ? gloss('1.6 * carShine', `carCrown(${flat})`) : gloss('2.4', flat);
    text = text.replace('#include <opaque_fragment>', coat);
  }
  if (stuff === 'street') {
    // Lanterns stand where the map of light has them. Further off it is the pattern again.
    text = text.replace(
      'return 0.16 + 0.7 * exp(-d / 26.0) + 0.3 * exp(-d / 150.0);',
      `float far = smoothstep(90.0, 124.0, length(vRealRay));
  return 0.05 + 0.11 * far + far * (0.7 * exp(-d / 26.0) + 0.3 * exp(-d / 150.0));`,
    );
    // Less of the reflection that is worked out: the picture itself gives the rest.
    // Hairlines, not the outlines of a map.
    text = text.replace('0.5 * crack + 0.55 * bead', '0.2 * crack + 0.3 * bead');
    text = text.replace('1.0 - 0.45 * near * crack', '1.0 - 0.05 * near * crack');
    text = text.replace('glow += seen * mirror * wet;', 'glow += seen * mirror * wet * 0.35;');
  }
  return text;
}

export function realVertex(original: string, stuff: Stuff): string {
  const text = original
    .replace('#include <common>', VERTEX_HEAD)
    .replace('#include <project_vertex>', VERTEX_BODY);
  if (stuff !== 'leaves') return text;
  return text
    .replace('varying vec3 vRealRay;', 'varying vec3 vRealRay;\nvarying vec3 vRealLeaf;')
    .replace('#include <project_vertex>', LEAF_BODY);
}

export interface Surfaces {
  /** Takes in every material under `root` that is lit and not known yet. @returns How many. */
  adopt(root: Object3D): number;
  /** Whether anything `object` is drawn with has been taken in. */
  has(object: Mesh): boolean;
  /** Which of their two programs the materials draw with. */
  setReal(on: boolean): void;
  /** Draws `object` alone with its other program for as long as `into` takes. */
  withOther(object: Object3D, into: () => void): void;
  /** Leaves the materials as they were found. */
  dispose(): void;
}

export function createSurfaces(uniforms: Readonly<Record<string, IUniform>>): Surfaces {
  const undo = new Map<Material, () => void>();
  let isReal = false;
  /** Those that are to be the other way round for a moment, see `withOther`. */
  const turned = new Set<Material>();

  function take(material: MeshLambertMaterial): void {
    const { onBeforeCompile } = material;
    // Without a key of its own it goes by the text of `onBeforeCompile`, which is about to change.
    const key = material.customProgramCacheKey();
    const hadKey = Object.hasOwn(material, 'customProgramCacheKey');
    const { customProgramCacheKey } = material;
    const stuff = stuffOf(key);
    material.onBeforeCompile = (
      shader: WebGLProgramParametersWithUniforms,
      renderer: WebGLRenderer,
    ): void => {
      onBeforeCompile.call(material, shader, renderer);
      // For either program: three keeps one list of values for a material, whichever it draws with.
      Object.assign(shader.uniforms, uniforms);
      if (isReal === turned.has(material)) return;
      shader.vertexShader = realVertex(shader.vertexShader, stuff);
      shader.fragmentShader = realFragment(shader.fragmentShader, stuff);
    };
    material.customProgramCacheKey = (): string =>
      isReal === turned.has(material) ? key : `real ${key}`;
    if (isReal) material.needsUpdate = true;
    // Rooms and clothes come and go. What the game has thrown away is not kept for its sake.
    const gone = (): void => {
      undo.get(material)?.();
      undo.delete(material);
    };
    material.addEventListener('dispose', gone);
    undo.set(material, () => {
      material.removeEventListener('dispose', gone);
      material.onBeforeCompile = onBeforeCompile;
      if (hadKey) material.customProgramCacheKey = customProgramCacheKey;
      else Reflect.deleteProperty(material, 'customProgramCacheKey');
      material.needsUpdate = true;
    });
  }

  function setReal(on: boolean): void {
    if (on === isReal) return;
    isReal = on;
    for (const material of undo.keys()) material.needsUpdate = true;
  }

  return {
    adopt(root): number {
      let taken = 0;
      root.traverse((object) => {
        const { material } = object as Partial<Mesh>;
        if (material === undefined) return;
        for (const one of Array.isArray(material) ? material : [material]) {
          if (!(one instanceof MeshLambertMaterial) || undo.has(one)) continue;
          take(one);
          taken += 1;
        }
      });
      return taken;
    },
    has: ({ material }) =>
      Array.isArray(material) ? material.some((one) => undo.has(one)) : undo.has(material),
    setReal,
    withOther(object, into): void {
      const { material } = object as Partial<Mesh>;
      const own = material === undefined ? [] : Array.isArray(material) ? material : [material];
      for (const one of own) {
        turned.add(one);
        one.needsUpdate = true;
      }
      into();
      for (const one of own) {
        turned.delete(one);
        one.needsUpdate = true;
      }
    },
    dispose(): void {
      for (const step of undo.values()) step();
      undo.clear();
    },
  };
}
