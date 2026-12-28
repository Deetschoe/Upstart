import { describe, expect, it, vi } from 'vitest';

import { createPictureLook } from './picture-look.js';

function box(stored: string | null = null) {
  let value = stored;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
    read: () => value,
  };
}

describe('createPictureLook', () => {
  it('is the printed one until somebody chooses', () => {
    expect(createPictureLook(null).name).toBe('print');
    expect(createPictureLook(box('nonsense')).name).toBe('print');
  });

  it('remembers a choice and tells who listens, once', () => {
    const storage = box();
    const look = createPictureLook(storage);
    const heard = vi.fn();
    const stop = look.onChange(heard);
    look.setName('real');
    look.setName('real');
    expect(heard).toHaveBeenCalledTimes(1);
    expect(createPictureLook(storage).name).toBe('real');
    stop();
    look.setName('print');
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('obeys the address for this page without remembering it', () => {
    const storage = box('print');
    expect(createPictureLook(storage, 'real').name).toBe('real');
    expect(storage.read()).toBe('print');
    expect(createPictureLook(box('real'), 'print').name).toBe('print');
    expect(createPictureLook(box('real'), 'cubist').name).toBe('real');
  });
});
