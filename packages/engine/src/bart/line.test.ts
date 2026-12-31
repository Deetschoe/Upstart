import { describe, expect, it } from 'vitest';

import { AIRPORT, arrivals, callAt, DOORS_CLOSE_S, doorsAt, DWELL_S, EMBARCADERO, fareOf, firstAt, HALF_HOP_M, HALF_HOP_S, HEADWAY_S, hopS, isLast, nextStop, offsetAt, routeOf, speedAt, STATION_COUNT, tripOf, type Way } from './line.js'; // prettier-ignore

const WAYS: readonly Way[] = ['south', 'north'];

describe('the timetable', () => {
  it('has a train run from one stop to the next in the time a hop takes', () => {
    for (const way of WAYS) {
      for (let station = 0; station < STATION_COUNT; station += 1) {
        const next = nextStop(station, way);
        if (next === null) continue;
        expect(firstAt(next, way) - firstAt(station, way)).toBe(DWELL_S + hopS(station, next));
      }
    }
  });

  it('is the same for everybody at the same moment', () => {
    const now = Date.UTC(2026, 11, 31, 20, 15) / 1000;
    for (const way of WAYS) expect(callAt(4, way, now)).toEqual(callAt(4, way, now));
    expect(callAt(4, 'south', now + HEADWAY_S).run).toBe(callAt(4, 'south', now).run + 1);
  });

  it('never makes anybody wait longer than one headway', () => {
    for (let t = 0; t < HEADWAY_S; t += 0.5) {
      const [first] = arrivals(3, 'north', t, 1);
      expect(first?.inS).toBeLessThanOrEqual(HEADWAY_S);
      expect(first?.inS).toBeGreaterThanOrEqual(-DOORS_CLOSE_S);
    }
  });

  it('brings a train in gently and takes it away again', () => {
    expect(offsetAt(-HALF_HOP_S)).toBeCloseTo(-HALF_HOP_M);
    expect(offsetAt(0)).toBeCloseTo(0);
    expect(offsetAt(DWELL_S)).toBe(0);
    expect(offsetAt(DWELL_S + HALF_HOP_S)).toBeCloseTo(HALF_HOP_M);
    expect(offsetAt(-20)).toBeNull();
    expect(speedAt(5)).toBe(0);
    expect(speedAt(-HALF_HOP_S)).toBeCloseTo(speedAt(DWELL_S + HALF_HOP_S));
  });

  it('opens the doors only while it stands', () => {
    expect(doorsAt(-1)).toBe(0);
    expect(doorsAt(0)).toBe(0);
    expect(doorsAt(6)).toBe(1);
    expect(doorsAt(DWELL_S)).toBe(0);
  });

  it('knows where a rider is on the way', () => {
    const start = firstAt(4, 'south') + 7 * HEADWAY_S;
    expect(tripOf('south', 7, start + 1)).toEqual({ from: 4, to: 5, sinceS: 1 });
    expect(tripOf('south', 7, start + 20)?.from).toBe(4);
    expect(tripOf('south', 7, start + 33)?.from).toBe(5);
    expect(tripOf('north', 2, firstAt(0, 'north') + 2 * HEADWAY_S)?.to).toBeNull();
  });

  it('ends at the airport one way and at the bay the other', () => {
    expect(isLast(AIRPORT, 'south')).toBe(true);
    expect(isLast(EMBARCADERO, 'north')).toBe(true);
    expect(isLast(EMBARCADERO, 'south')).toBe(false);
    expect(Array.from({ length: 4 }, (_, n) => routeOf('north', n).name)).toContain('Berkeley/Richmond'); // prettier-ignore
    expect(routeOf('south', -3).name).toMatch(/SFO/);
  });
});

describe('the fares', () => {
  it('are small in the city and most to the airport, and the same both ways', () => {
    for (let a = 0; a < STATION_COUNT; a += 1) {
      for (let b = 0; b < STATION_COUNT; b += 1) {
        expect(fareOf(a, b)).toBe(fareOf(b, a));
        expect(fareOf(a, b)).toBeGreaterThanOrEqual(2);
        expect(fareOf(a, b)).toBeLessThanOrEqual(11);
        if (a < AIRPORT && b < AIRPORT) expect(fareOf(a, b)).toBeLessThanOrEqual(3);
      }
    }
    expect(fareOf(4, AIRPORT)).toBe(10);
  });
});
