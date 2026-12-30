/** Where each of the twelve things stands in the hall. */

import type { PlaceBuilder } from '../places/place-builder.js';
import { drawWare } from './goods.js';
import { GROCERIES, type WareId } from './wares.js';

export interface Shelf {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Which way it faces: where somebody looking at it stands. */
  readonly turn: number;
}

const [TO_DOOR, TO_LEFT, TO_RIGHT] = [Math.PI, Math.PI / 2, -Math.PI / 2];

export const SHELVES: Readonly<Record<WareId, Shelf>> = Object.freeze({
  tomato: { x: 0, y: 1.24, z: 4.4, turn: TO_DOOR },
  avocado: { x: 2.35, y: 0.98, z: 4.12, turn: TO_DOOR },
  strawberries: { x: 3.65, y: 0.98, z: 4.12, turn: TO_DOOR },
  eggs: { x: 0, y: 1.24, z: 8.45, turn: TO_DOOR },
  olive: { x: -4, y: 1.13, z: 12.3, turn: TO_DOOR },
  sandwich: { x: -2.4, y: 1.13, z: 12.3, turn: TO_DOOR },
  cheese: { x: 1.5, y: 1.13, z: 12.3, turn: TO_DOOR },
  sourdough: { x: -6.28, y: 1.13, z: 8, turn: TO_LEFT },
  ice: { x: -6.2, y: 0.93, z: 11, turn: TO_LEFT },
  juice: { x: 6.2, y: 1.11, z: 4.1, turn: TO_RIGHT },
  oatMilk: { x: 6.2, y: 1.11, z: 6, turn: TO_RIGHT },
  wine: { x: 6.2, y: 1.11, z: 10.6, turn: TO_RIGHT },
});

/** The middle of the way to it: where somebody taking it has his feet. */
export function standAt(ware: WareId): { x: number; z: number } {
  const { x, z, turn } = SHELVES[ware];
  return { x: x + Math.sin(turn) * 0.85, z: z + Math.cos(turn) * 0.85 };
}

/** Everything that is still on its shelf, in room coordinates. */
export function drawShelved(b: PlaceBuilder, isGone: (ware: WareId) => boolean): void {
  for (const { id } of GROCERIES) {
    if (isGone(id)) continue;
    const { x, y, z, turn } = SHELVES[id];
    b.at(x, y, z, turn, () => {
      drawWare(b, id);
    });
  }
}
