import { describe, expect, it } from 'vitest';

import { fingersDrawing, palmDrawing } from './phone-drawing.js';

const DRAWINGS = {
  fingers: fingersDrawing(false),
  thumbs: fingersDrawing(true),
  palm: palmDrawing(true, false),
  heels: palmDrawing(false, true),
};

describe('the hand round the phone', () => {
  it('leaves no plain skin or nail for a page darkener to turn black', () => {
    for (const drawing of Object.values(DRAWINGS)) {
      expect(drawing).not.toMatch(/(?:fill|stroke)="var\(--gph-(?:skin|nail)/);
    }
  });

  it('draws every gradient that it paints with', () => {
    for (const drawing of Object.values(DRAWINGS)) {
      for (const [, id = ''] of drawing.matchAll(/url\(#([\w-]+)\)/g)) {
        expect(drawing).toContain(`id="${id}"`);
      }
    }
  });

  it('has a nail on every finger that is seen', () => {
    const nails = (drawing: string): number => drawing.split('fill="url(#gph-nail)"').length - 1;
    expect(nails(DRAWINGS.fingers)).toBe(5);
    expect(nails(DRAWINGS.thumbs)).toBe(2);
  });
});
