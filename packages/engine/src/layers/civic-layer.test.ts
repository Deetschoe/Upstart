import { Material, Mesh, PerspectiveCamera, Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HALL_DOORS, MARBLE_Y } from '../civic/hall-doors.js';
import {
  createLayerStack,
  type LayerStack,
  type StagedPerson,
  type WorldFrame,
  type WorldHost,
} from '../runtime/world-layer.js';
import { createCivicLayer, hallOrigin } from './civic-layer.js';

const STREET_FAR_M = 4000;

interface Bench {
  readonly layers: LayerStack;
  readonly camera: PerspectiveCamera;
  /** Something of the street that is always drawn. */
  readonly clouds: Mesh;
  readonly at: { x: number; y: number; z: number };
  /** Every mesh the budget has been told about and not told to forget. */
  readonly meshes: Set<string>;
  readonly staged: Map<string, readonly StagedPerson[]>;
  frames(count: number): void;
  /** Stands him at a door, and goes on until he is in the hall. */
  goIn(door: number): Promise<void>;
}

function bench(): Bench {
  const camera = new PerspectiveCamera(60, 1, 0.1, STREET_FAR_M);
  const scene = new Scene();
  const clouds = new Mesh();
  clouds.name = 'clouds';
  scene.add(clouds);
  const at = { x: 0, y: MARBLE_Y, z: 0 };
  const meshes = new Set<string>();
  const staged = new Map<string, readonly StagedPerson[]>();
  const quiet = { play: () => undefined, doorChime: () => undefined, cue: () => true };
  const host = {
    container: { append: () => undefined },
    scene,
    materials: { get: () => new Material() },
    budget: {
      addMergedStatic: (name: string) => meshes.add(name),
      addInstanced: (name: string) => meshes.add(name),
      add: (name: string) => meshes.add(name),
      remove: (name: string) => meshes.delete(name),
    },
    inventory: { slots: [] },
    mixer: quiet,
    haptics: quiet,
    streetAt: () => MARBLE_Y,
    groundAt: () => MARBLE_Y,
    stage: (owner: string, people: readonly StagedPerson[]) => staged.set(owner, people),
    note: () => undefined,
    emit: () => undefined,
    room: () => layers.room ?? null,
    movePlayer(pose: { x: number; z: number }, y = MARBLE_Y) {
      Object.assign(at, { x: pose.x, y, z: pose.z });
    },
  };
  const layers: LayerStack = createLayerStack(host as unknown as WorldHost, [createCivicLayer]);
  const frames = (count: number): void => {
    for (let frame = 0; frame < count; frame += 1) {
      layers.update({
        deltaS: 0.05,
        world: 'city',
        held: false,
        detached: false,
        story: null,
        chaptersDone: 0,
        camera,
        forwardX: 0,
        forwardZ: 1,
        car: null,
        player: { ...at, headingRad: 0, speedMps: 0, alive: true, mode: 'onFoot', flying: false },
      } as unknown as WorldFrame);
    }
  };
  return {
    layers,
    camera,
    clouds,
    at,
    meshes,
    staged,
    frames,
    async goIn(index) {
      const door = HALL_DOORS[index];
      if (door === undefined) throw new Error('no door');
      Object.assign(at, {
        x: door.x + Math.sin(door.headingRad) * 1.5,
        y: door.groundY,
        z: door.z + Math.cos(door.headingRad) * 1.5,
      });
      await vi.waitFor(
        () => {
          frames(4);
          if (layers.room === null) layers.interact();
          expect(layers.room?.id).toBe('city-hall');
        },
        { timeout: 20_000 },
      );
      frames(30);
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('document', {
    createElement: () => ({ style: { display: 'none' }, remove: () => undefined }),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('City Hall', () => {
  it.each([0, 1])('takes somebody in on the marble by door %i, and out by the same', async (i) => {
    const { layers, camera, clouds, at, meshes, staged, frames, goIn } = bench();
    const before = { ...at };
    await goIn(i);
    const origin = hallOrigin();
    // Not on the gallery that is over the door, however high the street is.
    expect(layers.room?.floorAt(at.x, at.z)).toBe(origin.y);
    expect(camera.far).toBeLessThan(STREET_FAR_M);
    expect(staged.get('civic')?.some(({ id }) => id === 'bride')).toBe(true);
    expect([...meshes].some((name) => name.startsWith('hall-'))).toBe(true);

    expect(camera.layers.test(clouds.layers)).toBe(false);
    // A piece of the city that arrives while he is under it.
    const late = new Mesh();
    late.name = 'sf-0_-1-0';
    clouds.parent?.add(late);
    frames(30);
    expect(camera.layers.test(late.layers)).toBe(false);
    // Room for the camera behind him, all the way.
    const here = { x: at.x, y: at.y + 1.5, z: at.z };
    expect(layers.room?.armClear?.(here, { ...here, z: at.z - 4.3 })).toBe(1);

    at.z = origin.z + 1;
    frames(1);
    expect(layers.prompt()).toBe('to go outside');
    expect(layers.interact()).toBe(true);
    frames(30);
    expect(layers.room).toBeNull();
    expect(camera.far).toBe(STREET_FAR_M);
    expect(camera.layers.test(clouds.layers)).toBe(true);
    expect(camera.layers.test(late.layers)).toBe(true);
    const door = HALL_DOORS[i];
    expect(Math.hypot(at.x - (door?.x ?? 0), at.z - (door?.z ?? 0))).toBeLessThan(4);

    Object.assign(at, before, { x: 900 });
    frames(3);
    expect([...meshes].filter((name) => name.startsWith('hall-'))).toEqual([]);
    expect(staged.get('civic')).toEqual([]);
  });

  it('gives everything back when the player is moved out of it', async () => {
    const { layers, camera, at, staged, meshes, goIn, frames } = bench();
    await goIn(0);
    layers.vacate();
    expect(layers.room).toBeNull();
    expect(camera.far).toBe(STREET_FAR_M);
    expect(staged.get('civic')).toEqual([]);
    Object.assign(at, { x: 900 });
    frames(2);
    expect([...meshes].filter((name) => name.startsWith('hall-'))).toEqual([]);
  });
});
