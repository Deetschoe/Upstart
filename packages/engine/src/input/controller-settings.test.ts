import { describe, expect, it, vi } from 'vitest';

import { createControllerSettings } from './controller-settings.js';

const found = () => Promise.resolve({ ok: true, sinkId: 'pad' } as const);

function withStored(initial: string | null) {
  let value = initial;
  const storage: Storage = {
    length: 1,
    clear: () => undefined,
    key: () => null,
    removeItem: () => undefined,
    getItem: () => value,
    setItem: (_, next) => {
      value = next;
    },
  };
  const settings = createControllerSettings({
    mixer: { setController: () => Promise.resolve(true) },
    open: found,
    storage,
  });
  return { settings, written: () => value };
}

describe('createControllerSettings', () => {
  it('routes to the controller and says so', async () => {
    const setController = vi.fn(() => Promise.resolve(true));
    const settings = createControllerSettings({
      mixer: { setController },
      open: found,
      storage: null,
    });
    await settings.setSound('both');
    expect(setController).toHaveBeenLastCalledWith({ sinkId: 'pad', computerToo: true });
    expect(settings.status).toBe('Playing on both');
  });

  it('falls back to the computer and gives the reason when there is no speaker', async () => {
    const setController = vi.fn(() => Promise.resolve(true));
    const settings = createControllerSettings({
      mixer: { setController },
      open: () => Promise.resolve({ ok: false, reason: 'Unplugged' } as const),
      storage: null,
    });
    await settings.setSound('controller');
    expect(setController).toHaveBeenLastCalledWith(null);
    expect(settings.status).toBe('Unplugged');
    // Still what they asked for, so plugging it back in is enough.
    expect(settings.sound).toBe('controller');
  });

  it('lets a later choice beat a slow permission prompt', async () => {
    let answer: (value: { ok: true; sinkId: string }) => void = () => undefined;
    const setController = vi.fn(() => Promise.resolve(true));
    const settings = createControllerSettings({
      mixer: { setController },
      open: () => new Promise((resolve) => (answer = resolve)),
      storage: null,
    });
    const slow = settings.setSound('controller');
    await settings.setSound('computer');
    answer({ ok: true, sinkId: 'pad' });
    await slow;
    expect(setController).toHaveBeenCalledTimes(1);
    expect(setController).toHaveBeenCalledWith(null);
  });

  it.each([
    ['{"rumble":true,"sound":"both"}', 'full'],
    ['{"rumble":false,"sound":"computer"}', 'off'],
    ['{"rumble":true,"vibration":"light"}', 'light'],
    ['{"rumble":true,"vibration":7}', 'full'],
    ['nonsense', 'full'],
    [null, 'full'],
  ])('reads %s as %s vibration', (stored, expected) => {
    expect(withStored(stored).settings.vibration).toBe(expected);
  });

  it('stores the strength, and an on and off that an older build can still read', () => {
    const { settings, written } = withStored(null);
    settings.setVibration('light');
    expect(JSON.parse(written() ?? '')).toMatchObject({ rumble: true, vibration: 'light' });
    settings.setRumble(true);
    expect(settings.vibration).toBe('light');
    settings.setRumble(false);
    expect(JSON.parse(written() ?? '')).toMatchObject({ rumble: false, vibration: 'off' });
    settings.setRumble(true);
    expect([settings.vibration, settings.rumble]).toEqual(['full', true]);
  });
});
