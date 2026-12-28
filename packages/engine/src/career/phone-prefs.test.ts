import { describe, expect, it } from 'vitest';

import { createPhonePrefs, PHONE_PREFS_KEY, readPhonePrefs } from './phone-prefs.js';

function notebook(first: string | null = null): {
  getItem(): string | null;
  setItem(key: string, text: string): void;
  readonly keys: string[];
} {
  let kept = first;
  const keys: string[] = [];
  return {
    keys,
    getItem: () => kept,
    setItem: (key, text) => {
      keys.push(key);
      kept = text;
    },
  };
}

describe('how a phone is set up', () => {
  it('is kept for the next visit', () => {
    const storage = notebook();
    const prefs = createPhonePrefs(storage);
    prefs.setWallpaper('fog');
    prefs.setRing('bells');
    expect(prefs.toggleHush('city')).toBe(true);

    const again = createPhonePrefs(storage);
    expect(again.wallpaper).toBe('fog');
    expect(again.ring).toBe('bells');
    expect(again.isHushed('city')).toBe(true);
    expect(again.toggleHush('city')).toBe(false);
    expect(createPhonePrefs(storage).isHushed('city')).toBe(false);
    expect(new Set(storage.keys)).toEqual(new Set([PHONE_PREFS_KEY]));
  });

  it('keeps what it understands of a broken note', () => {
    const text = JSON.stringify({
      version: 1,
      wallpaper: 'a yacht',
      ring: 'bells',
      hushed: ['city', 7, null],
    });
    expect(readPhonePrefs(text)).toEqual({ wallpaper: 'bridge', ring: 'bells', hushed: ['city'] });
    expect(readPhonePrefs('{').wallpaper).toBe('bridge');
    expect(readPhonePrefs('{"version":99,"ring":"none"}').ring).toBe('blocks');
  });

  it('works for one visit where nothing can be kept', () => {
    const prefs = createPhonePrefs({
      getItem: () => {
        throw new Error('switched off');
      },
      setItem: () => {
        throw new Error('switched off');
      },
    });
    prefs.setRing('none');
    expect(prefs.ring).toBe('none');
  });
});
