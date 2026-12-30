import { describe, expect, it } from 'vitest';

import { FLIGHTS, STANDBY } from './flights.js';
import { BAG, createJourney, createSearch, type TicketShelf } from './journey.js';

const some = (code: string): (typeof FLIGHTS)[number] => {
  const found = FLIGHTS.find((one) => one.code === code);
  if (found === undefined) throw new Error(code);
  return found;
};

function shelf(): TicketShelf & { readonly kept: Map<string, string> } {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
}

describe('a journey', () => {
  it('goes desk, officer, belt, arch, gate, and in no other order', () => {
    const journey = createJourney();
    expect(journey.check()).toBe(false);
    expect(journey.searched()).toBe(false);
    expect(journey.passArch()).toBe(false);
    expect(journey.board(STANDBY.gate)).toBe(false);
    journey.sell(STANDBY, 0);
    expect(journey.stage).toBe('ticketed');
    expect(journey.passArch()).toBe(false);
    expect(journey.board(STANDBY.gate)).toBe(false);
    expect(journey.check()).toBe(true);
    expect(journey.check()).toBe(false);
    expect(journey.searched()).toBe(true);
    expect(journey.passArch()).toBe(true);
    expect(journey.passArch()).toBe(false);
    expect(journey.stage).toBe('cleared');
    expect(journey.board('nowhere')).toBe(false);
    expect(journey.boarding).toBeNull();
    expect(journey.board(STANDBY.gate)).toBe(true);
    expect(journey.boarding).toBe(STANDBY.gate);
  });

  it('keeps the ticket but not the search when somebody goes home', () => {
    const journey = createJourney();
    journey.sell(STANDBY, 0);
    journey.check();
    journey.leave();
    expect(journey.stage).toBe('ticketed');
    expect(journey.flight).toBe(STANDBY);
  });

  it('uses the ticket up in the air', () => {
    const at = shelf();
    const journey = createJourney(at);
    journey.sell(some('RW 204'), 69);
    expect(at.kept.size).toBe(1);
    journey.fly();
    expect(journey.flight).toBeNull();
    expect(journey.stage).toBe('none');
    expect(journey.paid).toBe(0);
    expect(at.kept.size).toBe(0);
  });

  it('lets a pass nobody remembers selling through, and knows when one is lost', () => {
    const journey = createJourney();
    journey.carrying(true);
    expect(journey.check()).toBe(true);
    const other = createJourney();
    other.sell(STANDBY, 0);
    other.carrying(false);
    expect(other.lost).toBe(true);
    other.carrying(true);
    expect(other.lost).toBe(false);
  });

  it('is still booked after the page was closed, and only in the game it was paid in', () => {
    const at = shelf();
    createJourney(at, 'career').sell(STANDBY, 49);
    const again = createJourney(at, 'career');
    again.carrying(true);
    expect(again.flight).toBe(STANDBY);
    expect(again.paid).toBe(49);
    const free = createJourney(at, 'free');
    expect(free.paid).toBe(0);
    expect(free.isSold).toBe(false);
  });

  it('survives a shelf with nonsense on it', () => {
    const at = shelf();
    at.setItem('upstart.ticket.free', 'XX 999|-5');
    const journey = createJourney(at);
    expect(journey.isSold).toBe(false);
    expect(journey.paid).toBeGreaterThanOrEqual(0);
  });
});

describe('the fares', () => {
  it('always include one for somebody with nothing', () => {
    const journey = createJourney();
    expect(journey.price(STANDBY, 0)).toBe(0);
    expect(journey.price(STANDBY, STANDBY.dollars)).toBe(STANDBY.dollars);
    for (const flight of FLIGHTS) {
      if (flight !== STANDBY) expect(journey.price(flight, 0)).toBe(flight.dollars);
    }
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
