import { describe, expect, it } from 'vitest';

import { readWays } from './sf-ways.js';

describe('readWays', () => {
  it('reads what a line is and where it goes, each point from the one before', () => {
    const [street, tunnel, ...rest] = readWays(
      '# from the map\nA 1 3 0 100 -50 20 5\nS 0 0 -1 0 0 10 0\n',
      0.5,
    );
    expect(rest).toHaveLength(0);
    expect(street).toEqual({
      kind: 'avenue',
      oneWay: true,
      lanes: 3,
      level: 0,
      points: [
        { x: 5, y: -2.5 },
        { x: 6, y: -2.25 },
      ],
    });
    expect(tunnel?.level).toBe(-1);
    expect(tunnel?.oneWay).toBe(false);
  });

  it('tells stairs from other paths', () => {
    const ways = readWays('P 0 0 0 0 0 10 0\nT 0 0 0 0 0 10 0\n', 1);
    expect(ways.map(({ kind }) => kind)).toEqual(['path', 'steps']);
  });

  it('refuses a file that is something else', () => {
    expect(() => readWays('<!doctype html>', 1)).toThrow(/street file/);
    expect(() => readWays('S 0 0 0 1 2 3', 1)).toThrow(/street file/);
    expect(() => readWays('S 0 0 0 1 2 3 x', 1)).toThrow(/street file/);
  });
});
