import { isCompanyCatalogue, OFFICE_TEMPLATES, type CompanyRecord } from '@upstart/shared';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { AT_WINDOW, BEDSIDE, buildFlat } from '../home/flat.js';
import type { Spot } from '../places/room-kit.js';
import { dice } from '../places/sheet.js';
import type { Blocker } from '../world/blockers.js';
import { elevatorStops } from './elevator-panel.js';
import { buildLobby, LOBBY_ARRIVAL, LOBBY_ELEVATOR } from './lobby.js';
import { staffOffice } from './office-people.js';
import { FROM_ELEVATOR, type CareerRoom } from './office-room.js';
import { companyReplies } from './office-talk.js';
import { layoutOffice } from './office-layout.js';
import { OFFICE_LOOKS } from './office-templates.js';
import { directoryLines, DIRECTORY_LINES, placesFor } from './office-signs.js';
import { buildOffice } from './offices.js';

const ORIGIN = Object.freeze({ x: 0, y: -120, z: 0 });
const MOST_TRIANGLES = 60_000;

const company = (over: Partial<CompanyRecord> = {}): CompanyRecord => ({
  id: 'mostly-harmless',
  name: 'Mostly Harmless',
  kind: 'invented',
  line: 'Batteries that apologise',
  audience: 'people with drones',
  industry: 'Hardware',
  size: '11-50',
  hiring: null,
  buildingId: 'b1',
  floor: 4,
  confidence: 'verified',
  sharedAddress: false,
  tier: 'featured',
  template: 'loft',
  colour: '#3f6f6a',
  desks: 12,
  people: 9,
  sources: [],
  withdrawn: false,
  ...over,
});
const building = {
  id: 'b1',
  name: '100 Test Street',
  address: '100 Test Street',
  floors: 30,
  door: { x: 0, z: 0, headingRad: 0 },
};

const triangles = (geometry: BufferGeometry | null): number =>
  (geometry?.getAttribute('position').count ?? 0) / 3;

const GRID_M = 0.1;
const BODY_M = 0.25;
/** Every spot a person can walk to from another, on a grid. */
function reachable(room: CareerRoom, from: Spot): (at: Spot, withinM: number) => boolean {
  const { width, depth } = room.size;
  const columns = Math.round(width / GRID_M);
  const rows = Math.round(depth / GRID_M);
  const solid = room.blockers.filter(({ maxY }) => maxY > ORIGIN.y + 0.4);
  const isFree = (x: number, z: number): boolean =>
    Math.abs(x) < width / 2 - BODY_M &&
    z > BODY_M &&
    z < depth - BODY_M &&
    !solid.some(
      (box: Blocker) =>
        x > box.minX - BODY_M &&
        x < box.maxX + BODY_M &&
        z > box.minZ - BODY_M &&
        z < box.maxZ + BODY_M,
    );
  const xOf = (column: number): number => (column + 0.5) * GRID_M - width / 2;
  const zOf = (row: number): number => (row + 0.5) * GRID_M;
  const seen = new Uint8Array(columns * rows);
  const start = Math.floor(from.z / GRID_M) * columns + Math.floor((from.x + width / 2) / GRID_M);
  const queue = [start];
  seen[start] = 1;
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const [column, row] = [next % columns, Math.floor(next / columns)];
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const [c, r] = [column + dc, row + dr];
      const index = r * columns + c;
      if (c < 0 || r < 0 || c >= columns || r >= rows || seen[index] === 1) continue;
      if (!isFree(xOf(c), zOf(r))) continue;
      seen[index] = 1;
      queue.push(index);
    }
  }
  return (at, withinM) => {
    const steps = Math.ceil(withinM / GRID_M);
    const column = Math.floor((at.x + width / 2) / GRID_M);
    const row = Math.floor(at.z / GRID_M);
    for (let r = Math.max(0, row - steps); r <= Math.min(rows - 1, row + steps); r += 1) {
      for (
        let c = Math.max(0, column - steps);
        c <= Math.min(columns - 1, column + steps);
        c += 1
      ) {
        const near = Math.hypot(xOf(c) - at.x, zOf(r) - at.z) < withinM;
        if (near && seen[r * columns + c] === 1) return true;
      }
    }
    return false;
  };
}

