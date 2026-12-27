import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { readLandUse } from './sf-land-use.js';

const FILE = new URL('../../../../content/osm/san-francisco-land.txt', import.meta.url);

describe('readLandUse', () => {
  it('reads steps of ten centimetres, holes and all', () => {
    const [lawn, court] = readLandUse(
      '# A comment.\nG 0 0 0 100 0 0 100 / 10 10 20 0 0 20\nF 1 -50 0 10 0 0 10\n',
      2,
    );
    expect(lawn).toEqual({
      kind: 'grass',
      detail: 0,
      rings: [
        [
          { x: 0, y: 0 },
          { x: 20, y: 0 },
          { x: 20, y: 20 },
        ],
        [
          { x: 2, y: 2 },
          { x: 6, y: 2 },
          { x: 6, y: 6 },
        ],
      ],
    });
    expect(court).toMatchObject({ kind: 'pitch', detail: 1 });
  });

  it.each(['Z 0 0 0 1 1 2 2', 'G 0 0 0 1 1', 'G 0 0 0 1 1 2', 'G 0 0 0 1 1 2 x'])(
    'refuses %s',
    (line) => {
      expect(() => readLandUse(line, 1)).toThrow('Not a line of the land use file');
    },
  );

  it('has the water, the parks and the piers of the whole city in the file', () => {
    expect(existsSync(FILE)).toBe(true);
    const shapes = readLandUse(readFileSync(FILE, 'utf8'), 1);
    const count = (kind: string): number => shapes.filter((shape) => shape.kind === kind).length;
    expect(count('water')).toBeGreaterThan(0);
    expect(count('grass')).toBeGreaterThan(200);
    expect(count('pier')).toBeGreaterThan(30);
    expect(count('parking')).toBeGreaterThan(200);
    // A pier is painted over the water it stands in.
    const kinds = shapes.map(({ kind }) => kind);
    expect(kinds.indexOf('pier')).toBeGreaterThan(kinds.lastIndexOf('water'));
  });
});
