import { describe, expect, it, vi } from 'vitest';

import { keepAwake } from './awake.js';

function page(): { document: Document; look(state: DocumentVisibilityState): void } {
  const target = new EventTarget();
  const document = target as unknown as Document & { visibilityState: DocumentVisibilityState };
  document.visibilityState = 'visible';
  return {
    document,
    look(state) {
      document.visibilityState = state;
      target.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

describe('keepAwake', () => {
  it('asks again at every touch, for a phone call can end the sound at any time', () => {
    const { document } = page();
    const [wake, rest] = [vi.fn(), vi.fn()];
    keepAwake({ wake, rest }, document);
    for (const gesture of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown', 'click']) {
      document.dispatchEvent(new Event(gesture));
    }
    expect(wake).toHaveBeenCalledTimes(6);
    expect(rest).not.toHaveBeenCalled();
  });

  it('rests while nobody looks', () => {
    const { document, look } = page();
    const [wake, rest] = [vi.fn(), vi.fn()];
    keepAwake({ wake, rest }, document);
    look('hidden');
    expect([rest.mock.calls.length, wake.mock.calls.length]).toEqual([1, 0]);
    look('visible');
    expect([rest.mock.calls.length, wake.mock.calls.length]).toEqual([1, 1]);
  });

  it('stops listening', () => {
    const { document, look } = page();
    const [wake, rest] = [vi.fn(), vi.fn()];
    keepAwake({ wake, rest }, document)();
    document.dispatchEvent(new Event('click'));
    look('hidden');
    expect(wake).not.toHaveBeenCalled();
    expect(rest).not.toHaveBeenCalled();
  });
});
