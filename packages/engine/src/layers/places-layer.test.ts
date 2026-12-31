import { Material, PerspectiveCamera, Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StoryEvent } from '../gameplay/story.js';
import {
  createLayerStack,
  type LayerStack,
  type WorldFrame,
  type WorldHost,
} from '../runtime/world-layer.js';
import { loadCafePlan } from '../places/cafe-registry.js';
import { DOORS, type PlaceId } from '../places/doors.js';
import { buildRoom, loadPlan } from '../places/rooms.js';
import type { ShopPanelOptions } from '../places/shop-panel.js';
import { createPlacesLayer } from './places-layer.js';

/** A menu that sells the first thing on it and shuts. */
vi.mock('../places/shop-panel.js', () => ({
  createShopPanel: ({ plan, onSold, onClose }: ShopPanelOptions) => {
    const [first] = plan.menu;
    if (first !== undefined) onSold?.(first);
    onClose();
    return { update: () => undefined, dispose: () => undefined };
  },
}));

const STREET_FAR_M = 4000;

interface Bench {
  readonly layers: LayerStack;
  readonly camera: PerspectiveCamera;
  /** Everything that happened, in order: what the story was told, and every move. */
  readonly log: string[];
  /** Whoever is not the shop moving the player. */
  put(x: number, z: number, y?: number): void;
  frames(count: number, steer?: number): void;
  /** Stands him at the door until its plan has been fetched. */
  arrive(): Promise<void>;
  /** What the game said to him, last first. */
  readonly notes: string[];
}

