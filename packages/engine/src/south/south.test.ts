import { Material, Mesh, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import type { Site } from '../squares/kit.js';
import type { Square, SquareLife, SquareTools } from '../squares/near-squares.js';
import { blockedBy } from '../world/sf-landing.js';
import { panelsOf } from './alleys.js';
import { CUTS, SHOW_S, stanceAt } from './calle.js';
import { brushOn, MURALS, TAGS } from './murals.js';
import { TURN_S } from './doggie.js';
import { SOUTH } from './near-south.js';
import { ALWAYS, windOn } from './haight.js';
import { evenly, faster } from './seward.js';
import {
  ALLEYS,
  CALLE,
  DOGGIE,
  HAIGHT,
  HYDRANT,
  SEWARD,
  SOUTH_PLACES,
  TILED,
} from './south-plan.js';

const GROUND_Y = 11;
const HILL_M = 34;

/** A hill only where the tiled steps are: they cannot be climbed on the flat. */
function groundAt(x: number, z: number): number {
  const [foot, head] = [TILED.foot, TILED.head];
  if (Math.abs(z - foot[1]) > 30) return GROUND_Y;
  const share = (x - foot[0]) / (head[0] - foot[0]);
  return GROUND_Y + Math.min(1, Math.max(0, share)) * HILL_M;
}

function bench() {
  const at = { x: 0, y: GROUND_Y, z: 0 };
  const heard: string[] = [];
  const purse = { dollars: 1 };
  const meshes = new Map<string, Mesh>();
  const host = {
    materials: { get: () => new Material() },
    mixer: {
      speech: () => undefined,
      play: (name: string) => heard.push(name),
      doorChime: () => undefined,
      horn: () => undefined,
      musicBox: () => heard.push('musicBox'),
      cue: (name: string) => heard.push(name),
    },
    haptics: { play: () => undefined },
    wallet: {
      spend(amount: number) {
        if (purse.dollars < amount) return false;
        purse.dollars -= amount;
        return true;
      },
    },
    skyMs: () => Date.UTC(2026, 6, 1, 19, 5),
    note: () => undefined,
    groundAt,
    streetAt: groundAt,
  } as unknown as WorldHost;
  const tools: SquareTools = {
    host,
    moveTo: (x, z, _headingRad, y) => {
      Object.assign(at, { x, y, z });
    },
    hang(name, _note, { body }) {
      const mesh = new Mesh(body);
      meshes.set(name, mesh);
      return mesh;
    },
    bring: () => undefined,
  };
  return { at, heard, host, meshes, purse, tools };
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
  const life = finish(square.build(site, it.tools)) as SquareLife | undefined;
  return { ...it, site, life, geometry: site.b.finish().body };
}

const step = (x: number, y: number, z: number): Step => ({
  deltaS: 0.1, elapsedS: 0, held: false, x, y, z, headingRad: 0, speedMps: 1, onFoot: true,
  steerX: 0, steerZ: 0, night: false, boost: 1, skyMs: 0, camera: new PerspectiveCamera(),
}); // prettier-ignore

const named = (name: string): Square => SOUTH.find((square) => square.name === name)!;

describe('the places of the south', () => {
  it.each(SOUTH.map((square) => [square.name, square] as const))(
    'builds %s of few, finite triangles, near where it is said to be',
    (_name, square) => {
      const { geometry, site } = built(square);
      const position = geometry.getAttribute('position');
      const triangles = (geometry.getIndex()?.count ?? position.count) / 3;
      expect(triangles).toBeGreaterThan(20);
      expect([square.name, triangles, triangles < 15_500]).toEqual([square.name, triangles, true]);
      for (let i = 0; i < position.count; i += 1) {
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        expect(Math.hypot(x - square.x, z - square.z)).toBeLessThan(120);
        expect(y).toBeGreaterThanOrEqual(GROUND_Y - 3);
      }
      for (const { minX, maxX } of site.solids) {
        expect(minX).toBeLessThan(maxX);
        expect(Math.abs(minX - square.x)).toBeLessThan(120);
      }
    },
  );

  it('puts visitors down on the ground, not inside of anything', () => {
    const solids = SOUTH.flatMap((square) => built(square).site.solids);
    for (const { stand } of SOUTH_PLACES)
      for (const { minX, maxX, minZ, maxZ } of solids)
        expect(stand.x > minX && stand.x < maxX && stand.z > minZ && stand.z < maxZ).toBe(false);
  });
});

describe('panelsOf', () => {
  it('puts a picture on both sides, looking at the alley, and cuts long walls up', () => {
    const alley = {
      ...ALLEYS[0]!,
      from: [0, 0] as const,
      to: [30, 0] as const,
      walls: [
        [1, 2, 22, 4, 6, 3.7],
        [-1, 5, 11, 3, 3, 0],
      ] as const,
    };
    const panels = panelsOf({ ground: groundAt }, alley);
    expect(panels.map(({ fence }) => fence)).toEqual([false, false, false, true]);
    for (const { x, z, yaw, wide } of panels.slice(0, 3)) {
      expect(z).toBeCloseTo(4 + (x - 2) / 10, 3);
      // Straight at the alley would be a half turn; this wall is turned a tenth.
      expect(Math.tan(yaw)).toBeCloseTo(-0.1, 3);
      expect(Math.cos(yaw)).toBeLessThan(0);
      expect(wide).toBeLessThan(7.6);
    }
    expect(panels[3]).toMatchObject({ x: 8, z: -3, wide: 6 });
    expect(Math.cos(panels[3]!.yaw)).toBeCloseTo(1, 5);
  });
});

describe('the murals', () => {
  it.each([...MURALS, ...TAGS].map((mural, i) => [i, mural] as const))(
    'keeps picture %i on its wall, whatever the wall is like',
    (_i, mural) => {
      for (const [w, h] of [
        [2.4, 3.7],
        [6.2, 2],
        [6.2, 3.7],
      ] as const) {
        const b = parkBuilder();
        mural(brushOn(b, w, h), dice(3));
        expect(b.triangles).toBeGreaterThan(2);
        expect(b.triangles).toBeLessThan(900);
        const position = b.finish().body.getAttribute('position');
        for (let i = 0; i < position.count; i += 1) {
          expect(Math.abs(position.getX(i))).toBeLessThan(w / 2 + 0.6);
          expect(position.getY(i)).toBeGreaterThan(-0.05);
          expect(position.getY(i)).toBeLessThan(h + 0.3);
        }
      }
    },
  );

  it('hang along both alleys, and one wall is free to spray on', () => {
    for (const alley of ALLEYS) {
      const { life, meshes, site } = built(named(alley.id));
      expect(panelsOf(site, alley).length).toBeGreaterThan(12);
      const sprayed = meshes.get(`${alley.id}-tags`)!.geometry;
      expect(sprayed.drawRange.count).toBe(0);
      let offer = null;
      for (const { x, z, yaw } of panelsOf(site, alley))
        offer ??= life!.offer(step(x + Math.sin(yaw), GROUND_Y, z + Math.cos(yaw)));
      expect(offer?.prompt).toBe('Spray');
      const [dx, dz] = [alley.to[0] - alley.from[0], alley.to[1] - alley.from[1]];
      const middle = Array.from({ length: 200 }, (_, i) =>
        life!.offer(step(alley.from[0] + (dx * i) / 200, GROUND_Y, alley.from[1] + (dz * i) / 200)),
      );
      expect(middle.some((one) => one?.prompt === 'Spray')).toBe(true);
      // The fences stop whoever walks into them, and nobody who walks past them.
      const isBlocked = blockedBy(site.solids);
      for (const { x, z, fence } of panelsOf(site, alley))
        if (fence) expect(isBlocked(x, z)).toBe(true);
      for (let i = 0; i <= 200; i += 1)
        expect(isBlocked(alley.from[0] + (dx * i) / 200, alley.from[1] + (dz * i) / 200)).toBe(false); // prettier-ignore
      const before = sprayed.drawRange.count;
      offer!.run();
      expect(sprayed.drawRange.count).toBeGreaterThan(before);
    }
  });
});

describe('the tiled steps', () => {
  it('carry whoever walks on them, higher and higher', () => {
    const { life, heard } = built(named('tiled-steps'));
    let last = -Infinity;
    for (let share = 0.02; share < 1; share += 0.01) {
      const x = TILED.foot[0] + (TILED.head[0] - TILED.foot[0]) * share;
      const z = TILED.foot[1] + (TILED.head[1] - TILED.foot[1]) * share;
      const y = life!.landAt(x, z, { x, y: groundAt(x, z), z } as never);
      const height = typeof y === 'number' ? y : (y as { y?: number } | null)?.y;
      if (height === undefined) continue;
      expect(height).toBeGreaterThanOrEqual(last);
      last = height;
      life!.step(step(x, height, z));
    }
    expect(last).toBeGreaterThan(GROUND_Y + HILL_M * 0.9);
    expect(heard.length).toBeGreaterThan(5);
  });
});

describe('the slides of Seward Street', () => {
  const stand = SOUTH_PLACES.find(({ id }) => id === 'seward-slides')!.stand;

  it('lays points at even steps along a bent line, from end to end', () => {
    const line = evenly([[0, 0], [10, 0], [16, 8]], 40); // prettier-ignore
    expect(line).toHaveLength(41);
    expect(line[0]).toEqual([0, 0]);
    expect(line[40]![0]).toBeCloseTo(16, 5);
    const steps = line.slice(1).map(([x, z], i) => Math.hypot(x - line[i]![0], z - line[i]![1]));
    expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1.1);
  });

  it('is faster when steep, faster still when tucked in, and never stops', () => {
    expect(faster(4, 0.6, 0.1, false)).toBeGreaterThan(faster(4, 0.3, 0.1, false));
    expect(faster(6, 0.6, 0.1, true)).toBeGreaterThan(faster(6, 0.6, 0.1, false));
    let mps = 5;
    for (let i = 0; i < 200; i += 1) mps = faster(mps, 0, 0.1, false);
    expect(mps).toBeGreaterThan(0.3);
  });

  it('takes whoever sits down at the top to the sand', () => {
    const { at, life } = built(named('seward-slides'));
    // Two steps on from where the map puts one down.
    const [x, z] = SEWARD.line[0]!;
    expect(Math.hypot(x - stand.x, z - stand.z)).toBeLessThan(5);
    const top = life!.offer(step(x, GROUND_Y, z + 1));
    expect(top?.prompt).toBe('Slide down');
    top!.run();
    expect(life!.inSeat).toBe(true);
    for (let i = 0; i < 600 && life!.inSeat; i += 1) life!.step(step(stand.x, GROUND_Y, stand.z));
    expect(life!.inSeat).toBe(false);
    expect(Math.hypot(at.x - stand.x, at.z - stand.z)).toBeGreaterThan(8);
    expect(life!.offer(step(at.x, at.y, at.z))).toBeNull();
  });
});

