/**
 * Everything written in or on a company's building: the names over the street doors, the list in
 * the lobby and the sign in the office. One picture and one material for all of it, painted again
 * when the player goes somewhere else, because only one lobby or office is ever on show.
 */

import type { CompanyRecord } from '@upstart/shared';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  MeshBasicMaterial,
  SRGBColorSpace,
} from 'three';

import { fill, SANS, write } from '../places/sheet.js';
import { NAME_PAINT, paintInside, paintMark, type DoorMark } from './entrance-marks.js';

/** Said wherever a real company is shown. The same words as in `docs/CAREER.md`. */
export const REAL_COMPANY_NOTE =
  'The company is real. This office, its people and its work are invented.';

const SHEET_PX = 1024;
/** Names over street doors that fit on the picture, and so the most doors drawn at once. */
export const STREET_SIGNS = 4;

interface Region {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
type Place = 0 | 1 | 2 | 3;
export type SignName = 'office' | 'directory' | 'inside' | `street${Place}` | `mark${Place}`;

const street = (index: number): Region => ({
  x: (index % 2) * 512,
  y: Math.floor(index / 2) * 64,
  w: 512,
  h: 64,
});
/** The plate across the pavement that goes with each name, a hair apart so none bleeds. */
const mark = (index: number): Region => ({
  x: 642 + (index % 2) * 192,
  y: 360 + Math.floor(index / 2) * 220,
  w: 188,
  h: 216,
});
const STREET_NAMES = Object.freeze(['street0', 'street1', 'street2', 'street3'] as const);
const MARK_NAMES = Object.freeze(['mark0', 'mark1', 'mark2', 'mark3'] as const);
const REGIONS: Readonly<Record<SignName, Region>> = Object.freeze({
  street0: street(0),
  street1: street(1),
  street2: street(2),
  street3: street(3),
  office: { x: 0, y: 136, w: 1024, h: 216 },
  directory: { x: 0, y: 360, w: 638, h: 656 },
  mark0: mark(0),
  mark1: mark(1),
  mark2: mark(2),
  mark3: mark(3),
  inside: { x: 642, y: 802, w: 284, h: 216 },
});

const STREET_FONT = `600 36px ${SANS}`;
/** Written once while the city loads: the first word in a font waits for the font itself. */
const EVERY_LETTER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 &.,-'";

/** Metres across for a metre up, so nothing is stretched. */
export function shapeOf(name: SignName): number {
  return REGIONS[name].w / REGIONS[name].h;
}

/** Turned by `yaw`, its bottom edge centred on the point. As `PlaceBuilder.panel`. */
export interface SignSpot {
  readonly name: SignName;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly w: number;
}

export function buildSigns(spots: readonly SignSpot[]): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const { name, x, y, z, yaw, w } of spots) {
    const region = REGIONS[name];
    const h = w / shapeOf(name);
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    for (const [across, up] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const out = (across - 0.5) * w;
      positions.push(x + out * cos, y + up * h, z - out * sin);
      uvs.push(
        (region.x + across * region.w) / SHEET_PX,
        1 - (region.y + (1 - up) * region.h) / SHEET_PX,
      );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.computeBoundingSphere();
  return geometry;
}

/** One line of the list in the lobby. */
export interface DirectoryLine {
  readonly floor: string;
  readonly name: string;
}

const LINE_PX = 38;
const FIRST_LINE_PX = 118;
/** What fits above the note about real companies. */
export const DIRECTORY_LINES = 12;

/** The list as it is painted. The elevator has everybody; past this the wall says how many. */
export function directoryLines(
  companies: readonly Pick<CompanyRecord, 'name' | 'floor' | 'kind'>[],
): readonly DirectoryLine[] {
  const mixed = companies.some(({ kind }) => kind === 'real');
  const lines = companies.map(({ name, floor, kind }) => ({
    floor: String(floor),
    // Next to a real one, or the note under the list would be about both.
    name: mixed && kind === 'invented' ? `${name} (invented)` : name,
  }));
  if (lines.length <= DIRECTORY_LINES) return lines;
  const kept = lines.slice(0, DIRECTORY_LINES - 1);
  const more = lines.length - kept.length;
  return [...kept, { floor: '', name: `and ${String(more)} more, listed in the elevator` }];
}

/** What is painted for one street door. */
export interface StreetSign {
  readonly name: string;
  readonly mark: DoorMark;
  readonly hex: number;
  readonly night: boolean;
}

export interface PaintedSign {
  readonly name: SignName;
  readonly mark: SignName;
}

export interface Signs {
  readonly material: MeshBasicMaterial;
  /** Paints what is new among the doors nearby and says where on the picture each one is. */
  street(doors: readonly StreetSign[]): readonly PaintedSign[];
  /** In the colour of the room, which the catalogue leaves to us. */
  office(company: CompanyRecord, colour: string): void;
  directory(building: string, companies: readonly CompanyRecord[], colour: string): void;
  dispose(): void;
}

/**
 * Which of the places on the picture each name goes to. A name that is up already keeps its
 * place, so walking on to the next door paints one name and not all four.
 */
export function placesFor(
  names: readonly string[],
  written: readonly (string | null)[],
): readonly number[] {
  const places = names.map((name, index) =>
    names.indexOf(name) === index ? written.indexOf(name) : -1,
  );
  const free = written.map((_, place) => place).filter((place) => !places.includes(place));
  return places.map((place) => (place >= 0 ? place : (free.shift() ?? 0)));
}

export function createSigns(): Signs {
  const canvas = document.createElement('canvas');
  canvas.width = SHEET_PX;
  canvas.height = SHEET_PX;
  const c = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  // Lit by themselves: these are what the player is looking for after dark.
  const material = new MeshBasicMaterial({ map: texture });
  material.name = 'company-signs';

  /** Paints one region, and nothing outside it. */
  const paint = (name: SignName, draw: (brush: NonNullable<typeof c>, at: Region) => void) => {
    if (c === null) return;
    const at = REGIONS[name];
    c.save();
    c.beginPath();
    c.rect(at.x, at.y, at.w, at.h);
    c.clip();
    c.translate(at.x, at.y);
    draw(c, at);
    c.restore();
    texture.needsUpdate = true;
  };

  const writeName = (place: SignName, text: string, night: boolean): void => {
    const { plate, letters } = NAME_PAINT[night ? 'night' : 'day'];
    paint(place, (brush, { w, h }) => {
      fill(brush, plate, 0, 0, w, h);
      write(brush, text, w / 2, h / 2 + 2, {
        font: STREET_FONT,
        colour: letters,
        align: 'center',
        max: w - 36,
      });
    });
  };
  const written: (string | null)[] = STREET_NAMES.map(() => null);
  writeName('street0', EVERY_LETTER, false);
  paint('inside', (brush, { w, h }) => {
    paintInside(brush, w, h);
  });

  return {
    material,
    street(doors): readonly PaintedSign[] {
      const shown = doors.slice(0, STREET_SIGNS);
      const keys = shown.map(({ name, mark: shape, hex, night }) =>
        [name, shape, hex, night].join(' '),
      );
      return placesFor(keys, written).map((place, index) => {
        const at = {
          name: STREET_NAMES[place] ?? 'street0',
          mark: MARK_NAMES[place] ?? 'mark0',
        } as const;
        const door = shown[index];
        const key = keys[index] ?? null;
        if (door === undefined || written[place] === key) return at;
        writeName(at.name, door.name, door.night);
        paint(at.mark, (brush, { w, h }) => {
          paintMark(brush, w, h, door.mark, door.hex);
        });
        written[place] = key;
        return at;
      });
    },
    office({ name, kind }, colour): void {
      paint('office', (brush, { w, h }) => {
        const real = kind === 'real';
        fill(brush, '#f5f2ea', 0, 0, w, h);
        fill(brush, colour, 0, 0, 22, h);
        write(brush, name, w / 2 + 11, real ? 88 : h / 2, {
          font: `700 92px ${SANS}`,
          colour: '#20242c',
          align: 'center',
          max: w - 90,
        });
        if (!real) return;
        write(brush, REAL_COMPANY_NOTE, w / 2 + 11, 178, {
          font: `500 29px ${SANS}`,
          colour: '#4a505c',
          align: 'center',
          max: w - 60,
        });
      });
    },
    directory(building, companies, colour): void {
      paint('directory', (brush, { w, h }) => {
        fill(brush, '#20242c', 0, 0, w, h);
        write(brush, building, 34, 52, { font: `700 38px ${SANS}`, colour: '#fff', max: w - 68 });
        fill(brush, colour, 34, 82, w - 68, 6);
        fill(brush, colour, 0, 0, 12, h);
        directoryLines(companies).forEach((line, index) => {
          const y = FIRST_LINE_PX + index * LINE_PX;
          write(brush, line.floor, 34, y, { font: `700 26px ${SANS}`, colour: '#d9b25c' });
          write(brush, line.name, 92, y, {
            font: `500 26px ${SANS}`,
            colour: '#f1f3f7',
            max: w - 126,
          });
        });
        if (!companies.some(({ kind }) => kind === 'real')) return;
        // Two lines, because one that fits across could not be read from the middle of the room.
        const [first = '', second = ''] = REAL_COMPANY_NOTE.split(/(?<=\.) /);
        const small = { font: `500 21px ${SANS}`, colour: '#b9c0cc', max: w - 68 };
        write(brush, first, 34, h - 54, small);
        write(brush, second, 34, h - 26, small);
      });
    },
    dispose(): void {
      material.dispose();
      texture.dispose();
    },
  };
}
