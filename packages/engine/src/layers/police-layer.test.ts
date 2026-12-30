import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createWallet, WALLET_KEY } from '../gameplay/wallet.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import {
  isInCustody,
  policePins,
  reportCrime,
  reportPoliceStreets,
  wantedStars,
  whenArrested,
  type PoliceStreets,
} from '../wanted/bus.js';
import type { Blockade, ForceView } from '../wanted/force.js';
import { WANTED } from '../wanted/rules.js';
import { FINE_DOLLARS, createPoliceLayer } from './police-layer.js';

const police = {
  isSeen: false,
  hasCaught: false,
  cars: [] as unknown[],
  officers: [],
  known: { x: 0, z: 0 },
  views: [] as number[],
  update: (view: ForceView) => police.views.push(view.deltaS),
  block: (): Blockade | null => (road.isOffered ? { x: 0, y: 0, z: 120, headingRad: 0 } : null),
  unblock: () => undefined,
  standDown: vi.fn(),
  clear: vi.fn(() => {
    police.cars = [];
    police.hasCaught = false;
  }),
};
/** The strip of spikes. */
const road = { x: 0, z: 0, isOut: false, isOffered: false, isDrivenOver: false };
let isSlipOut = false;

vi.mock('../wanted/force.js', () => ({ createForce: () => police }));
vi.mock('../wanted/stars.js', () => ({
  createStars: () => ({ update: () => undefined, dispose: () => undefined }),
}));
vi.mock('../wanted/marks.js', () => ({
  createEdgeMarks: () => ({ update: () => undefined, dispose: () => undefined }),
}));
vi.mock('../wanted/strip.js', () => ({
  STRIP_HALF_M: 3.4,
  createStrip: () => ({
    ...road,
    get isOut() {
      return road.isOut;
    },
    lay: (x: number, z: number) => Object.assign(road, { x, z, isOut: true }),
    lift: () => Object.assign(road, { isOut: false }),
    isCrossed: () => road.isDrivenOver,
    dispose: () => undefined,
  }),
}));
vi.mock('../wanted/noise.js', () => ({
  createNoise: () => ({ update: () => undefined, hush: () => undefined }),
}));
vi.mock('../wanted/slip.js', () => ({
  SLIP_LINES: ['No room. Out you go.'],
  openSlip: () => {
    isSlipOut = true;
    return { step: () => isSlipOut, dispose: () => undefined };
  },
}));
vi.mock('../places/door-fade.js', () => ({
  createDoorFade: () => ({
    busy: false,
    run: (atDark: () => void) => {
      atDark();
    },
    step: () => false,
    dispose: () => undefined,
  }),
}));

function memory(): Storage {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  } as unknown as Storage;
}

interface Scene {
  world: 'city' | 'mission';
  held: boolean;
  alive: boolean;
  ride: { speedMps: number; readonly loan: object | null } | null;
}

function play(dollars = 20, mode: 'free' | 'career' = 'free') {
  localStorage.setItem(WALLET_KEY, String(dollars));
  const wallet = createWallet(localStorage);
  const log: string[] = [];
  let room: object | null = null;
  const scene: Scene = { world: 'city', held: false, alive: true, ride: null };
  const host = {
    isFreeRoam: true,
    isCareer: mode === 'career',
    wallet,
    container: {},
    mixer: { cue: (name: string) => log.push(name), chase: () => undefined },
    haptics: { play: () => undefined },
    room: () => room,
    wakeAt: () => log.push('wake'),
    streetAt: () => 0,
    slowRide: (kept: number) => {
      if (scene.ride !== null) scene.ride.speedMps *= kept;
    },
  } as unknown as WorldHost;
  const layer: WorldLayer = createPoliceLayer(host);
  const run = (seconds: number, stepS = 0.1): void => {
    for (let left = seconds; left > 1e-6; left -= stepS) {
      layer.update({
        ...scene,
        deltaS: stepS,
        detached: false,
        player: {
          x: 0,
          y: 0,
          z: 0,
          mode: scene.ride === null ? 'onFoot' : 'driving',
          flying: false,
          alive: scene.alive,
        },
        ride:
          scene.ride === null ? null : { x: 0, z: 0, headingRad: 0, kind: 'car', ...scene.ride },
        camera: { position: { x: 0, y: 2, z: 5 } },
      } as unknown as WorldFrame);
    }
  };
  return {
    layer,
    wallet,
    log,
    scene,
    run,
    goIn: (into: object | null) => {
      room = into;
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memory());
  Object.assign(police, { isSeen: false, hasCaught: false, cars: [], views: [] });
  police.clear.mockClear();
  police.standDown.mockClear();
  Object.assign(road, { isOut: false, isOffered: false, isDrivenOver: false });
  isSlipOut = false;
  reportPoliceStreets({ confiscate: () => undefined } as unknown as PoliceStreets);
});

afterEach(() => {
  reportPoliceStreets(null);
  vi.unstubAllGlobals();
});

