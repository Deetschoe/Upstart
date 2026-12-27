import { describe, expect, it } from 'vitest';

import {
  MAX_PRINT_TEXT,
  TEXT_STYLES,
  asPicture,
  printTextOf,
  textPictureId,
  tidyPrintText,
} from './text-print.js';

describe('words as pictures', () => {
  it('reads back what it wrote, colons and all', () => {
    for (const style of TEXT_STYLES) {
      const text = { words: 'TODO: sleep :)', style, colour: '#ff00aa' };
      expect(printTextOf(textPictureId(text))).toEqual(text);
    }
  });

  it('leaves other pictures alone', () => {
    expect(printTextOf('pic-0123456789abcdef')).toBeNull();
    expect(printTextOf(undefined)).toBeNull();
    expect(printTextOf('text:mono:nothex:hi')).toBeNull();
  });

  it('keeps to one line of a printable length', () => {
    expect(tidyPrintText('ship\n\tit\u202e')).toBe('ship it ');
    expect([...tidyPrintText('é'.repeat(200))]).toHaveLength(MAX_PRINT_TEXT);
  });

  it('turns a slogan from a preset into a picture that can be edited', () => {
    const layer = asPicture({
      id: 'a',
      area: 'back',
      kind: 'text',
      text: 'on call',
      colour: '#ffffff',
      x: 0.5,
      y: 0.5,
      scale: 0.5,
      rotationRad: 0,
    });
    expect(layer.kind).toBe('image');
    expect(printTextOf(layer.imageId)?.words).toBe('on call');
  });
});
