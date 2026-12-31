import { describe, expect, it } from 'vitest';

import type { StoryStorage } from '../gameplay/story-save.js';
import {
  emptyGarage,
  parseGarage,
  withHaggle,
  withOwned,
  withoutOwned,
  type OwnedVehicle,
} from './garage-save.js';
import { kerbNear } from './kerb.js';
import { createLedger } from './market-desk.js';
import { answerTo, dayOfCard, listingsOn, offersFor, resaleOf } from './market.js';
import { FOR_SALE, USED_LOOK_FROM, USED_MODELS, usedModelOf } from './used-models.js';

const NOBODY: ReadonlySet<string> = new Set();
const SEEDS = [1, 7, 4242, 99_991];

describe('the catalogue', () => {
  it('has at least ten cars and six bicycles, each its own', () => {
    const bicycles = FOR_SALE.filter(({ kind }) => kind === 'cyclist');
    expect(bicycles.length).toBeGreaterThanOrEqual(6);
    expect(FOR_SALE.length - bicycles.length).toBeGreaterThanOrEqual(10);
    expect(new Set(USED_MODELS.map(({ id }) => id)).size).toBe(USED_MODELS.length);
  });

  it('is told apart by a number that fits on the wire, and that ordinary traffic never has', () => {
    for (const model of USED_MODELS) {
      expect(usedModelOf(model.look)).toBe(model);
      expect(model.look).toBeLessThanOrEqual(0xffff);
    }
    expect(usedModelOf(996)).toBeNull();
    expect(usedModelOf(USED_LOOK_FROM - 1)).toBeNull();
  });
});

describe('the adverts', () => {
  it('are the same for the same day and change as days go by', () => {
    for (const seed of SEEDS) {
      const keys = (day: number): string[] => listingsOn(day, seed, NOBODY).map(({ key }) => key);
      expect(keys(3)).toEqual(keys(3));
      expect(keys(3)).not.toEqual(keys(6));
    }
  });

  it('always leave something to look at, one seller and one corner each', () => {
    for (const seed of SEEDS) {
      for (let day = 0; day < 60; day += 1) {
        const list = listingsOn(day, seed, NOBODY);
        expect(list.length).toBeGreaterThanOrEqual(5);
        expect(new Set(list.map(({ seller }) => seller.person)).size).toBe(list.length);
        expect(new Set(list.map(({ corner }) => corner)).size).toBe(list.length);
      }
    }
  });

  it('stay where they are for as long as they are up', () => {
    for (const seed of SEEDS) {
      const first = new Map<string, Partial<ReturnType<typeof listingsOn>[number]>>();
      for (let day = 0; day < 200; day += 1) {
        for (const { key, corner, seller, asking, lowest } of listingsOn(day, seed, NOBODY)) {
          const now = { corner, seller, asking, lowest };
          expect(now).toEqual(first.get(key) ?? now);
          first.set(key, now);
        }
      }
    }
  });

  it('do not move when the player buys one of them', () => {
    const all = listingsOn(4, 7, NOBODY);
    const [bought] = all;
    if (bought === undefined) throw new Error('nothing for sale');
    const rest = listingsOn(4, 7, new Set([bought.model.id]));
    expect(rest).toEqual(all.slice(1));
  });

  it('have a car for under two hundred dollars from the first morning on', () => {
    for (const seed of SEEDS) {
      for (let day = 0; day < 9; day += 1) {
        const cars = listingsOn(day, seed, NOBODY).filter(({ model }) => model.kind !== 'cyclist');
        expect(Math.min(...cars.map(({ asking }) => asking))).toBeLessThan(200);
      }
    }
  });

  it('do not offer what the player has', () => {
    const list = listingsOn(2, 5, new Set(['beige']));
    expect(list.some(({ model }) => model.id === 'beige')).toBe(false);
  });
});

