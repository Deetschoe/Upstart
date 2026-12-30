import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { readWays } from './sf-ways.js';

const read = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`../../../../content/osm/${name}`, import.meta.url)), 'utf8');

/** What kind each way of a file is, by its corners, which the two files share to the decimetre. */
function kindsOf(file: string): ReadonlyMap<string, string> {
  return new Map(
    file
      .split('\n')
      .filter((line) => line !== '' && !line.startsWith('#'))
      .map((line) => [line.split(' ').slice(4).join(' '), line[0]!]),
  );
}

describe('the stairs of the city', () => {
  const inner = read('san-francisco-ways.txt');

  it('are stairs in the model wherever they are stairs in the squares round it', () => {
    const model = kindsOf(inner);
    const lost = [...kindsOf(read('outer-ways.txt'))].filter(
      ([corners, kind]) => kind === 'T' && (model.get(corners) ?? 'T') !== 'T',
    );
    expect(lost).toEqual([]);
  });

  it('are read as such', () => {
    expect(readWays(inner, 1).length).toBeGreaterThan(10_000);
    expect([...kindsOf(inner).values()].filter((kind) => kind === 'T').length).toBeGreaterThan(
      1000,
    );
  });
});
