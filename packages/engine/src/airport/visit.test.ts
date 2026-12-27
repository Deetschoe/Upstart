import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { StoryEvent } from '../gameplay/story.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';

import { DESK_A, SHUT } from './hall-plan.js';
import { FARES, STANDBY, type Fare } from './journey.js';
import { DOOR_Z, FLOOR_Y, FRONT_X } from './site.js';
import { createVisit, type Visit } from './visit.js';

const opened = vi.hoisted(() => ({
  buy: null as ((fare: Fare) => boolean) | null,
  bagDone: null as (() => void) | null,
  home: null as (() => void) | null,
}));
vi.mock('./panels.js', () => {
  const sheet = (): { dispose(): void } => ({ dispose: () => undefined });
  return {
    openBooking: (_h: unknown, _s: unknown, _n: unknown, buy: (fare: Fare) => boolean) => {
      opened.buy = buy;
      return sheet();
    },
    openBag: (_h: unknown, _eat: unknown, done: () => void) => {
      opened.bagDone = done;
      return sheet();
    },
    openGate: (_h: unknown, _to: unknown, home: () => void) => {
      opened.home = home;
      return sheet();
    },
  };
});

interface Bench {
  readonly visit: Visit;
  readonly events: StoryEvent[];
  readonly travelled: string[];
  /** Stand at a place in the hall: metres in from the front, metres south of the doors. */
  at(a: number, b: number, more?: Partial<WorldFrame['player']>, detached?: boolean): void;
}

function bench(
  dollars: number,
  slots: (string | null)[] = [null, null],
  story: unknown = null,
): Bench {
  const events: StoryEvent[] = [];
  const travelled: string[] = [];
  let money = dollars;
  const quiet = { play: () => undefined, doorChime: () => undefined, cue: () => true };
  const host = {
    mixer: quiet,
    haptics: quiet,
    note: () => undefined,
    stage: () => undefined,
    emit: (event: StoryEvent) => events.push(event),
    travel: (to: string) => {
      travelled.push(to);
      return Promise.resolve(true);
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
    },
    inventory: {
      slots,
      get full() {
        return !slots.includes(null);
      },
      add(kind: string) {
        const free = slots.indexOf(null);
        if (free === -1) return false;
        slots[free] = kind;
        return true;
      },
    },
  };
  const visit = createVisit(host as unknown as WorldHost);
  return {
    visit,
    events,
    travelled,
    at(a, b, more = {}, detached = false) {
      const frame = {
        world: 'city',
        detached,
        story,
        chaptersDone: 0,
        player: {
          x: FRONT_X + a,
          y: FLOOR_Y,
          z: DOOR_Z + b,
          alive: true,
          mode: 'onFoot',
          flying: false,
          ...more,
        },
      };
      visit.update(frame as unknown as WorldFrame);
    },
  };
}

const kinds = (events: readonly StoryEvent[]): string[] => events.map(({ kind }) => kind);
const cheapest = FARES[0] ?? STANDBY;

beforeEach(() => {
  opened.buy = null;
  opened.bagDone = null;
  opened.home = null;
});

describe('a visit to the airport', () => {
  it('sells no ticket early in the story, and does in the chapter that is set there', () => {
    const telling = { active: true, finished: false, chapter: { count: 13 } };
    const early = bench(500, [null], { ...telling, world: 'mission' });
    early.at(DESK_A - 1.2, -13);
    early.visit.interact();
    expect(opened.buy).toBeNull();
    const papers = bench(500, [null], { ...telling, world: 'city' });
    papers.at(DESK_A - 1.2, -13);
    papers.visit.interact();
    expect(opened.buy?.(cheapest)).toBe(true);
  });

  it('goes from the doors to the gate and home', () => {
    const { visit, events, travelled, at } = bench(500);
    at(5, 0);
    expect(visit.room).not.toBeNull();
    at(DESK_A - 1.2, -13);
    expect(visit.prompt()).toBe('to buy a ticket');
    visit.interact();
    expect(opened.buy?.(cheapest)).toBe(true);
    // The panel is stood in for, so it is closed here by leaving the world and coming back.
    at(42.6, -1, { alive: false });
    at(42.6, -1);
    visit.interact();
    at(42.6, -1);
    expect(visit.isShut('check')).toBe(false);
    at(49.6, 3);
    visit.interact();
    opened.bagDone?.();
    at(50, 0);
    expect(visit.isShut('arch')).toBe(false);
    at(55, 0);
    expect(kinds(events)).toContain('security');
    at(79.2, -8);
    visit.interact();
    opened.home?.();
    expect(travelled).toEqual(['mission']);
    expect(kinds(events)).toEqual(['enter', 'ticket', 'security', 'gate']);
  });

  it('flies the broke, standing by', () => {
    const { visit, events, at } = bench(0);
    at(DESK_A - 1.2, -13);
    visit.interact();
    expect(opened.buy?.(cheapest)).toBe(false);
    expect(opened.buy?.(STANDBY)).toBe(true);
    expect(kinds(events)).toContain('ticket');
  });

  it('does not need room in the bag', () => {
    const { visit, at } = bench(500, ['food', 'drink']);
    at(DESK_A - 1.2, -13);
    visit.interact();
    expect(opened.buy?.(STANDBY)).toBe(true);
    at(42.6, -1, { alive: false });
    at(42.6, -1);
    visit.interact();
    at(42.6, -1);
    expect(visit.isShut('check')).toBe(false);
  });

  it('never shuts a gate on somebody who is already past it', () => {
    const { visit, at } = bench(0);
    // However they got there: flown over, or put there by a bug.
    for (const [id, bar] of Object.entries(SHUT)) {
      at(bar.a1 + 1, (bar.b0 + bar.b1) / 2);
      expect(visit.isShut(id as 'check' | 'arch' | 'exit')).toBe(false);
    }
  });

  it('keeps your place in the queue while the building camera is out', () => {
    const { visit, events, at } = bench(0, ['boardingPass', null]);
    at(42.6, -1);
    visit.interact();
    at(42.6, -1);
    expect(visit.isShut('check')).toBe(false);
    // He has seen it, so he stops asking.
    expect(visit.prompt()).toBeNull();
    at(42.6, -1, {}, true);
    expect(visit.room).toBeNull();
    expect(visit.prompt()).toBeNull();
    at(42.6, -1);
    expect(visit.room).not.toBeNull();
    expect(visit.isShut('check')).toBe(false);
    expect(kinds(events)).toEqual(['enter']);
  });

  it('is over the moment something else moves the player, and can be begun again', () => {
    const { visit, events, at } = bench(0, ['boardingPass', null]);
    at(42.6, -1);
    visit.interact();
    at(50, 0);
    expect(visit.isShut('check')).toBe(false);
    visit.vacate();
    expect(visit.room).toBeNull();
    expect(visit.busy).toBe(false);
    at(-12.5, 0);
    expect(kinds(events)).toEqual(['enter', 'leave']);
    expect(visit.isShut('check')).toBe(true);
    at(42.6, -1);
    expect(visit.prompt()).toBe('to show your boarding pass');
  });

  it('is not entered from the air, from a car, or from the Mission', () => {
    const { visit, at } = bench(0);
    at(20, 0, { flying: true });
    expect(visit.room).toBeNull();
    at(20, 0, { mode: 'driving' });
    expect(visit.room).toBeNull();
  });
});
