/**
 * How far somebody has got between the kerb and the gate. Rules only: no drawing, no DOM.
 *
 * A ticket is a boarding pass in the bag, or the airline's memory of having sold one, because a
 * pass can be thrown away or never fit. Being checked and cleared lasts until the player walks
 * out of the building, as it would.
 */

export interface Fare {
  readonly to: string;
  readonly flight: string;
  readonly dollars: number;
  readonly line: string;
}

export const FARES: readonly Fare[] = Object.freeze([
  {
    to: 'Tokyo',
    flight: 'KA 001',
    dollars: 189,
    line: 'Eleven hours. Plus however long this takes.',
  },
  {
    to: 'New York',
    flight: 'KA 014',
    dollars: 149,
    line: 'They also think they invented bagels and grit.',
  },
  { to: 'Paris', flight: 'KA 089', dollars: 175, line: 'Same fog, better coat.' },
  {
    to: 'Mexico City',
    flight: 'KA 110',
    dollars: 129,
    line: 'The burritos there are called something else.',
  },
  { to: 'Honolulu', flight: 'KA 300', dollars: 159, line: 'Sunny. We have seen photographs.' },
  {
    to: 'Los Angeles (why)',
    flight: 'KA 405',
    dollars: 59,
    line: 'No judgement. It is on the form.',
  },
  {
    to: 'Shenzhen',
    flight: 'KA 996',
    dollars: 996,
    line: 'Nine to nine, six days a week, non-stop.',
  },
]);

export const STANDBY: Fare = Object.freeze({
  to: 'Standby',
  flight: 'KA 000',
  dollars: 0,
  line: 'You stand. We are by.',
});

export type Stage = 'none' | 'ticketed' | 'checked' | 'searched' | 'cleared';

export interface Journey {
  readonly stage: Stage;
  /** Where to, or `null` when there is a pass but nobody remembers selling it. */
  readonly destination: string | null;
  /** A ticket was sold but the pass is not in the bag. */
  readonly lost: boolean;
  /** Keeps up with the bag, which other things may empty. */
  carrying(hasPass: boolean): void;
  sell(fare: Fare): void;
  /** At the officer's desk. False without a pass to show. */
  check(): boolean;
  /** The bag has been through the machine. */
  searched(): boolean;
  /** Through the arch. True the first time. */
  passArch(): boolean;
  /** Out of the building. The ticket stays good: nothing has left. */
  leave(): void;
}

export function createJourney(): Journey {
  let destination: string | null = null;
  let hasPass = false;
  let step: 0 | 1 | 2 | 3 = 0;

  const ticketed = (): boolean => hasPass || destination !== null;

  return {
    get stage() {
      if (step === 3) return 'cleared';
      if (step === 2) return 'searched';
      if (step === 1) return 'checked';
      return ticketed() ? 'ticketed' : 'none';
    },
    get destination() {
      return destination;
    },
    get lost() {
      return destination !== null && !hasPass;
    },
    carrying(has) {
      hasPass = has;
    },
    sell(fare) {
      destination = fare.to;
    },
    check() {
      if (!ticketed() || step !== 0) return false;
      step = 1;
      return true;
    },
    searched() {
      if (step !== 1) return false;
      step = 2;
      return true;
    },
    passArch() {
      if (step !== 2) return false;
      step = 3;
      return true;
    },
    leave() {
      step = 0;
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

/** The number on the board for wherever the ticket says. */
export function flightTo(destination: string | null): string {
  return FARES.find(({ to }) => to === destination)?.flight ?? STANDBY.flight;
}
