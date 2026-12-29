import {
  BufferGeometry,
  DirectionalLight,
  Layers,
  Material,
  type Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
} from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSightsLayer } from '../layers/sights-layer.js';
import {
  createLayerStack,
  type LayerStack,
  type StagedPerson,
  type WorldFrame,
  type WorldHost,
} from '../runtime/world-layer.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import { pushOut, type Blocker } from '../world/blockers.js';
import { LANDMARKS, PARKS } from '../world/sf-sights.js';
import { SIGHT_PINS } from '../world/sight-pins.js';
import { FOOT, onDiamond } from './ball/ball-plan.js';
import { createMirror } from './mirror.js';
import type { Building, Hall, Sight, SightHost } from './scene.js';
import { SIGHT_SITES } from './sites.js';

const STREET_Y = 5;
const BODY_M = 0.33;
const CELL_M = 0.25;
/** What a body goes up without being lifted: a flight of steps is a slope with a kerb at the end. */
const STEP_M = 0.85;
const HALL_TRIANGLES = 120_000;

const quiet = new Proxy({}, { get: () => () => ({ stop: () => undefined }) });

function hostOf(more: object = {}): WorldHost {
  const host = {
    container: { append: () => undefined },
    scene: new Scene(),
    materials: { get: () => new Material() },
    budget: { addMergedStatic: () => undefined, remove: () => undefined },
    mixer: quiet,
    haptics: quiet,
    streetAt: () => STREET_Y,
    groundAt: () => STREET_Y,
    stage: () => undefined,
    ...more,
  };
  return host as unknown as WorldHost;
}

function finish<T>(work: Building<T>): T {
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
  }
}

async function sightOf(id: string): Promise<Sight> {
  const site = SIGHT_SITES.find((one) => one.id === id);
  if (site === undefined) throw new Error(`no ${id}`);
  const sight: SightHost = {
    host: hostOf(),
    picture: { draw: () => undefined, dispose: () => undefined } as unknown as SightHost['picture'],
    go: () => undefined,
    isReady: () => true,
  };
  return (await site.load())(sight);
}

const trianglesOf = (meshes: readonly Mesh[]): number =>
  meshes.reduce((sum, { geometry }) => {
    const corners = geometry.index?.count ?? geometry.getAttribute('position').count;
    return sum + corners / 3;
  }, 0);

const isFree = (walls: readonly Blocker[], x: number, z: number): boolean =>
  walls.every((wall) => pushOut(x, z, BODY_M, wall) === null);

/** Whether somebody who starts at the one place can walk to the other. */
function canWalk(
  hall: Hall,
  from: { readonly x: number; readonly z: number },
  to: { readonly x: number; readonly z: number },
): boolean {
  const { room } = hall;
  const seen = new Set<string>(['0,0']);
  const queue: [number, number][] = [[0, 0]];
  for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
    const [i, j] = at;
    const [x, z] = [from.x + i * CELL_M, from.z + j * CELL_M];
    if (Math.hypot(x - to.x, z - to.z) < 1) return true;
    const y = room.floorAt(x, z);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const key = `${String(i + di)},${String(j + dj)}`;
      if (seen.has(key)) continue;
      const [nx, nz] = [x + di * CELL_M, z + dj * CELL_M];
      const floor = room.floorAt(nx, nz);
      if (floor === null || y === null || Math.abs(floor - y) > STEP_M) continue;
      if (!isFree(room.blockers, nx, nz)) continue;
      seen.add(key);
      queue.push([i + di, j + dj]);
    }
  }
  return false;
}

