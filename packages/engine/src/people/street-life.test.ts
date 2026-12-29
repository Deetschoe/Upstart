import { describe, expect, it, vi } from 'vitest';
import type { StagedPerson } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { createStreetLife, MOST_AMBIENT, type StreetHost, type StreetView } from './street-life.js';
import { reportLeftCars, type Passing } from './presence.js';
import type { Walker } from './walker.js';
import { createWalks, PAVEMENT, STREET } from './walks.js';

/** A small repeatable shuffle, so a failure here fails again. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Four blocks of pavement round the origin of the test, with streets to cross between them. */
function grid(x0: number, z0: number) {
  const points: number[] = [];
  const links: number[] = [];
  const across = 9;
  for (let row = 0; row < across; row += 1) {
    for (let column = 0; column < across; column += 1) {
      points.push(x0 + (column - 4) * 14, z0 + (row - 4) * 14);
      const at = row * across + column;
      if (column > 0) links.push(at - 1, at, column === 4 ? STREET : PAVEMENT);
      if (row > 0) links.push(at - across, at, PAVEMENT);
    }
  }
  return createWalks(points, links);
}

function setUp(changes: Partial<StreetHost> = {}) {
  const host: StreetHost = {
    streetAt: () => 1,
    groundAt: () => 1,
    isRoad: () => false,
    footprintsNear: () => [],
    cars: () => [],
    say: vi.fn(),
    struck: vi.fn(),
    hitPlayer: vi.fn(),
    landed: vi.fn(),
    random: dice(7),
    ...changes,
  };
  const view: StreetView = {
    world: 'mission',
    x: -100,
    y: 1,
    z: 1620,
    headingRad: 0,
    speedMps: 0,
    onFoot: true,
    ride: null,
    cameraX: -100,
    cameraZ: 1616,
    forwardX: 0,
    forwardZ: 1,
    lookBack: false,
    night: 0,
    held: false,
    inRoom: null,
  };
  const life = createStreetLife(host, () => grid(-100, 1620));
  const run = (seconds: number, each?: () => void): void => {
    for (let step = 0; step < seconds * 30; step += 1) {
      life.update(1 / 30, view);
      each?.();
    }
  };
  return { host, view, life, run };
}

const lupe: StagedPerson = {
  id: 'lupe',
  at: { x: -98, z: 1625, headingRad: 1 },
  y: 4,
  seated: true,
};

