import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';

import type { Mixer } from '../audio/mixer.js';
import type { CharacterLook } from '../character/look.js';
import { reportGrievances } from '../people/presence.js';
import type { WorldFrame } from '../runtime/world-layer.js';
import type { LoanedPose, LoanedRide } from '../vehicle/loaned.js';
import { driverLook } from './driver-looks.js';
import { createDrive, type Car } from './driving.js';
import { LANES } from './lanes-mission.js';
import { createLaneGraph } from './lanes.js';
import { decodeStreets } from './streets.js';
import { createTaking, doorsOf, isOwnNearer, MOST_LEFT } from './taking.js';
import type { VehicleKind } from './vehicles.js';

const graph = createLaneGraph(decodeStreets(LANES));
const lane = graph.lanes.find(({ lengthM }) => lengthM > 60);
if (lane === undefined) throw new Error('no street long enough');

const PARKED: LoanedPose = {
  x: 0,
  y: 0,
  z: 0,
  headingRad: 0,
  pitchRad: 0,
  bankRad: 0,
  diveRad: 0,
  leanRad: 0,
  steerRad: 0,
  spinRad: 0,
  drivenSpinRad: 0,
  speedMps: 0,
  accelMps2: 0,
};

function setUp() {
  const drive = createDrive(graph, () => 0.5);
  const cues: string[] = [];
  const stop = vi.fn();
  const mixer = {
    cue: (name: string) => {
      cues.push(name);
      return null;
    },
    cueLoop: (name: string) => {
      cues.push(name);
      return { stop, setGain: vi.fn(), setRate: vi.fn() };
    },
  } as unknown as Mixer;
  const took = vi.fn();
  let ride: LoanedRide | null = null;
  let mayLend = true;
  const taking = createTaking({
    mixer,
    lend(one) {
      ride?.giveBack();
      ride = one;
      return true;
    },
    mayLend: () => mayLend,
    tug: vi.fn(),
    took,
  });
  const player = {
    x: 0,
    y: 0,
    z: 0,
    headingRad: 0,
    speedMps: 0,
    alive: true,
    mode: 'onFoot' as 'onFoot' | 'driving',
    flying: false,
  };
  const frame: WorldFrame = {
    deltaS: 0.05,
    elapsedS: 0,
    world: 'mission',
    held: false,
    detached: false,
    player,
    ride: null,
    car: null,
    camera: new PerspectiveCamera(),
    forwardX: 0,
    forwardZ: 1,
    lookBack: false,
    story: null,
    chaptersDone: 0,
  };
  const wait = (seconds: number, isSeen = false): void => {
    for (let t = 0; t < seconds; t += 0.05) taking.update(frame, drive, true, 0.05, () => isSeen);
  };
  const add = (kind: VehicleKind, s: number): Car => {
    const car = drive.add(kind, lane!, s, 1);
    car.speedMps = 0;
    return car;
  };
  /** Beside the driver's door, or out in the road by the saddle. */
  const standBy = (car: Car): void => {
    const [door] = doorsOf(car);
    if (door === undefined) throw new Error('no door');
    player.x = door.x + Math.cos(car.headingRad) * 0.7;
    player.y = car.y;
    player.z = door.z - Math.sin(car.headingRad) * 0.7;
    wait(0.1);
  };
  return {
    drive,
    taking,
    player,
    frame,
    cues,
    took,
    stop,
    wait,
    add,
    standBy,
    ride: () => ride,
    forbid: () => {
      mayLend = false;
    },
  };
}

