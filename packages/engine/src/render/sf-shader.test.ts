import { MeshLambertMaterial, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';

import { farMaterial } from '../bay/far-shader.js';
import { CORNER_M } from '../world/sf-streets.js';
import { SF_LAB_SURFACE } from './sf-lab-shader.js';
import { SF_PARTS } from '../world/sf-parts.js';
import { SF_GROUND_SURFACE } from './sf-ground-shader.js';
import { AIR_MOST } from './sky-paint.js';
import {
  SF_LANDMARK_SURFACE,
  SF_SURFACE,
  sfPartOf,
  withSfDetail,
  type SfPart,
} from './sf-shader.js';
import { STREET_GLSL } from './street-shader.js';
import { WALL_GLSL } from './wall-shader.js';

function patched(part: SfPart): WebGLProgramParametersWithUniforms {
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  withSfDetail(new MeshLambertMaterial(), part).onBeforeCompile(shader, undefined as never);
  return shader;
}

describe('withSfDetail', () => {
  it.each(SF_PARTS)(
    'finds every hook it replaces in the installed version of three: %s',
    (part) => {
      // A chunk three has renamed is replaced by nothing, silently, and the city goes blank.
      const shader = patched(part);
      expect(shader.vertexShader).toContain('attribute vec4 facade');
      expect(shader.vertexShader).toContain('vSurfaceB = vec4(surface.x');
      expect(shader.fragmentShader).toContain('void cityWall');
      expect(shader.fragmentShader).toContain('totalEmissiveRadiance += cityGlow');
      expect(shader.fragmentShader).toContain('smoothstep(fogNear, seenM, vFogDepth)');
      expect(shader.fragmentShader).not.toContain('#include <fog_fragment>');
      expect(Object.keys(shader.uniforms)).toEqual([
        'cityNight',
        'cityLamps',
        'cityWet',
        'cityFollowed',
        'cityDoors',
        'cityHands',
        // The fog over the hills moves: bay/fog.ts.
        'bayNow',
      ]);
    },
  );

  it('leaves the same share of a far street and of the towers painted behind it', () => {
    // One that kept more than the other was a row of boxes in the sky, or a white edge to the city.
    const most = `${AIR_MOST.toFixed(2)}`;
    expect(patched('landmarks').fragmentShader).toContain(`float fogFactor = ${most} * smoothstep`);
    expect(farMaterial().fragmentShader).toContain(`mix(colour, air, mix(${most}, `);
  });

  it('gives each part its own program with nothing of the others in it', () => {
    // All of them in one took a third of a second a frame downtown: see SfPart.
    const draws: Partial<Record<SfPart, string>> = {
      houses: 'cityWall(diffuseColor.rgb',
      landmarks: 'sfLandmark(diffuseColor.rgb',
      streets: 'sfStreet(diffuseColor.rgb',
      land: 'sfLots(diffuseColor.rgb',
      places: 'sfGround(diffuseColor.rgb',
      labs: 'sfLabs(diffuseColor.rgb',
    };
    const near = SF_PARTS.filter((part) => part !== 'distant');
    for (const part of near) {
      const { fragmentShader } = patched(part);
      for (const other of near) {
        expect(fragmentShader.includes(draws[other] ?? '')).toBe(other === part);
      }
    }
    const keys = SF_PARTS.map((part) =>
      withSfDetail(new MeshLambertMaterial(), part).customProgramCacheKey(),
    );
    expect(new Set(keys).size).toBe(SF_PARTS.length);
  });

  it.each(SF_PARTS)('calls nothing it does not bring along: %s', (part) => {
    // A shader that does not compile says so only on the screen, as squares that are not there.
    const { fragmentShader } = patched(part);
    const named = (pattern: RegExp): Set<string> =>
      new Set([...fragmentShader.matchAll(pattern)].map(([, name]) => name!));
    const defined = named(/\b(?:void|float|vec[234]|bool|int|mat3)\s+((?:sf|city)[A-Z]\w*)\s*\(/g);
    const called = named(/\b((?:sf|city)[A-Z]\w*)\s*\(/g);
    expect([...called].filter((name) => !defined.has(name))).toEqual([]);
    expect(called.size).toBeGreaterThan(3);
  });

  it('knows the part of every kind of face there is', () => {
    expect(sfPartOf(0)).toBe('houses');
    expect([SF_SURFACE.home, SF_SURFACE.shop].map((kind) => sfPartOf(kind))).toEqual([
      'houses',
      'houses',
    ]);
    for (const kind of Object.values(SF_LANDMARK_SURFACE)) expect(sfPartOf(kind)).toBe('landmarks');
    expect(sfPartOf(SF_SURFACE.roof)).toBe('houses');
    expect(sfPartOf(SF_SURFACE.road)).toBe('streets');
    expect(sfPartOf(SF_SURFACE.ground)).toBe('land');
    for (const kind of Object.values(SF_GROUND_SURFACE)) expect(sfPartOf(kind)).toBe('places');
    for (const kind of Object.values(SF_LAB_SURFACE)) {
      expect([sfPartOf(kind), sfPartOf(kind, 'far')]).toEqual(['labs', 'distant']);
    }
  });

  it('draws all of a distant square in one go, but for the landmarks', () => {
    const kinds = [...Object.values(SF_SURFACE), ...Object.values(SF_GROUND_SURFACE)];
    for (const kind of kinds) expect(sfPartOf(kind, 'far')).toBe('distant');
    expect(sfPartOf(SF_LANDMARK_SURFACE.lobby, 'far')).toBe('landmarks');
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
