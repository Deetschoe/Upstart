import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { createAddressBook, frontOf, type FrontGround } from './sf-addresses.js';
import { decodeSfGround } from './sf-ground.js';
import { sfLandAt } from './sf-landing.js';

const content = (name: string): URL => new URL(`../../../../content/${name}`, import.meta.url);

/**
 * Two streets, 100 m north to south (Fir) and 100 m west to east (3rd), that meet at (0, 0). On Fir
 * the last house, 41, is halfway. Walking south, the right hand is west.
 */
const SMALL = createAddressBook(
  ['Fir St', '1:0,40:50 2:0,38:100 0 0 0 1000', '3rd St', '100:0,98:100 - 0 0 1000 0', ''].join(
    '\n',
  ),
);
const HERE = { x: 0, z: 0 };
const first = (typed: string) => SMALL.find(typed, HERE).spots[0];

describe('an address book', () => {
  it('puts a number where the numbers of its side say, looking at the street', () => {
    const odd = first('21 Fir St');
    expect(odd).toMatchObject({ label: '21 Fir St', x: 0 });
    expect(odd?.z).toBeCloseTo(25, 5);
    // The left of somebody going south is east: the house looks west.
    expect(odd?.outRad).toBeCloseTo(-Math.PI / 2, 5);
    const even = first('21 fir'.replace('21', '20'));
    expect(even?.outRad).toBeCloseTo(Math.PI / 2, 5);
  });

  it('takes a street however it is written', () => {
    for (const typed of [
      '21 fir',
      '21 FIR STREET',
      '21 fir s',
      '21A Fir St., San Francisco, CA 94115',
      '21 fir st san francisco ca 94115',
      '21 Fir St apt 4',
    ]) {
      expect(first(typed)?.label, typed).toBe('21 Fir St');
    }
    for (const typed of ['150 3rd', '150 third street', '150 3rd st']) {
      expect(first(typed)?.label, typed).toBe('150 3rd St');
    }
  });

  it('knows a street and a corner without a number', () => {
    expect(SMALL.find('fir', { x: 9, z: 40 }).spots[0]).toMatchObject({ label: 'Fir St', z: 40 });
    expect(first('fir and 3rd')).toMatchObject({ label: 'Fir St & 3rd St', x: 0, z: 0 });
  });

  it('says so when a number or a street is not on the map', () => {
    expect(SMALL.find('900 fir st', HERE)).toEqual({ spots: [], isOutside: true });
    expect(SMALL.find('12 Shattuck Avenue', HERE)).toEqual({ spots: [], isOutside: true });
    expect(SMALL.find('12', HERE).isOutside).toBe(false);
    expect(SMALL.find('', HERE).isOutside).toBe(false);
  });

  it('stands in front of the wall and not in the road', () => {
    const ground: FrontGround = {
      heightAt: (x) => (x > 9 ? 12 : 0),
      isRoad: (x) => Math.abs(x) < 5,
    };
    const spot = first('21 fir');
    if (spot === undefined) throw new Error('21 is there.');
    const front = frontOf(spot, ground);
    expect(front.x).toBeGreaterThan(5);
    expect(front.x).toBeLessThan(9);
    const bare = frontOf(spot, { ...ground, heightAt: () => 0 });
    expect(bare.x).toBeGreaterThan(5);
    expect(bare.x).toBeLessThan(9);
  });
});