describe('24th Street', () => {
  it('cuts every paper to the same number of squares', () => {
    for (const cut of CUTS) {
      expect(cut).toHaveLength(CUTS[0]!.length);
      for (const row of cut) expect(row).toHaveLength(CUTS[0]![0]!.length);
    }
  });

  it('lifts the car, rocks it, and has it down again at the end', () => {
    expect(stanceAt(-1)).toEqual({ lift: 0, pitch: 0, roll: 0 });
    expect(stanceAt(SHOW_S)).toEqual({ lift: 0, pitch: 0, roll: 0 });
    let last = stanceAt(0);
    for (let t = 0; t < SHOW_S; t += 1 / 60) {
      const now = stanceAt(t);
      expect(Math.abs(now.lift - last.lift)).toBeLessThan(0.03);
      expect(Math.abs(now.pitch - last.pitch)).toBeLessThan(0.05);
      expect(Math.abs(now.roll - last.roll)).toBeLessThan(0.05);
      last = now;
    }
  });

  it('offers the switches at the car, and not while it hops', () => {
    const { heard, life } = built(named('calle-24'));
    const { from, to, car } = CALLE;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    const at = step(from[0] + ux * car.along - uz * (car.south + 2), GROUND_Y, from[1] + uz * car.along + ux * (car.south + 2)); // prettier-ignore
    const offer = life!.offer(at);
    expect(offer?.prompt).toBe('Hit the switches');
    const [back, aside] = [car.along - 4.3, car.south + 1.9];
    const behind = step(from[0] + ux * back - uz * aside, GROUND_Y, from[1] + uz * back + ux * aside); // prettier-ignore
    expect(life!.offer(behind)?.prompt).toBe('Hit the switches');
    offer!.run();
    expect(life!.offer(at)).toBeNull();
    for (let i = 0; i <= SHOW_S * 10 + 1; i += 1) life!.step(at);
    expect(heard.filter((name) => name === 'stepMetal').length).toBe(5);
    expect(life!.offer(at)?.prompt).toBe('Hit the switches');
  });
});

