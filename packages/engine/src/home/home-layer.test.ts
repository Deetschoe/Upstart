import { Material, PerspectiveCamera, Scene, type Mesh } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { roomOrigin } from '../career/companies-layer.js';
import type { BedKind, CareerDirector } from '../career/contract.js';
import { clockMinutesToUtcMs, utcMsToClockMinutes } from '../gameplay/city-clock.js';
import type { SavedStorage } from '../gameplay/saved-places.js';
import { beside } from '../places/doors.js';
import type { PlacePanel } from '../places/panel.js';
import type { WorldFrame, WorldHost, WorldPose } from '../runtime/world-layer.js';
import * as bus from '../wanted/bus.js';
import { AT_MUSIC, AT_STOVE, AT_WINDOW, BEDSIDE } from './flat.js';
import { createHomeLayer, flicker } from './home-layer.js';
import type { KeypadPanelOptions } from './keypad-panel.js';
import type { Lofi } from './lofi.js';
import { ACROSS_Z, DOOR_X } from './plan.js';
import { HOME_DOOR } from './site.js';
import { FLAT_DOOR, TOP_M } from './stairs.js';
import type { StovePanelOptions } from './stove-panel.js';

const pads = vi.hoisted((): { last: KeypadPanelOptions | null; open: number } => ({
  last: null,
  open: 0,
}));
// The keys need a browser. What they do is tested in `keypad.test.ts`.
vi.mock('./keypad-panel.js', () => ({
  createKeypadPanel: (options: KeypadPanelOptions): PlacePanel => {
    pads.last = options;
    pads.open += 1;
    return {
      update: () => undefined,
      dispose: () => {
        pads.open -= 1;
      },
    };
  },
}));
const stove = vi.hoisted((): { last: StovePanelOptions | null; open: number } => ({
  last: null,
  open: 0,
}));
// Nor can this one be looked at here. What is cooked on it is tested in `cooking.test.ts`.
vi.mock('./stove-panel.js', () => ({
  createStovePanel: (options: StovePanelOptions): PlacePanel => {
    stove.last = options;
    stove.open += 1;
    return {
      update: () => undefined,
      dispose: () => {
        stove.open -= 1;
      },
    };
  },
}));
const music = vi.hoisted(() => ({ isOn: false, isSmall: false, near: 0 }));
vi.mock('./lofi.js', () => ({
  createLofi: (): Lofi => ({
    get isOn() {
      return music.isOn;
    },
    start: (isSmall) => {
      Object.assign(music, { isOn: true, isSmall });
    },
    stop: () => {
      Object.assign(music, { isOn: false, near: 0 });
    },
    update: (near) => {
      music.near = near;
    },
  }),
}));
vi.mock('./sounds.js', () => ({ playHomeSound: () => undefined }));

const NOW = Date.UTC(2026, 6, 14, 19);
const ELEVEN = clockMinutesToUtcMs(23 * 60, NOW);
const NOON = clockMinutesToUtcMs(12 * 60, NOW);

function memory(): SavedStorage {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => {
      kept.set(key, value);
    },
  };
}

