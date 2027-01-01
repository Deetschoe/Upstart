import { describe, expect, it, vi } from 'vitest';

import { keepPicture } from './phone-keep.js';

const canvas = {
  toBlob: (done: BlobCallback) => {
    done(new Blob(['x'], { type: 'image/png' }));
  },
};
const ways = (can: boolean, share: () => Promise<void>) => ({
  canShare: () => can,
  share: vi.fn(share),
  download: vi.fn(),
});

describe('keepPicture', () => {
  it('opens the sheet of the phone with the picture in it', async () => {
    const to = ways(true, () => Promise.resolve());
    await keepPicture(canvas, to);
    expect(to.share).toHaveBeenCalledOnce();
    expect(to.download).not.toHaveBeenCalled();
  });

  it('leaves a file where there is no sheet, or where it fails', async () => {
    const none = ways(false, () => Promise.resolve());
    await keepPicture(canvas, none);
    expect(none.share).not.toHaveBeenCalled();
    expect(none.download).toHaveBeenCalledOnce();
    const late = ways(true, () => Promise.reject(new DOMException('', 'NotAllowedError')));
    await keepPicture(canvas, late);
    expect(late.download).toHaveBeenCalledOnce();
  });

  it('takes a closed sheet for a no', async () => {
    const to = ways(true, () => Promise.reject(new DOMException('', 'AbortError')));
    await keepPicture(canvas, to);
    expect(to.download).not.toHaveBeenCalled();
  });

  it('does nothing without a picture', async () => {
    const to = ways(true, () => Promise.resolve());
    await keepPicture(
      {
        toBlob: (done: BlobCallback) => {
          done(null);
        },
      },
      to,
    );
    expect(to.share).not.toHaveBeenCalled();
  });
});
