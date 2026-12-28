import { describe, expect, it } from 'vitest';

import { FIRST_WISH, listStartups, lookAtNearest, pinsOf, type Startup } from './startup-list.js';

const HERE = { x: 0, z: 0 };

function startup(name: string, x: number, more: Partial<Startup> = {}): Startup {
  return {
    companyId: name,
    name,
    type: 'ai',
    colour: '#123456',
    state: 'hiring',
    role: 'Support agent',
    icon: 'talk',
    payDollars: 130,
    text: '',
    pin: { id: `building ${name}`, name: 'Tower', kind: 'company', x, z: 0 },
    ...more,
  };
}

const ALL = [
  startup('Zebra', 100),
  startup('Café Loop', 300, { payDollars: 320, role: 'Senior engineer', type: 'tools' }),
  startup('Acme', 200, { payDollars: 320, role: 'Senior engineer' }),
  startup('Mint', 50, { state: 'locked', payDollars: 500, type: 'money' }),
];
const names = (wish: Partial<typeof FIRST_WISH>): readonly string[] =>
  listStartups(ALL, { ...FIRST_WISH, ...wish }, HERE).map(({ name }) => name);

describe('what a map of them opens on', () => {
  it('has the player and the nearest eight in it, and not the ninth', () => {
    const pins = [900, 100, 200, 300, 400, 500, 600, 700, 5000].map((x) => ({ x, z: 0 }));
    const { x, z, spanM } = lookAtNearest(HERE, pins, 0.8);
    expect([x, z]).toEqual([450, 0]);
    expect(spanM).toBeGreaterThan(900);
    expect(spanM).toBeLessThan(2000);
  });

  it('is not a doorstep when the door is right here', () => {
    expect(lookAtNearest(HERE, [{ x: 5, z: 5 }], 0.8).spanM).toBe(700);
  });
});

describe('the list of startups', () => {
  it('begins with who is hiring, the nearest first', () => {
    expect(names({})).toEqual(['Zebra', 'Acme', 'Café Loop']);
  });

  it('sorts by pay with the shorter way first, and by name', () => {
    expect(names({ order: 'pay', onlyHiring: false })).toEqual([
      'Mint',
      'Acme',
      'Café Loop',
      'Zebra',
    ]);
    expect(names({ order: 'name' })).toEqual(['Acme', 'Café Loop', 'Zebra']);
  });

  it('finds a name without its accent, and by the job and the kind of company', () => {
    expect(names({ text: ' cafe' })).toEqual(['Café Loop']);
    expect(names({ text: 'senior AI' })).toEqual(['Acme']);
    expect(names({ text: 'nobody' })).toEqual([]);
  });

  it('filters by any of the kinds that are pressed', () => {
    expect(names({ types: ['money'] })).toEqual([]);
    expect(names({ types: ['money', 'tools'], onlyHiring: false })).toEqual(['Mint', 'Café Loop']);
  });

  it('makes one pin a door, named after who is alone behind it', () => {
    const pin = { id: 'building 1', name: 'Tower', kind: 'company' as const, x: 1, z: 2 };
    const pins = pinsOf([startup('A', 0, { pin }), startup('B', 0, { pin }), startup('C', 9)]);
    expect(pins.map(({ name, within }) => [name, within?.length])).toEqual([
      ['Tower', 2],
      ['C', 1],
    ]);
  });
});