describe('taking what is on the road', () => {
  it('pulls the door, waits for the driver, then hands over that very car', () => {
    const { drive, taking, add, standBy, wait, ride, cues, took } = setUp();
    const car = add('pickup', 20);
    standBy(car);
    expect(taking.prompt).toBe('to take the pickup');
    expect(taking.near).toBe(car);
    expect(taking.interact()).toBe(true);
    expect(taking.isBusy).toBe(true);
    expect(ride()).toBeNull();
    expect(took).not.toHaveBeenCalled();
    wait(1.2);
    expect(took).toHaveBeenCalledOnce();
    expect(taking.isBusy).toBe(false);
    expect(drive.cars).not.toContain(car);
    expect(taking.cars).toContain(car);
    expect(taking.driven).toBe(car);
    expect(ride()).toMatchObject({ kind: 'car', isOpen: true, at: { x: car.x, z: car.z } });
    expect(cues).toEqual(expect.arrayContaining(['carDoorPull', 'carDoorOpen']));
  });

  it('gives a cyclist a push, and the bike a saddle', () => {
    const { taking, add, standBy, wait, ride } = setUp();
    standBy(add('cyclist', 20));
    expect(taking.prompt).toBe('to take the bike');
    taking.interact();
    wait(1.2);
    expect(ride()).toMatchObject({ kind: 'bike', cabin: null });
  });

  it('puts out on the road the very one who sat in it', () => {
    const out: (CharacterLook | undefined)[] = [];
    reportGrievances({
      provoke: () => false,
      eject: (_x, _z, _headingRad, look) => {
        out.push(look);
        return null;
      },
    });
    try {
      const sat: CharacterLook[] = [];
      for (const kind of ['sedan', 'van', 'cyclist', 'cyclist', 'pickup'] as const) {
        const { taking, add, standBy, wait } = setUp();
        const car = add(kind, 20 + sat.length);
        standBy(car);
        sat.push(driverLook(car));
        taking.interact();
        wait(1.2);
      }
      expect(out).toEqual(sat);
    } finally {
      reportGrievances(null);
    }
  });

  it('leaves robotaxis, moving cars and other rooms alone', () => {
    const { taking, add, standBy, wait, player, forbid } = setUp();
    standBy(add('waymore', 20));
    expect(taking.prompt).toBeNull();
    const car = add('sedan', 45);
    standBy(car);
    expect(taking.prompt).toBe('to take the car');
    car.speedMps = 6;
    wait(0.1);
    expect(taking.prompt).toBeNull();
    car.speedMps = 0;
    player.y += 4;
    wait(0.1);
    expect(taking.prompt).toBeNull();
    player.y -= 4;
    forbid();
    wait(0.1);
    expect(taking.prompt).toBeNull();
  });

  it('leaves the button to a bicycle of their own, and in the story within reach of it', () => {
    const { frame, player } = setUp();
    const beside = (awayM: number): WorldFrame => ({
      ...frame,
      bike: { x: player.x + awayM, z: player.z, headingRad: 0 },
    });
    expect(isOwnNearer(frame, 1)).toBe(false);
    expect(isOwnNearer(beside(1), 0.3)).toBe(true);
    expect(isOwnNearer(beside(2), 0.3)).toBe(false);
    const story = {} as WorldFrame['story'];
    expect(isOwnNearer({ ...beside(2), story }, 0.3)).toBe(true);
    expect(isOwnNearer({ ...beside(4), story }, 0.3)).toBe(false);
  });

  it('lets go when the player walks off with a hand on the door', () => {
    const { drive, taking, add, standBy, wait, player, ride } = setUp();
    const car = add('sedan', 20);
    standBy(car);
    taking.interact();
    player.x += 30;
    wait(1.5);
    expect(ride()).toBeNull();
    expect(drive.cars).toContain(car);
  });

  it('goes back to it without a struggle, and stays where it was left', () => {
    const { taking, add, standBy, wait, ride } = setUp();
    const car = add('hatch', 20);
    standBy(car);
    taking.interact();
    wait(1.2);
    ride()?.follow({ ...PARKED, x: 5, y: 2, z: 9, headingRad: 1 });
    ride()?.giveBack();
    expect(taking.driven).toBeNull();
    expect(car).toMatchObject({ x: 5, y: 2, z: 9, headingRad: 1, speedMps: 0 });
    standBy(car);
    expect(taking.prompt).toBe('to get in');
    taking.interact();
    expect(taking.driven).toBe(car);
    expect(ride()).toMatchObject({ isOpen: false });
  });

  it('breaks the lock of a parked one, and one in three of them minds aloud', () => {
    const { drive, taking, add, standBy, wait, cues, stop } = setUp();
    for (let i = 0; i < 3; i += 1) {
      const car = add('sedan', 10 + i * 12);
      drive.remove(car);
      taking.park(car);
      standBy(car);
      expect(taking.prompt).toBe('to break into the car');
      taking.interact();
      wait(1.2);
      expect(taking.driven).toBe(car);
      expect(taking.isLocked(car)).toBe(false);
    }
    expect(cues.filter((name) => name === 'lockBreak')).toHaveLength(3);
    expect(cues.filter((name) => name === 'carAlarm')).toHaveLength(1);
    expect(cues).not.toContain('carDoorPull');
    wait(7);
    expect(stop).toHaveBeenCalled();
  });

  it('forgets the oldest of many, once nobody is looking', () => {
    const { taking, add, standBy, wait, ride, player } = setUp();
    const taken: Car[] = [];
    for (let i = 0; i < MOST_LEFT + 1; i += 1) {
      const car = add('hatch', 6 + i * 8);
      taken.push(car);
      standBy(car);
      taking.interact();
      wait(1.2);
      ride()?.giveBack();
    }
    player.x += 80;
    wait(1, true);
    expect(taking.cars).toHaveLength(MOST_LEFT + 1);
    wait(1);
    expect(taking.cars).toEqual(taken.slice(1));
  });

  it('clears a car away from the very spot where the story puts the own one', () => {
    const { taking, add, standBy, wait, ride, frame } = setUp();
    const car = add('hatch', 20);
    standBy(car);
    taking.interact();
    wait(1.2);
    ride()?.giveBack();
    const beside = {
      x: car.x + Math.cos(car.headingRad) * 2.2,
      z: car.z - Math.sin(car.headingRad) * 2.2,
    };
    Object.assign(frame, { car: { ...beside, headingRad: car.headingRad } });
    wait(0.2);
    expect(taking.cars).toEqual([car]);
    Object.assign(frame, { car: { x: car.x, z: car.z + 0.5, headingRad: car.headingRad } });
    wait(0.2);
    expect(taking.cars).toEqual([]);
  });
});
