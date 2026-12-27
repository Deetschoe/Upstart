import { describe, expect, it } from 'vitest';

import { bringOldSaves, MOVED_KEY } from './old-saves.js';

function memory(from: Record<string, string> = {}, room = Infinity) {
  const kept = new Map(Object.entries(from));
  return {
    kept,
    get length() {
      return kept.size;
    },
    key: (index: number) => [...kept.keys()][index] ?? null,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem(key: string, value: string) {
      if (kept.size >= room) throw new Error('full');
      kept.set(key, value);
    },
  };
}

describe('saves from before the new name', () => {
  it('copies every one and leaves the old ones', () => {
    const storage = memory({
      'grandfun.career': '{"day":9}',
      'grandfun.career.broken.2': 'x',
      'grandfun.wallet': '1200',
      'somebody.else': 'y',
    });
    bringOldSaves(storage);
    expect(storage.getItem('upstart.career')).toBe('{"day":9}');
    expect(storage.getItem('upstart.career.broken.2')).toBe('x');
    expect(storage.getItem('upstart.wallet')).toBe('1200');
    expect(storage.getItem('grandfun.career')).toBe('{"day":9}');
    expect([...storage.kept.keys()].filter((key) => key.endsWith('else'))).toHaveLength(1);
  });

  it('never replaces something newer', () => {
    const storage = memory({ 'grandfun.wallet': '5', 'upstart.wallet': '900' });
    bringOldSaves(storage);
    expect(storage.getItem('upstart.wallet')).toBe('900');
  });

  it('does not bring back what was thrown away afterwards', () => {
    const storage = memory({ 'grandfun.career': 'old' });
    bringOldSaves(storage);
    storage.kept.delete('upstart.career');
    bringOldSaves(storage);
    expect(storage.getItem('upstart.career')).toBeNull();
  });

  it('tries again next time when the browser was full', () => {
    const full = memory({ 'grandfun.a': '1', 'grandfun.b': '2' }, 3);
    bringOldSaves(full);
    expect(full.getItem(MOVED_KEY)).toBeNull();
    const roomier = memory(Object.fromEntries(full.kept));
    bringOldSaves(roomier);
    expect(roomier.getItem('upstart.b')).toBe('2');
    expect(roomier.getItem(MOVED_KEY)).toBe('1');
  });

  it('gets by without any storage', () => {
    expect(() => {
      bringOldSaves(null);
    }).not.toThrow();
  });
});
