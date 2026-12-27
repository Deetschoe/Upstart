import { describe, expect, it } from 'vitest';

import { colourName, readHex } from './creator-controls.js';

describe('readHex', () => {
  it('takes a colour the ways people write one', () => {
    expect(readHex('#3C5FA8')).toBe('#3c5fa8');
    expect(readHex(' f0a ')).toBe('#ff00aa');
    expect(readHex('#12345')).toBeNull();
    expect(readHex('red')).toBeNull();
  });
});

describe('colourName', () => {
  it('says roughly what a person would', () => {
    expect(colourName('#ffffff')).toBe('white');
    expect(colourName('#15181f')).toBe('black');
    expect(colourName('#3c5fa8')).toBe('blue');
    expect(colourName('#5b3a1e')).toBe('dark brown');
    expect(colourName('#808080')).toBe('grey');
    expect(colourName('#5ec27a')).toBe('green');
  });
});
