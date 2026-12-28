/**
 * The bank of fog the Mission ends in.
 *
 * It is part of the fog every material already has, and not a thing in the scene: whatever stands
 * near the edge of the world fades by where it stands and not only by how far away it is. The sky
 * is the colour of the fog, so what has faded is gone, there is no wall to see and nothing to sort,
 * and it fits every hour the sun does.
 *
 * Only the Mission's fog is the exponential one. The whole city has another kind, and with it the
 * bank over its western and southern hills (`bay/fog.ts`): everybody and every car in it is as far
 * gone as the street they are on. Whoever draws that bank moving says what time it is, `BAY_NOW`.
 */

import { ShaderChunk } from 'three';

import { BAY_FOG_GLSL } from '../bay/fog.js';
import { BANK_M, WORLD_PARTS } from '../district/edge.js';

const glsl = (value: number): string => value.toFixed(1);

const DEPTHS = WORLD_PARTS.map(
  ({ minX, maxX, minZ, maxZ }) =>
    `min(min(at.x - ${glsl(minX)}, ${glsl(maxX)} - at.x), min(at.z - ${glsl(minZ)}, ${glsl(maxZ)} - at.z))`,
).join(',\n    ');

const VERTEX_PARS = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vFogAt;
#endif
`;
const VERTEX = /* glsl */ `
#ifdef USE_FOG
  vFogAt = (mvPosition.xyz * mat3(viewMatrix)) + cameraPosition;
#endif
`;
const FRAGMENT_PARS = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vFogAt;
  #ifdef FOG_EXP2
  /** How much of the bank is over a place. Its top is uneven and lower than the roofs behind it. */
  float edgeBank(vec3 at, float away) {
    float inside = max(
    ${DEPTHS});
    if (inside > ${glsl(BANK_M + 26)}) return 0.0;
    float drift = sin(at.x * 0.061 + at.y * 0.09) + sin(at.z * 0.053 - at.y * 0.07) + 0.6 * sin((at.x + at.z) * 0.137);
    float bank = 1.0 - smoothstep(3.0, ${glsl(BANK_M)}, inside + 4.0 * drift);
    // Nobody loses sight of their own feet in it.
    return bank * smoothstep(2.5, 24.0, away);
  }
  #else
  ${BAY_FOG_GLSL}
  #endif
#endif
`;
const FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, edgeBank( vFogAt, vFogDepth ) );
  #else
    gl_FragColor.rgb = mix( gl_FragColor.rgb, overIt.rgb, overIt.a );
  #endif
#endif
`;
/**
 * The bank is worked out before anything else. What is lost in it, most of the picture for whoever
 * stands in it, then has no lamps, no shadow and no windows to work out. What is cut out by its
 * picture, or seen through, is still drawn in full: its outline is not known yet.
 */
const FRAGMENT_FIRST = /* glsl */ `
#if defined( USE_FOG ) && !defined( FOG_EXP2 )
  #ifndef BAY_NOW
    #define BAY_NOW 0.0
  #endif
  vec4 overIt = bayVeil( vFogAt, vFogDepth, BAY_NOW, fogColor );
  #if defined( OPAQUE ) && !defined( USE_ALPHATEST )
    if ( overIt.a > 0.996 ) {
      gl_FragColor = vec4( overIt.rgb, 1.0 );
      return;
    }
  #endif
#endif
`;

let isIn = false;

/** Before the first material is compiled. Once is enough, however many worlds are made. */
export function installEdgeFog(): void {
  if (isIn) return;
  isIn = true;
  ShaderChunk.fog_pars_vertex += VERTEX_PARS;
  ShaderChunk.fog_vertex += VERTEX;
  ShaderChunk.fog_pars_fragment += FRAGMENT_PARS;
  ShaderChunk.fog_fragment += FRAGMENT;
  ShaderChunk.clipping_planes_fragment += FRAGMENT_FIRST;
}
