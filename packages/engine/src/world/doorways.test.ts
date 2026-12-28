import { readFileSync } from 'node:fs';

import { isCompanyCatalogue } from '@upstart/shared';
import { afterEach, describe, expect, it } from 'vitest';

import { CAREER_HOME } from '../career/home.js';
import { beside, DOORS } from '../places/doors.js';
import { doorways, isInDoorway, setOfficeDoorways } from './doorways.js';
import { decodeFurniture } from './sf-furniture.js';

const read = (path: string): Uint8Array<ArrayBuffer> =>
  new Uint8Array(readFileSync(new URL(`../../../../content/${path}`, import.meta.url)));

describe('the ways to the doors', () => {
  afterEach(() => {
    setOfficeDoorways([]);
  });

  it('has the shops from the start, and the offices once they are known', () => {
    const shop = DOORS.find(({ id }) => id === 'fog-lamp')!;
    const inFront = beside(shop, -0.68, 2.76);
    expect(isInDoorway(inFront.x, inFront.z)).toBe(true);
    const home = beside(CAREER_HOME, 0, 2);
    expect(isInDoorway(home.x, home.z)).toBe(false);
    const before = doorways();
    setOfficeDoorways([CAREER_HOME]);
    expect(doorways()).not.toBe(before);
    expect(isInDoorway(home.x, home.z)).toBe(true);
    const past = beside(CAREER_HOME, 2.2, 2);
    expect(isInDoorway(past.x, past.z)).toBe(false);
  });

  it('has no tree, lamp, bench or bin of the city in any of them', async () => {
    const catalogue: unknown = JSON.parse(
      new TextDecoder().decode(read('companies/companies.json')),
    );
    if (!isCompanyCatalogue(catalogue)) throw new Error('not a catalogue');
    setOfficeDoorways([...catalogue.buildings.map(({ door }) => door), CAREER_HOME]);
    expect(doorways().length).toBeGreaterThan(150);
    const { x, z } = await decodeFurniture(read('sf/furniture.bin').buffer);
    const inTheWay = [...x].flatMap((at, i) => (isInDoorway(at, z[i]!) ? [[at, z[i]!]] : []));
    expect(inTheWay).toEqual([]);
  });
});
