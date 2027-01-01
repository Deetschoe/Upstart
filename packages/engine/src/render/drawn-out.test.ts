import { expect, it, vi } from 'vitest';

import { drawnOut } from './drawn-out.js';

it('reads one pixel back, which is what makes Safari finish the picture', () => {
  const readPixels = vi.fn();
  const gl = { readPixels, RGBA: 1, UNSIGNED_BYTE: 2 } as unknown as WebGL2RenderingContext;
  drawnOut({ getContext: () => gl });
  expect(readPixels).toHaveBeenCalledExactlyOnceWith(0, 0, 1, 1, 1, 2, expect.any(Uint8Array));
});
