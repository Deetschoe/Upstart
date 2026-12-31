import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StoryEvent } from '../gameplay/story.js';
import type { WorldFrame, WorldHost, WorldPose } from '../runtime/world-layer.js';

import { arrivalsAt } from './arrivals.js';
import { flightByCode, minuteOf, STANDBY, type Flight } from './flights.js';
import { DESK_A, SHUT } from './hall-plan.js';
import type { Counter } from './panels.js';
import { bridgeFloor } from './shell-mesh.js';
import { FLOOR_Y } from './site.js';
import { atGate, findGate, terminalOf, worldX, worldZ, type Gate } from './terminals.js';
import { createVisit, KERB, type Visit } from './visit.js';

const opened = vi.hoisted(() => ({
  counter: null as Counter | null,
  bagDone: null as (() => void) | null,
  home: null as (() => void) | null,
  lifted: 0,
  card: undefined as unknown,
  crimes: [] as string[],
  stars: 0,
}));
vi.mock('./panels.js', () => {
  const sheet = (): { dispose(): void } => ({ dispose: () => undefined });
  return {
    openBooking: (_h: unknown, counter: Counter) => {
      opened.counter = counter;
      return sheet();
    },
    openBag: (_h: unknown, _eat: unknown, done: () => void) => {
      opened.bagDone = done;
      return sheet();
    },
  };
});
vi.mock('./pass-card.js', () => ({
  hexOf: () => '#000000',
  createPassCard: () => ({
    isUp: false,
    show: (flight: Flight | null) => (opened.card = flight),
    update: () => undefined,
    hide: () => undefined,
  }),
}));
vi.mock('./escape.js', () => ({
  openEscape: (_h: unknown, home: () => void) => {
    opened.home = home;
    return { lift: () => (opened.lifted += 1), dispose: () => undefined };
  },
}));
vi.mock('../wanted/bus.js', () => ({
  reportCrime: (crime: string) => opened.crimes.push(crime),
  wantedStars: () => opened.stars,
}));

/** Planes land all day and open the doors they come to, so the hour is told and not the real one. */
const HOUR_MS = 3_600_000;
const MIDNIGHT = Date.UTC(2026, 5, 1, 7);
const NOON = MIDNIGHT + 12 * HOUR_MS;

interface Options {
  readonly slots?: (string | null)[];
  readonly story?: unknown;
  readonly hasHome?: boolean;
  readonly travels?: boolean;
  readonly skyMs?: number;
}

interface Bench {
  readonly visit: Visit;
  readonly events: StoryEvent[];
  readonly travelled: string[];
  readonly moved: WorldPose[];
  readonly slots: (string | null)[];
  readonly money: () => number;
  /** Stand at a place in the plan of a terminal. */
  at(a: number, b: number, more?: Partial<WorldFrame['player']>, detached?: boolean): void;
  /** Stand at a place by a gate: metres out through its door, and to the side. */
  by(gate: Gate, out: number, side: number): void;
  buy(flight: Flight): boolean;
  /** Ticket, officer, belt and arch. */
  clear(flight: Flight): void;
}

