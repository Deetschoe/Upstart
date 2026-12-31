import { describe, expect, it, vi } from 'vitest';

import { createOnPhone } from './on-phone.js';

function phone(options: { isApple?: boolean; refuses?: boolean } = {}): {
  readonly page: Window;
  readonly full: ReturnType<typeof vi.fn>;
  readonly turn: ReturnType<typeof vi.fn>;
  readonly request: ReturnType<typeof vi.fn>;
  readonly release: ReturnType<typeof vi.fn>;
  tap(pointerType?: string): void;
  look(state: DocumentVisibilityState): void;
} {
  const answer = options.refuses === true ? () => Promise.reject(new Error('no')) : undefined;
  const full = vi.fn(answer ?? (() => Promise.resolve()));
  const turn = vi.fn(() => Promise.resolve());
  const release = vi.fn(() => Promise.resolve());
  const request = vi.fn(answer ?? (() => Promise.resolve(Object.assign(new EventTarget(), { release })))); // prettier-ignore
  const document = Object.assign(new EventTarget(), {
    visibilityState: 'visible',
    fullscreenElement: null,
    documentElement: { requestFullscreen: full },
  });
  const page = {
    document,
    navigator: {
      wakeLock: { request },
      ...(options.isApple === true ? { standalone: false } : {}),
    },
    matchMedia: () => ({ matches: false }),
    screen: { orientation: { lock: turn } },
  } as unknown as Window;
  return {
    ...{ page, full, turn, request, release },
    tap(pointerType = 'touch') {
      document.dispatchEvent(Object.assign(new Event('pointerup'), { pointerType }));
    },
    look(state) {
      document.visibilityState = state;
      document.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 6; turn += 1) await Promise.resolve();
};

vi.stubGlobal('Element', class {});

describe('a phone', () => {
  it('fills the screen and holds it sideways at the first tap, and again after it was away', async () => {
    const { page, full, turn, tap, look } = phone();
    createOnPhone({ page, isPlaying: () => false });
    tap('mouse');
    expect(full).not.toHaveBeenCalled();
    tap();
    tap();
    await settle();
    expect([full.mock.calls.length, turn.mock.calls.length]).toEqual([1, 1]);
    look('hidden');
    look('visible');
    tap();
    expect(full).toHaveBeenCalledTimes(2);
  });

  it('is left alone where it is an iPhone, and does not mind a no', async () => {
    const iphone = phone({ isApple: true });
    createOnPhone({ page: iphone.page, isPlaying: () => true }).update();
    iphone.tap();
    expect(iphone.full).not.toHaveBeenCalled();
    expect(iphone.request).toHaveBeenCalled();
    const strict = phone({ refuses: true });
    createOnPhone({ page: strict.page, isPlaying: () => true }).update();
    strict.tap();
    await settle();
    expect(strict.turn).not.toHaveBeenCalled();
  });

  it('keeps the screen on while the game is played, and not longer', async () => {
    const { page, request, release, look } = phone();
    let isPlaying = false;
    const onPhone = createOnPhone({ page, isPlaying: () => isPlaying });
    onPhone.update();
    expect(request).not.toHaveBeenCalled();
    isPlaying = true;
    onPhone.update();
    onPhone.update();
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
    look('hidden');
    await settle();
    expect(release).toHaveBeenCalledTimes(1);
    look('visible');
    await settle();
    expect(request).toHaveBeenCalledTimes(2);
    isPlaying = false;
    onPhone.update();
    await settle();
    expect(release).toHaveBeenCalledTimes(2);
  });
});
