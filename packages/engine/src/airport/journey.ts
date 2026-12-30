/**
 * How far somebody has got between the kerb and the plane. Rules only: no drawing, no DOM.
 *
 * A ticket is a boarding pass in the bag, or the airline's memory of having sold one, because a
 * pass can be thrown away or never fit. What was paid for is remembered between visits. Being
 * checked and cleared lasts until the player walks out of the building, as it would.
 */

import { flightByCode, STANDBY, type Flight } from './flights.js';

export type Stage = 'none' | 'ticketed' | 'checked' | 'searched' | 'cleared';

/** Where a ticket is kept. Anything that can remember one short word. */
export type TicketShelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** Bought with the money of one mode, and so not to be had back in another. */
export type TicketFor = 'free' | 'career' | 'story';

export interface Journey {
  readonly stage: Stage;
  /** What the pass is for. A pass nobody remembers selling is good for the cheapest seat. */
  readonly flight: Flight | null;
  /** A ticket was sold but the pass is not in the bag. */
  readonly lost: boolean;
  /** Bought, and not only a pass that turned up in the bag. */
  readonly isSold: boolean;
  /** Their bag has been through the machine before, so it goes through by itself. */
  readonly isKnown: boolean;
  /** The gate whose door is open to them, once the pass has been read there. */
  readonly boarding: string | null;
  /** Keeps up with the bag, which other things may empty. */
  carrying(hasPass: boolean): void;
  /** What a seat costs them. The cheapest is free to whoever cannot pay for any. */
  price(flight: Flight, dollars: number): number;
  /** What they paid for the ticket they are holding, given back when they change it. */
  readonly paid: number;
  sell(flight: Flight, paid: number): void;
  /** At the officer's desk. False without a pass to show. */
  check(): boolean;
  /** The bag has been through the machine. */
  searched(): boolean;
  /** Through the arch. True the first time. */
  passArch(): boolean;
  /** The pass is read at a gate. False at any other than its own, or before security. */
  board(gate: string): boolean;
  /** On the plane. The ticket is used up. */
  fly(): void;
  /** Out of the building. The ticket stays good: it waits. */
  leave(): void;
}

function remembered(
  shelf: TicketShelf | null,
  key: string,
): { flight: Flight; paid: number } | null {
  try {
    const [code = '', paid = ''] = (shelf?.getItem(key) ?? '').split('|');
    const flight = flightByCode(code);
    const dollars = Number(paid);
    // Never worth more than the fare, whatever has been written on it since.
    return flight === null
      ? null
      : { flight, paid: dollars > 0 ? Math.min(dollars, flight.dollars) : 0 };
  } catch {
    return null;
  }
}

export function createJourney(shelf: TicketShelf | null = null, mode: TicketFor = 'free'): Journey {
  const key = `upstart.ticket.${mode}`;
  const kept = remembered(shelf, key);
  let sold: Flight | null = kept?.flight ?? null;
  let paid = kept?.paid ?? 0;
  let hasPass = false;
  let isKnown = false;
  let boarding: string | null = null;
  let step: 0 | 1 | 2 | 3 = 0;

  function keep(): void {
    try {
      if (sold === null) shelf?.removeItem(key);
      else shelf?.setItem(key, `${sold.code}|${String(paid)}`);
    } catch {
      // Private windows have no room. The ticket is good for as long as this one is open.
    }
  }

  const flight = (): Flight | null => sold ?? (hasPass ? STANDBY : null);

  return {
    get stage() {
      if (step === 3) return 'cleared';
      if (step === 2) return 'searched';
      if (step === 1) return 'checked';
      return flight() === null ? 'none' : 'ticketed';
    },
    get flight() {
      return flight();
    },
    get lost() {
      return sold !== null && !hasPass;
    },
    get isSold() {
      return sold !== null;
    },
    get isKnown() {
      return isKnown;
    },
    get boarding() {
      return boarding;
    },
    get paid() {
      return paid;
    },
    carrying(has) {
      hasPass = has;
    },
    price: (one, dollars) => (one === STANDBY && dollars + paid < one.dollars ? 0 : one.dollars),
    sell(one, dollars) {
      sold = one;
      paid = dollars;
      boarding = null;
      keep();
    },
    check() {
      if (flight() === null || step !== 0) return false;
      step = 1;
      return true;
    },
    searched() {
      if (step !== 1) return false;
      step = 2;
      isKnown = true;
      return true;
    },
    passArch() {
      if (step !== 2) return false;
      step = 3;
      return true;
    },
    board(gate) {
      if (step !== 3 || flight()?.gate !== gate) return false;
      boarding = gate;
      return true;
    },
    fly() {
      sold = null;
      paid = 0;
      hasPass = false;
      boarding = null;
      step = 0;
      keep();
    },
    leave() {
      step = 0;
      boarding = null;
    },
  };
}

/** What is in the bag, as far as the machine can tell. */
export interface BagThing {
  readonly id: string;
  readonly name: string;
  /** Wanted out of the bag before it may go through. */
  readonly wanted: boolean;
  readonly said: string;
  /** What to do with something that may not fly. */
  readonly choices?: readonly {
    readonly name: string;
    readonly said: string;
    readonly eats?: boolean;
  }[];
}

export const BAG: readonly BagThing[] = Object.freeze([
  {
    id: 'laptop',
    name: 'Laptop',
    wanted: true,
    said: 'Laptops out. Thank you. Sorry, no: laptops in. It changed while you were bending down.',
  },
  {
    id: 'burrito',
    name: 'Burrito',
    wanted: true,
    said: 'Is this a burrito? It is showing up as furniture.',
    choices: [
      { name: 'Eat it now', said: 'Forty seconds. We timed it. Respect.', eats: true },
      { name: 'Give it up', said: 'It will go to a good home. Mine.' },
    ],
  },
  {
    id: 'water',
    name: 'Water, 3.5 oz',
    wanted: true,
    said: 'The limit is 3.4. This is how it starts.',
    choices: [
      { name: 'Drink it', said: 'Now you are the container. That is allowed.', eats: true },
      { name: 'Bin it', said: 'Goodbye, dangerous water.' },
    ],
  },
  {
    id: 'starter',
    name: 'Sourdough starter',
    wanted: false,
    said: 'It is alive, it has a name, and it flies as an emotional support bread.',
  },
  {
    id: 'chargers',
    name: 'Nine chargers',
    wanted: false,
    said: 'None of them fit anything. That is not a crime yet.',
  },
  {
    id: 'deck',
    name: 'Pitch deck',
    wanted: false,
    said: 'We put it through twice. There is nothing in it.',
  },
]);

export interface Search {
  readonly left: number;
  readonly done: boolean;
  readonly gone: ReadonlySet<string>;
  /** Picks something out. Returns what the officer says. */
  pick(id: string): BagThing | null;
  /** Settles something that needed a decision, or anything else that was wanted. */
  settle(id: string): void;
}

export function createSearch(bag: readonly BagThing[] = BAG): Search {
  const gone = new Set<string>();
  const left = (): number => bag.filter((thing) => thing.wanted && !gone.has(thing.id)).length;
  return {
    get left() {
      return left();
    },
    get done() {
      return left() === 0;
    },
    gone,
    pick(id) {
      const thing = bag.find((each) => each.id === id) ?? null;
      if (thing === null || gone.has(id)) return null;
      if (thing.wanted && thing.choices === undefined) gone.add(id);
      return thing;
    },
    settle(id) {
      if (bag.some((thing) => thing.id === id && thing.wanted)) gone.add(id);
    },
  };
}