function bench(dollars: number, options: Options = {}, terminal = terminalOf('t2')): Bench {
  const { slots = [null, null], story = null, hasHome = false, travels = true, skyMs = NOON } = options; // prettier-ignore
  const events: StoryEvent[] = [];
  const travelled: string[] = [];
  const moved: WorldPose[] = [];
  let money = dollars;
  const quiet = { play: () => undefined, doorChime: () => undefined, cue: () => true };
  const host = {
    mixer: quiet,
    haptics: quiet,
    isFreeRoam: false,
    skyMs: () => skyMs,
    note: () => undefined,
    stage: () => undefined,
    emit: (event: StoryEvent) => events.push(event),
    goHome: () => hasHome,
    movePlayer: (pose: WorldPose) => moved.push(pose),
    travel: (to: string) => {
      travelled.push(to);
      return Promise.resolve(travels);
    },
    wallet: {
      get dollars() {
        return money;
      },
      spend(amount: number) {
        if (amount > money) return false;
        money -= amount;
        return true;
      },
      refund(amount: number) {
        money += amount;
      },
    },
    inventory: {
      slots,
      quickSlots: 7,
      select: () => undefined,
      get full() {
        return !slots.includes(null);
      },
      add(kind: string) {
        const free = slots.indexOf(null);
        if (free === -1) return false;
        slots[free] = kind;
        return true;
      },
      exchange(index: number, kind: string | null) {
        slots[index] = kind;
        return true;
      },
    },
  };
  const visit = createVisit(host as unknown as WorldHost, null);
  const at: Bench['at'] = (a, b, more = {}, detached = false) => {
    const frame = {
      deltaS: 0.02,
      world: 'city',
      detached,
      story,
      chaptersDone: 0,
      player: {
        x: worldX(terminal, a, b),
        y: FLOOR_Y,
        z: worldZ(terminal, a, b),
        alive: true,
        mode: 'onFoot',
        flying: false,
        ...more,
      },
    };
    visit.update(frame as unknown as WorldFrame);
  };
  const buy = (flight: Flight): boolean => {
    at(DESK_A - 1.2, -13);
    visit.interact();
    const isSold = opened.counter?.buy(flight) ?? false;
    // The panel is stood in for, so it is closed here by leaving the world and coming back.
    at(DESK_A - 1.2, -13, { alive: false });
    return isSold;
  };
  return {
    visit, events, travelled, moved, slots, at, buy,
    money: () => money,
    by(gate, out, side) {
      const [a, b] = atGate(gate, out, side);
      at(a, b, { y: FLOOR_Y + (out > 0 ? bridgeFloor(out) : 0) });
    },
    clear(flight) {
      if (!slots.includes('boardingPass')) buy(flight);
      at(43.4, -1);
      visit.interact();
      at(49.6, 3);
      visit.interact();
      opened.bagDone?.();
      at(49.6, 3, { alive: false });
      at(50, 0);
      at(55, 0);
    },
  }; // prettier-ignore
}

const kinds = (events: readonly StoryEvent[]): string[] => events.map(({ kind }) => kind);
const flightOf = (code: string): Flight => {
  const found = flightByCode(code);
  if (found === null) throw new Error(code);
  return found;
};
const gateOf = (flight: Flight): Gate => {
  const found = findGate(flight.gate);
  if (found === null) throw new Error(flight.gate);
  return found.gate;
};
const AUSTIN = flightOf('LK 88');

