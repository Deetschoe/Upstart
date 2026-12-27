import { describe, expect, it } from 'vitest';

import { FLIGHTS } from './hall-mesh.js';
import { BAG, createJourney, createSearch, FARES, flightTo, STANDBY } from './journey.js';

describe('a journey', () => {
  it('goes desk, officer, belt, arch, and in no other order', () => {
    const journey = createJourney();
    expect(journey.check()).toBe(false);
    expect(journey.searched()).toBe(false);
    expect(journey.passArch()).toBe(false);
    journey.sell(STANDBY);
    expect(journey.stage).toBe('ticketed');
    expect(journey.passArch()).toBe(false);
    expect(journey.check()).toBe(true);
    expect(journey.check()).toBe(false);
    expect(journey.searched()).toBe(true);
    expect(journey.passArch()).toBe(true);
    expect(journey.passArch()).toBe(false);
    expect(journey.stage).toBe('cleared');
  });

  it('keeps the ticket but not the search when somebody goes home', () => {
    const journey = createJourney();
    journey.sell(STANDBY);
    journey.check();
    journey.leave();
    expect(journey.stage).toBe('ticketed');
    expect(journey.destination).toBe('Standby');
  });

  it('lets a pass nobody remembers selling through, and knows when one is lost', () => {
    const journey = createJourney();
    journey.carrying(true);
    expect(journey.check()).toBe(true);
    const other = createJourney();
    other.sell(STANDBY);
    expect(other.lost).toBe(true);
    other.carrying(true);
    expect(other.lost).toBe(false);
  });
});

describe('the fares', () => {
  it('always include one that costs nothing', () => {
    expect(STANDBY.dollars).toBe(0);
  });

  it('put every ticket on a flight of its own', () => {
    const numbers = [...FARES, STANDBY].map(({ flight }) => flight);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(flightTo('Honolulu')).toBe('KA 300');
    expect(flightTo(null)).toBe(STANDBY.flight);
  });

  it('sell the flights on the departures board', () => {
    const board = new Set(FLIGHTS.map(({ code }) => code));
    for (const { flight } of FARES) expect(board).toContain(flight);
  });
});

describe('the bag', () => {
  it('is finished when the wanted things are dealt with, and only then', () => {
    const search = createSearch();
    for (const thing of BAG) search.pick(thing.id);
    expect(search.done).toBe(false);
    for (const thing of BAG) if (thing.choices !== undefined) search.settle(thing.id);
    expect(search.done).toBe(true);
  });

  it('never takes the sourdough', () => {
    const search = createSearch();
    search.pick('starter');
    search.settle('starter');
    expect(search.gone.has('starter')).toBe(false);
  });
});
