import { describe, expect, it } from 'vitest';

import {
  MAX_FILE_BYTES,
  PictureError,
  claimedPixels,
  clearColour,
  createPictureStore,
  edgeColour,
  fitWithin,
  isSvgText,
  memoryShelf,
  readPicture,
  readPixels,
  sniffPicture,
  visibleBounds,
} from './picture-store.js';

const bytes = (text: string): Uint8Array =>
  Uint8Array.from([...text].map((letter) => letter.charCodeAt(0)));

describe('knowing a picture by its contents', () => {
  it('reads the first bytes, not the name', () => {
    expect(sniffPicture(Uint8Array.of(0x89, 0x50, 0x4e, 0x47))).toBe('png');
    expect(sniffPicture(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg');
    expect(sniffPicture(bytes('RIFF1234WEBPVP8 '))).toBe('webp');
    expect(sniffPicture(bytes('GIF89a'))).toBe('gif');
    expect(sniffPicture(bytes('<svg xmlns="x">'))).toBe('svg');
    expect(sniffPicture(bytes('<html><svg>'))).toBeNull();
    expect(sniffPicture(new Uint8Array())).toBeNull();
  });

  it('tells a copied drawing from copied words', () => {
    expect(isSvgText('<?xml version="1.0"?>\n<!-- logo --><svg viewBox="0 0 1 1"/>')).toBe(true);
    expect(isSvgText('my <svg> notes')).toBe(false);
  });

  it('sees through a tiny file that claims to be enormous', () => {
    const png = new Uint8Array(24);
    new DataView(png.buffer).setUint32(16, 60_000);
    new DataView(png.buffer).setUint32(20, 60_000);
    expect(claimedPixels(png, 'png')).toBe(3_600_000_000);
  });

  it('refuses before decoding, in words for the player', async () => {
    await expect(readPicture(new Blob([]))).rejects.toThrow('empty');
    await expect(readPicture(new Blob(['hello']))).rejects.toBeInstanceOf(PictureError);
    await expect(readPicture(new Blob([new Uint8Array(MAX_FILE_BYTES + 1)]))).rejects.toThrow(
      '16 MB',
    );
  });
});

describe('fitWithin', () => {
  it('shrinks the longest side and never enlarges', () => {
    expect(fitWithin(4000, 1000, 512)).toEqual({ width: 512, height: 128 });
    expect(fitWithin(64, 32, 512)).toEqual({ width: 64, height: 32 });
    expect(fitWithin(9000, 1, 512).height).toBe(1);
  });
});

describe('clearing a background', () => {
  /** Three pixels square: `edge` all round and `middle` in the middle. */
  const picture = (edge: readonly number[], middle: readonly number[]): Uint8ClampedArray =>
    Uint8ClampedArray.from(
      Array.from({ length: 9 }, (_, index) => (index === 4 ? middle : edge)).flat(),
    );

  it('takes the edge colour away and leaves the logo', () => {
    const pixels = picture([255, 255, 255, 255], [200, 20, 20, 255]);
    const colour = edgeColour(pixels, 3, 3);
    expect(colour).toEqual([255, 255, 255]);
    clearColour(pixels, colour ?? [0, 0, 0]);
    expect(pixels[3]).toBe(0);
    expect([...pixels.slice(16, 20)]).toEqual([200, 20, 20, 255]);
  });

  it('takes the white out of a soft edge as well', () => {
    const pixels = picture([255, 255, 255, 255], [211, 211, 211, 255]);
    clearColour(pixels, [255, 255, 255]);
    expect(pixels[16]).toBeLessThan(211);
    expect(pixels[19]).toBeGreaterThan(0);
    expect(pixels[19]).toBeLessThan(255);
  });

  it('finds nothing to clear when it is already clear or not one colour', () => {
    expect(edgeColour(picture([0, 0, 0, 0], [1, 2, 3, 255]), 3, 3)).toBeNull();
    const busy = Uint8ClampedArray.from(
      Array.from({ length: 9 }, (_, index) => [index * 28, 255 - index * 28, 0, 255]).flat(),
    );
    expect(edgeColour(busy, 3, 3)).toBeNull();
  });
});

describe('visibleBounds', () => {
  it('hugs what can be seen and ignores the last trace of a shadow', () => {
    const pixels = new Uint8ClampedArray(5 * 4 * 4);
    const paint = (x: number, y: number, alpha: number): void => {
      pixels[(y * 5 + x) * 4 + 3] = alpha;
    };
    expect(visibleBounds(pixels, 5, 4)).toBeNull();
    paint(0, 0, 3);
    paint(1, 2, 255);
    paint(3, 1, 90);
    expect(visibleBounds(pixels, 5, 4)).toEqual({ x: 1, y: 1, width: 3, height: 2 });
  });
});

describe('readPixels', () => {
  it('takes exactly what a canvas would have given', () => {
    const data = new Uint8ClampedArray(24);
    expect(readPixels(3, 2, data)).toEqual({ width: 3, height: 2, data });
    expect(readPixels(2, 2, data)).toBeNull();
    expect(readPixels(1.5, 4, data)).toBeNull();
    expect(readPixels('3', 2, data)).toBeNull();
    expect(readPixels(3, 2, [...data])).toBeNull();
    expect(readPixels(6000, 1, new Uint8ClampedArray(24_000))).toBeNull();
  });
});

describe('createPictureStore', () => {
  const dot = { width: 1, height: 1, data: new Uint8ClampedArray(4) };

  it('forgets what nothing wears', async () => {
    const shelf = memoryShelf();
    await shelf.write('pic-0000000000000001', dot);
    await shelf.write('pic-0000000000000002', dot);
    await createPictureStore(shelf).prune(['pic-0000000000000002', 'sticker-fog']);
    expect(await shelf.ids()).toEqual(['pic-0000000000000002']);
  });

  it('answers for a picture it does not have', async () => {
    const store = createPictureStore(memoryShelf());
    await store.load(['pic-0000000000000009', 'nonsense']);
    expect(store.source('nonsense')).toBeNull();
    expect(store.aspect('nonsense')).toBe(1);
    expect(await store.withoutBackground('nonsense')).toBeNull();
  });
});
