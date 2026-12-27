import { describe, expect, it } from 'vitest';

import { SF_GROUND_GLSL, SF_GROUND_SURFACE } from './sf-ground-shader.js';
import { SF_SURFACE } from './sf-shader.js';

describe('the ground shader', () => {
  it('has a number of its own for each kind of ground, that fits in a byte', () => {
    const codes = Object.values(SF_SURFACE);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of Object.values(SF_GROUND_SURFACE)) {
      expect(code).toBeGreaterThanOrEqual(20);
      expect(code).toBeLessThan(256);
    }
  });

  it('has no loops and takes no derivatives, since it is run inside a branch', () => {
    expect(SF_GROUND_GLSL).not.toMatch(/\b(for|while)\s*\(/);
    expect(SF_GROUND_GLSL).not.toMatch(/\b(fwidth|dFdx|dFdy|texture2D|texture)\s*\(/);
  });

  it('opens as many brackets as it closes', () => {
    const count = (mark: string): number => SF_GROUND_GLSL.split(mark).length;
    expect(count('{')).toBe(count('}'));
    expect(count('(')).toBe(count(')'));
  });
});
