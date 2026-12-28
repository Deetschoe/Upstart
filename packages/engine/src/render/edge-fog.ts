/**
 * The bank of fog the Mission ends in.
 *
 * It is part of the fog every material already has, and not a thing in the scene: whatever stands
 * near the edge of the world fades by where it stands and not only by how far away it is. The sky
 * is the colour of the fog, so what has faded is gone, there is no wall to see and nothing to sort,
 * and it fits every hour the sun does.
 *
 * Only the Mission's fog is the exponential one. The whole city has another kind and is left alone.
 */

import { ShaderChunk } from 'three';

import { BANK_M, WORLD_PARTS } from '../district/edge.js';

const glsl = (value: number): string => value.toFixed(1);

const DEPTHS = WORLD_PARTS.map(
  ({ minX, maxX, minZ, maxZ }) =>
    `min(min(at.x - ${glsl(minX)}, ${glsl(maxX)} - at.x), min(at.z - ${glsl(minZ)}, ${glsl(maxZ)} - at.z))`,
).join(',\n    ');

const VERTEX_PARS = /* glsl */ `
#if defined( USE_FOG ) && defined( FOG_EXP2 )
  varying vec3 vFogAt;
#endif
`;
const VERTEX = /* glsl */ `
#if defined( USE_FOG ) && defined( FOG_EXP2 )
  vFogAt = (mvPosition.xyz * mat3(viewMatrix)) + cameraPosition;
#endif
`;
const FRAGMENT_PARS = /* glsl */ `
#if defined( USE_FOG ) && defined( FOG_EXP2 )
  varying vec3 vFogAt;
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
#endif
`;
const FRAGMENT = /* glsl */ `
#if defined( USE_FOG ) && defined( FOG_EXP2 )
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, edgeBank( vFogAt, vFogDepth ) );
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
}
