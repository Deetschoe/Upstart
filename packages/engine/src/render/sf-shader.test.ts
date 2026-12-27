import { MeshLambertMaterial, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';

import { CORNER_M } from '../world/sf-streets.js';
import { withSfDetail } from './sf-shader.js';
import { STREET_GLSL } from './street-shader.js';
import { WALL_GLSL } from './wall-shader.js';

describe('withSfDetail', () => {
  it('finds every hook it replaces in the installed version of three', () => {
    // A chunk three has renamed is replaced by nothing, silently, and the city goes blank.
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as WebGLProgramParametersWithUniforms;
    withSfDetail(new MeshLambertMaterial()).onBeforeCompile(shader, undefined as never);
    expect(shader.vertexShader).toContain('attribute vec4 facade');
    expect(shader.vertexShader).toContain('vSurfaceB = vec4(surface.x');
    expect(shader.fragmentShader).toContain('void cityWall');
    expect(shader.fragmentShader).toContain('cityWall(diffuseColor.rgb');
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance += cityGlow');
    expect(shader.fragmentShader).toContain('smoothstep(fogNear, fogFar, vFogDepth)');
    expect(shader.fragmentShader).not.toContain('#include <fog_fragment>');
    expect(Object.keys(shader.uniforms)).toEqual(['cityNight', 'cityLamps']);
  });
});

describe('the shared pages of GLSL', () => {
  it('have no loop in them', () => {
    // Two short ones cost every wall in the city 5 ms at 2560x1440: see wall-shader.ts.
    expect(`${STREET_GLSL}${WALL_GLSL}`).not.toMatch(/\b(?:for|while)\s*\(/);
  });

  it('start a kerb where the ribbon says it starts', () => {
    expect(STREET_GLSL).toContain(`CITY_CORNER_M = ${String(CORNER_M)};`);
  });
});
