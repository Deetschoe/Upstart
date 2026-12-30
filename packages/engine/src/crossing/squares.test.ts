import { describe, expect, it } from 'vitest';

import { SF_LANDMARK_SURFACE, SF_SURFACE } from '../render/sf-shader.js';
import { isKeptKind } from './squares.js';

describe('what is taken out of the city for the cutting', () => {
  it('is every kind of ground, and neither a house nor a landmark', () => {
    const ground = ['road', 'ground', 'grass', 'wood', 'paving', 'parking', 'dirt'] as const;
    for (const kind of ground) expect(isKeptKind(SF_SURFACE[kind]), kind).toBe(false);
    for (const kind of ['home', 'shop', 'roof'] as const) {
      expect(isKeptKind(SF_SURFACE[kind]), kind).toBe(true);
    }
    for (const kind of Object.values(SF_LANDMARK_SURFACE)) expect(isKeptKind(kind)).toBe(true);
  });
});