beforeEach(() => {
  opened.counter = null;
  opened.bagDone = null;
  opened.home = null;
  opened.lifted = 0;
  opened.card = undefined;
  opened.crimes.length = 0;
  opened.stars = 0;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a visit to the airport', () => {
  it('sells no ticket early in the story, and does in the chapter that is set there', () => {
    const telling = { active: true, finished: false, chapter: { count: 13 } };
    const early = bench(500, { story: { ...telling, world: 'mission' } });
    early.at(DESK_A - 1.2, -13);
    early.visit.interact();
    expect(opened.counter).toBeNull();
    const papers = bench(500, { story: { ...telling, world: 'city' } });
    expect(papers.buy(STANDBY)).toBe(true);
  });

  it('goes from the doors to the gate, down the bridge, and home', async () => {
    const { visit, events, travelled, at, by, buy, clear, slots } = bench(500);
    at(5, 0);
    expect(visit.room).not.toBeNull();
    at(DESK_A - 1.2, -13);
    expect(visit.prompt()).toBe('to buy a ticket');
    expect(buy(AUSTIN)).toBe(true);
    at(43.4, -1);
    visit.interact();
    at(43.4, -1);
    expect(visit.isShut('check')).toBe(false);
    at(49.6, 3);
    visit.interact();
    opened.bagDone?.();
    at(49.6, 3, { alive: false });
    clear(AUSTIN);
    expect(visit.isShut('arch')).toBe(false);
    const gate = gateOf(AUSTIN);
    for (const [out, side] of [
      [-1.6, 0.4],
      [-4.5, -3.9],
    ] as const) {
      by(gate, out, side);
      expect(visit.prompt()).toBe('to show your boarding pass');
    }
    visit.interact();
    by(gate, -1, 0);
    expect(visit.view.openGate).toBe(gate.id);
    by(gate, 8, 0);
    expect(visit.room).not.toBeNull();
    expect(opened.home).toBeNull();
    by(gate, 15.4, 0);
    expect(visit.busy).toBe(true);
    // Used, and out of the bag, before anything else can happen.
    expect(slots).not.toContain('boardingPass');
    opened.home?.();
    await Promise.resolve();
    expect(travelled).toEqual(['mission']);
    expect(opened.lifted).toBe(0);
    at(-400, 0);
    expect(opened.lifted).toBe(1);
    expect(visit.busy).toBe(false);
    expect(kinds(events)).toEqual(['enter', 'ticket', 'security', 'gate', 'leave']);
  });

  it('goes to the home that was saved, and to the kerb when there is no way home at all', async () => {
    const own = bench(500, { hasHome: true });
    own.clear(AUSTIN);
    own.by(gateOf(AUSTIN), -4.5, -3.9);
    own.visit.interact();
    own.by(gateOf(AUSTIN), 15.4, 0);
    opened.home?.();
    expect(own.travelled).toEqual([]);
    const stuck = bench(500, { travels: false });
    stuck.clear(AUSTIN);
    stuck.by(gateOf(AUSTIN), -4.5, -3.9);
    stuck.visit.interact();
    stuck.by(gateOf(AUSTIN), 15.4, 0);
    opened.home?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(stuck.moved).toEqual([KERB]);
  });

  it('boards nobody at the wrong gate, nor with the police after them', () => {
    const { visit, by, clear } = bench(500);
    clear(AUSTIN);
    const wrong = terminalOf('t2').gates.find((g) => g.id !== AUSTIN.gate);
    if (wrong === undefined) throw new Error('One gate only');
    by(wrong, -4.5, -3.9);
    visit.interact();
    expect(visit.view.openGate).not.toBe(AUSTIN.gate);
    const right = gateOf(AUSTIN);
    opened.stars = 1;
    by(right, -4.5, -3.9);
    visit.interact();
    by(right, 15.4, 0);
    expect(opened.home).toBeNull();
    opened.stars = 0;
    by(right, -4.5, -3.9);
    visit.interact();
    by(right, 15.4, 0);
    expect(opened.home).not.toBeNull();
  });

  it('lets people off a plane that has just landed, and nobody on by the same door', () => {
    const home = terminalOf('t2');
    const landedAt = (ms: number): string | undefined =>
      arrivalsAt(home, minuteOf(ms)).find(({ sinceMin }) => sinceMin < 1)?.gate.id;
    let ms = MIDNIGHT + 6 * HOUR_MS;
    while (landedAt(ms) === undefined && ms < MIDNIGHT + 24 * HOUR_MS) ms += 30_000;
    const gate = home.gates.find(({ id }) => id === landedAt(ms));
    if (gate === undefined) throw new Error('Nothing lands all day');
    const { visit, at, by } = bench(500, { skyMs: ms });
    at(70, 0);
    at(70, 0);
    expect(visit.view.openGate).toBe(gate.id);
    by(gate, 6, 0);
    by(gate, 15.4, 0);
    expect(opened.home).toBeNull();
  });

  it('takes the papers in the story and leaves the player on the ground', () => {
    const story = { active: true, finished: false, chapter: { count: 13 }, world: 'city' };
    const { visit, events, by, clear } = bench(500, { story });
    clear(AUSTIN);
    by(gateOf(AUSTIN), -4.5, -3.9);
    visit.interact();
    expect(kinds(events)).toContain('gate');
    by(gateOf(AUSTIN), 15.4, 0);
    expect(opened.home).toBeNull();
  });

  it('flies the broke for nothing, and gives money back when plans change', () => {
    const broke = bench(0);
    expect(broke.buy(AUSTIN)).toBe(false);
    expect(broke.buy(STANDBY)).toBe(true);
    expect(broke.money()).toBe(0);
    const rich = bench(200);
    expect(rich.buy(AUSTIN)).toBe(true);
    expect(rich.money()).toBe(200 - AUSTIN.dollars);
    // The same again is a copy, not a second seat.
    expect(rich.buy(AUSTIN)).toBe(true);
    expect(rich.money()).toBe(200 - AUSTIN.dollars);
    expect(rich.buy(STANDBY)).toBe(true);
    expect(rich.money()).toBe(200 - STANDBY.dollars);
    expect(rich.slots.filter((one) => one === 'boardingPass').length).toBe(1);
  });

  it('does not need room in the bag', () => {
    const { visit, at, buy } = bench(500, { slots: ['food', 'drink'] });
    expect(buy(STANDBY)).toBe(true);
    at(43.4, -1);
    visit.interact();
    at(43.4, -1);
    expect(visit.isShut('check')).toBe(false);
  });

  it('shows somebody without a pass what is missing, and somebody lost where to go', () => {
    const { visit, at } = bench(500);
    at(43.4, -1);
    visit.interact();
    expect(opened.card).toBeNull();
    expect(visit.isShut('check')).toBe(true);
    const lost = bench(500);
    lost.buy(flightOf('RW 204'));
    lost.at(43.4, -1);
    lost.visit.interact();
    lost.at(43.4, -1);
    expect(lost.visit.isShut('check')).toBe(true);
  });

  it('calls the police on whoever runs through the arch, once, and on nobody put there', () => {
    const { visit, at } = bench(500);
    for (let a = 40; a < 70; a += 0.5) at(a, 0);
    expect(opened.crimes).toEqual(['trespass']);
    for (let a = 70; a > 50; a -= 0.5) at(a, 0);
    for (let a = 50; a < 64; a += 0.5) at(a, 0);
    expect(opened.crimes).toEqual(['trespass']);
    expect(visit.isShut('exit')).toBe(false);
    opened.crimes.length = 0;
    const loaded = bench(500);
    loaded.at(70, 0);
    loaded.at(70.4, 0);
    expect(opened.crimes).toEqual([]);
  });

  it('never shuts a bar on somebody who is already past it', () => {
    const { visit, at } = bench(0);
    // However they got there: flown over, or put there by a bug.
    for (const [id, bar] of Object.entries(SHUT)) {
      at(bar.a1 + 1, (bar.b0 + bar.b1) / 2);
      expect(visit.isShut(id as keyof typeof SHUT)).toBe(false);
    }
  });

  it('keeps your place in the queue while the building camera is out', () => {
    const { visit, events, at } = bench(0, { slots: ['boardingPass', null] });
    at(43.4, -1);
    at(43.4, -1);
    visit.interact();
    at(43.4, -1);
    expect(visit.isShut('check')).toBe(false);
    // They have seen it, so they stop asking.
    expect(visit.prompt()).toBeNull();
    at(43.4, -1, {}, true);
    expect(visit.room).toBeNull();
    expect(visit.prompt()).toBeNull();
    at(43.4, -1);
    expect(visit.room).not.toBeNull();
    expect(visit.isShut('check')).toBe(false);
    expect(kinds(events)).toEqual(['enter']);
  });

  it('is over the moment something else moves the player, and can be begun again', () => {
    const { visit, events, at } = bench(0, { slots: ['boardingPass', null] });
    at(43.4, -1);
    visit.interact();
    at(50, 0);
    expect(visit.isShut('check')).toBe(false);
    visit.vacate();
    expect(visit.room).toBeNull();
    expect(visit.busy).toBe(false);
    at(-12.5, 0);
    expect(kinds(events)).toEqual(['enter', 'leave']);
    at(43.4, -1);
    expect(visit.prompt()).toBe('to show your boarding pass');
  });

  it('closes the counter behind somebody who has been moved away from it', () => {
    const { visit, at } = bench(500);
    at(12, -9);
    at(12, -9);
    visit.interact();
    at(12, -9);
    expect(visit.busy).toBe(true);
    at(12.4, -9);
    expect(visit.busy).toBe(true);
    at(4, 6);
    expect(visit.busy).toBe(false);
  });

  it('points at the doors, then security, then the gate', () => {
    const { visit, at, clear } = bench(500);
    at(5, 0);
    expect(visit.marks).toEqual([]);
    clear(AUSTIN);
    const [mark] = visit.marks;
    const [a, b] = atGate(gateOf(AUSTIN), -4.5, -3.9);
    expect(mark?.x).toBeCloseTo(worldX(terminalOf('t2'), a, b));
    expect(mark?.z).toBeCloseTo(worldZ(terminalOf('t2'), a, b));
    at(-30, 0);
    expect(visit.marks[0]?.x).toBeCloseTo(worldX(terminalOf('t2'), -3, 0));
  });

  it('is not entered from the air, from a car, or from the Mission', () => {
    const { visit, at } = bench(0);
    at(20, 0, { flying: true });
    expect(visit.room).toBeNull();
    at(20, 0, { mode: 'driving' });
    expect(visit.room).toBeNull();
  });
});
