import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { createStreetBook } from './street-book.js';
import { createStreetSense, type Whereabouts } from './street-sense.js';

const FILE = fileURLToPath(new URL('../../../../content/sf/street-names.txt', import.meta.url));
const real = createStreetBook(readFileSync(FILE, 'utf8'));

/** A street from west to east with two that cross it, a park to the north and a freeway above. */
const book = createStreetBook(
  [
    '#101',
    '1 -300 200 600 0',
    'Oak St',
    '4 -300 0 600 0',
    'First St',
    '4 0 -100 0 200',
    'Second St',
    '4 100 -100 0 200',
    '~Small Park',
    '0 10 -100 80 0 0 80 -80 0',
  ].join('\n'),
);

type Spot = readonly [x: number, z: number];

/** Goes from spot to spot and gives everything that was said on the way, each only once in a row. */
function walk(spots: readonly Spot[], speedMps: number, names = book): string[] {
  const sense = createStreetSense(names);
  const said: string[] = [];
  const note = ({ street, place }: Whereabouts): void => {
    const name = street?.name ?? place ?? '-';
    if (said.at(-1) !== name) said.push(name);
  };
  for (let i = 0; i + 1 < spots.length; i += 1) {
    const [ax, az] = spots[i] ?? [0, 0];
    const [bx, bz] = spots[i + 1] ?? [0, 0];
    const lengthM = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(lengthM / (speedMps / 60));
    for (let k = 0; k < steps; k += 1) {
      const t = k / steps;
      note(
        sense.update({
          x: ax + (bx - ax) * t,
          z: az + (bz - az) * t,
          lookX: (bx - ax) / lengthM,
          lookZ: (bz - az) / lengthM,
          speedMps,
          riding: speedMps > 8,
          deltaS: 1 / 60,
        }),
      );
    }
  }
  return said;
}

describe('which street one is on', () => {
  it('goes by the deck where there is one', () => {
    const says = (level: 'up' | 'under'): string | undefined => {
      const sense = createStreetSense(real);
      // Where the skyway goes over 5th Street, driving along the street on both levels.
      const at = { x: 1600, z: 52, lookX: 0.7, lookZ: 0.7, speedMps: 20, riding: true, level };
      return sense.update({ ...at, deltaS: 0.2 }).street?.name;
    };
    expect(says('under')).toBe('5th St');
    expect(says('up')).toBe('80');
  });
  it('does not change when a corner is crossed', () => {
    expect(walk([[-80, 6], [90, 6]], 1.6)).toEqual(['Oak St']); // prettier-ignore
    expect(walk([[-80, 3], [90, 3]], 14)).toEqual(['Oak St']); // prettier-ignore
    expect(walk([[-80, 6], [90, 6]], 7)).toEqual(['Oak St']); // prettier-ignore
  });
  it('changes once when one turns the corner', () => {
    expect(walk([[-80, 6], [-5, 6], [-5, 80]], 1.6)).toEqual(['Oak St', 'First St']); // prettier-ignore
    expect(walk([[-80, 2], [0, 2], [0, 80]], 12)).toEqual(['Oak St', 'First St']); // prettier-ignore
  });
  it('does not change when one crosses over to the other pavement', () => {
    expect(walk([[-60, 8], [-10, 8], [-10, -8], [-60, -8]], 1.6)).toEqual(['Oak St']); // prettier-ignore
  });
  it('says the park in the park and the street on the pavement beside it', () => {
    expect(walk([[50, 5], [50, -60]], 1.6)).toEqual(['Oak St', 'Small Park']); // prettier-ignore
  });
  it('says the freeway to who drives on it and not to who walks under it', () => {
    expect(walk([[-200, 200], [200, 200]], 25)).toEqual(['101']); // prettier-ignore
    expect(walk([[0, 20], [0, 98]], 1.6)).toEqual(['First St']); // prettier-ignore
    // On the pavement of Brannan at 6th, with the end of 280 right overhead.
    expect(walk([[1609, 483], [1601, 491]], 1.4, real)).toEqual(['Brannan St']); // prettier-ignore
  });
  it('says the street to who drives on it right beside a freeway, and the freeway to who came along it', () => {
    // 13th Street from Folsom to Mission, between the two halves of 101 and on the same ground.
    expect(walk([[640, 1048], [220, 1035]], 13, real)).toEqual(['13th St']); // prettier-ignore
    const beside = createStreetBook(['#101', '1 -300 0 600 0', 'Low St', '4 0 5 300 0'].join('\n'));
    expect(walk([[290, 5], [10, 5]], 14, beside)).toEqual(['Low St']); // prettier-ignore
    expect(walk([[-290, 1], [290, 1]], 25, beside)).toEqual(['101']); // prettier-ignore
  });
  it('still knows the street in the middle of a deep block, and no freeway behind a yard', () => {
    expect(walk([[-200, 70], [-190, 70]], 1.6)).toEqual(['Oak St']); // prettier-ignore
    const only = createStreetBook(['#101', '1 -300 0 600 0'].join('\n'));
    expect(walk([[-200, 60], [-190, 60]], 1.6, only)).toEqual(['-']); // prettier-ignore
  });
  it('gives the next street that crosses', () => {
    const sense = createStreetSense(book);
    const at = (x: number, lookX: number): string | undefined =>
      sense.update({ x, z: 4, lookX, lookZ: 0, speedMps: 1, riding: false, deltaS: 0.2 }).cross
        ?.name;
    expect(at(10, 1)).toBe('First St');
    expect(at(60, 1)).toBe('Second St');
    // A few steps back, or a look round, are not another block.
    expect(at(52, 1)).toBe('Second St');
    expect(at(8, -1)).toBe('First St');
  });
  it('hands out the same answer until there is another', () => {
    const sense = createStreetSense(book);
    const input = { x: 40, z: 4, lookX: 1, lookZ: 0, speedMps: 1, riding: false, deltaS: 0.2 };
    expect(sense.update(input)).toBe(sense.update(input));
  });
  it('follows Mission Street from 16th to 24th without a slip', () => {
    const spots: Spot[] = [];
    for (const { points } of real.streets.find(({ name }) => name === 'Mission St')?.lines ?? []) {
      for (let i = 0; i + 3 < points.length; i += 2) {
        const [ax = 0, az = 0, bx = 0, bz = 0] = points.subarray(i, i + 4);
        for (let t = 0; t < 1; t += 0.05) {
          const z = az + (bz - az) * t;
          if (z > 1500 && z < 2900) spots.push([ax + (bx - ax) * t + 5, z]);
        }
      }
    }
    expect(spots.length).toBeGreaterThan(1);
    expect(walk(spots, 3, real)).toEqual(['Mission St']);
    expect(walk(spots, 13, real)).toEqual(['Mission St']);
  });
});