describe('an offer', () => {
  const [listing] = listingsOn(0, 7, NOBODY);
  if (listing === undefined) throw new Error('nothing for sale');

  it('is taken at the price, met half way below it, and refused far below it', () => {
    expect(answerTo(listing, listing.asking).kind).toBe('yes');
    expect(answerTo(listing, listing.lowest).dollars).toBe(listing.lowest);
    const counter = answerTo(listing, Math.floor(listing.lowest * 0.8));
    expect(counter.kind).toBe('counter');
    expect(counter.dollars).toBeGreaterThanOrEqual(listing.lowest);
    expect(counter.dollars).toBeLessThanOrEqual(listing.asking);
    expect(counter.says).toContain(String(counter.dollars));
    const no = answerTo(listing, Math.floor(listing.lowest * 0.5));
    expect(no).toMatchObject({ kind: 'no', dollars: listing.asking });
  });

  it('ends with the price itself', () => {
    expect(offersFor(listing).at(-1)).toBe(listing.asking);
  });

  it('is never got back whole', () => {
    for (const { id, dollars } of FOR_SALE) {
      expect(resaleOf(id, dollars)).toBeLessThan(dollars);
      expect(resaleOf(id, dollars)).toBeGreaterThan(0);
      expect(resaleOf(id, 20)).toBeLessThan(20);
    }
  });
});

describe('the days of the story', () => {
  it('are read off the card', () => {
    expect(dayOfCard('Friday 1 January, morning')).toBe(0);
    expect(dayOfCard('Monday 1 February, evening')).toBe(31);
    expect(dayOfCard('some day')).toBeNull();
  });

  it('go on after New Year', () => {
    expect(dayOfCard('Friday 31 December, evening')).toBe(364);
    expect(dayOfCard('Saturday 1 January, morning')).toBe(365);
    expect(dayOfCard('Tuesday 29 February, morning')).toBe(365 + 59);
    expect(dayOfCard('Monday 1 January, morning')).toBe(365 + 366);
  });
});

describe('the garage', () => {
  const beige: OwnedVehicle = { model: 'beige', paid: 140, x: 1, y: 2, z: 3, headingRad: 0.5 };

  it('comes back as it was saved', () => {
    let garage = withOwned(emptyGarage(9, 4), beige);
    garage = withHaggle(garage, { key: 'a', offer: 5, kind: 'no', dollars: 9, says: 'No.' });
    garage = withHaggle(garage, { key: 'a', offer: 9, kind: 'yes', dollars: 9, says: 'Yes.' });
    expect(garage.haggles).toHaveLength(1);
    expect(parseGarage(JSON.stringify(garage))).toEqual(garage);
    expect(withoutOwned(garage, 'beige').owned).toHaveLength(0);
  });

  it('keeps one of each and drops what makes no sense', () => {
    const text = JSON.stringify({
      seed: 1,
      since: 0,
      day: 2,
      owned: [beige, beige, { model: 'spaceship' }, null, { ...beige, model: 'farm', x: null }],
      deal: { key: 'x', model: 'spaceship', dollars: 1 },
      haggles: [3],
    });
    expect(parseGarage(text)).toEqual({
      seed: 1,
      since: 0,
      day: 2,
      owned: [beige],
      deal: null,
      taken: [],
      haggles: [],
    });
    expect(parseGarage('{')).toBeNull();
    expect(parseGarage('{"seed":"no"}')).toBeNull();
  });
});

