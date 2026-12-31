/**
 * The gate of the zoo on Sloat, and what is behind it: giraffes, and Little Puffer, a steam engine
 * no taller than its driver that has gone round and round since 1904. One lap of the lake a ticket,
 * and whoever sits in it may pull the whistle.
 */

import { write, textWide } from '../missionbay/letters.js';
import { dense, lineOf, nearestTo, onLine, type OnLine } from '../missionbay/line.js';
import { gableRoof, litPanel, stringLights } from '../northshore/kit.js';
import { follow } from '../park/helm.js';
import { bench, DARK_WOOD, lampPost, paint, WHITE } from '../park/parts.js';
import { createPuppets, type Body } from '../park/puppets.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, strut } from '../sights/shapes.js';
import { noise, playSound, sound } from '../sights/sounds.js';
import { fence, pillar, slab, STEEL, tube, turned, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { buildVisitor, JOINTS } from '../wharf/folk.js';
import { lively } from './life.js';
import { HIM } from './merced.js';
import { createPuffer } from './puffer-mind.js';
import { ZOO } from './west-plan.js';
import { FLAMINGO, GIRAFFE } from './zoo-animals.js';

const BLACK = paint(0x24292d);
const RED = paint(0xc23a2c);
const GREEN = paint(0x2f6b4f);
const YELLOW = paint(0xe9b53c);
const BLUE = paint(0x2f6fa8);
const BRASS = paint(0xd9a441);
const CREAM = paint(0xf3e8cd);
const TEAL = paint(0x2f7f86);
const PATH = paint(0xd2c6ac);
const GRAVEL = paint(0x9a9184);
const SLEEPER = paint(0x6a4d38);
const STEAM = paint(0xf4f4f0);
const GLOW = paint(0xffe2a6);

const FARE = 6;
const GAUGE = 0.36;
const RAILS = lineOf(dense([...ZOO.rails, ZOO.rails[0]!], 2.6));
const STATION_S = nearestTo(RAILS, ...ZOO.stop).s;
/** How far behind the nose the middle of each piece of the train is, and how long it is. */
const PIECES = [
  [2.1, 4],
  [5.95, 3.1],
  [9.35, 3.1],
  [12.75, 3.1],
] as const;
const PUFFS = 8;
const FED = [
  'She took the leaf. And your sleeve',
  'Her tongue is longer than your lease',
  'She has the best view on Sloat, and no rent',
];

/** A pair of wheels on an axle that goes round about the origin of its part. */
function axle(b: PlaceBuilder, y: number, z: number, r: number, wears: Paint): void {
  const at = (x: number, a: number, m: number): Point => [x, y + Math.cos(a) * m, z + Math.sin(a) * m]; // prettier-ignore
  const step = Math.PI / 5;
  for (const s of [1, -1])
    for (let i = 0; i < 10; i += 1) {
      const [a0, a1] = s > 0 ? [i * step, (i + 1) * step] : [(i + 1) * step, i * step];
      const x = s * (GAUGE + 0.03);
      b.triangle([x, y, z], at(x, a1, r), at(x, a0, r), i % 2 ? wears : BLACK);
    }
}

/** A drum that lies along the way it goes, closed at its front. */
function drum(b: PlaceBuilder, y: number, z0: number, z1: number, r: number, wears: Paint): void {
  b.at(0, 0, 0, -Math.PI / 2, () => {
    tube(b, [[z0, y], [z1, y]], () => [r, r], () => wears, 10); // prettier-ignore
  });
  for (let i = 0; i < 10; i += 1) {
    const [a, c] = [(i * Math.PI) / 5, ((i + 1) * Math.PI) / 5];
    b.triangle([0, y, z1], [Math.sin(c) * r, y + Math.cos(c) * r, z1], [Math.sin(a) * r, y + Math.cos(a) * r, z1], BLACK); // prettier-ignore
  }
}

const AXLES = [
  [0.33, 0.55, 0.33],
  [0.33, -0.2, 0.33],
  [0.18, 1.3, 0.18],
  [0.2, -1.3, 0.2],
] as const;

/** The engine and its tender, with a driver who sits on one and looks over the other. */
const engine = (roll: () => number): Body => ({
  joints: [[0, 0, 0], ...AXLES.map(([y, z]) => [0, y, z] as const)],
  build(b, mark): void {
    b.box(0, 0.3, 0.35, 0.86, 0.12, 2.7, RED);
    drum(b, 0.84, -0.75, 1.2, 0.36, GREEN);
    drum(b, 0.84, 1.2, 1.62, 0.38, BLACK);
    for (const z of [-0.3, 0.3, 0.85]) drum(b, 0.84, z, z + 0.05, 0.372, BRASS);
    b.tin(0, 1.18, 1.42, 0.09, 0.09, 0.36, BLACK, { sides: 8 });
    b.tin(0, 1.5, 1.42, 0.1, 0.22, 0.2, BLACK, { sides: 8, top: BLACK });
    b.tin(0, 1.66, 1.42, 0.235, 0.235, 0.05, BRASS, { sides: 8 });
    b.tin(0, 1.14, 0.1, 0.17, 0.15, 0.22, BRASS, { sides: 8 });
    ball(b, 0, 1.36, 0.1, [0.15, 0.1, 0.15], BRASS, 8, 4);
    b.tin(0, 1.18, 0.66, 0.1, 0.04, 0.17, BRASS, { sides: 7 });
    b.box(0, 1.22, 1.72, 0.26, 0.28, 0.24, BLACK);
    b.shining(() => {
      b.box(0, 1.26, 1.85, 0.2, 0.2, 0.03, GLOW);
    });
    // A cab for somebody of three feet, and a fence for the cows that do not come.
    b.box(0, 0.4, -0.86, 0.9, 0.72, 0.3, GREEN);
    b.box(0, 1.12, -0.86, 0.94, 0.05, 0.36, RED);
    for (let i = -3; i <= 3; i += 1) strut(b, [i * 0.13, 0.42, 1.7], [i * 0.05, 0.08, 2.05], 0.05, RED, 3); // prettier-ignore
    b.box(0, 0.36, 1.72, 0.9, 0.1, 0.08, RED);
    for (const s of [1, -1]) b.box(s * 0.44, 0.34, 0.18, 0.05, 0.07, 1.1, STEEL);
    b.box(0, 0.3, -1.5, 0.8, 0.12, 1.1, BLACK);
    b.box(0, 0.42, -1.6, 0.94, 0.42, 0.9, GREEN);
    b.box(0, 0.84, -1.6, 0.9, 0.05, 0.86, BLACK);
    for (const s of [1, -1]) b.at(s * 0.475, 0.56, -1.6, (s * Math.PI) / 2, () => write(b, 'PUFFER', 0.17, BRASS, 0.02)); // prettier-ignore
    b.at(0, -0.02, -1.55, 0, () => {
      buildVisitor(b, roll, { size: 1, hasPhone: false, isSeated: true, wears: { skin: 0xd9a981, top: 0x3f5f8c, legs: 0x3f5f8c, hair: 0xe4e0d8, pack: 0x3f5f8c } }, () => undefined); // prettier-ignore
      b.tin(0, 1.72, 0, 0.17, 0.18, 0.1, BLUE, { sides: 8 });
      b.box(0, 1.72, 0.16, 0.2, 0.03, 0.14, BLUE);
    });
    mark();
    for (const [y, z, r] of AXLES) {
      axle(b, y, z, r, RED);
      mark();
    }
  },
});

const BENCHES = [0.95, -0.05, -1.05] as const;
/** Which bench of the last car is kept for whoever pays at the last moment. */
const HIS = BENCHES[2];
const SAT = -0.3;

function car(hex: Paint, roll: () => number, isLast: boolean): Body {
  return {
    joints: [[0, 0, 0], [0, 0.2, 1.05], [0, 0.2, -1.05], [0, 0, 0]],
    build(b, mark): void {
      b.box(0, 0.3, 0, 1, 0.1, 3, SLEEPER);
      for (const s of [1, -1]) {
        b.box(s * 0.5, 0.3, 0, 0.06, 0.4, 3.05, hex);
        b.box(s * 0.5, 0.7, 0, 0.09, 0.05, 3.1, YELLOW);
      }
      for (const s of [1, -1]) b.box(0, 0.3, s * 1.5, 1, 0.5, 0.06, hex);
      for (const z of BENCHES) {
        b.box(0, 0.52, z - 0.05, 0.94, 0.07, 0.36, DARK_WOOD);
        b.box(0, 0.59, z - 0.26, 0.94, 0.42, 0.05, DARK_WOOD);
      }
      b.box(0, 0.24, 1.66, 0.08, 0.06, 0.4, STEEL);
      mark();
      for (const z of [1.05, -1.05]) {
        axle(b, 0.2, z, 0.2, YELLOW);
        mark();
      }
      for (const z of BENCHES) {
        if (isLast && z === HIS) continue;
        for (const x of roll() < 0.4 ? [0] : [-0.23, 0.23])
          b.at(x, SAT, z, 0, () => {
            buildVisitor(b, roll, { size: 0.86 + roll() * 0.12, hasPhone: roll() < 0.3, isSeated: true }, () => undefined); // prettier-ignore
          });
      }
      mark();
    },
  }; // prettier-ignore
}

const rider = (roll: () => number): Body => ({
  joints: JOINTS.map(([x, y]) => [x, y + SAT, HIS] as const),
  build(b, mark): void {
    b.at(0, SAT, HIS, 0, () => {
      buildVisitor(b, roll, { size: 1, hasPhone: false, isSeated: true, wears: HIM }, mark);
    });
  },
});

const puff: Body = {
  joints: [[0, 0, 0]],
  build(b, mark): void {
    ball(b, 0, 0, 0, [1, 0.8, 1], STEAM, 7, 5);
    ball(b, 0.5, 0.3, 0.3, [0.6, 0.55, 0.6], STEAM, 6, 4);
    mark();
  },
};

/** Three pipes at once, a bit of breath, and a wobble as the steam gives out. */
const whistle = (): Float32Array =>
  sound('puffer-whistle', 1.25, () => {
    const breath = noise(0.2);
    return (t) => {
      const loud = Math.min(1, t / 0.05) * Math.min(1, (1.25 - t) / 0.35);
      const bend = t * (1 - 0.02 * t);
      const tone = [523, 659, 784].reduce((sum, hz) => sum + Math.sin(bend * hz * Math.PI * 2), 0);
      return loud * (tone * 0.2 + breath() * 0.12);
    };
  });
const chuff = (): Float32Array =>
  sound('puffer-chuff', 0.2, () => {
    const breath = noise(0.72);
    return (t) => breath() * Math.min(1, t / 0.012) * Math.exp(-t * 17) * 1.5;
  });

/** The bed of the line: level where the lawn is not, so that nothing has to climb. */
function levelled(ground: Site['ground']): (s: number) => number {
  const on: OnLine = { x: 0, z: 0, yaw: 0 };
  const { longM } = RAILS;
  const count = Math.round(longM / 2);
  const at = (i: number): number => {
    onLine(RAILS, ((((i % count) + count) % count) * longM) / count, 0, on);
    return ground(on.x, on.z);
  };
  const raw = Array.from({ length: count }, (_, i) => at(i));
  const high = raw.map((own, i) => {
    let sum = 0;
    for (let k = -5; k <= 5; k += 1) sum += raw[(i + k + count) % count]!;
    return Math.max(sum / 11, own) + 0.12;
  });
  return (s) => {
    const u = ((((s % longM) + longM) % longM) / longM) * count;
    const i = Math.floor(u) % count;
    return high[i]! + (high[(i + 1) % count]! - high[i]!) * (u - Math.floor(u));
  };
}

function rails({ b, ground }: Site, bed: (s: number) => number): void {
  const on: OnLine = { x: 0, z: 0, yaw: 0 };
  const at = (s: number, right: number, up: number): Point => {
    onLine(RAILS, s % RAILS.longM, right, on);
    return [on.x, bed(s) + up, on.z];
  };
  const foot = (s: number, right: number): Point => {
    const [x, , z] = at(s, right, 0);
    return [x, ground(x, z) - 0.05, z];
  };
  const pieces = Math.round(RAILS.longM / 2.6);
  const long = RAILS.longM / pieces;
  for (let i = 0; i < pieces; i += 1) {
    const [p, q] = [i * long, (i + 1) * long];
    b.quad(at(p, -0.75, 0), at(p, 0.75, 0), at(q, 0.75, 0), at(q, -0.75, 0), GRAVEL);
    b.quad(foot(p, -1.15), at(p, -0.75, 0), at(q, -0.75, 0), foot(q, -1.15), GRAVEL);
    b.quad(at(p, 0.75, 0), foot(p, 1.15), foot(q, 1.15), at(q, 0.75, 0), GRAVEL);
    for (const s of [-GAUGE, GAUGE]) strut(b, at(p, s, 0.09), at(q, s, 0.09), 0.055, STEEL, 3);
    for (let k = 0; k < 3; k += 1) {
      const [x, y, z] = at(p + ((k + 0.5) * long) / 3, 0, 0);
      b.at(x, y, z, on.yaw, () => {
        b.box(0, -0.02, 0, 1.15, 0.07, 0.2, SLEEPER);
      });
    }
  }
}

/** Two booths, a board between them, and two penguins who got out as far as the top of it. */
function gate(site: Site): void {
  const { b, ground } = site;
  const [x, z] = ZOO.gate;
  const y = ground(x, z);
  b.at(x, y, z, Math.PI, () => {
    for (const s of [1, -1]) {
      b.at(s * 3.7, 0, 0, 0, () => {
        b.box(0, -0.8, 0, 2.3, 3.5, 2.2, CREAM);
        b.box(0, -0.8, 0, 2.4, 1.5, 2.3, TEAL);
        litPanel(b, 0, 1.05, 1.12, 1.5, 1.05, [paint(0x6f9aa0), GLOW]);
        b.box(0, 0.95, 1.2, 1.8, 0.07, 0.35, WHITE);
        for (let i = 0; i < 6; i += 1) {
          const u = -1.2 + i * 0.4;
          b.quad([u, 2.15, 1.95], [u + 0.4, 2.15, 1.95], [u + 0.4, 2.55, 1.13], [u, 2.55, 1.13], i % 2 ? RED : WHITE); // prettier-ignore
          b.quad([u + 0.4, 2.13, 1.95], [u, 2.13, 1.95], [u, 2.53, 1.13], [u + 0.4, 2.53, 1.13], CREAM); // prettier-ignore
        }
        b.at(0, 2.7, 0, 0, () => {
          gableRoof(b, 0, 2.3, 2.2, 0.8, 0.25, 4, TEAL, CREAM);
        });
      });
      b.box(s * 2.3, -0.5, 0.5, 0.3, 5, 0.3, TEAL);
      b.at(s * 1.75, 5.12, 0.5, s * 0.3, () => {
        ball(b, 0, 0.34, 0, [0.2, 0.36, 0.18], BLACK, 7, 5);
        ball(b, 0, 0.32, 0.05, [0.15, 0.3, 0.15], WHITE, 7, 5);
        ball(b, 0, 0.78, 0, [0.14, 0.14, 0.14], BLACK, 7, 5);
        strut(b, [0, 0.77, 0.1], [0, 0.75, 0.26], 0.06, YELLOW, 3);
        b.box(0, 0, 0.1, 0.28, 0.05, 0.24, YELLOW);
      });
    }
    b.box(0, 3.1, 0.5, 5.2, 2, 0.22, CREAM);
    b.box(0, 3.0, 0.5, 5.4, 0.12, 0.3, TEAL);
    b.box(0, 5.05, 0.5, 5.4, 0.12, 0.3, TEAL);
    const small = 'SAN FRANCISCO';
    b.at(0, 4.52, 0.62, 0, () => write(b, small, Math.min(0.38, 4.6 / textWide(small, 1)), TEAL, 0.05)); // prettier-ignore
    [...'ZOO'].forEach((letter, i) => {
      b.at((i - 1) * 1.35, 3.24, 0.62, 0, () => write(b, letter, 1.12, [RED, YELLOW, GREEN][i]!, 0.24)); // prettier-ignore
    });
    b.at(0, 3.75, 0.38, Math.PI, () => write(b, 'MIND THE GEESE', 0.36, TEAL, 0.05));
    b.shining(() => {
      for (const u of [-1.8, 0, 1.8]) b.box(u, 2.93, 0.5, 0.5, 0.07, 0.16, GLOW);
    });
  });
  for (const s of [1, -1]) {
    slab(site, [x + s * 3.7, z], 0, 2.4, 2.3, 3.5);
    pillar(site, [x + s * 2.3, z - 0.5], 0.2, 3);
  }
  fence(site, [[x - 4.9, z], [-7331, 4852.5], [-7343, 4853]], 1.9, TEAL); // prettier-ignore
  fence(site, [[x + 4.9, z], [-7300, 4857], [-7286, 4861.5]], 1.9, TEAL); // prettier-ignore
}

/** The platform, from the back wall of the station to the edge of the line, and the step up to it. */
const DECK = { along: 3.9, back: -1.5, front: 3.85, step: 0.8 };

/** How high the platform is under somebody, or null beside it. */
function deckAt(x: number, z: number): number | null {
  const [dx, dz] = [x - ZOO.station[0], z - ZOO.station[1]];
  const [sin, cos] = [Math.sin(ZOO.stationYaw), Math.cos(ZOO.stationYaw)];
  const [along, out] = [dx * cos - dz * sin, dx * sin + dz * cos];
  if (out < DECK.back || out > DECK.front || Math.abs(along) > DECK.along + DECK.step) return null;
  if (Math.abs(along) <= DECK.along) return ZOO.deckY;
  return along < 0 && out > -1.4 && out < 2.2 ? ZOO.deckY - 0.27 : null;
}

function station(site: Site): void {
  const { b } = site;
  const [at, yaw, y] = [ZOO.station, ZOO.stationYaw, ZOO.deckY];
  b.at(at[0], y, at[1], yaw, () => {
    b.box(
      0,
      -1.6,
      (DECK.back + DECK.front) / 2,
      DECK.along * 2,
      1.61,
      DECK.front - DECK.back,
      GRAVEL,
    );
    b.box(0, 0, DECK.front - 0.35, DECK.along * 2, 0.02, 0.14, YELLOW);
    b.box(-DECK.along - DECK.step / 2, -1.6, 0.4, DECK.step, 1.33, 3.6, GRAVEL);
    b.box(0, 0, -1.2, 7, 1, 0.12, RED);
    b.box(0, 1, -1.2, 7, 1.5, 0.08, CREAM);
    for (const x of [-3.4, 0, 3.4]) b.box(x, 0, 1, 0.14, 2.5, 0.14, GREEN);
    for (const x of [-3.4, 3.4]) b.box(x, 0, -1.2, 0.18, 2.5, 0.18, GREEN);
    b.box(0, 2.42, 1, 7, 0.16, 0.12, GREEN);
    gableRoof(b, 2.55, 7, 2.6, 1, 0.45, 4, RED, CREAM);
    bench(b, -1.8, 0, -0.75, 0);
    // The ticket window, with somebody's sandwich on the sill, and a clock that says five past.
    litPanel(b, 1.9, 1.05, -1.15, 1.2, 0.9, [paint(0x6f9aa0), GLOW]);
    b.box(1.9, 0.95, -1, 1.5, 0.06, 0.4, DARK_WOOD);
    b.box(2.3, 1.01, -0.95, 0.2, 0.08, 0.14, YELLOW);
    for (const side of [0, Math.PI])
      b.at(0, 2.5, side === 0 ? 1.88 : -1.92, side, () => {
        b.box(0, 0, 0, 3.9, 0.62, 0.08, CREAM);
        b.at(0, 0.13, 0.05, 0, () => write(b, 'LITTLE PUFFER', 0.36, RED, 0.07));
      });
    b.shining(() => {
      for (const x of [-2, 2]) ball(b, x, 2.3, 0, [0.13, 0.13, 0.13], GLOW, 6, 4);
    });
  });
  slab(site, turned(at, yaw, 0, -1.2), yaw, 7.1, 0.25, 3);
  for (const x of [-3.4, 0, 3.4]) pillar(site, turned(at, yaw, x, 1), 0.12, 2.5);
}

/** The way from the street down to the station, and the lamps along it. */
function walk(site: Site): void {
  const { b, ground } = site;
  const line = lineOf(dense(ZOO.walk, 2));
  const on: OnLine = { x: 0, z: 0, yaw: 0 };
  const at = (s: number, right: number): Point => {
    onLine(line, s, right, on);
    return [on.x, ground(on.x, on.z) + 0.07, on.z];
  };
  const count = Math.ceil(line.longM / 1.6);
  for (let i = 0; i < count; i += 1) {
    const [p, q] = [(i / count) * line.longM, ((i + 1) / count) * line.longM];
    for (const [l, r] of [[-1.6, 0], [0, 1.6]] as const) b.quad(at(p, l), at(p, r), at(q, r), at(q, l), PATH); // prettier-ignore
  }
  let last: Point | null = null;
  for (let s = 14; s < line.longM; s += 13) {
    const [x, y, z] = at(s, -2);
    lampPost(b, x, y - 0.07, z, 3.6);
    pillar(site, [x, z], 0.14, 3);
    const top: Point = [x, y + 3.3, z];
    if (last !== null) stringLights(b, last, top, 0.5);
    last = top;
  }
}

export function* puffer(site: Site, { host, bring, moveTo }: SquareTools): Building<SquareLife> {
  const { b, ground, roll, solids } = site;
  gate(site);
  walk(site);
  yield;
  const bed = levelled(ground);
  rails(site, bed);
  yield;
  station(site);
  fence(site, [...ZOO.paddock, ZOO.paddock[0]!], 1.7, DARK_WOOD, 2.6);
  // Leaves on a mast, as high as she likes them.
  const [mx, mz] = [-7322, 4909] as const;
  b.tin(mx, ground(mx, mz) - 0.2, mz, 0.09, 0.07, 4, DARK_WOOD, { sides: 6 });
  for (let i = 0; i < 5; i += 1) ball(b, mx + Math.sin(i * 1.3) * 0.35, ground(mx, mz) + 3.6 + (i % 3) * 0.2, mz + Math.cos(i * 1.3) * 0.35, [0.3, 0.22, 0.3], paint(0x5c8a44), 6, 4); // prettier-ignore
  yield;

  const bodies: Body[] = [
    engine(roll),
    car(RED, roll, false),
    car(BLUE, roll, false),
    car(GREEN, roll, true),
    rider(roll),
    ...Array.from({ length: PUFFS }, () => puff),
    GIRAFFE,
    GIRAFFE,
    ...ZOO.flamingos.map(() => FLAMINGO),
  ];
  const puppets = createPuppets(host, 'puffer', bodies);
  bring(puppets.mesh, 'Little Puffer, and who lives beside the line');
  const [MINE, FIRST_PUFF] = [PIECES.length, PIECES.length + 1];
  const [HERD, FLOCK] = [FIRST_PUFF + PUFFS, FIRST_PUFF + PUFFS + 2];
  yield;

  const { train, step, hurry } = createPuffer(RAILS.longM, STATION_S);
  const [front, back, ahead]: [OnLine, OnLine, OnLine] = [
    { x: 0, z: 0, yaw: 0 },
    { x: 0, z: 0, yaw: 0 },
    { x: 0, z: 0, yaw: 0 },
  ];
  const { longM } = RAILS;
  const wrap = (s: number): number => ((s % longM) + longM) % longM;
  // Two boxes a piece go along with it, for whoever would walk through.
  const boxes = PIECES.flatMap(() =>
    [0, 1].map(() => ({ minX: -1, maxX: 1, minZ: -1, maxZ: 1, maxY: 0 })),
  );
  solids.push(...boxes);
  const smoke = Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, age: 9 }));
  let isSeated = false;
  let puffed = 0;
  let goneM = 0;
  let moveS = 0;
  let startledS = 9;
  let fedS = 9;
  let fed = 0;

  function place(i: number, spun: number): void {
    const [behind, long] = PIECES[i]!;
    const [s0, s1] = [train.s - behind + long * 0.35, train.s - behind - long * 0.35];
    onLine(RAILS, wrap(s0), 0, front);
    onLine(RAILS, wrap(s1), 0, back);
    const [y0, y1] = [bed(s0), bed(s1)];
    const one = puppets.all[i]!;
    one.x = (front.x + back.x) / 2;
    one.z = (front.z + back.z) / 2;
    one.y = (y0 + y1) / 2 + 0.12;
    one.yaw = Math.atan2(front.x - back.x, front.z - back.z);
    one.lean = Math.atan2(y1 - y0, long * 0.7);
    if (i === 0) AXLES.forEach(([, , r], k) => (one.swing[k + 1] = (spun / r) % (Math.PI * 2)));
    else one.swing[1] = one.swing[2] = (spun / 0.2) % (Math.PI * 2);
    puppets.pose(i);
    for (const [k, on] of [front, back].entries()) {
      const box = boxes[i * 2 + k]!;
      Object.assign(box, { minX: on.x - 0.6, maxX: on.x + 0.6, minZ: on.z - 0.6, maxZ: on.z + 0.6, maxY: isSeated ? -1e3 : one.y + 1.1 }); // prettier-ignore
    }
  }

  const far = (x: number, z: number, now: { x: number; z: number }): number => Math.hypot(x - now.x, z - now.z); // prettier-ignore
  const blow = (gain: number): void => {
    playSound(host.mixer, whistle(), gain);
    startledS = 0;
  };
  const board: Spot = {
    prompt: `to ride Little Puffer, $${FARE}`,
    run(): void {
      if (!host.wallet.spend(FARE)) {
        host.note(`Once round is $${FARE}`);
        return;
      }
      isSeated = true;
      moveS = 0;
      hurry();
      host.mixer.cue('coinsOut');
      host.haptics.play('menuConfirm');
    },
  };
  const pull: Spot = {
    prompt: 'to pull the whistle',
    run(): void {
      if (startledS < 1.3) return;
      blow(0.5);
      host.haptics.play('menuConfirm');
    },
  };
  const [gx, gz] = ZOO.giraffe;
  const feed: Spot = {
    prompt: 'to hold up a leaf',
    run(): void {
      if (fedS < 3.4) return;
      fedS = 0;
      host.note(FED[fed++ % FED.length]!);
      host.mixer.cue('eat', { delayS: 1.1 });
      host.haptics.play('menuConfirm');
    },
  };

  const alight = (): void => {
    isSeated = false;
  };
  return lively({
    get inSeat() {
      return isSeated;
    },
    leave: alight,
    landAt: (x, z, who) => (!isSeated && who.y > ZOO.deckY - 1.5 ? deckAt(x, z) : null),
    step(now): void {
      const { deltaS, elapsedS: t } = now;
      const away = far(puppets.all[0]!.x, puppets.all[0]!.z, now);
      let freeM = Infinity;
      if (!isSeated)
        for (let m = 0.4; m < 9; m += 0.8) {
          onLine(RAILS, wrap(train.s + m), 0, ahead);
          if (far(ahead.x, ahead.z, now) < 1.5) freeM = Math.min(freeM, m);
        }
      const before = train.s;
      const word = deltaS > 0 ? step(deltaS, freeM) : null;
      const onM = wrap(train.s - before);
      goneM += onM < 5 ? onM : 0;
      if (word === 'off' && away < 70) blow(isSeated ? 0.35 : 0.3 * (1 - away / 80));
      for (let i = 0; i < PIECES.length; i += 1) place(i, goneM);
      // Its passengers go home at dusk, and it goes round for the company of the driver.
      for (const i of [1, 2, 3]) puppets.without(i, 3, 1, now.night);
      if (isSeated) {
        const last = puppets.all[PIECES.length - 1]!;
        const me = puppets.all[MINE]!;
        Object.assign(me, { x: last.x, y: last.y, z: last.z, yaw: last.yaw, lean: last.lean });
        me.swing[3] = startledS < 0.9 ? -2.7 : 0;
        puppets.pose(MINE);
      } else puppets.hide(MINE);

      const nose = puppets.all[0]!;
      const isPuffing = goneM - puffed > 1.15 || (train.mps < 0.1 && t % 1.7 < deltaS);
      if (isPuffing) {
        puffed = goneM;
        if (train.mps > 0.1 && away < 45) playSound(host.mixer, chuff(), 0.3 * (1 - away / 45));
        const old = smoke.reduce((a, c) => (c.age > a.age ? c : a));
        Object.assign(old, { x: nose.x + Math.sin(nose.yaw) * 1.42, y: nose.y + 1.8, z: nose.z + Math.cos(nose.yaw) * 1.42, age: 0 }); // prettier-ignore
      }
      smoke.forEach((one, i) => {
        one.age += deltaS;
        if (one.age > 2) {
          puppets.hide(FIRST_PUFF + i);
          return;
        }
        const u = one.age / 2;
        Object.assign(puppets.all[FIRST_PUFF + i]!, { x: one.x + u * 1.1, y: one.y + u * 2.4, z: one.z + u * 0.3, yaw: i * 1.3 + u, size: 0.12 + Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.42 }); // prettier-ignore
        puppets.pose(FIRST_PUFF + i);
      });

      startledS += deltaS;
      fedS += deltaS;
      const isNear = now.onFoot && far(gx + 3.6, gz, now) < 5;
      for (const k of [0, 1]) {
        const one = puppets.all[HERD + k]!;
        const [x, z] = k === 0 ? [gx, gz] : [-7320.6, 4904.6];
        Object.assign(one, { x, z, y: ground(x, z), yaw: k === 0 ? Math.PI / 2 : -0.35, size: k === 0 ? 1 : 0.82 }); // prettier-ignore
        const down = k === 0 && fedS < 3.4 ? Math.sin(Math.min(1, fedS / 0.8, (3.4 - fedS) / 0.8) * (Math.PI / 2)) : 0; // prettier-ignore
        const nods = Math.sin(t * 0.7 + k * 2) * 0.05 + (startledS < 2 ? -0.1 : 0);
        one.swing[1] = nods + (k === 0 && isNear ? 0.35 : 0) + down * 0.75;
        one.out[1] = Math.sin(t * 0.43 + k) * 0.07;
        one.out[2] = Math.sin(t * 1.9 + k) * 0.35;
        puppets.pose(HERD + k);
      }
      ZOO.flamingos.forEach(([x, z], k) => {
        const one = puppets.all[FLOCK + k]!;
        const since = startledS - k * 0.09;
        const hop = since > 0 && since < 0.7 ? Math.sin((since / 0.7) * Math.PI) * 0.45 : 0;
        Object.assign(one, { x, z, y: ground(x, z) + 0.12 + hop, yaw: k * 2.4 + Math.sin(t * 0.13 + k) * 0.3 }); // prettier-ignore
        // The head goes down for shrimp, one after the other, and comes up for the whistle.
        const dips = since < 3 ? 0 : Math.max(0, Math.sin(t * 0.5 + k * 1.7));
        one.swing[1] = dips * 2.1;
        puppets.pose(FLOCK + k);
      });
      puppets.send();
      if (!isSeated) return;
      if (word === 'back') {
        alight();
        const [x, z] = turned(ZOO.station, ZOO.stationYaw, 0.8, 2.6);
        moveTo(x, z, ZOO.stationYaw + Math.PI, ZOO.deckY);
        host.note('Once round. You are where you started, and $6 lighter');
        return;
      }
      const last = puppets.all[PIECES.length - 1]!;
      follow(now, last, last.y, 7.5, 3.4);
      moveS -= deltaS;
      if (moveS > 0) return;
      moveS = 0.4;
      host.movePlayer({ x: last.x, z: last.z, headingRad: last.yaw }, last.y + 0.3);
    },
    offer(now): Spot | null {
      if (isSeated) return train.waitS > 0 ? null : pull;
      if (!now.onFoot) return null;
      const isBeside = PIECES.some((_, i) => far(puppets.all[i]!.x, puppets.all[i]!.z, now) < 3.4);
      if (train.waitS > 1 && isBeside) return board;
      return far(gx + 3.9, gz, now) < 2.6 ? feed : null;
    },
  });
}
