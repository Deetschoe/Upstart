import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { createStreetBook } from './street-book.js';

const FILE = fileURLToPath(new URL('../../../../content/sf/street-names.txt', import.meta.url));
const text = readFileSync(FILE, 'utf8');
const south = readFileSync(FILE.replace('.txt', '-south.txt'), 'utf8');
const started = performance.now();
const book = createStreetBook(`${text}\n${south}`);
const tookMs = performance.now() - started;

const namesAt = (x: number, z: number): string[] =>
  book.near(x, z, 20).map(({ street }) => street.name);
const corner = (a: string, b: string): { x: number; z: number } | undefined =>
  book.corners.find(({ arms }) =>
    [a, b].every((name) => arms.some(({ street }) => street.name === name)),
  );

describe('the names of the streets', () => {
  it('are small enough to be fetched at the start', () => {
    expect(text.length).toBeLessThan(102_400);
    expect(south.length).toBeLessThan(40_000);
  });
  it('are ready in the blink of an eye', () => {
    expect(tookMs).toBeLessThan(400);
  });
  it('know Mission Street and what it crosses', () => {
    expect(namesAt(-47, 1545)).toContain('Mission St');
    expect(namesAt(-47, 1545)).toContain('16th St');
  });
  it('know the city from the ocean to the Bay', () => {
    for (const [a, b] of [
      ['Judah St', '46th Ave'],
      ['Beach St', 'The Embarcadero'],
      ['Geary Blvd', '25th Ave'],
      ['20th St', 'Connecticut St'],
      ['Haight St', 'Ashbury St'],
      ['24th St', 'Mission St'],
      ['Dolores St', '18th St'],
      ['Cortland Ave', 'Mission St'],
      ['Taraval St', '28th Ave'],
      ['3rd St', 'Palou Ave'],
      ['Mission St', 'Geneva Ave'],
      ['Ocean Ave', 'Plymouth Ave'],
      ['Leland Ave', 'Bayshore Blvd'],
      ['3rd St', 'Gilman Ave'],
      ['Sagamore St', 'Plymouth Ave'],
    ] as const) {
      expect(corner(a, b), `${a} and ${b}`).toBeDefined();
    }
  });
  it('count a divided street once at each corner', () => {
    const { x, z } = corner('Market St', 'Church St') ?? { x: 0, z: 0 };
    expect(book.cornersNear(x, z, 20)).toHaveLength(1);
  });
  it('have no corner with a freeway', () => {
    expect(book.corners.some(({ arms }) => arms.some(({ street }) => street.isFreeway))).toBe(
      false,
    );
    expect(book.streets.filter(({ isFreeway }) => isFreeway).map(({ name }) => name)).toEqual([
      '1',
      '101',
      '280',
      '80',
    ]);
  });
  it('keep a street that goes on into the far south one street', () => {
    const named = book.streets.map(({ name }) => name);
    expect(new Set(named).size).toBe(named.length);
    expect(namesAt(-250, 4105)).toContain('Mission St');
  });
  it('name the park one stands in', () => {
    expect(book.placeAt(-5000, 1300)).toBe('Golden Gate Park');
    expect(book.placeAt(-1366, 281)).toBe('Alamo Square');
    expect(book.placeAt(350, 3950)).toBe('Bernal Heights Park');
    expect(book.placeAt(347, 6810)).toBe('McLaren Park');
    expect(book.placeAt(-2322, 5932)).toBe('Balboa Park');
    expect(book.placeAt(-47, 1545)).toBeNull();
  });
});
