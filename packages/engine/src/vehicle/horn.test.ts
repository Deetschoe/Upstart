import { describe, expect, it } from 'vitest';

import type { HornKind } from '../audio/car-horn.js';
import { createSilentMixer, type Mixer } from '../audio/mixer.js';
import { createHorn, NEWS_EVERY_S, SHORTEST_S, type Honk, type Hooter } from './horn.js';

const CAR: Hooter = { kind: 'own', x: 1, z: 2, headingRad: 0, speedMps: 3, noseM: 2.2 };
const FRAME_S = 1 / 60;

function setUp() {
  const honks: Honk[] = [];
  const changes: string[] = [];
  const said = { on: 0, off: 0, rings: 0 };
  const mixer: Mixer = {
    ...createSilentMixer(),
    holdHorn: () => {
      said.on += 1;
      return { place: () => undefined, stop: () => void (said.off += 1) };
    },
    cue: (name) => {
      if (name === 'bikeBell') said.rings += 1;
      return true;
    },
  };
  const horn = createHorn(
    mixer,
    (honk) => honks.push(honk),
    (kind, isOn) => changes.push(`${kind} ${isOn ? 'on' : 'off'}`),
  );
  const run = (seconds: number, isHeld: boolean, from: Hooter | null = CAR): void => {
    for (let s = 0; s < seconds - 1e-9; s += FRAME_S) horn.step(isHeld, from, FRAME_S);
  };
  return { horn, honks, changes, said, run };
}

describe('createHorn', () => {
  it('sounds for as long as it is held, and once', () => {
    const { horn, said, run, changes } = setUp();
    run(3, true);
    expect(horn.isSounding).toBe(true);
    expect(said).toMatchObject({ on: 1, off: 0 });
    run(FRAME_S, false);
    expect(horn.isSounding).toBe(false);
    expect(said).toMatchObject({ on: 1, off: 1 });
    expect(changes).toEqual(['own on', 'own off']);
  });

  it('makes a beep of a tap that lasts a single frame', () => {
    const { horn, run } = setUp();
    run(FRAME_S, true);
    run(SHORTEST_S - 3 * FRAME_S, false);
    expect(horn.isSounding).toBe(true);
    run(4 * FRAME_S, false);
    expect(horn.isSounding).toBe(false);
  });

  it('is cut off, not drawn out to a beep, by a press that was both sticks', () => {
    const { horn, honks, said } = setUp();
    horn.step(true, CAR, FRAME_S);
    horn.step(false, CAR, FRAME_S, true);
    expect(horn.isSounding).toBe(false);
    expect(said).toMatchObject({ on: 1, off: 1 });
    horn.step(false, CAR, FRAME_S);
    expect(honks).toHaveLength(1);
  });

  it('is news when it begins and now and then after that, not every frame', () => {
    const { honks, run } = setUp();
    run(NEWS_EVERY_S * 2.5, true);
    expect(honks.map(({ nth }) => nth)).toEqual([0, 1, 2]);
    run(1, false);
    run(FRAME_S, true);
    expect(honks.map(({ nth }) => nth)).toEqual([0, 1, 2, 0]);
  });

  it('stops with nobody at the wheel, and says nothing there', () => {
    const { horn, honks, said, run } = setUp();
    run(1, true, null);
    expect(honks).toHaveLength(0);
    run(0.5, true);
    run(FRAME_S, true, null);
    expect(horn.isSounding).toBe(false);
    expect(said.off).toBe(1);
  });

  it('changes its voice with the vehicle', () => {
    const { changes, run } = setUp();
    const truck: HornKind = 'truck';
    run(0.5, true);
    run(0.5, true, { ...CAR, kind: truck });
    expect(changes).toEqual(['own on', 'own off', 'truck on']);
  });

  it('rings a bell on a bicycle, again and again while it is held', () => {
    const { honks, said, run } = setUp();
    run(1, true, { ...CAR, kind: 'cyclist' });
    expect(said).toEqual({ on: 0, off: 0, rings: 3 });
    expect(honks[0]?.isBell).toBe(true);
  });
});
