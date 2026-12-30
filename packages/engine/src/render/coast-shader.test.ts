import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { Steel } from '../bridge/steel.js';
import { COAST_GLSL, COAST_SURFACE, coastCode, withCoast } from './coast-shader.js';

describe('the surfaces of the coast', () => {
  it('have a number each, and what they are and how much of it come out of one', () => {
    const kinds = Object.values(COAST_SURFACE);
    expect(new Set(kinds).size).toBe(kinds.length);
    for (const kind of kinds.filter((one) => one > 0)) {
      for (const much of [0, 0.3, 1]) {
        const code = coastCode(kind, much);
        expect(Math.floor(code + 0.001)).toBe(kind);
        expect((code - kind - 0.02) / 0.96).toBeCloseTo(much);
      }
    }
  });

  it('have no loop in them, and close every bracket they open', () => {
    expect(COAST_GLSL).not.toMatch(/\b(?:for|while)\s*\(/);
    for (const [open, close] of ['()', '{}', '[]'].map((pair) => [...pair] as [string, string])) {
      expect(COAST_GLSL.split(open).length).toBe(COAST_GLSL.split(close).length);
    }
  });

  it('are found where three still has the lines they go into', () => {
    const material = withCoast(new MeshStandardMaterial());
    const chunks = ['common', 'color_fragment', 'normal_fragment_begin', 'emissivemap_fragment'];
    const fragmentShader = chunks.map((name) => `#include <${name}>`).join('\n');
    const shader = { vertexAlphas: true, uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader }; // prettier-ignore
    material.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain('vCoastAt =');
    expect(shader.fragmentShader.match(/USE_COLOR_ALPHA/g)!.length).toBeGreaterThanOrEqual(4);
  });

  it('stay out of a batch of parts with a colour each, which has no fourth number', () => {
    const material = withCoast(new MeshStandardMaterial());
    const plain = { vertexShader: '#include <common>', fragmentShader: '#include <common>' };
    const shader = { ...plain, vertexAlphas: false, batchingColor: true, uniforms: {} };
    material.onBeforeCompile(shader as never, null as never);
    expect(shader).toMatchObject(plain);
  });

  it('cost nothing where nobody asks for them', () => {
    const box = (steel: Steel): void => {
      steel.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], 0x808080);
    };
    const [plain, coast] = [new Steel([0, 0, 0]), new Steel([0, 0, 0])];
    box(plain);
    coast.of(COAST_SURFACE.concrete, () => {
      box(coast);
    });
    expect(plain.build().geometry.getAttribute('color').itemSize).toBe(3);
    expect(coast.build().geometry.getAttribute('color').itemSize).toBe(4);
  });
});
