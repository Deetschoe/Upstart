import { Material, Mesh, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import type { Site } from '../squares/kit.js';
import type { Square, SquareLife, SquareTools } from '../squares/near-squares.js';
import { alongLine } from './life.js';
import { isAfloat } from './merced.js';
import { WEST } from './near-west.js';
import { BITE_S, createRod } from './rod.js';
import { DOCK, ROWED, WEST_PLACES } from './west-plan.js';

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
