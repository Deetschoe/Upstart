import { describe, expect, it, vi } from 'vitest';
import type { StagedPerson } from '../runtime/world-layer.js';
import type { Honk } from '../vehicle/horn.js';
import { HORN_M } from './honk.js';
import { MOST_AT_WINDOW, MOST_SPEAKERS, OFF_POST_M } from './heed.js';
import { createStreetLife, type StreetHost, type StreetView } from './street-life.js';
import type { Walker } from './walker.js';
import { createWalks } from './walks.js';

function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const CAR_X = -100;
const CAR_Z = 1620;

/** A car standing on an empty plain, pointing along +z, with only who the test puts there. */
function setUp(seed = 7, changes: Partial<StreetHost> = {}) {
  const say = vi.fn<StreetHost['say']>();
  const harmed = vi.fn();
  const hitPlayer = vi.fn();
  const host: StreetHost = {
    streetAt: () => 1,
    groundAt: () => 1,
    isRoad: () => false,
    footprintsNear: () => [],
    cars: () => [],
    say,
    struck: vi.fn(),
    hitPlayer,
    landed: vi.fn(),
    harmed,
    random: dice(seed),
    ...changes,
  };
  const ride = { kind: 'car' as const, x: CAR_X, z: CAR_Z, headingRad: 0, speedMps: 0 };
  const view: StreetView = {
    world: 'mission',
    x: CAR_X,
    y: 1,
    z: CAR_Z,
    headingRad: 0,
    speedMps: 0,
    onFoot: false,
    ride,
    cameraX: CAR_X,
    cameraZ: CAR_Z - 6,
    forwardX: 0,
    forwardZ: 1,
    lookBack: false,
    night: 0,
    held: false,
    inRoom: null,
  };
  // One lonely corner far away, so that no crowd walks in on it.
  const life = createStreetLife(host, () => createWalks([900, 900], []));
  const run = (seconds: number, each?: () => void): void => {
    for (let step = 0; step < seconds * 30; step += 1) {
      life.update(1 / 30, view);
      each?.();
    }
  };
  const honk = (changesTo: Partial<Honk> = {}) =>
    life.hear({
      x: ride.x,
      z: ride.z,
      headingRad: 0,
      speedMps: 0,
      noseM: 2.2,
      isBell: false,
      nth: 0,
      ...changesTo,
    });
  /** Somebody on their feet, who has got over how they came to be there. */
  const put = (aheadM: number, acrossM: number): Walker => {
    const who = life.eject(CAR_X + acrossM, CAR_Z + aheadM, 0);
    who.bout.wronged = false;
    who.doing = 'linger';
    who.leftS = 600;
    return who;
  };
  const lines = (): string[] => say.mock.calls.map(([, text]) => text);
  run(0.1);
  return { life, view, ride, run, honk, put, say, lines, harmed, hitPlayer };
}

const doorman: StagedPerson = { id: 'lupe', at: { x: CAR_X + 9, z: CAR_Z + 12, headingRad: 2 } };

function find(walkers: readonly Walker[], id: string): Walker {
  const who = walkers.find((one) => one.person?.id === id);
  if (who === undefined) throw new Error(`${id} is not here`);
  return who;
}

