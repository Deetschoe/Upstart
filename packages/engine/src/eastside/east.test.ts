import { Material, Mesh, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import type { Site } from '../squares/kit.js';
import type { Square, SquareLife, SquareTools } from '../squares/near-squares.js';
import { LOOPS } from './candlestick.js';
import { RIDE } from './cowpalace.js';
import { BEACH, EAST_PLACES, EXCELSIOR, YARD } from './east-plan.js';
import { lifeOf } from './kit.js';
import { skipsOf } from './mclaren.js';
import { EAST } from './near-east.js';
import { POSTS, TRAILS } from './people.js';
import { SIZES } from './valley.js';

const GROUND_Y = 11;
const groundAt = (): number => GROUND_Y;

function bench() {
  const at = { x: 0, y: GROUND_Y, z: 0 };
  const heard: string[] = [];
  const notes: string[] = [];
  const eaten: string[] = [];
  const purse = { dollars: 9 };
  const meshes = new Map<string, Mesh>();
  const host = {
    materials: { get: () => new Material() },
    mixer: {
      speech: () => undefined,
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
    eat: ({ name }: { name: string }) => eaten.push(name),
    skyMs: () => Date.UTC(2026, 6, 1, 19, 5),
    note: (text: string) => notes.push(text),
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
  };
  return { at, eaten, heard, host, meshes, notes, purse, tools };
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

const step = (x: number, z: number, more: Partial<Step> = {}): Step => ({
  deltaS: 0.1, elapsedS: 0, held: false, x, y: GROUND_Y, z, headingRad: 0, speedMps: 1, onFoot: true,
  steerX: 0, steerZ: 0, night: false, boost: 1, skyMs: 0, camera: new PerspectiveCamera(), ...more,
}); // prettier-ignore

const named = (name: string): Square => EAST.find((square) => square.name === name)!;

/** What is offered under this name anywhere within `r` of a square's middle. */
function find(square: Square, life: SquareLife, prompt: string, r = 60) {
  for (let x = square.x - r; x <= square.x + r; x += 1)
    for (let z = square.z - r; z <= square.z + r; z += 1) {
      const offer = life.offer(step(x, z));
      if (offer?.prompt.startsWith(prompt) === true) return { offer, x, z };
    }
  throw new Error(`Nobody offers "${prompt}"`);
}

describe('the places of the south east', () => {
  it.each(EAST.map((square) => [square.name, square] as const))(
    'builds %s of few, finite triangles, near where it is said to be',
    (_name, square) => {
      const { geometry, site } = built(square);
      const position = geometry.getAttribute('position');
      const triangles = (geometry.getIndex()?.count ?? position.count) / 3;
      expect(triangles).toBeGreaterThan(20);
      expect([square.name, triangles, triangles < 15_500]).toEqual([square.name, triangles, true]);
      for (let i = 0; i < position.count; i += 1) {
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        expect(Math.hypot(x - square.x, z - square.z)).toBeLessThan(150);
        expect(y).toBeGreaterThanOrEqual(GROUND_Y - 3.5);
      }
      for (const { minX, maxX } of site.solids) {
        expect(minX).toBeLessThan(maxX);
        expect(Math.abs(minX - square.x)).toBeLessThan(150);
      }
    },
  );

  it('puts visitors down on the ground, not inside of anything', () => {
    const solids = EAST.flatMap((square) => built(square).site.solids);
    for (const { stand } of EAST_PLACES)
      for (const { minX, maxX, minZ, maxZ } of solids)
        expect(stand.x > minX && stand.x < maxX && stand.z > minZ && stand.z < maxZ).toBe(false);
  });

  it('has people wherever there is a pin, all of them somewhere real', () => {
    for (const { x, z } of EAST_PLACES)
      expect(POSTS.some((post) => Math.hypot(post.x - x, post.z - z) < 90)).toBe(true);
    for (const { x, z, yaw } of POSTS) expect(Number.isFinite(x + z + yaw)).toBe(true);
    for (const { line } of TRAILS) expect(line.length).toBeGreaterThan(1);
  });
});

describe('lifeOf', () => {
  it('offers the nearest thing that is open, and nothing from a car', () => {
    const deed = (x: number, prompt: string, isOpen = true) => ({
      at: [x, 0] as const, within: 3, prompt, isOpen: () => isOpen, run: () => undefined,
    }); // prettier-ignore
    const life = lifeOf([deed(0, 'one'), deed(2, 'two'), deed(2.2, 'shut', false)]);
    expect(life.offer(step(0.4, 0))?.prompt).toBe('one');
    expect(life.offer(step(2.1, 0))?.prompt).toBe('two');
    expect(life.offer(step(9, 0))).toBeNull();
    expect(life.offer(step(0.4, 0, { onFoot: false }))).toBeNull();
  });
});

describe('Mission Street', () => {
  it('sells food for money, and only for money', () => {
    const square = named('excelsior-row');
    const { eaten, life, notes, purse } = built(square);
    const { offer } = find(square, life, 'Pupusa');
    offer.run();
    offer.run();
    expect(purse.dollars).toBe(1);
    offer.run();
    expect(eaten).toEqual(['Pupusa', 'Pupusa']);
    expect(notes).toHaveLength(3);
  });

  it('counts punches, rings for ten in a row, and the bag swings and comes to rest', () => {
    const square = named('excelsior-row');
    const { heard, life, meshes } = built(square);
    const { offer, x, z } = find(square, life, 'Punch');
    const bag = meshes.get('excelsior-bag')!;
    let most = 0;
    for (let i = 0; i < 10; i += 1) {
      offer.run();
      for (let k = 0; k < 4; k += 1) life.step(step(x, z));
      most = Math.max(most, Math.abs(bag.rotation.x) + Math.abs(bag.rotation.z));
    }
    expect(heard.filter((sound) => sound.startsWith('punch'))).toHaveLength(10);
    expect(heard.at(-2)).toBe('punchFinisher');
    expect(heard.at(-1)).toBe('musicBox');
    expect(most).toBeGreaterThan(0.05);
    for (let k = 0; k < 300; k += 1) life.step(step(x, z));
    expect(Math.abs(bag.rotation.x) + Math.abs(bag.rotation.z)).toBeLessThan(0.02);
    expect(EXCELSIOR.hall).toBeLessThan(0);
  });
});

describe('McLaren Park', () => {
  it('has a tower that answers when somebody knocks, and never twice the same', () => {
    const square = named('mclaren-tower');
    const { life, notes } = built(square);
    const { offer } = find(square, life, 'Knock');
    offer.run();
    offer.run();
    expect(notes[0]).not.toBe(notes[1]);
  });

  it('has a band by day only', () => {
    const square = named('mclaren-amphitheater');
    const { life } = built(square);
    const { x, z } = find(square, life, 'Shout');
    life.step(step(x, z, { night: true }));
    expect(life.offer(step(x, z))).toBeNull();
    life.leave();
  });

  it('skips a stone as often as it says, over the water, one at a time', () => {
    const square = named('mclaren-lake');
    const { heard, life, meshes, notes } = built(square);
    const { offer, x, z } = find(square, life, 'Skip');
    offer.run();
    expect(life.offer(step(x, z))).toBeNull();
    const stone = meshes.get('mclaren-stone')!;
    for (let i = 0; i < 60; i += 1) life.step(step(x, z));
    expect(notes).toEqual([String(skipsOf(0))]);
    expect(heard.filter((sound) => sound === 'wade')).toHaveLength(skipsOf(0));
    expect(heard.filter((sound) => sound === 'splash')).toHaveLength(1);
    expect(stone.visible).toBe(false);
    expect(life.offer(step(x, z))?.prompt).toBe('Skip a stone');
  });
});

describe('Balboa Park', () => {
  it('has a streetcar that goes there and back, takes its walls along and waits for people', () => {
    const { life, meshes, site } = built(named('balboa-yard'));
    const car = meshes.get('balboa-learner')!;
    const { x, from, to } = YARD.drill;
    const been: number[] = [];
    for (let i = 0; i < 1000; i += 1) {
      life.step(step(0, 0));
      been.push(car.position.z);
    }
    expect(Math.max(...been)).toBeGreaterThan(to - 1);
    expect(Math.max(...been)).toBeLessThan(to + 1);
    expect(Math.min(...been)).toBeGreaterThan(from - 1);
    const { z } = car.position;
    expect(site.solids.some((wall) => wall.minX === x - 1.3 && wall.minZ < z && wall.maxZ > z)).toBe(true); // prettier-ignore
    const way = Math.sign(been.at(-1)! - been.at(-2)!) || 1;
    for (let i = 0; i < 50; i += 1) life.step(step(x, z + way * 9));
    expect(car.position.z).toBe(z);
  });

  it('has a bell and a stone face, and both have more to say than one thing', () => {
    for (const [name, prompt] of [['balboa-yard', 'Ring'], ['balboa-college', 'Stare']] as const) {
      const { life, notes } = built(named(name));
      const { offer } = find(named(name), life, prompt);
      offer.run();
      offer.run();
      expect(new Set(notes).size).toBe(2);
    }
  }); // prettier-ignore
});

describe('Visitacion Valley', () => {
  it('has a squash that grows with every can of water, and is gone when it is too large', () => {
    const square = named('valley-greenway');
    const { life, meshes, notes, site } = built(square);
    const { offer, x, z } = find(square, life, 'Water', 80);
    const squash = meshes.get('valley-squash')!;
    const sizes = SIZES.map(() => {
      offer.run();
      for (let i = 0; i < 60; i += 1) life.step(step(x, z));
      return squash.scale.x;
    });
    for (let i = 1; i < sizes.length - 1; i += 1) expect(sizes[i]!).toBeGreaterThan(sizes[i - 1]!);
    expect(sizes.at(-1)!).toBeLessThan(sizes[0]!);
    expect(notes).toEqual(SIZES);
    const { x: at } = squash.position;
    expect(site.solids.some(({ minX, maxX }) => Math.abs((minX + maxX) / 2 - at) < 1e-6)).toBe(true); // prettier-ignore
  });

  it('has a library that takes anything back', () => {
    const square = named('valley-library');
    const { life, heard, notes } = built(square);
    find(square, life, 'Return').offer.run();
    expect(heard).toContain('stepMetal');
    expect(notes[0]).toContain('Overdue');
  });
});

describe('Candlestick', () => {
  it('has one mast left, whose lamps go on and off', () => {
    const square = named('candlestick-ground');
    const { life, meshes, notes } = built(square);
    const { offer } = find(square, life, 'Throw', 95);
    const lamps = meshes.get('candlestick-lamps')!;
    expect(lamps.visible).toBe(false);
    offer.run();
    expect(lamps.visible).toBe(true);
    offer.run();
    expect(lamps.visible).toBe(false);
    expect(new Set(notes).size).toBe(2);
  });

  it('has a kite that loops one loop at a time, and leaves after the last', () => {
    const square = named('candlestick-beach');
    const { life, meshes, notes } = built(square);
    const { offer, x, z } = find(square, life, 'Fly');
    const kite = meshes.get('candlestick-kite')!;
    const pass = (seconds: number): void => {
      for (let i = 0; i < seconds * 10; i += 1) life.step(step(x, z));
    };
    for (let i = 0; i < LOOPS.count; i += 1) {
      offer.run();
      expect(life.offer(step(x, z))).toBeNull();
      expect(kite.position.x).toBeCloseTo(BEACH.reel[0]);
      pass(LOOPS.s + 0.2);
    }
    pass(3);
    expect(kite.position.x).toBeGreaterThan(BEACH.reel[0] + 20);
    expect(life.offer(step(x, z))).toBeNull();
    pass(LOOPS.goneS);
    expect(kite.position.x).toBeCloseTo(BEACH.reel[0]);
    expect(life.offer(step(x, z))?.prompt).toBe('Fly a loop');
    expect(notes).toHaveLength(LOOPS.count);
  });

  it('keeps its sails on the water', () => {
    const { life, meshes } = built(named('candlestick-beach'));
    const [sail, shore] = [meshes.get('candlestick-surfer-1')!, BEACH.shore];
    for (let elapsedS = 0; elapsedS < 90; elapsedS += 0.5) {
      life.step(step(0, 0, { elapsedS }));
      const { x, z } = sail.position;
      expect((x - shore[0]) * 0.86 + (z - shore[1]) * 0.5).toBeGreaterThan(8);
    }
  });
});

describe('the Cow Palace', () => {
  it('has a bull that runs for a dollar, throws its rider and waits until he is up again', () => {
    const square = named('cow-palace');
    const { life, meshes, notes, purse } = built(square);
    const { offer, x, z } = find(square, life, 'Start');
    const [bull, rider] = [meshes.get('cow-palace-bull')!, meshes.get('cow-palace-rider')!];
    const away = (): number =>
      Math.hypot(bull.position.x - rider.position.x, bull.position.z - rider.position.z);
    offer.run();
    expect(purse.dollars).toBe(8);
    let most = 0;
    for (let s = 0; s < RIDE.s - 0.2; s += 0.1) {
      life.step(step(x, z, { elapsedS: s }));
      most = Math.max(most, Math.abs(bull.rotation.x));
      expect(away()).toBeLessThan(0.01);
      expect(life.offer(step(x, z))?.prompt).not.toBe(offer.prompt);
    }
    expect(most).toBeGreaterThan(0.2);
    for (let s = 0; s < 1.5; s += 0.1) life.step(step(x, z));
    expect(away()).toBeGreaterThan(1.5);
    expect(notes).toHaveLength(1);
    for (let s = 0; s < 4; s += 0.1) life.step(step(x, z));
    expect(away()).toBeLessThan(0.01);
    expect(life.offer(step(x, z))?.prompt).toBe(offer.prompt);
    purse.dollars = 0;
    offer.run();
    life.step(step(x, z));
    expect(life.offer(step(x, z))?.prompt).toBe(offer.prompt);
  });
});
