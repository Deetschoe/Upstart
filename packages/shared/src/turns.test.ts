import { describe, expect, it } from 'vitest';

import { leastHeard } from './turns.js';

const LINES = ['a', 'b', 'c'] as const;
const order = (line: string): number => line.charCodeAt(0);

describe('whose turn a line is', () => {
  it('goes through all of them before any comes back', () => {
    const heard = new Map<string, number>();
    const said: string[] = [];
    for (let i = 0; i < 9; i += 1) {
      const line = leastHeard(LINES, heard, order) ?? '';
      heard.set(line, i);
      said.push(line);
    }
    expect(said.join('')).toBe('abcabcabc');
  });

  it('lets a new line go first, and the tie decide between new ones', () => {
    expect(leastHeard(LINES, new Map([['a', 5]]), (line) => -order(line))).toBe('c');
    expect(leastHeard([], new Map(), order)).toBeUndefined();
  });
});