describe('a horn in the street', () => {
  it('moves whoever is in front of the car out of its way', () => {
    for (let seed = 1; seed < 12; seed += 1) {
      const { run, honk, put } = setUp(seed);
      const who = put(6, 0.3);
      honk();
      run(2.5);
      expect(Math.abs(who.x - CAR_X)).toBeGreaterThan(1.6);
      run(4);
      expect(who.heed).toBeNull();
    }
  });

  it('is heard near by, by everybody, and not further off', () => {
    const { honk, put, run } = setUp();
    const far = put(HORN_M + 8, 0);
    const near = put(5, 0);
    expect(honk().map(({ who }) => who)).toEqual([near]);
    run(3);
    expect(far.doing).toBe('linger');
    expect(far.noiseS).toBeLessThanOrEqual(0);
  });

  it('gets a few answers at a time and not a choir, none of them twice', () => {
    const { honk, put, run, lines } = setUp();
    for (let index = 0; index < 10; index += 1) put(3 + index, index % 2 === 0 ? 4 : -4);
    honk();
    run(3);
    expect(lines().length).toBeGreaterThan(0);
    expect(lines().length).toBeLessThanOrEqual(MOST_SPEAKERS);
    for (let blast = 0; blast < 6; blast += 1) {
      honk();
      run(3);
    }
    lines().forEach((line, index) => {
      expect(line).not.toBe(lines()[index - 1]);
    });
  });

  it('brings the hot-tempered to the window after a while, never a crowd of them, without a blow', () => {
    let came = 0;
    for (let seed = 1; seed < 10; seed += 1) {
      const { honk, put, run, life, hitPlayer, harmed } = setUp(seed);
      const people = Array.from({ length: 8 }, (_, index) => put(4 + index, index % 2 ? 5 : -5));
      for (let blast = 0; blast < 6; blast += 1) {
        honk();
        run(1.5, () => {
          const up = people.filter((who) => who.doing === 'heed' && who.heed?.act === 'comeUp');
          expect(up.length).toBeLessThanOrEqual(MOST_AT_WINDOW);
          if (up.some((who) => Math.hypot(who.x - CAR_X, who.z - CAR_Z) < 2.4)) came += 1;
        });
      }
      run(20);
      expect(people.every((who) => who.doing !== 'heed')).toBe(true);
      expect(life.attackers).toHaveLength(0);
      expect(hitPlayer).not.toHaveBeenCalled();
      expect(harmed).not.toHaveBeenCalled();
    }
    expect(came).toBeGreaterThan(0);
  });

  it('is nothing to somebody on the floor or in the middle of a talk', () => {
    const { honk, put, run, life } = setUp();
    const talking = put(4, 2);
    life.startTalk(talking);
    expect(honk()).toHaveLength(0);
    run(3);
    expect(talking.doing).toBe('talk');
  });
});

describe('a horn and a post', () => {
  it('draws somebody away from it for a moment, and lets them go back', () => {
    for (let seed = 1; seed < 12; seed += 1) {
      const { honk, run, life } = setUp(seed);
      life.stage([doorman]);
      run(1);
      const who = find(life.walkers, 'lupe');
      let furthest = 0;
      const watch = (): void => {
        furthest = Math.max(furthest, Math.hypot(who.x - doorman.at.x, who.z - doorman.at.z));
      };
      honk();
      run(3.6, watch);
      honk();
      run(6, watch);
      expect(furthest).toBeGreaterThan(2);
      expect(furthest).toBeLessThanOrEqual(OFF_POST_M + 0.5);
      run(14);
      expect(who.doing).toBe('keep');
      expect(Math.hypot(who.x - doorman.at.x, who.z - doorman.at.z)).toBeLessThan(0.05);
    }
  });

  it('never moves whoever a story needs: led, seated, serving, in a room or with something to say', () => {
    const stories: readonly Partial<StagedPerson>[] = [
      { lead: { x: doorman.at.x, z: doorman.at.z, headingRad: 2 } },
      { seated: true },
      { serves: true },
      { y: 1 },
      { says: ['I have been waiting for you.'] },
    ];
    for (const story of stories) {
      for (let seed = 1; seed < 6; seed += 1) {
        const { honk, run, life } = setUp(seed);
        life.stage([{ ...doorman, ...story }]);
        run(1);
        const who = find(life.walkers, 'lupe');
        for (let blast = 0; blast < 25; blast += 1) {
          honk({ nth: blast % 4 });
          run(0.7, () => {
            expect(Math.hypot(who.x - doorman.at.x, who.z - doorman.at.z)).toBeLessThan(0.2);
          });
        }
        run(6);
        expect(who.doing).toBe('keep');
        // And they can still be talked to.
        life.startTalk(who);
        expect(who.doing).toBe('talk');
        life.endTalk(who);
        expect(who.doing).toBe('keep');
      }
    }
  });

  it('takes no officer off their orders', () => {
    const { honk, run, life, lines, harmed } = setUp();
    const officer = life.deploy(CAR_X + 5, CAR_Z + 6, 0, anybody(life).look);
    for (let blast = 0; blast < 8; blast += 1) {
      honk();
      run(1, () => {
        expect(officer.doing).toBe('duty');
      });
    }
    expect(lines().length).toBeGreaterThan(0);
    expect(harmed).not.toHaveBeenCalled();
  });
});

/** Anybody's looks will do for a uniform here. */
function anybody(life: ReturnType<typeof setUp>['life']): Walker {
  return life.eject(CAR_X + 500, CAR_Z, 0);
}