describe('the Doggie of Sloat Boulevard', () => {
  it('turns once at a whistle, then looks at whoever that was, and forgets who walks off', () => {
    const { life, meshes } = built(named('doggie-pole'));
    const head = [...meshes.values()][0]!;
    const by = (x: number, z: number): Step => step(DOGGIE.x + x, GROUND_Y, DOGGIE.z + z);
    const wait = (at: Step, seconds: number): void => {
      for (let i = 0; i < seconds * 10; i += 1) life!.step(at);
    };
    const looksAt = (x: number, z: number): number => Math.cos(head.rotation.y - Math.atan2(x, z));

    wait(by(0, 3), 5);
    expect(looksAt(1, 0)).toBeCloseTo(1, 2);
    life!.offer(by(0, 3))!.run();
    expect(life!.offer(by(0, 3))).toBeNull();
    wait(by(0, 3), TURN_S / 2);
    expect(looksAt(1, 0)).toBeLessThan(-0.9);
    wait(by(0, 3), 10);
    expect(looksAt(0, 1)).toBeGreaterThan(0.99);
    wait(by(-20, 0), 10);
    expect(looksAt(-1, 0)).toBeGreaterThan(0.99);
    wait(by(-80, 0), 10);
    expect(looksAt(1, 0)).toBeGreaterThan(0.99);
  });
});

