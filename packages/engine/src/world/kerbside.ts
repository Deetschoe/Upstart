/**
 * What stands along the kerbs of San Francisco between the lamps and the trees: fire hydrants,
 * parking meters and newspaper boxes.
 *
 * None of it is in the furniture file. A lamp or a litter bin there already knows where the kerb
 * is and which way the road lies, so these are put down in line with one, wherever there is room.
 * `chanceAt` belongs to the place, so they are always in the same spots.
 */

import { isPlanned } from '../civic/plaza-plan.js';
import { onFreeway } from '../crossing/plan.js';
import type { KnockKind } from '../gameplay/knock.js';
import { isByFreeway } from '../outer/freeways.js';
import { isInAPark } from '../outer/parks.js';
import { chanceAt, SF_FURNITURE, slotOf, type SfFurniture } from './sf-furniture.js';

export const KERBSIDE_KINDS = ['hydrant', 'meter', 'newsbox'] as const;
export type KerbsideKind = (typeof KERBSIDE_KINDS)[number] & KnockKind;

export interface KerbsideItem {
  readonly kind: KerbsideKind;
  readonly x: number;
  readonly z: number;
  /** Facing the road. */
  readonly headingRad: number;
}

export interface Kerbside {
  readonly items: readonly KerbsideItem[];
  /** Calls back with the place in `items` of everything within `radiusM`, roughly. */
  near(x: number, z: number, radiusM: number, use: (index: number) => void): void;
}

/** Of the lamps, how many have a hydrant a few steps along. */
const HYDRANTS = 0.3;
const HYDRANT_ALONG_M = 3.1;
/** Where there are bins there are shops, and where there are shops nobody parks for nothing. */
const METERS_ALONG_M: readonly number[] = [-14.6, -8.6, 5.4, 11.4];
const METERED = 0.62;
const NEWSBOXES = 0.45;
const NEWSBOX_ALONG_M = 1.05;
const NEWSBOX_APART_M = 0.62;
/** The kerb is not quite where the lamps are: a little further out from the road. */
const CLEAR_M = 0.75;
const TREE_CLEAR_M = 1.05;

const CELL_M = 32;

function cellOf(x: number, z: number): number {
  return (Math.floor(x / CELL_M) + 32_768) * 65_536 + Math.floor(z / CELL_M) + 32_768;
}

/** Whether anything of the file stands within arm's reach of a point. */
function isTaken(furniture: SfFurniture, x: number, z: number): boolean {
  const { squareM, minX, minZ, cols, rows, first } = furniture;
  const wideM = 2.4;
  const fromCol = Math.max(0, Math.floor((x - wideM - minX) / squareM));
  const toCol = Math.min(cols - 1, Math.floor((x + wideM - minX) / squareM));
  const fromRow = Math.max(0, Math.floor((z - wideM - minZ) / squareM));
  const toRow = Math.min(rows - 1, Math.floor((z + wideM - minZ) / squareM));
  for (let kind = 0; kind <= SF_FURNITURE.planter; kind += 1) {
    let clearM = CLEAR_M;
    if (kind <= SF_FURNITURE.palm) clearM = TREE_CLEAR_M;
    else if (kind === SF_FURNITURE.shelter) clearM = wideM;
    else if (kind === SF_FURNITURE.bench || kind === SF_FURNITURE.planter) clearM = 1.2;
    for (let row = fromRow; row <= toRow; row += 1) {
      for (let col = fromCol; col <= toCol; col += 1) {
        const slot = slotOf(furniture, kind, col, row);
        for (let i = first[slot]!; i < first[slot + 1]!; i += 1) {
          if (Math.hypot(furniture.x[i]! - x, furniture.z[i]! - z) < clearM) return true;
        }
      }
    }
  }
  return false;
}

/**
 * Puts it all down, by where the furniture is and nothing else. Whoever draws it still has to ask
 * the ground how high it is there, and leave out what has ended up in the mouth of a side street.
 */
export function planKerbside(furniture: SfFurniture): Kerbside {
  const items: KerbsideItem[] = [];
  const cells = new Map<number, number[]>();

  const near = (x: number, z: number, radiusM: number, use: (index: number) => void): void => {
    for (let i = Math.floor((x - radiusM) / CELL_M); i <= (x + radiusM) / CELL_M; i += 1) {
      for (let j = Math.floor((z - radiusM) / CELL_M); j <= (z + radiusM) / CELL_M; j += 1) {
        const cell = cells.get(cellOf(i * CELL_M, j * CELL_M));
        if (cell === undefined) continue;
        for (const index of cell) use(index);
      }
    }
  };

  const put = (kind: KerbsideKind, from: number, alongM: number): void => {
    const headingRad = furniture.headingRad[from]!;
    const x = furniture.x[from]! + Math.cos(headingRad) * alongM;
    const z = furniture.z[from]! - Math.sin(headingRad) * alongM;
    // The bins of Civic Center stand in the middle of a plaza, and those of a park along its
    // footpaths. Nobody parks there, nor on the freeway.
    let isFree =
      !isPlanned(x, z) &&
      !onFreeway(x, z) &&
      !isByFreeway(x, z) &&
      !isInAPark(x, z) &&
      !isTaken(furniture, x, z);
    near(x, z, 1, (index) => {
      const other = items[index]!;
      if (Math.hypot(other.x - x, other.z - z) < 0.6) isFree = false;
    });
    if (!isFree) return;
    const key = cellOf(x, z);
    const cell = cells.get(key);
    if (cell === undefined) cells.set(key, [items.length]);
    else cell.push(items.length);
    items.push({ kind, x, z, headingRad });
  };

  const { first, cols, rows, x, z } = furniture;
  for (const kind of [SF_FURNITURE.lamp, SF_FURNITURE.bin]) {
    const from = first[kind * cols * rows]!;
    const to = first[(kind + 1) * cols * rows]!;
    for (let i = from; i < to; i += 1) {
      const chance = chanceAt(x[i]!, z[i]!, 21);
      if (kind === SF_FURNITURE.lamp) {
        if (chance < HYDRANTS) put('hydrant', i, HYDRANT_ALONG_M);
        continue;
      }
      if (chance < METERED) for (const along of METERS_ALONG_M) put('meter', i, along);
      if (chanceAt(x[i]!, z[i]!, 22) < NEWSBOXES) {
        put('newsbox', i, NEWSBOX_ALONG_M);
        put('newsbox', i, NEWSBOX_ALONG_M + NEWSBOX_APART_M);
      }
    }
  }
  return { items, near };
}
