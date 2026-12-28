import { describe, expect, it } from 'vitest';

import { isFirstReview, rememberReview } from './laptop-first.js';

describe('the first review', () => {
  it('is only the first until one has been done', () => {
    const kept = new Map<string, string>();
    const shelf = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    expect(isFirstReview(() => shelf)).toBe(true);
    rememberReview(() => shelf);
    expect(isFirstReview(() => shelf)).toBe(false);
    expect([...kept.keys()].every((key) => key.startsWith('upstart.'))).toBe(true);
  });

  it('is never shown over and over where nothing can be kept', () => {
    const none = (): Storage => {
      throw new Error('denied');
    };
    expect(isFirstReview(none)).toBe(false);
    expect(() => {
      rememberReview(none);
    }).not.toThrow();
  });
});