function createBench(director: CareerDirector | null = null, storage = memory()) {
  const meshes = new Map<string, Mesh>();
  const notes: string[] = [];
  const player = {
    ...beside(HOME_DOOR, 0, 1.3),
    y: 20,
    headingRad: 0,
    speedMps: 0,
    alive: true,
    mode: 'onFoot' as const,
    flying: false,
  };
  const camera = new PerspectiveCamera(60, 1, 0.1, 900);
  const restUp = vi.fn();
  const eat = vi.fn();
  const asked: { atMs: number } = { atMs: ELEVEN };
  const host = {
    container: { append: () => undefined },
    scene: new Scene(),
    budget: {
      addMergedStatic: (name: string, mesh: Mesh) => meshes.set(name, mesh),
      remove: (name: string) => meshes.delete(name),
    },
    materials: { get: () => new Material() },
    mixer: { cue: () => true, doorChime: () => undefined },
    haptics: { play: () => undefined },
    movePlayer: ({ x, z, headingRad }: WorldPose, y = 20) => {
      Object.assign(player, { x, z, headingRad, y });
    },
    streetAt: () => ({ y: 20, onRoad: false }),
    note: (text: string) => notes.push(text),
    skyMs: () => layer.skyMs ?? asked.atMs,
    restUp,
    eat,
  } as unknown as WorldHost;
  const layer = createHomeLayer({ director, storage })(host);
  const step = (count = 1, held = false): void => {
    for (let i = 0; i < count; i += 1) {
      layer.update({
        deltaS: 0.05,
        elapsedS: 0,
        world: 'city',
        held,
        detached: false,
        player,
        ride: null,
        car: null,
        camera,
        forwardX: 0,
        forwardZ: 1,
        lookBack: false,
        story: null,
        chaptersDone: 0,
      } satisfies WorldFrame);
    }
  };
  const press = (): void => {
    expect(layer.interact?.()).toBe(true);
    step(40);
  };
  const origin = roomOrigin(HOME_DOOR);
  const stand = (x: number, z: number, y = 0): void => {
    Object.assign(player, { x: origin.x + x, z: origin.z + z, y: origin.y + y });
    step();
  };
  /** In from the street, up, and into the flat. */
  const goHome = (): void => {
    step();
    press();
    pads.last?.onOpen();
    step(40);
    stand(FLAT_DOOR.x, 0.9, TOP_M);
    press();
  };
  return {
    layer,
    step,
    press,
    stand,
    goHome,
    player,
    meshes,
    notes,
    origin,
    restUp,
    eat,
    asked,
    storage,
  };
}

