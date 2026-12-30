import { describe, expect, it } from 'vitest';

import {
  AIRLINES, boardOf, CITIES, clockOf, departureOf, FLIGHTS, flightsTo, STANDBY,
} from './flights.js'; // prettier-ignore
import { postcard } from './postcards.js';

const HOUR_MS = 3_600_000;
const NOON = Date.UTC(2026, 5, 10, 19);

describe('the timetable', () => {
  it('goes to every place on the list, from its own gate, under its own number', () => {
    expect(CITIES.length).toBe(9);
    for (const { id } of CITIES) expect(flightsTo(id).length).toBeGreaterThan(0);
    expect(new Set(FLIGHTS.map(({ code }) => code)).size).toBe(FLIGHTS.length);
    expect(new Set(FLIGHTS.map(({ gate }) => gate)).size).toBe(FLIGHTS.length);
  });

  it('has airlines that stay at home and airlines that do not', () => {
    const abroad = new Set(
      FLIGHTS.filter(({ to }) => to.international).map(({ airline }) => airline.id),
    );
    const home = new Set(
      FLIGHTS.filter(({ to }) => !to.international).map(({ airline }) => airline.id),
    );
    expect(Object.keys(AIRLINES).some((id) => home.has(id as never) && !abroad.has(id as never))).toBe(true); // prettier-ignore
    expect(Object.keys(AIRLINES).some((id) => !home.has(id as never) && abroad.has(id as never))).toBe(true); // prettier-ignore
  });

  it('always has a next plane, whatever the time', () => {
    for (let h = 0; h < 24; h += 0.25) {
      for (const flight of FLIGHTS) {
        const { inMin, atMin, status } = departureOf(flight, NOON + h * HOUR_MS);
        expect(inMin).toBeLessThanOrEqual(flight.everyMin);
        expect(inMin).toBeGreaterThan(-10);
        expect(atMin).toBeGreaterThanOrEqual(0);
        expect(atMin).toBeLessThan(1440);
        expect(status === 'DEPARTED').toBe(inMin <= 0);
      }
    }
  });

  it('holds the plane for whoever has a seat on it', () => {
    for (let h = 0; h < 24; h += 0.25) {
      expect(departureOf(STANDBY, NOON + h * HOUR_MS, true).status).toBe('BOARDING');
    }
  });

  it('puts the soonest first, and says the time as people do', () => {
    const board = boardOf(FLIGHTS, NOON, null).map(({ inMin }) => inMin);
    expect(board).toEqual([...board].sort((a, b) => a - b));
    expect([0, 65, 720, 1439].map(clockOf)).toEqual([
      '12:00 AM',
      '1:05 AM',
      '12:00 PM',
      '11:59 PM',
    ]);
  });

  it('has a picture of everywhere it goes, that can be on a page twice', () => {
    for (const { id } of CITIES) {
      expect(postcard(id, 'one')).toMatch(/^<svg/);
      const ids = (text: string): string[] =>
        [...text.matchAll(/ id="([^"]+)"/g)].map(([, it]) => it ?? '');
      for (const it of ids(postcard(id, 'one'))) expect(ids(postcard(id, 'two'))).not.toContain(it);
    }
  });
});
