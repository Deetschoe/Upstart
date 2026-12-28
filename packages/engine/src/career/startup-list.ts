/**
 * Every company on the map as a row of the phone: which of them, and in what order.
 *
 * What a company offers comes from the rules, and where it is from the catalogue. Nothing is
 * decided here except what is shown first.
 */

import type { MapPin } from '../ui/map-pins.js';
import { COMPANY_TYPES, type CompanyType } from './company-types.js';
import type { StartupOffer } from './contract.js';

export interface Startup extends StartupOffer {
  readonly name: string;
  readonly type: CompanyType;
  /** The company's own, for its sign. */
  readonly colour: string;
  /** The door it is behind, which it may share. */
  readonly pin: MapPin;
}

export type StartupOrder = 'near' | 'pay' | 'name';

export interface StartupWish {
  readonly text: string;
  readonly order: StartupOrder;
  readonly onlyHiring: boolean;
  /** None of them is all of them. */
  readonly types: readonly CompanyType[];
}

/** What somebody without a job wants to see: who is hiring, and the nearest of them first. */
export const FIRST_WISH: StartupWish = Object.freeze({
  text: '',
  order: 'near',
  onlyHiring: true,
  types: Object.freeze([]),
});

/** Doors that a map opens on. More would be a map of the whole city, fewer hardly a choice. */
const NEAREST_SHOWN = 8;
const LEAST_SPAN_M = 700;
/** So that no door is under the edge of the phone or its buttons. */
const ROOM_AROUND = 1.4;

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Without accents and capitals, so that a name is found the way it is typed. */
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export function awayFrom({ x, z }: Spot, { pin }: Startup): number {
  return Math.hypot(pin.x - x, pin.z - z);
}

/** Every word that was typed has to be somewhere in the name, the job or the kind of company. */
function says(startup: Startup, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const all = plain(`${startup.name} ${startup.role ?? ''} ${COMPANY_TYPES[startup.type]}`);
  return words.every((word) => all.includes(word));
}

export function listStartups(
  startups: readonly Startup[],
  wish: StartupWish,
  from: Spot,
): readonly Startup[] {
  const { order, onlyHiring, types } = wish;
  const words = plain(wish.text).split(/\s+/).filter(Boolean);
  const byName = (a: Startup, b: Startup): number => a.name.localeCompare(b.name, 'en');
  const byWay = (a: Startup, b: Startup): number => awayFrom(from, a) - awayFrom(from, b);
  const by: Readonly<Record<StartupOrder, (a: Startup, b: Startup) => number>> = {
    near: (a, b) => byWay(a, b) || byName(a, b),
    // Of two that pay the same, the shorter way is the better job.
    pay: (a, b) => b.payDollars - a.payDollars || byWay(a, b),
    name: byName,
  };
  return startups
    .filter(
      (one) =>
        (!onlyHiring || one.state === 'hiring') &&
        (types.length === 0 || types.includes(one.type)) &&
        says(one, words),
    )
    .sort(by[order]);
}

/** A look at the map that is worth opening it for: whoever looks, and the nearest doors to them. */
export function lookAtNearest(
  from: Spot,
  pins: readonly Spot[],
  aspect: number,
): { readonly x: number; readonly z: number; readonly spanM: number } {
  const awayM = ({ x, z }: Spot): number => Math.hypot(x - from.x, z - from.z);
  const near = [...pins].sort((a, b) => awayM(a) - awayM(b)).slice(0, NEAREST_SHOWN);
  const xs = [from.x, ...near.map(({ x }) => x)];
  const zs = [from.z, ...near.map(({ z }) => z)];
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minZ, maxZ] = [Math.min(...zs), Math.max(...zs)];
  return {
    x: (minX + maxX) / 2,
    z: (minZ + maxZ) / 2,
    spanM: Math.max(LEAST_SPAN_M, ROOM_AROUND * Math.max(maxX - minX, (maxZ - minZ) * aspect)),
  };
}

/** One pin a door, with only those behind it that are on the list. */
export function pinsOf(startups: readonly Startup[]): readonly MapPin[] {
  const doors = new Map<string, Startup[]>();
  for (const one of startups) {
    const there = doors.get(one.pin.id);
    if (there === undefined) doors.set(one.pin.id, [one]);
    else there.push(one);
  }
  return [...doors.values()].flatMap((there) => {
    const [first] = there;
    if (first === undefined) return [];
    return [
      {
        ...first.pin,
        name: there.length === 1 ? first.name : first.pin.name,
        within: there.map(({ name, type }) => ({ name, type })),
      },
    ];
  });
}