describe('being wanted', () => {
  it('starts with a crime, and costs nothing before it', () => {
    const { layer, run } = play();
    run(1);
    expect(police.views).toEqual([]);
    reportCrime('carjacking');
    expect(wantedStars()).toBe(1);
    run(0.1);
    expect(police.views).toHaveLength(1);
    layer.dispose();
    expect(wantedStars()).toBe(0);
  });

  it('is over for somebody nobody has seen for two minutes', () => {
    const { layer, run, log, wallet } = play();
    run(0.1);
    reportCrime('knockout');
    run(WANTED.leastS - 1);
    expect(wantedStars()).toBe(1);
    run(3);
    expect(wantedStars()).toBe(0);
    expect(log).toContain('gotAway');
    expect(police.standDown).toHaveBeenCalledOnce();
    expect(wallet.dollars).toBe(20);
    layer.dispose();
  });

  it('ends at the station with fifty dollars less, even for somebody who has twenty', () => {
    const { layer, run, log, wallet } = play(20);
    const heard: number[] = [];
    const stop = whenArrested(({ fineDollars }) => heard.push(fineDollars));
    run(0.1);
    reportCrime('runOver');
    police.isSeen = true;
    run(40);
    police.hasCaught = true;
    run(0.1);
    expect(layer.busy).toBe(true);
    expect(isInCustody()).toBe(true);
    run(1.2);
    expect(wallet.dollars).toBe(20 - FINE_DOLLARS);
    expect(heard).toEqual([FINE_DOLLARS]);
    expect(log).toContain('wake');
    expect(wantedStars()).toBe(0);
    // Until the paper is put away, nothing else is asked, and nothing they do is a crime.
    reportCrime('carjacking');
    expect(wantedStars()).toBe(0);
    expect(layer.busy).toBe(true);
    isSlipOut = false;
    run(0.2);
    expect(layer.busy).toBe(false);
    expect(isInCustody()).toBe(false);
    wallet.earn(30);
    expect(wallet.dollars).toBe(0);
    expect(log).toContain('debtPaid');
    stop();
    layer.dispose();
  });

  it('is not got out of by quitting with the cuffs on, and is paid for once', () => {
    const first = play(100);
    first.run(0.1);
    reportCrime('carjacking');
    first.run(40);
    police.hasCaught = true;
    first.run(0.3);
    expect(isInCustody()).toBe(true);
    first.layer.dispose();
    expect(first.wallet.dollars).toBe(100);
    police.hasCaught = false;
    const again = play(100);
    again.run(0.1);
    expect(wantedStars()).toBe(1);
    police.hasCaught = true;
    again.run(1.5);
    expect(again.wallet.dollars).toBe(50);
    again.layer.dispose();
    police.hasCaught = false;
    const later = play(50);
    later.run(0.1);
    expect(wantedStars()).toBe(0);
    later.layer.dispose();
  });

  it('has them who die while they are wanted, once', () => {
    const { layer, run, wallet, scene } = play(100);
    run(0.1);
    reportCrime('carjacking');
    run(5);
    scene.alive = false;
    run(1.5);
    scene.alive = true;
    run(1);
    expect(wallet.dollars).toBe(50);
    isSlipOut = false;
    run(1);
    expect(wantedStars()).toBe(0);
    expect(wallet.dollars).toBe(50);
    layer.dispose();
  });

  it('closes the road at four stars, and leaves a car on its rims and not the next one', () => {
    const { layer, run, scene, log } = play();
    const car = { speedMps: 25, loan: {} };
    scene.ride = car;
    road.isOffered = true;
    run(0.1);
    for (let i = 0; i < 3; i += 1) {
      reportCrime('knockout');
      run(WANTED.crimeEveryS + 0.1);
    }
    run(WANTED.spikesS + 2);
    expect(wantedStars()).toBe(3);
    expect(road.isOut).toBe(false);
    reportCrime('knockout');
    run(WANTED.spikesS - 2);
    expect(road.isOut).toBe(false);
    run(3);
    expect(road.isOut).toBe(true);
    expect(car.speedMps).toBe(25);
    road.isDrivenOver = true;
    run(0.1);
    road.isDrivenOver = false;
    expect(log.filter((name) => name === 'spikes')).toHaveLength(1);
    run(5);
    expect(car.speedMps).toBeLessThan(9);
    run(10);
    expect(car.speedMps).toBeLessThanOrEqual(3.01);
    const other = { speedMps: 25, loan: {} };
    scene.ride = other;
    run(2);
    expect(other.speedMps).toBe(25);
    layer.dispose();
  });

  it('stands still while the game does', () => {
    const { layer, run, scene } = play();
    run(0.1);
    reportCrime('carjacking');
    run(20);
    scene.held = true;
    run(600);
    expect(wantedStars()).toBe(1);
    expect(police.views.at(-1)).toBe(0);
    scene.held = false;
    run(WANTED.leastS - 25);
    expect(wantedStars()).toBe(1);
    layer.dispose();
  });

  it('is forgotten in another world, and is none of the business of a room', () => {
    const { layer, run, scene, goIn } = play();
    run(0.1);
    goIn({});
    run(0.1);
    reportCrime('knockout');
    expect(wantedStars()).toBe(0);
    goIn(null);
    run(0.1);
    reportCrime('knockout');
    expect(wantedStars()).toBe(1);
    scene.world = 'mission';
    run(0.1);
    expect(wantedStars()).toBe(0);
    expect(policePins()).toEqual([]);
    reportCrime('knockout');
    expect(wantedStars()).toBe(0);
    layer.dispose();
  });

  it('is not over by going through a door that they saw close, but is in the end', () => {
    const { layer, run, goIn } = play();
    run(0.1);
    reportCrime('carjacking');
    police.isSeen = true;
    run(WANTED.leastS - 65);
    const stars = wantedStars();
    goIn({});
    run(40);
    expect(wantedStars()).toBeGreaterThanOrEqual(stars);
    run(120);
    expect(wantedStars()).toBe(0);
    layer.dispose();
  });

  it('is remembered by the same mode, and not by the other', () => {
    const first = play();
    first.run(0.1);
    reportCrime('carjacking');
    first.run(1);
    first.layer.dispose();
    const other = play(20, 'career');
    other.run(0.1);
    expect(wantedStars()).toBe(0);
    other.layer.dispose();
    const again = play();
    again.run(0.1);
    expect(wantedStars()).toBe(1);
    again.layer.dispose();
  });
});
