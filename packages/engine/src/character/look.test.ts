import { describe, expect, it } from 'vitest';

import {
  appearanceFromLook,
  DEFAULT_LOOK,
  LOOK_PRESETS,
  lookFromAppearance,
  MAX_PRINT_LAYERS,
  parseCharacterLook,
  randomLook,
  strangerLook,
  type CharacterLook,
} from './look.js';

/** The one property every saved look must have: reading it back changes nothing. */
function survivesStorage(look: CharacterLook): CharacterLook {
  return parseCharacterLook(JSON.parse(JSON.stringify(look)));
}

const TEXT = {
  id: 'a',
  area: 'front',
  kind: 'text',
  text: 'hello',
  colour: '#ff0000',
  x: 0.5,
  y: 0.5,
  scale: 0.5,
  rotationRad: 0,
};

describe('parseCharacterLook', () => {
  it('returns every preset and the default exactly as they were saved', () => {
    expect(survivesStorage(DEFAULT_LOOK)).toEqual(DEFAULT_LOOK);
    expect(LOOK_PRESETS.length).toBeGreaterThanOrEqual(6);
    for (const { look } of LOOK_PRESETS) expect(survivesStorage(look)).toEqual(look);
  });

  it('gives the fallback for anything that is not a look at all', () => {
    for (const junk of [null, undefined, 3, 'x', [], true]) {
      expect(parseCharacterLook(junk)).toEqual(DEFAULT_LOOK);
    }
  });

  it('repairs field by field instead of losing the character', () => {
    const look = parseCharacterLook({
      skin: 'url(javascript:1)',
      hair: 'antlers',
      build: 7,
      jaw: Number.NaN,
      topColour: '#ABCDEF',
      hat: 'beanie',
    });
    expect(look.skin).toBe(DEFAULT_LOOK.skin);
    expect(look.hair).toBe(DEFAULT_LOOK.hair);
    expect(look.build).toBe(1);
    expect(look.jaw).toBe(DEFAULT_LOOK.jaw);
    expect(look.topColour).toBe('#abcdef');
    expect(look.hat).toBe('beanie');
  });

  it('drops broken and duplicate layers, clamps the rest and caps how many there are', () => {
    const look = parseCharacterLook({
      prints: [
        TEXT,
        TEXT,
        { ...TEXT, id: 'b', x: -4, scale: 1e9, text: 'y'.repeat(900) },
        { ...TEXT, id: 'c', area: 'forehead' },
        { ...TEXT, id: 'd', text: '   ' },
        { ...TEXT, id: 'e', kind: 'image' },
        null,
      ],
    });
    expect(look.prints.map(({ id }) => id)).toEqual(['a', 'b']);
    expect(look.prints[1]).toMatchObject({ x: 0, scale: 4 });
    const many = Array.from({ length: 200 }, (_, index) => ({ ...TEXT, id: `n${index}` }));
    expect(parseCharacterLook({ prints: many }).prints).toHaveLength(MAX_PRINT_LAYERS);
  });
});

describe('random looks', () => {
  it('only ever rolls looks that can be saved', () => {
    for (let index = 0; index < 200; index++) {
      const look = randomLook();
      expect(survivesStorage(look)).toEqual(look);
    }
  });

  it('gives the same stranger the same look every time, and different strangers different ones', () => {
    expect(strangerLook(41)).toEqual(strangerLook(41));
    const distinct = new Set(
      Array.from({ length: 50 }, (_, seed) => JSON.stringify(strangerLook(seed))),
    );
    expect(distinct.size).toBe(50);
  });
});

describe('the four colours the relay carries', () => {
  it('survive a round trip', () => {
    const look = randomLook(() => 0.37);
    const back = lookFromAppearance(appearanceFromLook(look, 'female'));
    expect(back.topColour).toBe(look.topColour);
    expect(back.bottomColour).toBe(look.bottomColour);
    expect(back.shoeColour).toBe(look.shoeColour);
    expect(back.skin).toBe(look.skin);
  });

  it('leave an identity saved before looks existed at the defaults it never changed', () => {
    const old = { avatarId: 'male', tints: [null, null, null, null, null] } as const;
    expect(lookFromAppearance(old)).toEqual(DEFAULT_LOOK);
    const tinted = { avatarId: 'male', tints: ['#112233', null, '#445566', null, null] } as const;
    expect(lookFromAppearance(tinted)).toMatchObject({
      topColour: '#112233',
      shoeColour: '#445566',
    });
  });
});