describe('the golden hydrant', () => {
  it('shines when it is painted, and the paint dries', () => {
    const { life, meshes } = built(named('golden-hydrant'));
    const at = step(HYDRANT.x, GROUND_Y, HYDRANT.z + 1);
    const wet = [...meshes.values()].find(({ visible }) => !visible)!;
    life!.offer(at)!.run();
    expect(wet.visible).toBe(true);
    for (let i = 0; i < 1000; i += 1) life!.step(at);
    expect(wet.visible).toBe(false);
  });
});

describe('Haight and Ashbury', () => {
  it('has a clock that goes right for a moment and then thinks better of it', () => {
    expect(windOn(-1, 700)).toBe(0);
    expect(windOn(3, 700)).toBe(700);
    expect(windOn(60, 700)).toBe(0);
    for (let t = 0; t < 9.2; t += 1 / 60) {
      const to = windOn(t, 700);
      expect(to >= 0 && to <= 700).toBe(true);
    }
  });

  it('winds it from under it, and stands at twenty past four again after', () => {
    const { life, meshes } = built(named('haight-ashbury'));
    const points = meshes.get('haight-clock')!.geometry.getAttribute('position');
    const before = Array.from(points.array);
    const at = step(HAIGHT.clock.under[0], GROUND_Y, HAIGHT.clock.under[1]);
    const wind = life!.offer(at)!;
    expect(wind.prompt).toBe('Set the clock');
    wind.run();
    expect(life!.offer(at)).toBeNull();
    for (let i = 0; i < 35; i += 1) life!.step(at);
    expect(Array.from(points.array)).not.toEqual(before);
    for (let i = 0; i < 80; i += 1) life!.step(at);
    Array.from(points.array).forEach((n, i) => expect(n).toBeCloseTo(before[i]!, 5));
    expect(ALWAYS).toBe(260);
  });

  it('plays for a dollar, once at a time, and not on credit', () => {
    const { heard, life, purse } = built(named('haight-ashbury'));
    const at = step(HAIGHT.player.at[0], GROUND_Y, HAIGHT.player.at[1] + 1.6);
    life!.offer(at)!.run();
    expect(purse.dollars).toBe(0);
    expect(life!.offer(at)).toBeNull();
    for (let i = 0; i < 60; i += 1) life!.step(at);
    const played = heard.length;
    life!.offer(at)!.run();
    expect(heard.length).toBe(played);
  });

  it('kicks from the knee only: what hangs out of the window stays there', () => {
    const { life, meshes } = built(named('haight-ashbury'));
    const points = meshes.get('haight-legs')!.geometry.getAttribute('position');
    const before = Array.from(points.array);
    life!.step({ ...step(HAIGHT.shop.at[0], GROUND_Y, HAIGHT.shop.at[1] + 5), elapsedS: 0.9 });
    const moved = Array.from({ length: points.count }, (_, i) => i).filter(
      (i) => Math.abs(points.getZ(i) - before[i * 3 + 2]!) > 1e-4,
    );
    expect(moved.length).toBeGreaterThan(100);
    expect(moved.length).toBeLessThan(points.count * 0.75);
  });
});