describe('the books of the market', () => {
  const shelf = (): { readonly texts: Map<string, string> } & StoryStorage => {
    const texts = new Map<string, string>();
    return {
      texts,
      getItem: (key) => texts.get(key) ?? null,
      setItem: (key, text) => void texts.set(key, text),
    };
  };
  const at = { x: 1, y: 2, z: 3, headingRad: 0 };

  it('take one offer for an advert, and keep to what was said', () => {
    const ledger = createLedger(shelf(), 'g', 5);
    ledger.setDay(3);
    const [listing] = ledger.listings();
    if (listing === undefined) throw new Error('nothing for sale');
    const first = ledger.offer(listing, listing.lowest);
    expect(first.kind).toBe('yes');
    expect(ledger.offer(listing, 5)).toEqual(first);
    expect(ledger.priceOf(listing)).toBe(listing.lowest);
  });

  it('hand a vehicle over once, and are still right after a reload', () => {
    const storage = shelf();
    const ledger = createLedger(storage, 'g', 5);
    ledger.setDay(0);
    const listing = ledger.listings().find(({ model }) => model.id === 'beige');
    if (listing === undefined) throw new Error('no first car');
    ledger.agree(listing);
    expect(ledger.garage.deal?.key).toBe(listing.key);
    ledger.bought(listing, 100, at);
    expect(ledger.garage.deal).toBeNull();
    expect(ledger.listings().some(({ model }) => model.id === 'beige')).toBe(false);
    const again = createLedger(storage, 'g', 77);
    again.setDay(0);
    expect(again.garage.owned).toEqual([{ model: 'beige', paid: 100, ...at }]);
    const back = again.sold('beige');
    expect(back).toBeGreaterThan(0);
    expect(back).toBeLessThan(100);
    expect(again.sold('beige')).toBe(0);
    expect(again.listings().some(({ key }) => key === listing.key)).toBe(false);
    expect(createLedger(storage, 'g', 5).garage.taken).toEqual([listing.key]);
  });

  it('are empty when the story begins again on the very same day', () => {
    const storage = shelf();
    const online = createLedger(storage, 'online', 5);
    const ledger = createLedger(storage, 'story', 5);
    for (const one of [online, ledger]) {
      one.setDay(0);
      const [listing] = one.listings();
      if (listing === undefined) throw new Error('nothing for sale');
      one.bought(listing, 100, at);
    }
    ledger.startOver(9);
    ledger.setDay(0);
    expect(ledger.garage.owned).toEqual([]);
    expect(createLedger(storage, 'story', 5).garage.owned).toEqual([]);
    expect(createLedger(storage, 'online', 5).garage.owned).toHaveLength(1);
  });

  it('keep an advert for whoever said they would come, for two days', () => {
    const ledger = createLedger(shelf(), 'g', 5);
    ledger.setDay(0);
    ledger.setDay(20);
    const listing = ledger.listings().find(({ sinceDays }) => sinceDays >= 2);
    if (listing === undefined) throw new Error('nothing old for sale');
    ledger.agree(listing);
    ledger.setDay(22);
    expect(ledger.listings().some(({ key }) => key === listing.key)).toBe(true);
    ledger.setDay(23);
    expect(ledger.garage.deal).toBeNull();
  });

  it('keep what was bought in December when it is January', () => {
    const ledger = createLedger(shelf(), 'g', 5);
    ledger.setDay(dayOfCard('Friday 31 December, evening') ?? 0);
    const [listing] = ledger.listings();
    if (listing !== undefined) ledger.bought(listing, 50, at);
    ledger.setDay(dayOfCard('Saturday 1 January, morning') ?? 0);
    expect(ledger.garage.owned).toHaveLength(1);
  });

  it('are empty again when the calendar goes back', () => {
    const ledger = createLedger(shelf(), 'g', 5);
    ledger.setDay(8);
    const [listing] = ledger.listings();
    if (listing !== undefined) ledger.bought(listing, 50, at);
    expect(ledger.garage.owned).toHaveLength(1);
    ledger.setDay(4);
    expect(ledger.garage.owned).toHaveLength(0);
  });
});

describe('a place at the kerb', () => {
  /** One street, ten metres wide, going east. */
  const street = { isRoad: (_x: number, z: number): boolean => Math.abs(z) <= 5 };
  const half = { long: 2.3, wide: 0.9 };

  it('is on the road, along it, and against its edge', () => {
    const spot = kerbNear(street, 0, 20, half);
    if (spot === null) throw new Error('no place');
    expect(Math.abs(Math.sin(spot.headingRad))).toBeCloseTo(1);
    expect(Math.abs(spot.z)).toBeGreaterThan(3);
    expect(Math.abs(spot.z) + half.wide).toBeLessThanOrEqual(5);
    // Out is off the road.
    expect(street.isRoad(spot.x, spot.z + spot.outZ * 2)).toBe(false);
  });

  it('is not where something stands already, and is nowhere without a road', () => {
    const first = kerbNear(street, 0, 0, half);
    const isTaken = (x: number, z: number): boolean =>
      first !== null && Math.hypot(x - first.x, z - first.z) < 4;
    const second = kerbNear({ ...street, isTaken }, 0, 0, half);
    expect(second).not.toBeNull();
    expect(second).not.toEqual(first);
    expect(kerbNear({ isRoad: () => false }, 0, 0, half)).toBeNull();
  });
});