describe('street life', () => {
  it('knows the walls round somebody who has never taken a step', () => {
    const wall: Blocker = { minX: -99, maxX: -97, minZ: 1622, maxZ: 1623, maxY: 9 };
    const { life, run } = setUp({ footprintsNear: () => [wall] });
    life.stage([lupe]);
    run(1);
    const who = life.walkers.find((walker) => walker.person?.id === 'lupe');
    if (who === undefined) throw new Error('Lupe is not here');
    expect(who.walls).toEqual([]);
    expect(life.wallsRound(who)).toEqual([wall]);
  });

  it('fills the street and keeps it that full', () => {
    const { life, run } = setUp();
    run(8);
    expect(life.walkers.length).toBeGreaterThanOrEqual(10);
    run(60, () => {
      expect(life.walkers.length).toBeLessThanOrEqual(MOST_AMBIENT + 1);
    });
    expect(life.walkers.length).toBeGreaterThanOrEqual(8);
    const names = life.walkers.flatMap((who) => (who.person === null ? [] : [who.person.id]));
    expect(new Set(names).size).toBe(names.length);
  });

  it('never makes anybody in plain sight once the street is there', () => {
    const { life, view, run } = setUp();
    run(8);
    const known = new Set(life.walkers);
    run(90, () => {
      for (const who of life.walkers) {
        if (known.has(who)) continue;
        known.add(who);
        const dx = who.x - view.cameraX;
        const dz = who.z - view.cameraZ;
        const distance = Math.hypot(dx, dz);
        expect(distance > 40 || dz < distance * 0.45).toBe(true);
      }
    });
  });

  it('forgets nobody for a glance behind, and somebody for walking away', () => {
    const { life, view, run } = setUp();
    run(8);
    // Far enough up the street that turning round puts them well behind.
    view.z -= 55;
    view.cameraZ -= 55;
    const there = new Set(life.walkers);
    view.forwardZ = -1;
    view.lookBack = true;
    const gone = (): number => [...there].filter((who) => !life.walkers.includes(who)).length;
    run(4);
    const glanced = gone();
    view.lookBack = false;
    run(4);
    expect(gone()).toBeGreaterThan(glanced + 3);
  });

  it('walks round buildings and does not stand still for ever', () => {
    const wall: Blocker = { minX: -106, maxX: -94, minZ: 1624, maxZ: 1632, maxY: 9 };
    const { life, run } = setUp({ footprintsNear: () => [wall] });
    const walked = new Map<object, number>();
    run(60, () => {
      for (const who of life.walkers) {
        walked.set(who, (walked.get(who) ?? 0) + who.speedMps / 30);
        const inside =
          who.x > wall.minX && who.x < wall.maxX && who.z > wall.minZ && who.z < wall.maxZ;
        expect(inside).toBe(false);
      }
    });
    expect(Math.max(...walked.values())).toBeGreaterThan(30);
  });

  it('keeps people out of a car somebody left standing on the pavement', () => {
    const { life, run } = setUp();
    const car = { x: -100, z: 1641, headingRad: 0.4, speedMps: 0, y: 1 };
    reportLeftCars([{ ...car, spec: { lengthM: 5, widthM: 2 } }]);
    run(90, () => {
      for (const who of life.walkers) {
        const dx = who.x - car.x;
        const dz = who.z - car.z;
        const along = dx * Math.sin(car.headingRad) + dz * Math.cos(car.headingRad);
        const across = dx * Math.cos(car.headingRad) - dz * Math.sin(car.headingRad);
        expect(Math.abs(along) > 2.4 || Math.abs(across) > 0.9).toBe(true);
      }
    });
    reportLeftCars([]);
  });

  it('puts staged people exactly where they were asked for, and takes them away again', () => {
    const { life, run } = setUp();
    life.stage([lupe]);
    run(3);
    const who = life.walkers.find((one) => one.person?.id === 'lupe');
    expect(who).toMatchObject({ x: -98, y: 4, z: 1625, headingRad: 1, staged: lupe });
    expect(life.walkers.filter((one) => one.person?.id === 'lupe')).toHaveLength(1);
    life.stage([]);
    run(0.1);
    expect(life.walkers).not.toContain(who);
  });

  it('asks about somebody staged across town now and then, not on every frame', () => {
    const streetAt = vi.fn(() => 1);
    const { life, view, run } = setUp({ streetAt });
    life.stage([{ id: 'gus', at: { x: 400, z: 1620, headingRad: 0 } }]);
    run(1);
    expect(streetAt.mock.calls.filter((call) => (call as unknown[])[0] === 400)).toHaveLength(0);
    view.x = 398;
    view.cameraX = 398;
    run(0.5);
    expect(life.walkers.find((who) => who.person?.id === 'gus')).toMatchObject({ x: 400, z: 1620 });
  });

  it('puts somebody back who has no way to walk there', () => {
    const { life, run } = setUp({
      footprintsNear: () => [{ minX: -130, maxX: -70, minZ: 1628, maxZ: 1629, maxY: 9 }],
    });
    life.stage([{ id: 'gus', at: { x: -100, z: 1624, headingRad: 0 } }]);
    run(1);
    const gus = life.walkers.find((who) => who.person?.id === 'gus');
    if (gus === undefined) throw new Error('No Gus.');
    gus.z = 1632;
    run(25);
    expect(gus).toMatchObject({ x: -100, z: 1624 });
  });

  it('leaves people on another floor out of it', () => {
    const { host, life, view, run } = setUp();
    life.stage([{ id: 'gus', at: { x: -100, z: 1621, headingRad: 0 }, y: 6 }]);
    run(1);
    expect(life.punch(-100, 1620, 0)).toBeNull();
    view.ride = { kind: 'car', x: -100, z: 1621, headingRad: 0, speedMps: 12 };
    run(0.2);
    expect(host.struck).not.toHaveBeenCalled();
  });

  it('has nobody on the street who is at the party', () => {
    const { life, run } = setUp();
    run(8);
    const walking = life.walkers.find((who) => who.person !== null);
    const id = walking?.person?.id;
    if (id === undefined) throw new Error('Nobody with a name.');
    life.exclude(new Set([id]));
    run(5, () => {
      expect(life.walkers.some((who) => who.person?.id === id)).toBe(false);
    });
  });

  it('shows a room only to those who are in it', () => {
    const { life, view, run } = setUp();
    life.stage([lupe]);
    run(3);
    view.inRoom = (x) => x === -98;
    run(0.1);
    expect(life.walkers.filter(life.isAbout).map((who) => who.person?.id)).toEqual(['lupe']);
  });

  it('throws somebody who is hit, who gets up again and says so', () => {
    const { host, life, view, run } = setUp();
    life.stage([{ id: 'gus', at: { x: -100, z: 1630, headingRad: 0 } }]);
    run(2);
    const gus = life.walkers.find((who) => who.person?.id === 'gus');
    view.onFoot = false;
    view.ride = { kind: 'car', x: -100, z: 1628, headingRad: 0, speedMps: 12 };
    run(0.1);
    expect(host.struck).toHaveBeenCalledWith(gus, 'car', 12);
    expect(gus?.doing).toBe('thrown');
    view.ride = null;
    run(6);
    expect(host.landed).toHaveBeenCalled();
    expect(host.say).toHaveBeenCalledWith(gus, expect.any(String), true);
    // And back to where the story wants him.
    run(12);
    expect(gus).toMatchObject({ x: -100, z: 1630, doing: 'keep', tumble: null });
  });

  it('lets somebody the story needs complain, and never puts them on the floor', () => {
    const { host, life, run } = setUp();
    life.stage([{ id: 'gus', at: { x: -100, z: 1621, headingRad: Math.PI } }]);
    run(1);
    const gus = life.walkers.find((who) => who.person?.id === 'gus');
    if (gus === undefined) throw new Error('No Gus.');
    for (let blow = 0; blow < 8; blow += 1) {
      expect(life.punch(gus.x, gus.z - 1, 0)).toBe(gus);
      run(1);
      expect(gus.tumble).toBeNull();
      expect(life.attackers).not.toContain(gus);
    }
    expect(host.say).toHaveBeenCalledWith(gus, expect.any(String), true);
    expect(life.punch(-100, 1500, 0)).toBeNull();
    run(6);
    expect(gus).toMatchObject({ x: -100, z: 1621, doing: 'keep' });
  });

  it('stands still for a talk and carries on after it', () => {
    const { life, run } = setUp();
    run(8);
    const who = life.walkers.find((one) => one.doing === 'walk');
    if (who === undefined) throw new Error('Nobody is walking.');
    life.startTalk(who);
    run(2);
    const { x } = who;
    run(2);
    expect(who.x).toBeCloseTo(x, 1);
    life.endTalk(who);
    expect(who.doing).toBe('walk');
  });

  it('keeps to the pavement in the city, where a roof is only a higher piece of ground', () => {
    // A street up the middle, pavement either side of it, and then houses with flat roofs.
    const roadX = -100;
    const heightAt = (x: number, z: number): number =>
      20 + z * 0.02 + (Math.abs(x - roadX) > 9 ? 4 : 0);
    const { life, view, run } = setUp({
      isRoad: (x) => Math.abs(x - roadX) < 6,
      groundAt: heightAt,
      streetAt: heightAt,
    });
    view.world = 'city';
    view.y = heightAt(view.x, view.z);
    let seen = 0;
    run(60, () => {
      for (const who of life.walkers) {
        seen += 1;
        expect(Math.abs(who.x - roadX)).toBeLessThan(9.01);
      }
    });
    expect(seen).toBeGreaterThan(500);
    // Run over sideways, they stop at the house and not on top of it, and walk back off the road.
    const who = life.walkers.find((one) => one.doing === 'walk');
    if (who === undefined) throw new Error('Nobody is walking.');
    view.x = who.x;
    view.z = who.z;
    view.ride = { kind: 'car', x: who.x - 1, z: who.z, headingRad: Math.PI / 2, speedMps: 14 };
    run(0.1);
    view.ride = null;
    run(14, () => {
      expect(Math.abs(who.x - roadX)).toBeLessThan(9.01);
    });
    expect(who.tumble).toBeNull();
    expect(Math.abs(who.x - roadX)).toBeGreaterThan(5.5);
  });

  it('waits at the kerb for a car, but not for ever', () => {
    const cars: Passing[] = [];
    const { life, run } = setUp({ cars: () => cars });
    const waiting = (): Walker[] => life.walkers.filter((one) => one.doing === 'kerb');
    for (let turn = 0; turn < 3000 && waiting().length === 0; turn += 1) run(0.1);
    const who = waiting()[0];
    if (who === undefined) throw new Error('Nobody wants to cross.');
    cars.push({ x: who.x, z: who.z - 15, headingRad: 0, speedMps: 9 });
    run(5);
    expect(who.doing).toBe('kerb');
    run(8);
    expect(who.doing).not.toBe('kerb');
  });
});

