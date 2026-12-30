import { describe, expect, it } from 'vitest';

import { itemPicture } from '../../hud/item-art.js';

import { FLAVOURS, scoopOf, VESSELS } from './flavours.js';
import { GARDEN_CREAMERY } from './garden-creamery.js';

describe('the flavours of the day', () => {
  it('has the ones people cross the city for', () => {
    const ids: readonly string[] = FLAVOURS.map(({ id }) => id);
    expect(ids).toHaveLength(21);
    expect(new Set(ids).size).toBe(21);
    for (const id of ['salty-kaya', 'ube', 'ube-pandan', 'hojicha', 'genmaicha', 'black-sesame']) {
      expect(ids).toContain(id);
    }
  });

  it('draws each in a cone and in a cup, and no two alike', () => {
    const pictures = FLAVOURS.flatMap(({ id }) =>
      VESSELS.map((vessel) => itemPicture(`${vessel}-${id}`)),
    );
    expect(new Set(pictures).size).toBe(FLAVOURS.length * 2);
  });

  it('sells all of them, eaten on the spot, each with a line of its own', () => {
    const { menu } = GARDEN_CREAMERY;
    expect(menu).toHaveLength(FLAVOURS.length);
    for (const ware of menu) {
      expect(ware.eatenHere).toBe(true);
      expect(ware.line).not.toBe('');
      expect(scoopOf(ware.art)?.vessel).toBe('cone');
    }
    expect(new Set(menu.map(({ line }) => line)).size).toBe(menu.length);
  });

  it('knows an ice cream from anything else', () => {
    expect(scoopOf(undefined)).toBeNull();
    expect(scoopOf('latte')).toBeNull();
    expect(scoopOf('cup-ube')).toMatchObject({ vessel: 'cup', flavour: { id: 'ube' } });
  });
});
