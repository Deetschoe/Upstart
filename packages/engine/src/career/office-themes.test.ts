import { readFileSync } from 'node:fs';

import { COMPANY_TRADES, isCompanyCatalogue, type CompanyRecord } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import { PERSON_IDS } from '../people/cast-ids.js';
import type { Blocker } from '../world/blockers.js';
import { BRANDS } from './office-brands.js';
import { accentOf, styleOf, type Style } from './office-themes.js';
import { buildOffice, lookOf } from './offices.js';

const ORIGIN = Object.freeze({ x: 0, y: -120, z: 0 });
const MOST_TRIANGLES = 60_000;

const file: unknown = JSON.parse(
  readFileSync(new URL('../../../../content/companies/companies.json', import.meta.url), 'utf8'),
);
if (!isCompanyCatalogue(file)) throw new Error('not a catalogue');

/** Every company with its place in its building, as the elevator has them. */
const placed = file.buildings.flatMap(({ id }) =>
  file.companies
    .filter(({ buildingId, withdrawn }) => buildingId === id && !withdrawn)
    .sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name))
    .map((company, neighbour) => ({ company, neighbour })),
);

/** What somebody sees first when the elevator opens. */
const seen = (company: CompanyRecord, { palette, hero, lounge, art }: Style): string => {
  const { screen } = lookOf(company, styleOf(company, 0));
  const back = screen === 'bench' ? 'hoods' : hero;
  return [palette.accent, palette.wall, palette.feature, back, lounge[0], art[0]].join(' ');
};

describe('the look of the companies', () => {
  it('knows every trade there is, and only people who are in the cast', () => {
    const trades = new Set<string>();
    for (const { company, neighbour } of placed) {
      const { trade, staff } = styleOf(company, neighbour);
      trades.add(trade);
      // A laboratory brings its people with its template.
      if (trade !== 'lab') expect(staff.length, trade).toBeGreaterThan(0);
      for (const id of staff) expect(PERSON_IDS).toContain(id);
    }
    expect([...trades].filter((trade) => !COMPANY_TRADES.some((one) => one === trade))).toEqual([]);
  });

  it('has something of their own for the best known, each in a colour of its own', () => {
    const ids = Object.keys(BRANDS);
    expect(ids.length).toBeGreaterThanOrEqual(25);
    for (const id of ids) {
      expect(placed.find(({ company }) => company.id === id)?.company.kind).toBe('real');
    }
    const colours = ids.map((id) => {
      const accent = BRANDS[id]?.palette?.accent ?? 0;
      const { wall, feature } = BRANDS[id]?.palette ?? { wall: 0, feature: 0 };
      return [accent, wall, feature].join();
    });
    expect(new Set(colours).size).toBe(ids.length);
  });

  it('never has two floors of a building look the same', () => {
    const there = new Map<string, string>();
    for (const { company, neighbour } of placed) {
      const key = `${company.buildingId} ${seen(company, styleOf(company, neighbour))}`;
      expect(there.get(key), `${company.id} looks like`).toBeUndefined();
      there.set(key, company.id);
    }
  });

  it('gives the elevator, the lobby and the sign one colour', () => {
    for (const { company, neighbour } of placed) {
      expect(accentOf(company, neighbour)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('builds every floor of the city, with nobody standing in the furniture', () => {
    for (const { company, neighbour } of placed) {
      const office = buildOffice(company, ORIGIN, false, neighbour);
      const triangles = [office.body, office.signs, office.moving?.geometry].reduce(
        (sum, geometry) => sum + (geometry?.getAttribute('position').count ?? 0) / 3,
        0,
      );
      expect(triangles, company.id).toBeLessThan(MOST_TRIANGLES);
      const { width, depth } = office.size;
      for (const { spot, seated } of office.posts) {
        expect(Math.abs(spot.x), company.id).toBeLessThan(width / 2 - 0.2);
        expect(spot.z, company.id).toBeLessThan(depth - 0.2);
        expect(spot.z, company.id).toBeGreaterThan(1);
        if (seated) continue;
        const inside = office.blockers.filter(
          ({ minX, maxX, minZ, maxZ }: Blocker) =>
            spot.x > minX + 0.02 &&
            spot.x < maxX - 0.02 &&
            spot.z > minZ + 0.02 &&
            spot.z < maxZ - 0.02,
        );
        expect(inside, `${company.id} at ${String(spot.x)} ${String(spot.z)}`).toEqual([]);
      }
      for (const geometry of [office.body, office.signs, office.moving?.geometry]) {
        geometry?.dispose();
      }
    }
  }, 120_000);

  it('has a tournament at Discord, with room to get at the free pad', () => {
    const discord = placed.find(({ company }) => company.id === 'discord');
    if (discord === undefined) throw new Error('no Discord');
    const { arena, size, blockers, posts } = buildOffice(discord.company, ORIGIN, true, 0);
    if (arena === undefined) throw new Error('no tournament');
    expect(arena.screen.z).toBeLessThan(size.depth);
    expect(posts).toHaveLength(4);
    const { x, z } = arena.pad;
    expect(
      blockers.filter((box) => x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ),
    ).toEqual([]);
  });

  it('hangs a satellite at Planet', () => {
    const planet = placed.find(({ company }) => company.id === 'planet');
    if (planet === undefined) throw new Error('no Planet');
    const { moving, size } = buildOffice(planet.company, ORIGIN, false, 0);
    expect(moving?.at.y).toBeLessThan(size.height);
    expect(moving?.pose(15).turnRad).toBeCloseTo(Math.PI / 2);
  });
});
