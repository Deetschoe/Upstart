import { describe, expect, it } from 'vitest';

import { createRng } from '../core/rng.js';
import {
  BIKE_KG,
  createBody,
  givesWay,
  KNOCKS,
  launch,
  speedKept,
  standBody,
  stepBody,
  stepRock,
  bounceOff,
  touchedAt,
  type KnockKind,
  type Ram,
  type Slope,
} from './knock.js';

const KINDS = Object.keys(KNOCKS) as KnockKind[];
const LEVEL: Slope = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 };
const FRAME = 1 / 60;

/** The lowest corner, over level ground. */
function lowest(body: ReturnType<typeof createBody>, kind: KnockKind): number {
  const { qx, qy, qz, qw } = body;
  const { corners, middleM } = KNOCKS[kind];
  return Math.min(
    ...corners.map(([x, up, z]) => {
      const y = up - middleM;
      return (
        body.y +
        2 * (qx * qy + qw * qz) * x +
        (1 - 2 * (qx * qx + qz * qz)) * y +
        2 * (qy * qz - qw * qx) * z
      );
    }),
  );
}

function hit(kind: KnockKind, speed: number, seed = 1) {
  const body = createBody();
  standBody(body, kind, 0, 0, 0, 0.4);
  launch(body, kind, speed, 0, 1, 0.2, createRng(seed).next);
  let seconds = 0;
  let highest = 0;
  let deepest = 0;
  while (!body.isAsleep && seconds < 20) {
    stepBody(body, kind, LEVEL, FRAME);
    seconds += FRAME;
    highest = Math.max(highest, body.y);
    deepest = Math.min(deepest, lowest(body, kind));
  }
  return { body, seconds, highest, deepest };
}

describe('what a car goes through', () => {
  it('is stopped by anything at a crawl, and by nothing here at speed', () => {
    for (const kind of KINDS) {
      expect(givesWay(kind, 1.5)).toBe(false);
      expect(givesWay(kind, 14)).toBe(true);
      expect(givesWay(kind, -14)).toBe(true);
    }
  });

  it('costs a little speed for a bin and a lot for a shelter, and never all of it', () => {
    const at15 = (kind: KnockKind): number => 15 * (1 - speedKept(kind, 15));
    expect(at15('bin')).toBeLessThan(0.8);
    expect(at15('bench')).toBeLessThan(1.5);
    expect(at15('planter')).toBeGreaterThan(at15('bench'));
    expect(at15('shelter')).toBeGreaterThan(1.5);
    for (const kind of KINDS) {
      expect(speedKept(kind, 15)).toBeGreaterThan(0.7);
      // Slower costs a bigger part of it.
      expect(speedKept(kind, 7)).toBeLessThan(speedKept(kind, 20));
    }
  });

  it('takes a bicycle more, and a shelter is a wall to one', () => {
    expect(givesWay('shelter', 12, BIKE_KG)).toBe(false);
    expect(givesWay('bin', 9, BIKE_KG)).toBe(true);
    expect(speedKept('bin', 9, BIKE_KG)).toBeLessThan(speedKept('bin', 9));
  });
});

describe('what the car touches', () => {
  const ram: Ram = {
    x: 0,
    z: 0,
    headingRad: 0,
    halfWidthM: 1,
    halfLengthM: 2.2,
    cameM: 0.5,
    speedMps: 15,
  };

  it('knows a thing in front of it from one beside it', () => {
    expect(touchedAt(ram, 'bin', 0, 2.3, 0)).toBeCloseTo(0);
    expect(touchedAt(ram, 'bin', 0, 3.2, 0)).toBeNull();
    expect(touchedAt(ram, 'bin', 1.6, 0, 0)).toBeNull();
    expect(touchedAt(ram, 'bin', 1.1, 2, 0)).toBeGreaterThan(0.5);
    expect(touchedAt(ram, 'bin', -1.1, 2, 0)).toBeLessThan(-0.5);
  });

  it('minds which way both of them are turned', () => {
    // A bench end on reaches further ahead than one lying across.
    expect(touchedAt(ram, 'bench', 0, 2.9, 0)).toBeNull();
    expect(touchedAt(ram, 'bench', 0, 2.9, Math.PI / 2)).not.toBeNull();
    expect(touchedAt({ ...ram, headingRad: Math.PI / 2 }, 'bin', 2.3, 0, 0)).not.toBeNull();
  });

  it('finds what it has driven over between two frames', () => {
    expect(touchedAt(ram, 'meter', 0, -2.6, 0)).not.toBeNull();
    expect(touchedAt({ ...ram, cameM: 0 }, 'meter', 0, -2.6, 0)).toBeNull();
    expect(touchedAt({ ...ram, speedMps: -9 }, 'meter', 0, -2.6, 0)).toBeNull();
  });
});

describe('how it falls', () => {
  it.each(KINDS)('throws a %s along the road, and it comes to rest on the ground', (kind) => {
    for (const seed of [1, 2, 3, 4]) {
      const { body, seconds, deepest } = hit(kind, 15, seed);
      expect(body.isAsleep).toBe(true);
      expect(seconds).toBeLessThan(14.1);
      expect(body.z).toBeGreaterThan(1.5);
      expect(body.z).toBeLessThan(60);
      expect(deepest).toBeGreaterThan(-0.3);
      expect(Math.abs(lowest(body, kind))).toBeLessThan(0.08);
    }
  });

  it('sends the light ones up in the air and further than the heavy ones', () => {
    expect(hit('bin', 18).highest).toBeGreaterThan(1.5);
    expect(hit('bin', 18).body.z).toBeGreaterThan(hit('planter', 18).body.z * 2);
  });

  it('lays a lamp down', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      expect(hit('lamp', 14, seed).body.y).toBeLessThan(1.4);
    }
  });

  it('is the same every time for the same numbers, and another for others', () => {
    expect(hit('bin', 15, 3).body).toEqual(hit('bin', 15, 3).body);
    expect(hit('bin', 15, 3).body.x).not.toBe(hit('bin', 15, 4).body.x);
  });

  it('lies on a hill without sliding away for ever', () => {
    const tilt = 0.2;
    const hill = { ...LEVEL, ny: Math.cos(tilt), nz: Math.sin(tilt) };
    const body = createBody();
    standBody(body, 'bench', 0, 0, 0, 0);
    launch(body, 'bench', 8, 1, 0, 0, createRng(5).next);
    for (let i = 0; i < 900; i += 1) stepBody(body, 'bench', hill, FRAME);
    expect(body.isAsleep).toBe(true);
    expect(Math.hypot(body.x, body.z)).toBeLessThan(25);
  });

  it('comes back off a wall', () => {
    const body = createBody();
    launch(body, 'bin', 12, 0, 1, 0, () => 0.5);
    bounceOff(body, 0, -1);
    expect(body.vz).toBeLessThan(0);
    const before = body.vz;
    bounceOff(body, 0, -1);
    expect(body.vz).toBe(before);
  });
});

it('rocks under a fist and is straight again within a second or so', () => {
  const rock = { angleRad: 0, speed: KNOCKS.bin.rock };
  let most = 0;
  let seconds = 0;
  while (stepRock(rock, FRAME)) {
    most = Math.max(most, rock.angleRad);
    seconds += FRAME;
  }
  expect(most).toBeGreaterThan(0.05);
  expect(seconds).toBeLessThan(1.6);
  expect(rock.angleRad).toBe(0);
});