describe('people and walls', () => {
  /** How much of the time spent walking went into a wall, and the longest anybody kept at it. */
  function watch(life: ReturnType<typeof setUp>['life'], run: ReturnType<typeof setUp>['run']) {
    const pressing = new Map<Walker, number>();
    let walking = 0;
    let pressed = 0;
    let longest = 0;
    let metres = 0;
    const last = new Map<Walker, { x: number; z: number }>();
    run(180, () => {
      for (const who of life.walkers) {
        const before = last.get(who);
        last.set(who, { x: who.x, z: who.z });
        if (who.doing !== 'walk' || before === undefined) {
          pressing.delete(who);
          continue;
        }
        const moved = Math.hypot(who.x - before.x, who.z - before.z);
        metres += Math.min(1, moved);
        walking += 1;
        // Nearly still, with a wall that keeps them there.
        const isPressed = who.pressedS > 0 && moved < 0.01;
        if (isPressed) pressed += 1;
        const heldS = isPressed ? (pressing.get(who) ?? 0) + 1 / 30 : 0;
        pressing.set(who, heldS);
        longest = Math.max(longest, heldS);
        // Whoever stands still has still legs.
        if (moved < 0.002) expect(who.speedMps).toBeLessThan(0.7);
      }
    });
    return { share: pressed / walking, longest, metresPerS: metres / (walking / 30) };
  }

  it('looks where it is going on the pavement, with houses over half the corners', () => {
    const walls: Blocker[] = [];
    for (let row = -4; row < 4; row += 1) {
      for (let column = -4; column < 4; column += 1) {
        const x = -100 + column * 14;
        const z = 1620 + row * 14;
        // Right up to the line people walk on, and a wall across some of the ways.
        walls.push({ minX: x + 0.4, maxX: x + 13.6, minZ: z + 0.4, maxZ: z + 13.6, maxY: 9 });
        if ((row + column) % 3 === 0) {
          walls.push({ minX: x + 6, maxX: x + 7, minZ: z - 0.8, maxZ: z + 0.8, maxY: 9 });
        }
      }
    }
    const { life, run } = setUp({
      footprintsNear: (x, z, r) =>
        walls.filter((w) => w.minX < x + r && w.maxX > x - r && w.minZ < z + r && w.maxZ > z - r),
    });
    const { share, longest } = watch(life, run);
    expect(share).toBeLessThan(0.04);
    expect(longest).toBeLessThan(0.8);
  });

  it('goes round something in the way instead of up to it', () => {
    // A kiosk in the middle of every way up and down.
    const boxes: Blocker[] = [];
    for (let row = -4; row < 4; row += 1) {
      for (let column = -4; column <= 4; column += 1) {
        const x = -100 + column * 14;
        const z = 1627 + row * 14;
        boxes.push({ minX: x - 1, maxX: x + 1, minZ: z - 2, maxZ: z + 2, maxY: 9 });
      }
    }
    const { life, run } = setUp({ footprintsNear: () => boxes });
    const { share, longest, metresPerS } = watch(life, run);
    expect(share).toBeLessThan(0.02);
    expect(longest).toBeLessThan(0.8);
    expect(metresPerS).toBeGreaterThan(0.8);
  });

  it('turns away from houses, stairs and garden walls in the city too', () => {
    // Stoops stick out over the pavement every few metres on both sides of the road.
    const heightAt = (x: number, z: number): number => {
      const off = Math.abs(x + 100);
      if (off > 10) return 26;
      return off > 8 && ((z % 9) + 9) % 9 < 2.5 ? 22 : 20;
    };
    const { life, view, run } = setUp({
      isRoad: (x) => Math.abs(x + 100) < 6,
      groundAt: heightAt,
      streetAt: heightAt,
    });
    view.world = 'city';
    view.y = 20;
    const { share, longest, metresPerS } = watch(life, run);
    expect(share).toBeLessThan(0.02);
    expect(longest).toBeLessThan(0.8);
    expect(metresPerS).toBeGreaterThan(0.8);
  });
});
