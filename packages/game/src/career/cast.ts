/**
 * Everybody the career talks about by name, and whose looks they borrow.
 *
 * `who` in a scene is a key in here. The office people of a company nobody wrote for come from
 * {@link FRONT_DESK}: made-up first names, dealt by the company's id, so the same person is at
 * the same desk every day and in every career.
 */

import type { CareerPerson } from '@upstart/engine';
import type { CompanyRecord } from '@upstart/shared';

import { roll } from './chance.js';

export interface Persona {
  /** Whose looks to draw. */
  readonly id: CareerPerson['id'];
  readonly name: string;
  readonly role: string;
}

export const CAST = Object.freeze({
  // Only ever on the phone.
  dolores: { id: 'nimby', name: 'Dolores', role: 'Runs the house' },
  mara: { id: 'mara', name: 'Mara', role: 'Dispatch, Piano By Noon' },
  desmond: { id: 'desmond', name: 'Desmond', role: 'Operations, and the keys' },
  june: { id: 'june', name: 'June', role: 'Runs the queue, Forty Unread' },
  colin: { id: 'office4', name: 'Colin', role: 'Support, on his second coffee' },
  priya: { id: 'priyaK', name: 'Priya', role: 'Finishes things, Friday Leftovers' },
  ines: { id: 'ines', name: 'Ines', role: 'Design, and saying no' },
  walt: { id: 'walt', name: 'Walt', role: 'Front desk, Tenor Grid' },
  kiko: { id: 'kiko', name: 'Kiko', role: 'Hardware, both hands full' },
  theo: { id: 'theo', name: 'Theo', role: 'Politely Busy, second week' },
  // Writes letters, on a telephone.
  gus: { id: 'gus', name: 'Gus', role: 'Bicycles, retired' },
  hana: { id: 'newcomer', name: 'Hana', role: 'Arrived this morning' },
} as const satisfies Readonly<Record<string, Persona>>);
export type PersonaKey = keyof typeof CAST;

/** Who is by the door of an invented company, and who else is about. */
export const OFFICE_CAST: Readonly<
  Record<string, { readonly front: PersonaKey; readonly desk?: PersonaKey }>
> = Object.freeze({
  'parcel-theory': { front: 'mara', desk: 'desmond' },
  'second-ticket': { front: 'june', desk: 'colin' },
  halfstack: { front: 'priya', desk: 'ines' },
  'tenor-grid': { front: 'walt' },
  'old-salt-robotics': { front: 'kiko' },
  'slow-lantern': { front: 'theo' },
});

const atTheDesk = (id: Persona['id'], name: string): Persona => ({ id, name, role: 'Front desk' });
const FRONT_DESK: readonly Persona[] = Object.freeze([
  atTheDesk('office1', 'Nadia'),
  atTheDesk('office2', 'Owen'),
  atTheDesk('office3', 'Farida'),
  atTheDesk('office5', 'Tess'),
  atTheDesk('office6', 'Jerome'),
  atTheDesk('office7', 'Mei'),
  atTheDesk('office8', 'Rafael'),
  atTheDesk('office9', 'Beth'),
  atTheDesk('office10', 'Stefan'),
  atTheDesk('office11', 'Amara'),
  atTheDesk('office12', 'Pete'),
]);

/** Whoever a message is from, by the name on it: "Mara", or "Nadia, Quiet Harbor". */
export function senderOf(from: string): Persona | null {
  const [name = from] = from.split(',');
  return [...Object.values<Persona>(CAST), ...FRONT_DESK].find((one) => one.name === name) ?? null;
}

const FRONT_KEY = 'front-';

/** Whoever decides about the player at this company, and the name their opinion is kept under. */
export function frontOf(company: CompanyRecord): Persona & { readonly key: string } {
  const known = OFFICE_CAST[company.id]?.front;
  if (known) return { ...CAST[known], key: known };
  const index = Math.floor(roll(0, 'front', company.id) * FRONT_DESK.length);
  const person = FRONT_DESK[index] ?? CAST.walt;
  return { ...person, key: `${FRONT_KEY}${company.id}` };
}

/** Whether an opinion kept under this name is that of somebody at a front desk. */
export function isAtFront(key: string): boolean {
  return key.startsWith(FRONT_KEY) || Object.values(OFFICE_CAST).some(({ front }) => front === key);
}

export function isPersonaKey(key: string): key is PersonaKey {
  return Object.hasOwn(CAST, key);
}
