import { afterEach, describe, expect, it, vi } from 'vitest';
import { pointerHolder, releasePointer } from './pointer-lock.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the captured mouse', () => {
  it('is nobody’s on a phone that has never heard of it', () => {
    vi.stubGlobal('document', {});
    expect(pointerHolder()).toBeNull();
    expect(releasePointer).not.toThrow();
  });

  it('is left alone when it is free and let go when it is held', () => {
    const exitPointerLock = vi.fn();
    const page: { pointerLockElement: object | null; exitPointerLock: () => void } = {
      pointerLockElement: null,
      exitPointerLock,
    };
    vi.stubGlobal('document', page);
    releasePointer();
    expect(exitPointerLock).not.toHaveBeenCalled();
    page.pointerLockElement = {};
    releasePointer();
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
  });
});
