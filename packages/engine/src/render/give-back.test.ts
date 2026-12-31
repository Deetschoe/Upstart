import { describe, expect, it } from 'vitest';

import { giveBack } from './give-back.js';

describe('giveBack', () => {
  it('takes the memory away at once where the browser can', () => {
    const buffer = new ArrayBuffer(64);
    let asked = -1;
    Object.defineProperty(buffer, 'transfer', { value: (length: number) => (asked = length) });
    giveBack(buffer);
    expect(asked).toBe(0);
  });

  it('leaves it to an older browser to tidy up', () => {
    const buffer = new ArrayBuffer(64);
    Object.defineProperty(buffer, 'transfer', { value: undefined });
    expect(() => {
      giveBack(buffer);
      giveBack(undefined);
    }).not.toThrow();
    expect(buffer.byteLength).toBe(64);
  });
});
