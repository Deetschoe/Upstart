import { describe, expect, it } from 'vitest';

import { DEFAULT_LOOK } from '../character/look.js';
import { inColoursOf } from './rink.js';

describe('the borrowed skates', () => {
  it('are worn by the player, in their own colours', () => {
    const look = { ...DEFAULT_LOOK, skin: '#102030', topColour: '#a0b0c0', hatColour: '#00ff01' };
    expect(inColoursOf(look)).toMatchObject({ skin: 0x102030, top: 0xa0b0c0, pack: 0x00ff01 });
  });

  it('show no pack on somebody who carries none', () => {
    const look = { ...DEFAULT_LOOK, extra: 'none' as const };
    expect(inColoursOf(look).pack).toBe(inColoursOf(look).top);
  });
});
