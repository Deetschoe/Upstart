import { afterEach, describe, expect, it, vi } from 'vitest';

import { STRANGER_VOICE } from './chatter.js';
import { extraVoice } from './extra-lines.js';
import {
  createExtra,
  offerExtras,
  type Extra,
  type ExtraDoing,
  type ExtraPlace,
} from './extras.js';
import { isProtected } from './fight.js';
import { createStepIn, MOST_PLAYED, type Onlooker } from './step-in.js';
import { createStreetLife, type StreetView } from './street-life.js';
import { createWalks } from './walks.js';

const CLOTHES: Extra['clothes'] = {
  skin: 0xc98f62,
  top: 0x3f78a8,
  legs: 0x2a3c66,
  hair: 0x2a1d16,
  shoe: 0xf0ede6,
  isBare: false,
  isLongHaired: false,
  hat: 'none',
  hasPack: false,
  accent: 0x3f78a8,
};
const MOST_BODIES = 22;
const FRAME_S = 1 / 30;

function figure(x: number, z: number, more: Partial<Extra> = {}): Extra {
  const is = { clothes: CLOTHES, place: 'park', isChild: false, isSeated: false, doing: 'stand', size: 1 } as const; // prettier-ignore
  return Object.assign(createExtra({ ...is, ...more }), { x, z, isShown: true, ...more });
}

let withdraw: (() => void) | null = null;
afterEach(() => withdraw?.());

function setUp(company: readonly Extra[]) {
  withdraw = offerExtras(company);
  let state = 5;
  const life = createStreetLife(
    {
      streetAt: () => 0,
      groundAt: () => 0,
      isRoad: () => false,
      footprintsNear: () => [],
      cars: () => [],
      say: vi.fn(),
      struck: vi.fn(),
      hitPlayer: vi.fn(),
      landed: vi.fn(),
      random: () => (state = (state * 16807) % 2147483647) / 2147483647,
    },
    () => createWalks([], []),
  );
  const stepIn = createStepIn(life, MOST_BODIES);
  const view = {
    world: 'city', x: 0, y: 0, z: 0, headingRad: 0, speedMps: 0, onFoot: true, ride: null,
    cameraX: 0, cameraZ: -4, forwardX: 0, forwardZ: 1, lookBack: false, night: 0, held: false,
    inRoom: null,
  } satisfies StreetView & Onlooker; // prettier-ignore
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += FRAME_S) {
      stepIn.update(FRAME_S, view);
      life.update(FRAME_S, view);
      stepIn.settle((who) => (who.extra?.keepsFigure === true ? null : { visible: true }));
    }
  };
  return { life, stepIn, view, run };
}

const ring = (count: number, away: number, more: Partial<Extra> = {}): Extra[] =>
  Array.from({ length: count }, (_, i) =>
    figure(Math.sin(i * 2.4) * away, Math.cos(i * 2.4) * away, more),
  );

describe('those who step in for the simple figures', () => {
  it('leaves nobody within reach without a face and somebody to talk to', () => {
    const near = ring(MOST_PLAYED, 18);
    const far = ring(12, 60);
    const { life, run } = setUp([...near, ...far]);
    run(1);
    for (const one of near) {
      expect(one.isPlayed).toBe(true);
      const who = life.walkers.find(({ extra }) => extra === one);
      expect(who?.voice?.again.length).toBeGreaterThan(2);
      expect(who !== undefined && life.isAbout(who)).toBe(true);
    }
    expect(far.some(({ isPlayed }) => isPlayed)).toBe(false);
  });

  it('never takes more bodies than there are to lend, and gives them to the nearest', () => {
    const crowd = Array.from({ length: 60 }, (_, i) => figure((i % 8) - 4, 3 + i * 0.35));
    const { life, stepIn, run } = setUp(crowd);
    run(2);
    expect(stepIn.played).toBe(MOST_PLAYED);
    expect(life.walkers.length).toBeLessThanOrEqual(MOST_BODIES);
    const played = crowd.flatMap((one, i) => (one.isPlayed ? [i] : []));
    expect(played).toHaveLength(MOST_PLAYED);
    expect(Math.max(...played)).toBeLessThan(MOST_PLAYED + 8);
  });

  it('hands the figure back once the player has gone', () => {
    const [one] = ring(1, 6);
    const { life, view, run } = setUp([one!]);
    run(1);
    expect(one!.isPlayed).toBe(true);
    view.x = view.cameraX = 40;
    run(1);
    expect(one!.isPlayed).toBe(false);
    expect(life.walkers.some(({ extra }) => extra === one)).toBe(false);
  });

  it('stops the clock of whoever talks, and lets it run again afterwards', () => {
    const [one] = ring(1, 4, { doing: 'lounge', isSeated: true });
    const { life, run } = setUp([one!]);
    run(1);
    const who = life.walkers.find(({ extra }) => extra === one)!;
    life.startTalk(who);
    run(1);
    expect(one!.isHeld).toBe(true);
    life.endTalk(who);
    run(6);
    expect(one!.isHeld).toBe(false);
    expect(who.isInPlace).toBe(true);
  });

  it('lets a figure talk that no body looks like, and leaves it standing there', () => {
    const [one] = ring(1, 5, { place: 'baths', keepsFigure: true });
    const { life, run } = setUp([one!]);
    run(1);
    const who = life.walkers.find(({ extra }) => extra === one)!;
    expect(who.voice?.again.length).toBeGreaterThan(2);
    expect(one!.isPlayed).toBe(false);
    expect(isProtected(who)).toBe(true);
  });

  it('forgets them when their place is taken down', () => {
    const { life, run } = setUp(ring(4, 9));
    run(1);
    expect(life.walkers.filter(({ extra }) => extra !== null)).toHaveLength(4);
    withdraw?.();
    run(1);
    expect(life.walkers.filter(({ extra }) => extra !== null)).toHaveLength(0);
  });
});

describe('what they say', () => {
  const places = ['park', 'lake', 'bison', 'rink', 'hill', 'garden', 'museum', 'dolores', 'alamo', 'beach', 'baths', 'pier', 'fort', 'shore'] as const satisfies readonly ExtraPlace[]; // prettier-ignore
  const doings = ['walk', 'jog', 'skate', 'ride', 'stand', 'look', 'sit', 'lounge', 'lie', 'drum', 'dance', 'play', 'juggle', 'throw', 'tai-chi', 'row', 'serve', 'kite', 'fire', 'swim'] as const satisfies readonly ExtraDoing[]; // prettier-ignore

  it('has a few short lines for everybody everywhere', () => {
    for (const place of places) {
      for (const doing of doings) {
        for (const isChild of [false, true]) {
          const voice = extraVoice(figure(0, 0, { place, doing, isChild }));
          expect(new Set(voice.again).size).toBeGreaterThan(2);
          for (const line of voice.again) expect(line.length).toBeLessThanOrEqual(75);
        }
      }
    }
  });

  it('keeps the temper of any stranger', () => {
    const voice = extraVoice(figure(0, 0));
    expect(Object.keys(voice).sort()).toEqual(Object.keys(STRANGER_VOICE).sort());
  });
});