function bench(place: PlaceId = 'cafe'): Bench {
  const log: string[] = [];
  const door = DOORS.find(({ id }) => id === place);
  if (door === undefined) throw new Error('no door');
  const camera = new PerspectiveCamera(60, 1, 0.1, STREET_FAR_M);
  const at = { x: door.stand.x, y: 14, z: door.stand.z };
  const notes: string[] = [];
  const quiet = { play: () => undefined, doorChime: () => undefined, cue: () => true };
  const host = {
    container: { append: () => undefined },
    scene: new Scene(),
    materials: { get: () => new Material() },
    budget: { addMergedStatic: () => undefined, remove: () => undefined },
    inventory: { slots: [] },
    mixer: quiet,
    haptics: quiet,
    // A tile still on its way, so there are no shopfronts to build.
    streetAt: () => 0,
    stage: () => undefined,
    note: (text: string) => notes.unshift(text),
    emit: ({ kind, place }: StoryEvent) => log.push(`${kind} ${place ?? ''}`),
    movePlayer(pose: { x: number; z: number }, y = 14) {
      Object.assign(at, { x: pose.x, y, z: pose.z });
      log.push('moved');
    },
  };
  const layers = createLayerStack(host as unknown as WorldHost, [createPlacesLayer]);
  const frames = (count: number, steer = 0): void => {
    for (let frame = 0; frame < count; frame += 1) {
      layers.update({
        deltaS: 0.05,
        world: door.world,
        held: false,
        detached: false,
        story: null,
        chaptersDone: 0,
        camera,
        forwardX: 0,
        forwardZ: 1,
        car: null,
        steerX: 0,
        steerZ: steer,
        player: { ...at, headingRad: 0, speedMps: 0, alive: true, mode: 'onFoot', flying: false },
      } as unknown as WorldFrame);
    }
  };
  return {
    layers,
    camera,
    log,
    notes,
    frames,
    async arrive() {
      await vi.waitFor(() => {
        frames(1);
        expect(layers.prompt()).toMatch(/^to enter/);
      });
    },
    put(x, z, y = 14) {
      Object.assign(at, { x, y, z });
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

describe('a shop the player is moved out of', () => {
  it('shuts and says so before the move, and only once', async () => {
    const { layers, camera, log, put, frames, arrive } = bench();
    await arrive();
    expect(layers.interact()).toBe(true);
    frames(30);
    expect(layers.room?.id).toBe('cafe');
    expect(camera.far).toBeLessThan(STREET_FAR_M);

    layers.vacate();
    expect(layers.room).toBeNull();
    expect(camera.far).toBe(STREET_FAR_M);
    expect(log).toEqual(['moved', 'enter cafe', 'leave cafe']);

    put(-90, 1676);
    frames(3);
    expect(log).toEqual(['moved', 'enter cafe', 'leave cafe']);
  });

  it('does not take somebody in who was moved away as its door closed', async () => {
    const { layers, log, put, frames, arrive } = bench();
    await arrive();
    layers.interact();
    frames(2);
    expect(layers.busy).toBe(true);
    layers.vacate();
    put(-90, 1676);
    frames(30);
    expect(layers.room).toBeNull();
    expect(layers.busy).toBe(false);
    expect(log).toEqual([]);
  });
});

describe('the laptop in a café', () => {
  it('says what is missing: a chair, and then a latte', async () => {
    const { layers, notes, put, frames, arrive } = bench();
    expect(layers.useItem('laptop')).toBe(true);
    expect(notes[0]).toMatch(/sit down in a café/i);
    await arrive();
    layers.interact();
    frames(30);

    const plan = await loadCafePlan('cafe');
    if (plan === null) throw new Error('no plan');
    const seat = buildRoom(plan, { x: 0, y: 0, z: 0 }, false).seats[0];
    const door = DOORS.find(({ id }) => id === 'cafe');
    if (seat === undefined || door === undefined) throw new Error('no chair');
    put(door.x + seat.x, door.z + seat.z, -120);
    frames(1);
    expect(layers.prompt()).toBe('to sit down');
    layers.interact();
    expect(notes[0]).toMatch(/\$6 latte/);
    expect(layers.busy).toBe(false);
    expect(layers.isSittingDown).toBe(true);
    layers.vacate();
    expect(layers.isSittingDown).toBe(false);
  });
});

describe('a chair in a restaurant', () => {
  it('keeps the button to itself while the food is on its way', async () => {
    const { layers, put, frames, arrive } = bench('shalimar');
    await arrive();
    expect(layers.interact()).toBe(true);
    frames(30);
    const plan = await loadPlan('shalimar');
    const door = DOORS.find(({ id }) => id === 'shalimar');
    if (plan === null || door === undefined) throw new Error('no plan');
    const seat = buildRoom(plan, { x: 0, y: 0, z: 0 }, false).seats[0];
    if (seat === undefined) throw new Error('no chair');
    put(door.x + seat.x, door.z + seat.z, -120);
    frames(1);
    layers.interact();
    frames(2);
    expect(layers.prompt()).toBe(plan.counterPrompt);
    layers.interact();
    frames(2);
    // Ordered, and nothing to press the button for. The bag must not have it either.
    expect(layers.prompt()).toBeNull();
    expect(layers.interact()).toBe(true);
    expect(layers.isSittingDown).toBe(true);
  });

  it('is offered before a chat, and past the guest who sits in front of it', async () => {
    const { layers, put, frames, arrive } = bench('aditi');
    await arrive();
    layers.interact();
    frames(30);
    const door = DOORS.find(({ id }) => id === 'aditi');
    if (door === undefined) throw new Error('no door');
    // In the middle of the booth's open side, and then at the elbow of who sits in it.
    put(door.x - 1.62, door.z + 1.8, -120);
    frames(1);
    expect(layers.prompt()).toBe('to sit down');
    expect(layers.room?.seatM).toBe(0);
    put(door.x - 1.62, door.z + 1.33, -120);
    frames(1);
    expect(layers.prompt()).toBe('to sit down');
    // The guest is 0.7 m away, and nearer: he may say his line first.
    expect(layers.room?.seatM).toBeGreaterThan(1);
    layers.interact();
    expect(layers.isSittingDown).toBe(true);
  });

  it('is kept by somebody who is squeezed past, and given up by a step', async () => {
    const { layers, put, frames, arrive } = bench();
    await arrive();
    layers.interact();
    frames(30);
    const plan = await loadCafePlan('cafe');
    const door = DOORS.find(({ id }) => id === 'cafe');
    if (plan === null || door === undefined) throw new Error('no plan');
    const seat = buildRoom(plan, { x: 0, y: 0, z: 0 }, false).seats[0];
    if (seat === undefined) throw new Error('no chair');
    const [x, z] = [door.x + seat.x, door.z + seat.z];
    put(x, z, -120);
    frames(1);
    layers.interact();
    frames(2);
    put(x + 0.2, z, -120);
    frames(2);
    expect(layers.isSittingDown).toBe(true);
    put(x + 0.2, z, -120);
    frames(1, 1);
    expect(layers.isSittingDown).toBe(false);
  });
});
