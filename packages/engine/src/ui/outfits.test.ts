import { describe, expect, it } from 'vitest';

import { DEFAULT_LOOK, type PrintLayer } from '../character/look.js';
import {
  MAX_OUTFITS,
  exportOutfits,
  importOutfits,
  nextOutfitName,
  parseOutfits,
  type Outfit,
} from './outfits.js';
import type { PicturePixels } from './picture-store.js';

const PICTURE = 'pic-0123456789abcdef';
const layer = (imageId: string): PrintLayer => ({
  id: imageId,
  area: 'front',
  kind: 'image',
  imageId,
  x: 0.5,
  y: 0.5,
  scale: 0.5,
  rotationRad: 0,
});
const outfit = (name: string, prints: readonly PrintLayer[] = []): Outfit => ({
  id: name,
  name,
  figure: { avatarId: 'female', look: { ...DEFAULT_LOOK, prints } },
});

describe('parseOutfits', () => {
  it('keeps what can be worn and drops what cannot', () => {
    const parsed = parseOutfits([
      { name: '  Work ', avatarId: 'male', look: { hair: 'afro' } },
      { avatarId: 'dragon', look: {} },
      null,
      { avatarId: 'female', look: {} },
    ]);
    expect(parsed.map(({ name }) => name)).toEqual(['Work', 'Outfit 2']);
    expect(parsed[0]?.figure.look.hair).toBe('afro');
    expect(parseOutfits('no')).toEqual([]);
    expect(
      parseOutfits(Array.from({ length: 30 }, () => ({ avatarId: 'male', look: {} }))),
    ).toHaveLength(MAX_OUTFITS);
  });

  it('names the next one after the first gap', () => {
    expect(nextOutfitName([outfit('Outfit 1'), outfit('Outfit 3')])).toBe('Outfit 2');
  });
});

describe('outfits as a file', () => {
  const picture = { width: 1, height: 2, data: Uint8ClampedArray.of(1, 2, 3, 250, 0, 9, 8, 255) };
  const from = { pixels: (id: string) => Promise.resolve(id === PICTURE ? picture : null) };

  it('carries its pictures, which get names of their own on the way in', async () => {
    const file = await exportOutfits(
      [outfit('Demo day', [layer(PICTURE), layer('sticker-fog')])],
      from,
    );
    const added: PicturePixels[] = [];
    const addPixels = (pixels: PicturePixels): Promise<string> => {
      added.push(pixels);
      return Promise.resolve('pic-ffffffffffffffff');
    };
    const read = await importOutfits(file, { addPixels }, 6);
    expect(added).toEqual([picture]);
    expect(read.outfits[0]?.name).toBe('Demo day');
    expect(read.outfits[0]?.figure.avatarId).toBe('female');
    expect(read.outfits[0]?.figure.look.prints.map(({ imageId }) => imageId)).toEqual([
      'pic-ffffffffffffffff',
      'sticker-fog',
    ]);
  });

  it('leaves out a picture that is not what it says, and the hole with it', async () => {
    const good = await exportOutfits([outfit('a', [layer(PICTURE), layer('sticker-fog')])], from);
    const text = await good.text();
    const addPixels = (): Promise<string> => Promise.reject(new Error('It was let in.'));
    for (const bad of [
      text.replace('"height":2', '"height":3'),
      text.replace('"width":1', '"width":100000'),
      text.replace('"rgba":"', '"rgba":"%%'),
      text.replace('"rgba":"', '"data":"'),
    ]) {
      expect(bad).not.toBe(text);
      const { outfits } = await importOutfits(new Blob([bad]), { addPixels }, 6);
      expect(outfits[0]?.figure.look.prints.map(({ imageId }) => imageId)).toEqual(['sticker-fog']);
    }
  });

  it('takes only what there is room for', async () => {
    const file = await exportOutfits([outfit('a'), outfit('b'), outfit('c')], from);
    const addPixels = (): Promise<string> =>
      Promise.reject(new Error('No picture was in the file.'));
    const { outfits, found } = await importOutfits(file, { addPixels }, 2);
    expect([outfits.length, found]).toEqual([2, 3]);
  });

  it('refuses a file that is something else', async () => {
    const addPixels = (): Promise<string> => Promise.resolve(PICTURE);
    for (const text of ['not json', '[]', '{"format":"other"}']) {
      await expect(importOutfits(new Blob([text]), { addPixels }, 6)).rejects.toThrow(
        'does not hold any GrandFun outfits',
      );
    }
  });
});