describe('offices', () => {
  it.each(OFFICE_TEMPLATES)('has as many desks in a %s as asked, from 2 to 40', (template) => {
    for (let desks = 0; desks <= 60; desks += 1) {
      const { desks: places, size } = layoutOffice(OFFICE_LOOKS[template], desks, dice(desks));
      expect(places).toHaveLength(Math.min(40, Math.max(2, desks)));
      expect(size.width * size.depth).toBeLessThan(480);
    }
  });

  it.each(OFFICE_TEMPLATES)(
    'builds a %s with a way from the elevator to every desk',
    (template) => {
      for (const desks of [2, 3, 4, 5, 7, 9, 12, 16, 20, 24, 25, 32, 40]) {
        const office = buildOffice(
          company({ id: `co-${String(desks)}`, template, desks }),
          ORIGIN,
          desks % 2 === 0,
        );
        expect(office.seats).toHaveLength(desks - 1);
        expect(triangles(office.body) + triangles(office.signs)).toBeLessThan(MOST_TRIANGLES);
        const canReach = reachable(office, FROM_ELEVATOR);
        expect(office.layout.desks.filter((desk) => !canReach(desk, 0.35))).toEqual([]);
        for (const spot of [...office.layout.reception, ...office.layout.lounge]) {
          expect(canReach(spot, 1.6)).toBe(true);
        }
      }
    },
  );

  it('makes two companies of one kind differ, and one company always the same', () => {
    const [one, again, other] = ['one', 'one', 'two'].map((id) =>
      buildOffice(company({ id }), ORIGIN, false).body.getAttribute('position').array.join(),
    );
    expect(again).toBe(one);
    expect(other).not.toBe(one);
  });

  it('fits a view of any height to a tower', () => {
    for (const floor of [1, 12, 60]) {
      const office = buildOffice(company({ template: 'tower', floor }), ORIGIN, false);
      expect(triangles(office.body)).toBeLessThan(MOST_TRIANGLES);
    }
  });
});

describe('the lobby and the flat at home', () => {
  it('can be walked through', () => {
    const lobby = buildLobby(building, ORIGIN, false);
    const inLobby = reachable(lobby, { x: 0, z: 0.95, headingRad: 0 });
    expect(inLobby({ ...LOBBY_ELEVATOR, headingRad: 0 }, 0.5)).toBe(true);
    expect(inLobby(LOBBY_ARRIVAL, 0.2)).toBe(true);
    for (const bed of ['good', 'plain', 'bad'] as const) {
      const canReach = reachable(buildFlat(bed, ORIGIN, 'night'), { x: 0, z: 0.95, headingRad: 0 });
      expect(canReach(BEDSIDE, 0.2)).toBe(true);
      expect(canReach(AT_WINDOW, 0.2)).toBe(true);
    }
  });
});

describe('what is said about a company', () => {
  const answers = (over: Partial<CompanyRecord>): string =>
    companyReplies(company(over))
      .flatMap(({ answer }) => answer)
      .join(' ');

  it('comes from its record', () => {
    expect(answers({ kind: 'real' })).toBe(
      "Batteries that apologise. It's for people with drones. I would check their website.",
    );
    expect(answers({ kind: 'real', hiring: true })).toContain('public listing');
  });

  it('can always be asked of somebody, whoever else is there', () => {
    const record = company({ desks: 2, people: 1 });
    const office = buildOffice(record, ORIGIN, false);
    const people = staffOffice(record, office, ORIGIN, null);
    expect(people.some(({ replies }) => replies?.length === 3)).toBe(true);
    expect(new Set(people.map(({ id }) => id)).size).toBe(people.length);
  });

  it('is about the freezers too in a lab, where whoever is at a bench wears a coat', () => {
    const record = company({ template: 'wet-lab', industry: 'Biotech', desks: 12, people: 9 });
    const people = staffOffice(record, buildOffice(record, ORIGIN, false), ORIGIN, null);
    const coats = people.filter(({ id }) => id.startsWith('lab'));
    expect(coats.length).toBeGreaterThan(1);
    expect(people.some(({ replies }) => replies?.length === 4)).toBe(true);
    expect(companyReplies(record).at(-1)?.answer.join(' ')).toMatch(/Minus eighty/);
    expect(companyReplies(company({}))).toHaveLength(3);
  });
});

describe('the names over the street doors', () => {
  it('leaves a name where it is painted, and paints only the new one', () => {
    expect(placesFor(['B', 'C', 'D'], ['A', 'B', 'C', null])).toEqual([1, 2, 0]);
    expect(placesFor(['A', 'A'], ['A', null, null, null])).toEqual([0, 1]);
    expect(placesFor([], ['A', null, null, null])).toEqual([]);
  });
});

describe('the lists', () => {
  const real = company({ id: 'real-one', name: 'Real One', kind: 'real', floor: 2 });
  const gone = company({ id: 'gone', name: 'Gone', withdrawn: true });

  it('says what is locked and why, and has no withdrawn company', () => {
    const stops = elevatorStops([company(), real, gone], null, (id) =>
      id === 'real-one' ? { open: true, missing: [] } : { open: false, missing: ['Ask Mara.'] },
    );
    expect(stops.map(({ name }) => name)).toEqual([
      'Lobby',
      'Real One',
      'Mostly Harmless (invented)',
    ]);
    expect(stops.map(({ refused }) => refused)).toEqual([
      'You are in the lobby.',
      null,
      'Ask Mara.',
    ]);
  });

  it('says how many did not fit on the wall', () => {
    const many = Array.from({ length: 20 }, (_, i) => company({ floor: i + 1 }));
    const lines = directoryLines(many);
    expect(lines).toHaveLength(DIRECTORY_LINES);
    expect(lines.at(-1)?.name).toBe('and 9 more, listed in the elevator');
  });

  it('is tested with a record of the real shape', () => {
    expect(
      isCompanyCatalogue({
        schemaVersion: 1,
        generated: '2026-01-01',
        buildings: [building],
        companies: [company()],
      }),
    ).toBe(true);
  });
});