beforeEach(() => {
  pads.last = null;
  pads.open = 0;
  stove.last = null;
  stove.open = 0;
  music.isOn = false;
  vi.useFakeTimers({ now: ELEVEN });
  vi.stubGlobal('document', {
    createElement: () => ({ style: {}, remove: () => undefined, append: () => undefined }),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the way home', () => {
  it('is a code at the street door, two flights of stairs and a door at the top', () => {
    const { layer, step, press, stand, player, meshes, origin } = createBench();
    step();
    // Whoever stands here knows that this is a door. The code is not for the whole street.
    expect(layer.prompt?.()).toBe('to enter Home');
    press();
    expect(pads.open).toBe(1);
    expect(layer.busy).toBe(true);
    expect(layer.room).toBeNull();
    pads.last?.onOpen();
    step(40);
    expect(pads.open).toBe(0);
    expect(layer.room?.id).toBe('home-stairs');
    expect([...meshes.keys()]).toEqual(['home-stairs']);
    expect(player.y).toBe(origin.y);

    stand(FLAT_DOOR.x, 0.9, TOP_M);
    expect(layer.prompt?.()).toBe('to go in');
    press();
    expect(layer.room?.id).toBe('home');
    expect([...meshes.keys()]).toEqual(['home-bath-door', 'home-record', 'home-flat', 'home-view']);

    // And all the way down again.
    stand(DOOR_X, 0.9);
    expect(layer.prompt?.()).toBe('to go to the stairs');
    press();
    expect(player.y).toBeCloseTo(origin.y + TOP_M);
    stand(0, 0.9);
    expect(layer.prompt?.()).toBe('to go outside');
    press();
    expect(layer.room).toBeNull();
    expect(meshes.size).toBe(0);
    expect(Math.hypot(player.x - HOME_DOOR.x, player.z - HOME_DOOR.z)).toBeLessThan(6);
  });

  it('asks for the code every time, and lets go of a keypad that is put away', () => {
    const { layer, step, press } = createBench();
    step();
    press();
    pads.last?.onClose();
    step(2);
    expect(pads.open).toBe(0);
    expect(layer.room).toBeNull();
    press();
    expect(pads.open).toBe(1);
  });

  it('leads on to a bathroom, whose door opens for whoever comes near', () => {
    const { step, stand, goHome, meshes } = createBench();
    goHome();
    const door = meshes.get('home-bath-door');
    stand(DOOR_X, 0.7);
    step(60);
    expect(door?.rotation.y).toBeCloseTo(0);
    stand(DOOR_X, ACROSS_Z - 1.2);
    step(60);
    expect(door?.rotation.y).toBeLessThan(-1.4);
    // It does not fall shut behind anybody.
    stand(2.4, 5.4);
    step(60);
    expect(door?.rotation.y).toBeLessThan(-1.4);
    stand(-1.4, 3);
    step(60);
    expect(door?.rotation.y).toBeCloseTo(0);
  });

  it('has a quick way down, past the window', () => {
    const { layer, press, stand, goHome, player } = createBench();
    goHome();
    stand(AT_WINDOW.x, AT_WINDOW.z);
    expect(layer.prompt?.()).toBe('to climb down the fire escape');
    press();
    expect(layer.room).toBeNull();
    expect(Math.hypot(player.x - HOME_DOOR.x, player.z - HOME_DOOR.z)).toBeLessThan(8);
  });
});

describe('an evening at home', () => {
  it('has something to eat for whoever cooks it, and steam until the stove is left', () => {
    const { layer, step, stand, press, goHome, eat, meshes } = createBench();
    goHome();
    stand(AT_STOVE.x, AT_STOVE.z);
    expect(layer.prompt?.()).toBe('to cook something');
    press();
    expect(stove.open).toBe(1);
    expect(layer.busy).toBe(true);
    stove.last?.onSteam(1);
    step(10);
    expect(meshes.has('home-steam')).toBe(true);
    stove.last?.onEaten();
    expect(eat).toHaveBeenCalledTimes(1);
    stove.last?.onClose();
    step(2);
    expect(stove.open).toBe(0);
    expect(layer.busy).toBe(false);
    // Once more, and then taken out of the flat in the middle of it.
    press();
    expect(stove.open).toBe(1);
    layer.vacate?.();
    expect(stove.open).toBe(0);
    expect(meshes.size).toBe(0);
  });

  it('has music on when one comes in, softer in the next room and off when asked', () => {
    const { layer, step, stand, press, goHome, meshes } = createBench();
    expect(music.isOn).toBe(false);
    goHome();
    expect(music).toMatchObject({ isOn: true, isSmall: false });
    const inHall = music.near;
    stand(AT_MUSIC.x, AT_MUSIC.z);
    expect(music.near).toBeGreaterThan(inHall);
    const record = meshes.get('home-record');
    const before = record?.rotation.y;
    step(4);
    expect(record?.rotation.y).not.toBe(before);
    step(1, true);
    expect(music.near).toBe(0);
    step();
    expect(layer.prompt?.()).toBe('to turn the record off');
    press();
    expect(music.isOn).toBe(false);
    expect(layer.prompt?.()).toBe('to put the record on');
    press();
    expect(music.isOn).toBe(true);
    layer.vacate?.();
    expect(music.isOn).toBe(false);
  });

  it('has a radio while the rent is late, and silence when it is not paid', () => {
    let bed: BedKind = 'plain';
    const director = {
      sleepPrompt: () => 'to end Monday',
      bed: () => bed,
      card: () => null,
    } as unknown as CareerDirector;
    const plain = createBench(director);
    plain.goHome();
    expect(music).toMatchObject({ isOn: true, isSmall: true });
    plain.stand(AT_MUSIC.x, AT_MUSIC.z);
    expect(plain.layer.prompt?.()).toBe('to turn the radio off');
    plain.layer.dispose();
    bed = 'bad';
    const bad = createBench(director);
    bad.goHome();
    expect(music.isOn).toBe(false);
    bad.stand(AT_MUSIC.x, AT_MUSIC.z);
    expect(bad.layer.prompt?.()).toBeNull();
    bad.stand(AT_STOVE.x, AT_STOVE.z);
    expect(bad.layer.prompt?.()).toBe('to cook something');
  });
});

describe('a night at home', () => {
  it('puts the own clock on to the morning, and is remembered', () => {
    const { layer, step, stand, goHome, restUp, storage } = createBench();
    goHome();
    stand(BEDSIDE.x, BEDSIDE.z);
    expect(layer.prompt?.()).toBe('to go to bed');
    expect(layer.interact?.()).toBe(true);
    step(20);
    expect(layer.busy).toBe(true);
    expect(layer.inSeat).toBe(true);
    expect(layer.skyMs).toBeNull();
    step(160);
    expect(layer.busy).toBe(false);
    expect(layer.inSeat).toBe(false);
    expect(restUp).toHaveBeenCalledTimes(1);
    expect(utcMsToClockMinutes(layer.skyMs ?? 0)).toBe(8 * 60);
    layer.dispose();
    expect(createBench(null, storage).layer.skyMs).toBe(layer.skyMs);
  });

  it('is for the night, and not for whoever the police are after', () => {
    const { layer, step, stand, goHome, restUp, notes, asked } = createBench();
    asked.atMs = NOON;
    goHome();
    stand(BEDSIDE.x, BEDSIDE.z);
    layer.interact?.();
    step(200);
    expect(notes).toHaveLength(1);
    asked.atMs = ELEVEN;
    const stars = vi.spyOn(bus, 'wantedStars').mockReturnValue(2);
    step();
    layer.interact?.();
    step(200);
    expect(notes).toHaveLength(2);
    expect(restUp).not.toHaveBeenCalled();
    stars.mockReturnValue(0);
    step();
    layer.interact?.();
    step(200);
    expect(restUp).toHaveBeenCalledTimes(1);
  });

  it('ends the day of a career at any hour, in the bed that is paid for', () => {
    let bed: BedKind = 'bad';
    const sleep = vi.fn(() => {
      bed = 'good';
    });
    const director = {
      sleep,
      sleepPrompt: () => 'to end Monday',
      bed: () => bed,
      card: () => null,
    } as unknown as CareerDirector;
    const { layer, step, stand, goHome, meshes, asked } = createBench(director);
    asked.atMs = NOON;
    goHome();
    const before = meshes.get('home-flat');
    stand(BEDSIDE.x, BEDSIDE.z);
    expect(layer.prompt?.()).toBe('to end Monday');
    layer.interact?.();
    step(200);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(meshes.get('home-flat')).not.toBe(before);
    expect(layer.skyMs).toBeNull();
    // Just up until out of the house, and the stairs are still the house.
    expect(layer.isJustUp).toBe(true);
    stand(DOOR_X, 0.9);
    layer.interact?.();
    step(40);
    expect(layer.isJustUp).toBe(true);
    layer.vacate?.();
    step();
    expect(layer.isJustUp).toBe(false);
  });

  it('is over at once when the player is taken elsewhere', () => {
    const { layer, step, stand, goHome, restUp, meshes } = createBench();
    goHome();
    stand(BEDSIDE.x, BEDSIDE.z);
    layer.interact?.();
    step(10);
    layer.vacate?.();
    step(200);
    expect(layer.busy).toBe(false);
    expect(meshes.size).toBe(0);
    expect(restUp).not.toHaveBeenCalled();
  });
});

describe('the lamp on the landing', () => {
  it('is on nearly all of the time, and never off', () => {
    const seen = Array.from({ length: 1100 }, (_, i) => flicker(i / 100));
    expect(Math.min(...seen)).toBeGreaterThan(0.5);
    expect(seen.filter((one) => one < 0.9).length).toBeLessThan(110);
    expect(seen.some((one) => one < 0.9)).toBe(true);
  });
});
