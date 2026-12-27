import { describe, expect, it } from 'vitest';

import {
  CLOTHES_TEXTURE_SIZE,
  PRINT_ASPECT,
  PRINT_RECTS,
  printAreaAt,
  SWATCH_PANEL,
} from './clothes-layout.js';
import { PRINT_AREAS } from './look.js';

/** Texture coordinates run upwards and canvas pixels down. */
function uvOf(px: number, py: number): { x: number; y: number } {
  return { x: px / CLOTHES_TEXTURE_SIZE, y: 1 - py / CLOTHES_TEXTURE_SIZE };
}

describe('printAreaAt', () => {
  it('finds the place inside every area that a layer stored there is drawn at', () => {
    for (const area of PRINT_AREAS) {
      const rect = PRINT_RECTS[area];
      const spot = printAreaAt(uvOf(rect.x + rect.width * 0.25, rect.y + rect.height * 0.75));
      expect(spot?.area).toBe(area);
      expect(spot?.x).toBeCloseTo(0.25);
      expect(spot?.y).toBeCloseTo(0.75);
    }
  });

  it('clamps a click beside the area to its edge', () => {
    const rect = PRINT_RECTS.front;
    expect(printAreaAt(uvOf(rect.x - 2, rect.y - 20))).toEqual({ area: 'front', x: 0, y: 0 });
  });

  it('has no answer for trims, which share one swatch', () => {
    expect(printAreaAt(uvOf(SWATCH_PANEL.x + 4, SWATCH_PANEL.y + 4))).toBeNull();
  });

  it('states the shape of every area, for the editor to draw it in', () => {
    for (const area of PRINT_AREAS) {
      const { width, height } = PRINT_RECTS[area];
      expect(PRINT_ASPECT[area]).toBeCloseTo(width / height);
    }
  });

  it('keeps every area on the texture', () => {
    for (const { x, y, width, height } of Object.values(PRINT_RECTS)) {
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(x + width, y + height)).toBeLessThanOrEqual(CLOTHES_TEXTURE_SIZE);
    }
  });
});
