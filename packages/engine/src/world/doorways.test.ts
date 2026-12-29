import { readFileSync } from 'node:fs';

import { isCompanyCatalogue } from '@upstart/shared';
import { afterEach, describe, expect, it } from 'vitest';

import { HOME_DOOR } from '../home/site.js';
import { beside, DOORS } from '../places/doors.js';
import { doorways, isInDoorway, setOfficeDoorways } from './doorways.js';
import { decodeFurniture } from './sf-furniture.js';

const read = (path: string): Uint8Array<ArrayBuffer> =>
  new Uint8Array(readFileSync(new URL(`../../../../content/${path}`, import.meta.url)));

describe('the ways to the doors', () => {
  afterEach(() => {
    setOfficeDoorways([]);
  });

  /** On a pavement without a shop, where there is no door until there is an office. */
  const OFFICE = Object.freeze({ x: 454.139, z: -1900.318, headingRad: -2.9753 });

  it('has the shops and the way home from the start, and the offices once they are known', () => {
    const shop = DOORS.find(({ id }) => id === 'fog-lamp')!;
    const inFront = beside(shop, -0.68, 2.76);
    expect(isInDoorway(inFront.x, inFront.z)).toBe(true);
    const home = beside(HOME_DOOR, 0, 2);
    expect(isInDoorway(home.x, home.z)).toBe(true);
    const office = beside(OFFICE, 0, 2);
    expect(isInDoorway(office.x, office.z)).toBe(false);
    const before = doorways();
    setOfficeDoorways([OFFICE]);
    expect(doorways()).not.toBe(before);
    expect(isInDoorway(office.x, office.z)).toBe(true);
    const past = beside(OFFICE, 2.2, 2);
    expect(isInDoorway(past.x, past.z)).toBe(false);
  });

  it('has no tree, lamp, bench or bin of the city in any of them', async () => {
    const catalogue: unknown = JSON.parse(
      new TextDecoder().decode(read('companies/companies.json')),
    );
    if (!isCompanyCatalogue(catalogue)) throw new Error('not a catalogue');
    setOfficeDoorways(catalogue.buildings.map(({ door }) => door));
    expect(doorways().length).toBeGreaterThan(150);
    const { x, z } = await decodeFurniture(read('sf/furniture.bin').buffer);
    const inTheWay = [...x].flatMap((at, i) => (isInDoorway(at, z[i]!) ? [[at, z[i]!]] : []));
    expect(inTheWay).toEqual([]);
  });
});
