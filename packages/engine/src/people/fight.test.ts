import { describe, expect, it, vi } from 'vitest';
import { strangerLook } from '../character/look.js';
import type { Blocker } from '../world/blockers.js';
import {
  GRUDGE_S,
  isFighting,
  isTimid,
  LOSE_M,
  LOSE_S,
  MOST_ATTACKERS,
  temperOf,
  WINDUP_S,
  type Temper,
} from './fight.js';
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

const ORDINARY: Temper = { punches: 4, patience: 1, chaseMps: 4.5, damage: 8 };
const TIMID: Temper = { ...ORDINARY, patience: Infinity };

function setUp(changes: Partial<StreetHost> = {}, seed = 7) {
  let health = 100;
  const host: StreetHost = {
    streetAt: () => 1,
    groundAt: () => 1,
    isRoad: () => false,
    footprintsNear: () => [],
    cars: () => [],
    say: vi.fn(),
    struck: vi.fn(),
    hitPlayer: (_who, amount) => {
      health -= amount;
    },
    landed: vi.fn(),
    random: dice(seed),
    ...changes,
  };
  const view: StreetView = {
    world: 'mission',
    x: 0,
    y: 1,
    z: 0,
    headingRad: 0,
    speedMps: 0,
    onFoot: true,
    ride: null,
    cameraX: 0,
    cameraZ: -4,
    forwardX: 0,
    forwardZ: 1,
    night: 0,
    held: false,
    lookBack: false,
    inRoom: null,
  };
  // A graph with nobody's corner on it, so the only people about are the ones put there.
  const life = createStreetLife(host, () => createWalks([900, 900, 910, 900], [0, 1, 0]));
  const run = (seconds: number, each?: (atS: number) => void): void => {
    for (let step = 0; step < Math.round(seconds * 30); step += 1) {
      life.update(1 / 30, view);
      each?.(step / 30);
    }
  };
  run(0.1);
  const put = (x: number, z: number, temper = ORDINARY): Walker => {
    const who = life.eject(x, z, Math.atan2(-x, -z));
    Object.assign(who.bout, { temper, wronged: false });
    who.doing = 'linger';
    who.leftS = 1000;
    return who;
  };
  const hit = (who: Walker): void => {
    view.headingRad = Math.atan2(who.x - view.x, who.z - view.z);
    life.punch(view.x, view.z, view.headingRad);
  };
  return { host, view, life, run, put, hit, health: () => health };
}

describe('tempers', () => {
  it('takes three, four or five punches, and about a quarter would rather run', () => {
    const tempers = Array.from({ length: 1000 }, (_, index) => temperOf(index / 1000, null));
    const counts = new Map<number, number>();
    for (const { punches } of tempers) counts.set(punches, (counts.get(punches) ?? 0) + 1);
    expect([...counts.keys()].sort()).toEqual([3, 4, 5]);
    expect(Math.min(...counts.values())).toBeGreaterThan(250);
    const timid = tempers.filter(isTimid).length;
    expect(timid).toBeGreaterThan(130);
    expect(timid).toBeLessThan(330);
    expect(tempers.every(({ patience }) => patience === Infinity || patience <= 2)).toBe(true);
    expect(isTimid(temperOf(0.01, 'angry'))).toBe(false);
  });
});

describe('a fist fight', () => {
  it.each([3, 4, 5])('puts somebody on the floor with punch number %i', (punches) => {
    const { run, put, hit } = setUp();
    const who = put(0, 1, { ...ORDINARY, punches, patience: Infinity });
    for (let blow = 1; blow <= punches; blow += 1) {
      expect(who.bout.out).toBe(false);
      // Somebody timid would be gone by now.
      Object.assign(who, { x: 0, z: 1 });
      hit(who);
      run(0.4);
    }
    expect(who.bout.out).toBe(true);
    run(1.5);
    expect(who.doing).toBe('down');
    run(5);
    expect(who.doing).toBe('down');
    run(10);
    // Up again, and not coming back for more.
    expect(who.bout).toMatchObject({ out: false, hits: 0 });
    expect(who.tumble).toBeNull();
    expect(isFighting(who)).toBe(false);
    expect(Math.hypot(who.x, who.z)).toBeGreaterThan(3);
  });

  it('is answered after the punch that was one too many', () => {
    const { life, run, put, hit } = setUp();
    const who = put(0, 1.2, { ...ORDINARY, patience: 2 });
    hit(who);
    run(1.5);
    expect(life.attackers).toHaveLength(0);
    Object.assign(who, { x: 0, z: 1.2 });
    hit(who);
    run(1.2);
    expect(life.attackers).toEqual([who]);
  });

  it('gives time to step back from every swing', () => {
    const { life, run, put, view, health } = setUp();
    const who = put(0, 3);
    life.provoke(who);
    let warnedS = Infinity;
    run(12, () => {
      if (who.doing === 'swing' && who.bout.swingS < WINDUP_S) {
        warnedS = Math.min(warnedS, WINDUP_S - who.bout.swingS);
        // At a walk, straight back.
        view.z -= 1.5 / 30;
      }
    });
    expect(warnedS).toBeLessThan(WINDUP_S);
    expect(health()).toBe(100);
  });

  it('can be won by somebody who only hammers the button, and hurts a little', () => {
    const lost: number[] = [];
    for (let seed = 1; seed <= 12; seed += 1) {
      const { run, put, hit, health } = setUp({}, seed * 77);
      const who = put(0, 1.2);
      let nextS = 0;
      run(14, (atS) => {
        if (who.bout.out || atS < nextS) return;
        nextS = atS + 1.03;
        hit(who);
      });
      expect(who.bout.out || who.bout.waryS > 0).toBe(true);
      lost.push(100 - health());
    }
    expect(Math.max(...lost)).toBeLessThan(50);
    expect(Math.max(...lost)).toBeGreaterThan(0);
  });

  it('is one at a time, with three of them at most, and dangerous to stand still in', () => {
    const { life, run, put, health } = setUp();
    const crowd = [put(3, 3), put(-3, 3), put(0, -4), put(4, 0), put(-4, 0)];
    for (const who of crowd) life.provoke(who);
    expect(life.attackers).toHaveLength(MOST_ATTACKERS);
    let swinging = 0;
    let closest = Infinity;
    run(10, () => {
      const raised = crowd.filter((who) => who.doing === 'swing' && who.bout.swingS < WINDUP_S);
      swinging = Math.max(swinging, raised.length);
      expect(life.attackers.length).toBeLessThanOrEqual(MOST_ATTACKERS);
      for (const a of life.attackers) {
        for (const b of life.attackers) {
          if (a !== b) closest = Math.min(closest, Math.hypot(a.x - b.x, a.z - b.z));
        }
      }
    });
    expect(swinging).toBe(1);
    expect(closest).toBeGreaterThan(0.5);
    expect(health()).toBeLessThan(80);
    expect(health()).toBeGreaterThan(20);
  });
});

