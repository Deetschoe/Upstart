/**
 * The cafés there are, and where in the city each of them wants to be.
 *
 * A slot is only a name and a neighbourhood. What makes it a café is its plan file,
 * `cafes/<id>.ts`, which is found by its name and fetched when the player comes near; where the
 * door is was worked out by `scripts/places/place-cafes.mjs`. A slot without a plan file has no
 * front, no pin and no door, so a café can be left out by leaving its file out.
 */

import type { WorldKind } from '../runtime/world-layer.js';
import type { CafePlan } from './cafe-plan.js';

export interface CafeSlot {
  readonly id: string;
  readonly name: string;
  readonly world: WorldKind;
  /** The placement script looks for a wall outwards from here. */
  readonly near: { readonly x: number; readonly z: number };
  /** How much wall the front covers, which is also `front.width` in the plan. */
  readonly frontM: number;
}

const slot = <Id extends string>(
  id: Id,
  name: string,
  world: WorldKind,
  x: number,
  z: number,
  frontM: number,
): CafeSlot & { readonly id: Id } =>
  Object.freeze({ id, name, world, near: Object.freeze({ x, z }), frontM });

export const CAFE_SLOTS = Object.freeze([
  // The story's own café. Its door is in `gameplay/place-sites.ts`, because chapters lead to it.
  slot('cafe', 'Cold Start', 'mission', -206, 1603, 8.2),
  // Three round the corner from where free roam begins.
  slot('fog-lamp', 'Fog Lamp', 'city', 634, -2258, 6.4),
  slot('switchback', 'Switchback Coffee', 'city', 700, -2180, 6.4),
  slot('dial-up', 'Dial-Up', 'city', 560, -2330, 6.4),
  slot('paper-moon', 'Paper Moon Books', 'mission', -247, 1700, 6.4),
  slot('dulce-hora', 'Dulce Hora', 'mission', -60, 1700, 6.4),
  slot('terrarium', 'Terrarium', 'city', -458, 311, 6.4),
  slot('low-tide', 'Low Tide', 'city', -1557, -2300, 6.4),
  slot('quiet-car', 'Quiet Car', 'city', 2100, 250, 6.4),
  slot('gallery-nine', 'Gallery Nine', 'city', 1560, -855, 6.4),
  slot('night-shift', 'Night Shift', 'city', -20, -633, 6.4),
  // A spare one, further out.
  slot('nine-lives', 'Nine Lives', 'city', -2250, 1032, 6.4),
] as const);

export type CafeId = (typeof CAFE_SLOTS)[number]['id'];

const FILES = import.meta.glob<{ readonly CAFE_PLAN: CafePlan }>('./cafes/*.ts');
const fileOf = (id: CafeId): string => `./cafes/${id === 'cafe' ? 'cold-start' : id}.ts`;

export const hasPlan = (id: CafeId): boolean => fileOf(id) in FILES;

/** The café itself, or `null` when nobody has built it. */
export async function loadCafePlan(id: CafeId): Promise<CafePlan | null> {
  const load = FILES[fileOf(id)];
  return load === undefined ? null : (await load()).CAFE_PLAN;
}