describe('the addresses of San Francisco', async () => {
  const text = readFileSync(content('sf/addresses.txt'), 'utf8');
  const book = createAddressBook(text);
  const outer = readFileSync(content('sf/addresses-outer.txt'), 'utf8');
  const south = readFileSync(content('sf/addresses-south.txt'), 'utf8');
  const farSouth = readFileSync(content('sf/addresses-far-south.txt'), 'utf8');
  /** What the game looks in: a street whose first block is outside the model is in two lists. */
  const whole = createAddressBook([text, outer, south, farSouth].join('\n'));
  const file = readFileSync(content('sf/ground.bin'));
  const { isRoad, heightfield } = await decodeSfGround(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  );
  const ground: FrontGround = { heightAt: (x, z) => heightfield.heightAt(x, z), isRoad };
  const { minX, minZ, cols, rows, cellM } = heightfield;
  /** The fronts are found on the ground of the model, and there is none of it further out. */
  const isOnModel = ({ x, z }: { readonly x: number; readonly z: number }): boolean =>
    x > minX && z > minZ && x < minX + cols * cellM && z < minZ + rows * cellM;
  const centre = { x: 0, z: 0 };

  it('is small', () => {
    expect(text.length).toBeLessThan(350_000);
  });

  it('is where the companies of the game are, whose doors were placed on their houses', () => {
    const { buildings } = JSON.parse(readFileSync(content('companies/companies.json'), 'utf8')) as {
      readonly buildings: readonly {
        readonly address: string;
        readonly door: { readonly x: number; readonly z: number };
      }[];
    };
    const off = buildings.flatMap(({ address, door }) => {
      const spot = /^\d+ \D|^\d+ \d+(?:st|nd|rd|th) /.test(address)
        ? whole.find(address, centre).spots[0]
        : undefined;
      if (spot === undefined || !isOnModel(spot)) return [];
      const front = frontOf(spot, ground);
      return [Math.hypot(front.x - door.x, front.z - door.z)];
    });
    off.sort((a, b) => a - b);
    // Offices downtown fill half a block, and their doors were put wherever there was a wall, so
    // the city's own points below are the measure. This is that nothing is streets away.
    expect(off.length).toBeGreaterThan(130);
    expect(off[Math.floor(off.length / 2)]).toBeLessThan(18);
    expect(off.at(-1)).toBeLessThan(120);
  });

  it('is within a house or two of where the city itself has a number', () => {
    for (const [address, x, z] of [
      ['1057 Steiner St', -1280, -25],
      ['1025 Steiner St', -1288, 12],
      ['710 Steiner St', -1187, 313],
      ['722 Steiner St', -1205, 272],
      ['3180 18th St', 402, 1836],
      ['500 Haight St', -1006, 743],
      ['2500 Fillmore St', -1344, -1529],
      ['850 Bryant St', 1353, 401],
      ['1500 Vallejo St', -269, -2014],
    ] as const) {
      const spot = book.find(address, centre).spots[0];
      expect(spot?.label).toBe(address);
      const { outRad = 0, x: atX = 0, z: atZ = 0 } = spot ?? {};
      const [dx, dz] = [x - atX, z - atZ];
      // Along the street. Across it, the city's point is somewhere in the house.
      const along = dx * Math.cos(outRad) - dz * Math.sin(outRad);
      expect(Math.abs(along), address).toBeLessThan(12);
      expect(dx * Math.sin(outRad) + dz * Math.cos(outRad), address).toBeLessThan(0);
    }
  });

  it('goes on to the ocean and the southern hills with the list of the rest', () => {
    expect(outer.length).toBeLessThan(330_000);
    expect(south.length).toBeLessThan(330_000);
    expect(farSouth.length).toBeLessThan(330_000);
    for (const [address, x, z] of [
      ['1090 Point Lobos Ave', -8339, 34],
      ['1500 Great Hwy', -7887, 2298],
      ['4001 Judah St', -7552, 2073],
      ['1290 9th Ave', -4136, 1624],
      ['2 Marina Blvd', -1123, -2964],
      ['2800 24th St', 947, 2883],
      ['600 Missouri St', 1997, 2244],
      ['500 Cortland Ave', 265, 4447],
      ['3401 Mission St', -250, 4105],
      ['701 Portola Dr', -2997, 3868],
      ['4705 3rd St', 2551, 4882],
      ['1018 Gilman Ave', 2716, 6704],
      ['5028 Mission St', -1843, 6759],
      ['1155 Ocean Ave', -3127, 6181],
      ['284 Leland Ave', 901, 7319],
      // And what was there before is where it was.
      ['710 Steiner St', -1187, 313],
    ] as const) {
      const spot = whole.find(address, centre).spots[0];
      expect(spot?.label).toBe(address);
      // The Cliff House stands well back from its street.
      expect(Math.hypot((spot?.x ?? 0) - x, (spot?.z ?? 0) - z), address).toBeLessThan(75);
    }
    // One street in both lists is one street.
    const streets = whole.find('24th st', centre).spots.map(({ label }) => label);
    expect(new Set(streets).size).toBe(streets.length);
  });

  it('puts neighbours beside each other, on dry land, off the road', () => {
    const at = (typed: string) => {
      const spot = book.find(typed, centre).spots[0];
      if (spot === undefined) throw new Error(`${typed} is on the map.`);
      return { ...frontOf(spot, ground), label: spot.label };
    };
    const a = at('1057 Steiner St');
    const b = at('1059 steiner street');
    expect(b).toEqual(at('1059 Steiner'));
    expect(b.label).toBe('1059 Steiner St');
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(20);
    for (const { x, z } of [a, b]) expect(sfLandAt(heightfield, isRoad, x, z)).not.toBe('road');
  });

  it('forgives a slip', () => {
    for (const [typed, label] of [
      ['1025 stiener', '1025 Steiner St'],
      ['600 valenca st', '600 Valencia St'],
      ['200 ofarrell', "200 O'Farrell St"],
      ['300 mcalister street', '300 McAllister St'],
      ['1 vanness ave', undefined],
      ['3180 18th street', '3180 18th St'],
    ] as const) {
      const spot = book.find(typed, centre).spots[0];
      if (label !== undefined) expect(spot?.label, typed).toBe(label);
      else expect(spot, typed).toBeDefined();
    }
  });
});