describe('being hunted', () => {
  it('is kept up at a walk and shaken off at a sprint', () => {
    const { life, run, put, view } = setUp();
    const who = put(0, -3);
    life.provoke(who);
    run(10, () => {
      view.z += 1.5 / 30;
    });
    expect(Math.hypot(who.x - view.x, who.z - view.z)).toBeLessThan(3);
    run(LOSE_S + 1, () => {
      view.z += 6.4 / 30;
    });
    expect(life.attackers).toHaveLength(0);
    run(3);
    expect(isFighting(who)).toBe(false);
  });

  it('gets old when the player only ever walks away', () => {
    const { life, run, put, view } = setUp();
    life.provoke(put(0, -3));
    run(GRUDGE_S - 10, () => {
      view.z += 2.2 / 30;
    });
    expect(life.attackers).toHaveLength(1);
    run(15, () => {
      view.z += 2.2 / 30;
    });
    expect(life.attackers).toHaveLength(0);
  });

  it('follows round a corner and not through the wall', () => {
    const wall: Blocker = { minX: 2, maxX: 14, minZ: -20, maxZ: 6, maxY: 9 };
    const { life, run, put, view } = setUp({ footprintsNear: () => [wall] });
    const who = put(0, -4);
    life.provoke(who);
    // Up the side of the building and along the back of it.
    run(12, (atS) => {
      if (atS < 3) view.z += 3 / 30;
      else if (atS < 7) view.x += 3 / 30;
      const inside =
        who.x > wall.minX && who.x < wall.maxX && who.z > wall.minZ && who.z < wall.maxZ;
      expect(inside).toBe(false);
    });
    expect(view.x).toBeGreaterThan(10);
    expect(Math.hypot(who.x - view.x, who.z - view.z)).toBeLessThan(3);
  });

  it('does not climb a roof, and gives up on whoever is standing on one', () => {
    const { life, run, put, view } = setUp({ groundAt: (x) => (x > 5 ? 9 : 1) });
    view.world = 'city';
    run(0.1);
    const who = put(2, 0);
    view.x = 7;
    view.y = 9;
    life.provoke(who);
    run(LOSE_S + 2, () => {
      expect(who.x).toBeLessThan(5.1);
    });
    expect(life.attackers).toHaveLength(0);
  });

  it.each([
    ['drives off', { onFoot: false }],
    ['goes indoors', { inRoom: () => false }],
    ['wakes up somewhere else', { x: 60 }],
  ] satisfies [string, Partial<StreetView>][])('ends when the player %s', (_, change) => {
    const { life, run, put, view } = setUp();
    life.provoke(put(0, 3));
    run(1);
    expect(life.attackers).toHaveLength(1);
    Object.assign(view, change);
    run(0.2);
    expect(life.attackers).toHaveLength(0);
  });

  it('is not what the timid do', () => {
    const { life, run, put, hit, health } = setUp();
    const who = put(0, 1.2, TIMID);
    hit(who);
    run(6);
    expect(life.attackers).toHaveLength(0);
    expect(Math.hypot(who.x, who.z)).toBeGreaterThan(8);
    expect(health()).toBe(100);
  });

  it('starts with a driver pulled out of a car', () => {
    const { life, run } = setUp();
    const look = strangerLook(41);
    const who = life.eject(2, 2, 0, look);
    expect(who.look).toBe(look);
    // No small talk from them: at night it was 'Get home safe, okay?' to the thief.
    expect(who.greetCoolS).toBeGreaterThan(30);
    Object.assign(who.bout, { temper: ORDINARY });
    expect(life.attackers).toHaveLength(0);
    run(1.5);
    expect(life.attackers).toEqual([who]);
  });

  it('starts with somebody run over, once whoever did it gets out', () => {
    const { life, run, put, view } = setUp();
    const who = put(0, 6);
    view.onFoot = false;
    view.ride = { kind: 'car', x: 0, z: 4, headingRad: 0, speedMps: 5 };
    run(0.1);
    expect(who.doing).toBe('thrown');
    view.ride = null;
    view.onFoot = true;
    run(8);
    expect(life.attackers).toEqual([who]);
  });

  it('never goes further than it is worth', () => {
    const { life, run, put, view } = setUp();
    const who = put(0, 3);
    life.provoke(who);
    let furthest = 0;
    run(30, () => {
      view.z += 5 / 30;
      if (isFighting(who)) furthest = Math.max(furthest, Math.hypot(who.x, view.z - who.z));
    });
    expect(furthest).toBeLessThan(LOSE_M + 1);
    expect(life.attackers).toHaveLength(0);
  });
});