beforeEach(() => {
  vi.stubGlobal('document', {
    createElement: () => ({
      style: { display: 'none' },
      getContext: () => null,
      remove: () => undefined,
    }),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the famous places', () => {
  it('are all on the map, with a sign of their own', () => {
    const signs = SIGHT_SITES.map(
      ({ id }) =>
        [...PARKS, ...LANDMARKS].find((sight) => sight.id === id)?.sign ??
        SIGHT_PINS.find((pin) => pin.id === `landmark ${id}`)?.sign,
    );
    expect(signs).not.toContain(undefined);
    expect(new Set(signs).size).toBe(SIGHT_SITES.length);
  });

  it.each(SIGHT_SITES.map(({ id }) => id))('%s can be stood in and walked out of', async (id) => {
    const sight = await sightOf(id);
    const halls = new Map<string, Hall>();
    for (const [name, build] of Object.entries(sight.halls)) {
      const hall = finish(build(false));
      halls.set(name, hall);
      expect(trianglesOf(hall.meshes)).toBeLessThan(HALL_TRIANGLES);
      for (const { geometry } of hall.meshes) {
        geometry.computeBoundingSphere();
        expect(Number.isFinite(geometry.boundingSphere?.radius)).toBe(true);
      }
      for (const { at } of hall.people ?? []) expect(hall.room.floorAt(at.x, at.z)).not.toBeNull();
    }
    sight.doors.forEach((door, index) => {
      const hall = halls.get(door.way.hall ?? '');
      if (hall === undefined) throw new Error(`${door.name} leads nowhere`);
      const { to, y } = door.way;
      expect(hall.room.floorAt(to.x, to.z)).toBeCloseTo(y ?? Number.NaN, 1);
      expect(isFree(hall.room.blockers, to.x, to.z)).toBe(true);
      expect(hall.exits.some((exit) => exit.door === index)).toBe(true);
      for (const exit of hall.exits) expect(canWalk(hall, to, exit)).toBe(true);
    });
    if (sight.yard !== undefined) {
      const yard = finish(sight.yard(true));
      expect(trianglesOf(yard.meshes)).toBeLessThan(HALL_TRIANGLES);
      // Whoever comes out of a door is not inside something.
      for (const door of sight.doors) {
        const x = door.x + Math.sin(door.headingRad) * 1.35;
        const z = door.z + Math.cos(door.headingRad) * 1.35;
        const walls: Blocker[] = [];
        yard.collectBlockers?.(x, z, 3, walls);
        expect(isFree(walls, x, z)).toBe(true);
      }
    }
  });
});

interface Bench {
  readonly layers: LayerStack;
  readonly camera: PerspectiveCamera;
  readonly at: { x: number; y: number; z: number };
  readonly meshes: Set<string>;
  /** Everything that was ever put up, in turn. */
  readonly raised: string[];
  readonly staged: Map<string, readonly StagedPerson[]>;
  frames(count: number): void;
}

const FAR_M = 4000;

function bench(): Bench {
  const camera = new PerspectiveCamera(60, 1, 0.1, FAR_M);
  const at = { x: 0, y: STREET_Y, z: 0 };
  const meshes = new Set<string>();
  const raised: string[] = [];
  const staged = new Map<string, readonly StagedPerson[]>();
  const host = hostOf({
    budget: {
      addMergedStatic: (name: string) => {
        meshes.add(name);
        raised.push(name);
      },
      remove: (name: string) => meshes.delete(name),
    },
    stage: (owner: string, people: readonly StagedPerson[]) => staged.set(owner, people),
    movePlayer(pose: { x: number; z: number }, y = STREET_Y) {
      Object.assign(at, { x: pose.x, y, z: pose.z });
    },
  });
  const layers = createLayerStack(host, [createSightsLayer]);
  return {
    layers,
    camera,
    at,
    meshes,
    raised,
    staged,
    frames(count): void {
      for (let i = 0; i < count; i += 1) {
        layers.update({
          deltaS: 0.05,
          elapsedS: i * 0.05,
          world: 'city',
          held: false,
          detached: false,
          camera,
          forwardX: 0,
          forwardZ: 1,
          car: null,
          player: { ...at, headingRad: 0, speedMps: 0, alive: true, mode: 'onFoot', flying: false },
        } as unknown as WorldFrame);
      }
    },
  };
}

describe('createSightsLayer', () => {
  it('takes somebody into the cathedral, out again, and forgets it when he has gone', async () => {
    const { layers, camera, at, meshes, staged, frames } = bench();
    const door = (await sightOf('st-marys-cathedral')).doors[0];
    if (door === undefined) throw new Error('no door');
    Object.assign(at, {
      x: door.x + Math.sin(door.headingRad) * 1.35,
      z: door.z + Math.cos(door.headingRad) * 1.35,
    });
    await vi.waitFor(
      () => {
        frames(4);
        if (layers.room === null) layers.interact();
        expect(layers.room).not.toBeNull();
      },
      { timeout: 20_000 },
    );
    frames(30);
    expect(camera.far).toBeLessThan(FAR_M);
    expect(staged.get('sights')?.length).toBeGreaterThan(0);

    expect(layers.prompt()).toBe('to go outside');
    expect(layers.interact()).toBe(true);
    frames(30);
    expect(layers.room).toBeNull();
    expect(camera.far).toBe(FAR_M);
    expect(Math.hypot(at.x - door.x, at.z - door.z)).toBeLessThan(4);

    at.x += 2000;
    frames(10);
    expect([...meshes].filter((name) => name.includes('mary'))).toEqual([]);
    expect(staged.get('sights')).toEqual([]);
  }, 30_000);

  it('lets somebody at the plate swing, and shows him where the ball goes', async () => {
    const { layers, at, frames } = bench();
    const [x, z] = onDiamond(0, 0);
    Object.assign(at, { x: FOOT.x + x, z: FOOT.z + z });
    await vi.waitFor(
      () => {
        frames(4);
        expect(layers.prompt()).toBe('to step up to the plate');
      },
      { timeout: 20_000 },
    );
    layers.interact();
    // The pitch is over the plate 2.1 s after the call, and the bat takes a tenth of that.
    frames(40);
    // Somebody whose layer is busy has no buttons, and there would be nothing to swing with.
    expect(layers.busy).toBe(false);
    expect(layers.prompt()).toBe('to swing');
    layers.interact();
    frames(8);
    expect(layers.inSeat).toBe(true);
    frames(200);
    expect(layers.inSeat).toBe(false);
    expect(layers.prompt()).toBe('to step up to the plate');

    layers.interact();
    frames(2);
    at.x += 4;
    frames(8);
    expect(layers.prompt()).not.toBe('to swing');
  }, 30_000);

  it('lights the shore for somebody who is there when it gets dark, once', async () => {
    const { at, meshes, raised, frames } = bench();
    const timesUp = (): number => raised.filter((name) => name === 'crissy-movers').length;
    Object.assign(at, { x: -4352, z: -3010 });
    const before = CITY_UNIFORMS.night.value;
    try {
      for (const [times, night] of [
        [1, 0],
        [2, 1],
        [3, 0],
      ] as const) {
        CITY_UNIFORMS.night.value = night;
        await vi.waitFor(
          () => {
            frames(4);
            expect(timesUp()).toBe(times);
          },
          { timeout: 20_000 },
        );
        frames(60);
        expect(timesUp()).toBe(times);
        expect(meshes.has('crissy-movers')).toBe(true);
      }
    } finally {
      CITY_UNIFORMS.night.value = before;
    }
  }, 60_000);

  it('lets go of the ballpark when the player is put down somewhere else', async () => {
    const { layers, at, frames } = bench();
    const door = (await sightOf('oracle-park')).doors[0];
    if (door === undefined) throw new Error('no gate');
    Object.assign(at, {
      x: door.x + Math.sin(door.headingRad) * 1.35,
      z: door.z + Math.cos(door.headingRad) * 1.35,
    });
    await vi.waitFor(
      () => {
        frames(4);
        if (layers.room === null) layers.interact();
        expect(layers.room).not.toBeNull();
      },
      { timeout: 20_000 },
    );
    frames(30);
    expect(layers.room).not.toBeNull();
    // As the server does with somebody it brings back to life: at the same height, in a street.
    at.x -= 400;
    frames(4);
    expect(layers.room).toBeNull();
  }, 30_000);
});

describe('createMirror', () => {
  it('shows the sky again after it was put away for a moment', () => {
    const scene = new Scene();
    const sky = new Object3D();
    sky.name = 'sky-dome';
    const sun = new DirectionalLight();
    scene.add(sky, sun);
    const mirror = createMirror(hostOf(), 'pond', new BufferGeometry(), 0);
    const inMirror = new Layers();
    inMirror.set(7);
    mirror.step(0, scene, []);
    expect(sky.layers.test(inMirror)).toBe(true);
    mirror.dispose();
    expect(sky.layers.test(inMirror)).toBe(false);
    mirror.step(1, scene, []);
    expect(sky.layers.test(inMirror)).toBe(true);
    expect(sun.layers.test(inMirror)).toBe(true);
  });
});
