import { describe, expect, it } from 'vitest';

import { AWAY_M, awayOf, levelOf, withoutMiddle } from './sf-squares.js';

describe('the copies of a square', () => {
  it('are told by the end of their name', () => {
    expect([levelOf('sq-3-4'), levelOf('sq-a')]).toEqual([4, 0]);
  });

  it('take over on a computer where they always did', () => {
    expect(['a-0', 'a-1', 'a-2'].map(awayOf)).toEqual([...AWAY_M]);
  });
});

describe('withoutMiddle', () => {
  it('leaves the true one and the farthest, whether the node or the mesh has the name', () => {
    const file = {
      nodes: [
        { name: 'square', children: [1, 2, 3] },
        { name: 'a-0', mesh: 0 },
        { name: 'a-1', mesh: 1 },
        { mesh: 2 },
        { name: 'other', children: [5, 6] },
        { mesh: 3 },
        { name: 'b-2', mesh: 4 },
      ],
      meshes: [{}, {}, { name: 'a-2' }, { name: 'b-1' }, {}],
    };
    withoutMiddle(file);
    expect(file.nodes[0]?.children).toEqual([1, 3]);
    expect(file.nodes[4]?.children).toEqual([6]);
  });

  it('does not mind a file without squares', () => {
    expect(() => {
      withoutMiddle({});
    }).not.toThrow();
  });
});
