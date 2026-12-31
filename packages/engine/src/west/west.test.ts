import { Material, Mesh, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { lineOf, nearestTo, onLine } from '../missionbay/line.js';
import { CAR_M } from '../missionbay/bay-plan.js';
import { createTramMind } from '../missionbay/tram-mind.js';
import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import type { Site } from '../squares/kit.js';
import type { Square, SquareLife, SquareTools } from '../squares/near-squares.js';
import { solarPosition } from '../render/solar.js';
import { LEAN_RAD, readDial, shadowOf, shadowRad, sunHour } from './dial.js';
import { createPuffer } from './puffer-mind.js';
import { createFetch } from './fetch.js';
import { edgeAt, glide, LAP_S, liftAt, onLap, type Flight, type Lap } from './glide.js';
import { alongLine } from './life.js';
import { K_PLATFORMS, K_STOPS, K_TURNS, K_WAY, OCEAN_LINE } from './line-k.js';
import { isAfloat } from './merced.js';
import { WEST } from './near-west.js';
import { BITE_S, createRod } from './rod.js';
import { DOCK, FUNSTON, inState, ROWED, STAIR, stairAt, STATE, WEST_PLACES } from './west-plan.js';
import { arcM, oddsAt } from './yards.js';

const BANK_Y = 6.5;

/** The lake where the dock is, and the same height everywhere else. */
const groundAt = (x: number, z: number): number =>
  x > -6955 && x < -6600 && z > 5400 && z < 5960 ? DOCK.lakeY : BANK_Y;

function bench() {
  const at = { x: 0, y: 0, z: 0 };
  const heard: string[] = [];
  const notes: string[] = [];
  const purse = { dollars: 100 };
  const host = {
    materials: { get: () => new Material() },
    mixer: {
      speech: () => undefined,
      play: (name: string) => heard.push(name),
      cue: (name: string) => heard.push(name),
      cueLoop: () => ({ set: () => undefined, stop: () => undefined }),
      musicBox: () => undefined,
      horn: () => undefined,
      doorChime: () => undefined,
    },
    haptics: { play: () => undefined },
    wallet: {
      spend(amount: number) {
        if (purse.dollars < amount) return false;
        purse.dollars -= amount;
        return true;
      },
      earn(amount: number) {
        purse.dollars += amount;
      },
    },
    movePlayer: (spot: { x: number; z: number }, y: number) => void Object.assign(at, spot, { y }),
    skyMs: () => Date.UTC(2026, 6, 1, 19, 5),
    note: (text: string) => notes.push(text),
    groundAt,
    streetAt: groundAt,
    isRoad: (x: number, z: number) => nearestTo(lineOf(OCEAN_LINE), x, z).awayM < 7,
  } as unknown as WorldHost;
  const tools: SquareTools = {
    host,
    moveTo: (x, z, _headingRad, y) => void Object.assign(at, { x, y, z }),
    hang: (_name, _note, { body }) => new Mesh(body),
    bring: () => undefined,
  };
  return { at, heard, notes, purse, tools };
}

function finish<T>(job: Building<T>): T {
  for (;;) {
    const piece = job.next();
    if (piece.done === true) return piece.value;
  }
}

function built(square: Square) {
  const it = bench();
  const site: Site = { b: parkBuilder(), ground: groundAt, solids: [], roll: dice(1849) };
  const life = finish(square.build(site, it.tools)) as SquareLife;
  return { ...it, site, life, geometry: site.b.finish().body };
}

const step = (x: number, y: number, z: number, more: Partial<Step> = {}): Step => ({
  deltaS: 0.1, elapsedS: 0, held: false, x, y, z, headingRad: 0, speedMps: 1, onFoot: true,
  steerX: 0, steerZ: 0, night: false, boost: 1, skyMs: 0, camera: new PerspectiveCamera(), ...more,
}); // prettier-ignore

const named = (name: string): Square => WEST.find((square) => square.name === name)!;

describe('the places of the south-west', () => {
  it.each(WEST.map((square) => [square.name, square] as const))(
    'builds %s of few, finite triangles, near where it is said to be',
    (_name, square) => {
      const { geometry, site } = built(square);
      const position = geometry.getAttribute('position');
      const triangles = (geometry.getIndex()?.count ?? position.count) / 3;
      expect(triangles).toBeGreaterThan(20);
      expect(triangles).toBeLessThan(15_500);
      for (let i = 0; i < position.count; i += 1) {
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        expect(Math.hypot(x - square.x, z - square.z)).toBeLessThan(square.seenM);
        expect(y).toBeGreaterThanOrEqual(DOCK.lakeY - 3);
      }
      for (const { minX, maxX, minZ, maxZ } of site.solids) {
        expect(minX).toBeLessThan(maxX);
        expect(minZ).toBeLessThan(maxZ);
      }
    },
  );

  it('puts visitors down on the ground, not inside of anything', () => {
    const solids = WEST.flatMap((square) => built(square).site.solids);
    for (const { stand } of WEST_PLACES)
      for (const { minX, maxX, minZ, maxZ } of solids)
        expect(stand.x > minX && stand.x < maxX && stand.z > minZ && stand.z < maxZ).toBe(false);
  });
});

describe('alongLine', () => {
  const out = { x: 0, z: 0, yaw: 0 };

  it('stops at the ends of an open line', () => {
    const line = alongLine([[0, 0], [10, 0], [10, 10]], false); // prettier-ignore
    expect(line.long).toBe(20);
    line.at(15, out);
    expect(out).toEqual({ x: 10, z: 5, yaw: 0 });
    line.at(90, out);
    expect([out.x, out.z]).toEqual([10, 10]);
  });

  it('goes round a closed one', () => {
    const line = alongLine([[0, 0], [10, 0], [10, 10], [0, 10]], true); // prettier-ignore
    expect(line.long).toBe(40);
    line.at(-5, out);
    expect([out.x, out.z]).toEqual([0, 5]);
  });
});

describe('the rod', () => {
  it('has something on it only while the float is under', () => {
    const rod = createRod(() => 0);
    expect(rod.step(9)).toBeNull();
    rod.cast();
    expect(rod.pull()).toBeNull();
    expect(rod.step(2.6)).toBe('bite');
    expect(rod.pull()).toEqual({ what: 'trout', cm: 21, isBest: true });
    expect(rod.step(2.6)).toBe('bite');
    expect(rod.step(BITE_S + 0.1)).toBe('away');
    expect(rod.pull()).toBeNull();
  });

  it('knows the longest one, and brings up other things too', () => {
    // Each pull rolls for the next wait, for what it is, and for how long a trout is.
    const rolls = [0, 0, 0.1, 0.9, 0, 0.1, 0.5, 0, 0.99, 0, 0.6];
    const rod = createRod(() => rolls.shift() ?? 0);
    const next = () => {
      while (rod.step(1) !== 'bite');
      return rod.pull();
    };
    rod.cast();
    expect(next()).toEqual({ what: 'trout', cm: 60, isBest: true });
    expect(next()).toEqual({ what: 'trout', cm: 33, isBest: false });
    expect([next()!.what, next()!.what]).toEqual(['keys', 'ball']);
    expect(rod.bestCm).toBe(60);
  });
});

describe('Lake Merced', () => {
  it('lets hired boats go round on water only', () => {
    const line = alongLine(ROWED, true);
    const out = { x: 0, z: 0, yaw: 0 };
    const lake = (): number => DOCK.lakeY;
    for (let s = 0; s < line.long; s += 5) {
      line.at(s, out);
      expect(isAfloat(lake, out.x, out.z)).toBe(true);
    }
    expect(isAfloat(lake, -6930, DOCK.z)).toBe(false);
    expect(isAfloat(() => BANK_Y, -6800, 5700)).toBe(false);
  });

  it('pays for the longest trout, pulled while the float is under', () => {
    const { heard, life, notes, purse } = built(named('merced-dock'));
    const by = step(DOCK.angler[0] - 1, DOCK.y, DOCK.angler[1]);
    life.offer(by)!.run();
    life.offer(by)!.run();
    expect([notes.pop(), purse.dollars]).toEqual(['Nothing yet. He sighs', 100]);
    for (let i = 0; i < 2000 && purse.dollars === 100; i += 1) {
      const before = heard.length;
      life.step(by);
      if (heard.length > before) life.offer(by)!.run();
    }
    expect(purse.dollars).toBe(105);
    expect(notes.pop()).toContain('Your longest');
  });

  it('hires a boat out for money, and has it back at the dock', () => {
    const { at, life, purse } = built(named('merced-dock'));
    const near = step(-6908, DOCK.y, DOCK.boat[1]);
    life.offer(near)!.run();
    expect([life.inSeat, purse.dollars]).toEqual([true, 95]);
    for (let i = 0; i < 100; i += 1) life.step(step(at.x, at.y, at.z, { steerZ: -1 }));
    life.offer(near)!.run();
    expect(life.inSeat).toBe(false);
    expect(at.y).toBe(DOCK.y);
  });
});

describe('the wings of Fort Funston', () => {
  const [lx, lz] = FUNSTON.launch;
  const off = (): Flight => ({
    x: lx - 15,
    y: 57,
    z: lz,
    yaw: -Math.PI / 2,
    mps: 9,
    climb: 0,
    bank: 0,
  });

  it('are carried along the bluffs and nowhere else', () => {
    const edge = edgeAt(7160);
    expect(liftAt(edge - 14, 57, 7160)).toBeGreaterThan(3);
    expect(liftAt(edge - 200, 57, 7160)).toBeLessThan(0.1);
    expect(liftAt(edge + 90, 57, 7160)).toBeLessThan(0.1);
    expect(liftAt(edge - 14, 150, 7160)).toBe(0);
    expect(liftAt(edgeAt(7700) - 14, 57, 7700)).toBe(0);
  });

  it('come down in the sea if nobody turns, and stay up along the edge', () => {
    const straight = off();
    for (let i = 0; i < 1200 && straight.y > 0; i += 1) glide(straight, 0.1, 0, 0);
    expect(straight.y).toBeLessThanOrEqual(0);
    const along = off();
    along.yaw = Math.PI;
    along.x = edgeAt(along.z) - 14;
    for (let i = 0; i < 250; i += 1) {
      glide(along, 0.1, 0, 0);
      along.x = edgeAt(along.z) - 14;
    }
    expect(along.y).toBeGreaterThan(75);
  });

  it('turn right with the stick to the right', () => {
    const it = off();
    for (let i = 0; i < 20; i += 1) glide(it, 0.1, 1, 0);
    // From the west towards the north.
    expect(it.z).toBeLessThan(lz);
    expect(it.bank).toBeGreaterThan(0.5);
  });

  it('go round without a jump, and are back where they began', () => {
    const [was, is] = [0, 0].map((): Lap => ({ doing: 'stands', x: 0, y: 0, z: 0, yaw: 0, bank: 0, climb: 0 })); // prettier-ignore
    const done = new Set<string>();
    onLap(0, 0, was!);
    for (let t = 0.1; t <= LAP_S; t += 0.1) {
      onLap(t, 10, is!);
      done.add(is!.doing);
      expect(Math.hypot(is!.x - was!.x, is!.z - was!.z)).toBeLessThan(2);
      if (is!.doing === 'flies' && is!.x > edgeAt(is!.z)) expect(is!.y).toBeGreaterThan(53);
      Object.assign(was!, is!);
    }
    expect([...done]).toEqual(['stands', 'runs', 'flies', 'walks']);
    expect(Math.hypot(is!.x - lx, is!.z - lz)).toBeLessThan(1);
  });

  it('take somebody along for money, and set him down on his feet', () => {
    const { at, life, purse } = built(named('fort-funston'));
    life.offer(step(lx, 57, lz))!.run();
    expect([life.inSeat, purse.dollars]).toEqual([true, 80]);
    expect(life.offer(step(lx, 57, lz))).toBeNull();
    for (let i = 0; i < 40; i += 1) life.step(step(at.x, at.y, at.z));
    expect(life.offer(step(at.x, at.y, at.z))!.prompt).toBe('to land');
    life.offer(step(at.x, at.y, at.z))!.run();
    expect([life.inSeat, at.x, at.z]).toEqual([false, ...FUNSTON.field]);
  });
});

describe('the dog', () => {
  it('runs after the ball and lays it down before whoever threw it', () => {
    const rex = createFetch([0, 0]);
    expect(rex.step(0.1, 0, 1)).toBe(false);
    rex.throwTo([0, 0], [18, 0]);
    let isBack = false;
    for (let i = 0; i < 120 && !isBack; i += 1) isBack = rex.step(0.1, 3, 0);
    expect(isBack).toBe(true);
    expect(rex.doing).toBe('waits');
    expect(Math.hypot(rex.ball.x - 3, rex.ball.z)).toBeLessThan(2);
    expect(rex.ball.up).toBe(0);
  });

  it('goes home with it when nobody has waited', () => {
    const rex = createFetch([0, 0]);
    rex.throwTo([0, 0], [18, 0]);
    for (let i = 0; i < 150; i += 1) expect(rex.step(0.1, 80, 0)).toBe(false);
    expect(Math.hypot(rex.dog.x, rex.dog.z)).toBeLessThan(0.5);
  });
});

describe('the K', () => {
  const spot = { x: 0, z: 0, yaw: 0 };
  const on = (s: number): [number, number] => {
    onLine(K_WAY, s, 0, spot);
    return [spot.x, spot.z];
  };

  it('stands where it stood when the driver has walked to the other end', () => {
    for (const { s } of K_TURNS)
      for (const m of [0, 9, CAR_M]) {
        const [[ax, az], [bx, bz]] = [
          on(s - m),
          on((s === K_WAY.longM ? 0 : s) + CAR_M - (CAR_M - m)),
        ];
        expect(Math.hypot(ax - bx, az - bz)).toBeLessThan(0.3);
      }
  });

  it('stops beside every island, and never on one', () => {
    expect(K_STOPS.map(({ name }) => name)).toEqual(['CERRITOS', 'FAIRFIELD', 'JULES', 'MIRAMAR', 'MIRAMAR', 'JULES', 'FAIRFIELD', 'CERRITOS', 'APTOS', 'APTOS']); // prettier-ignore
    const order = [...K_PLATFORMS.slice(1), K_PLATFORMS[0]!];
    K_STOPS.forEach(({ s }, i) => {
      const { from, to } = order[i]!;
      const [x, z] = on(s - CAR_M / 2);
      const { awayM } = nearestTo(lineOf([from, to]), x, z);
      expect(awayM).toBeGreaterThan(1.9);
      expect(awayM).toBeLessThan(3.3);
    });
  });

  it('goes to and fro for hours, one at a time through the ends', () => {
    const mind = createTramMind(K_WAY, K_STOPS, CAR_M, 3, K_TURNS);
    const seen = mind.trains.map(() => new Set<number>());
    for (let t = 0; t < 3600; t += 0.05) {
      mind.step(0.05, () => Infinity);
      mind.trains.forEach((train, i) => {
        if (train.dwellS > 0) seen[i]!.add(train.next);
      });
      if (Math.round(t * 20) % 10 !== 0) continue;
      const cars = mind.trains.map(({ s }) => [0.5, CAR_M / 2, CAR_M - 0.5].map((m) => on(s - m)));
      for (const [i, one] of cars.entries())
        for (const other of cars.slice(i + 1))
          for (const [ax, az] of one)
            for (const [bx, bz] of other) expect(Math.hypot(ax - bx, az - bz)).toBeGreaterThan(2.6);
    }
    for (const stops of seen) expect(stops.size).toBe(K_STOPS.length);
  });

  it('takes money for a ride, and lets nobody off between the stops', () => {
    const { life, purse, site } = built(named('ocean-avenue'));
    const { from, to } = K_PLATFORMS[3]!;
    const by = step((from[0] + to[0]) / 2, 77, (from[1] + to[1]) / 2);
    let spot = null;
    for (let i = 0; i < 6000 && spot === null; i += 1) {
      life.step(by);
      spot = life.offer(by);
    }
    expect(spot!.prompt).toBe('to ride the K, $3');
    expect(site.solids.length).toBeGreaterThan(2);
    spot!.run();
    life.step(by);
    expect([life.inSeat, purse.dollars]).toEqual([true, 97]);
    life.offer(by)!.run();
    expect(life.inSeat).toBe(true);
    for (let i = 0; i < 1500 && life.inSeat; i += 1) life.step(by);
    expect(life.inSeat).toBe(false);
  });
});

describe('the sundial', () => {
  it('has the shadow of its edge lie on the hour, in winter and in summer', () => {
    for (const month of [0, 3, 6, 10])
      for (const hour of [17, 19, 21, 23]) {
        const atMs = Date.UTC(2026, month, 14, hour);
        const { altitudeRad, azimuthRad } = solarPosition(atMs);
        // The end of the edge is north of its foot and up; the sun pushes its shadow away.
        const high = Math.sin(LEAN_RAD);
        const away = high / Math.tan(altitudeRad);
        const east = -Math.sin(azimuthRad) * away;
        const north = Math.cos(LEAN_RAD) - Math.cos(azimuthRad) * away;
        expect(Math.atan2(east, north)).toBeCloseTo(shadowRad(sunHour(atMs)), 2);
      }
  });

  it('draws it on the dial and nowhere else, and none by night', () => {
    const wedge = { r: 5.2, toe: 2.6, long: 6.7, high: 5.2, wide: 0.42 };
    for (const hour of [15, 20, 23, 25]) {
      const shape = shadowOf(wedge, Date.UTC(2026, 6, 1, hour));
      expect(shape.length).toBeGreaterThan(3);
      expect(shape.length).toBeLessThan(38);
      for (const [x, z] of shape) expect(Math.hypot(x, z)).toBeLessThan(5.24);
    }
    // At eight in the morning it lies to the west, at four in the afternoon to the east.
    const east = (hour: number): number =>
      Math.max(...shadowOf(wedge, Date.UTC(2026, 6, 1, hour)).map(([x]) => x));
    expect(east(15)).toBeLessThan(0.3);
    expect(east(23)).toBeGreaterThan(3);
    expect(shadowOf(wedge, Date.UTC(2026, 6, 1, 7))).toEqual([]);
  });

  it('is an hour and a bit behind the phone in summer, and has no opinion at night', () => {
    expect(readDial(Date.UTC(2026, 6, 1, 20, 30))).toContain('The sun says 12:1');
    expect(readDial(Date.UTC(2026, 6, 1, 20, 30))).toContain('the phone 1:30 PM');
    expect(readDial(Date.UTC(2026, 6, 1, 7))).toContain('Any time you like');
  });
});

describe('the stairs of the Student Center', () => {
  /** A point of the world, from the metres of the building. */
  const at = (along: number, out: number): readonly [number, number] => {
    const [s, c] = [Math.sin(STATE.yaw), Math.cos(STATE.yaw)];
    return [STATE.at[0] + along * c + out * s, STATE.at[1] - along * s + out * c];
  };
  const middle = (STAIR.x0 + STAIR.x1) / 2;

  it('go from the plaza to the roof and nowhere else', () => {
    expect(inState(...at(3, -2)).map((m) => Math.round(m * 1000) / 1000)).toEqual([3, -2]);
    expect(stairAt(...at(middle, STAIR.foot - 0.01))).toBeCloseTo(0, 1);
    expect(stairAt(...at(middle, STAIR.top - 0.01))).toBe(STAIR.high);
    expect(stairAt(...at(middle, STAIR.foot + 1))).toBeNull();
    expect(stairAt(...at(STAIR.x1 + 1, STAIR.top))).toBeNull();
  });

  it('never go down on the way up, on the steps or over the seats', () => {
    for (const along of [middle, STAIR.x0 + 0.5]) {
      let last = 0;
      for (let out = STAIR.foot - 0.01; out > STAIR.top; out -= 0.05) {
        const high = stairAt(...at(along, out))!;
        expect(high).toBeGreaterThanOrEqual(last - 1e-9);
        last = high;
      }
      expect(last).toBeGreaterThan(STAIR.high * 0.9);
    }
  });
});

describe('a basket', () => {
  it('goes over the straight line and comes down on the ring', () => {
    expect([arcM(0, 5), arcM(1, 5)]).toEqual([0, 0]);
    expect(arcM(0.5, 5)).toBeGreaterThan(1);
  });

  it('is likelier from near by, and never sure', () => {
    expect(oddsAt(1)).toBeGreaterThan(oddsAt(6));
    expect(oddsAt(0)).toBeLessThan(1);
    expect(oddsAt(40)).toBeGreaterThan(0);
  });
});

describe('Little Puffer', () => {
  /** Runs it until it says something, or gives up. */
  const until = (mind: ReturnType<typeof createPuffer>, freeM = Infinity, mostS = 200) => {
    for (let t = 0; t < mostS; t += 0.05) {
      const word = mind.step(0.05, freeM);
      if (word !== null) return { word, t };
    }
    return null;
  };

  it('goes once round and stops where it began', () => {
    const mind = createPuffer(270, 40);
    expect(until(mind)?.word).toBe('off');
    const back = until(mind);
    expect(back?.word).toBe('back');
    expect(back?.t).toBeGreaterThan(60);
    expect(mind.train).toMatchObject({ s: 40, mps: 0 });
    expect(mind.train.waitS).toBeGreaterThan(5);
  });

  it('does not wait long once somebody has paid', () => {
    const mind = createPuffer(270, 40);
    mind.hurry();
    expect(until(mind)?.t).toBeLessThan(3);
  });

  it('stops for whoever stands on the line, and goes on after', () => {
    const mind = createPuffer(270, 40);
    until(mind);
    for (let i = 0; i < 200; i += 1) mind.step(0.05, Infinity);
    const { s } = mind.train;
    for (let i = 0; i < 100; i += 1) mind.step(0.05, Math.max(0, s + 6 - mind.train.s));
    expect(mind.train.mps).toBeLessThan(0.1);
    expect(mind.train.s).toBeLessThan(s + 6);
    expect(until(mind)?.word).toBe('back');
  });
});
