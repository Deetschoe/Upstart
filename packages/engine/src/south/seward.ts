/**
 * The two slides of Seward Street: long bends of poured concrete down a garden on the hill, which
 * a girl of fourteen drew in the seventies. One goes down them on a piece of cardboard, against
 * the clock.
 */

import { bench, IRON, paint, parkBuilder, railing, WHITE, WOOD } from '../park/parts.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { write } from '../missionbay/letters.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import { CONCRETE, pillar, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { SEWARD } from './south-plan.js';

const WORN = paint(0xd9d5ca);
const RIM = paint(0xaaa59a);
const SAND = paint(0xdcc89c);
const CARD = paint(0xc09a68);
const CARD_EDGE = paint(0xa27d4e);
const TAPE = paint(0xe0cda4);
const LEAF = [0x5d8a45, 0x47753c, 0x7a9c4d].map(paint);
const BLOOMS = [0xe8743b, 0xf1c232, 0xb65bb0, 0xe9e4f2].map(paint);
const SHOE = paint(0xd9472f);
const SOLE = paint(0xf4f1e8);
const JEANS = paint(0x3f5878);

const PIECES = 26;
const LIFT_M = 0.2;
/** Across both chutes: how far to the right, and how high over what one slides on. */
const PROFILE: readonly Spot2[] = [
  [-0.92, -1.1],
  [-0.92, 0.3],
  [-0.8, 0.3],
  [-0.7, 0.03],
  [-0.16, 0.03],
  [-0.06, 0.3],
  [0.06, 0.3],
  [0.16, 0.03],
  [0.7, 0.03],
  [0.8, 0.3],
  [0.92, 0.3],
  [0.92, -1.1],
];
/** The middle of the chute that is used, to the right of the middle of both. */
const CHUTE_M = 0.43;
const EYES_M = 0.78;
const START_MPS = 1.2;
const PULL = 7.5;
const DRAG = 0.085;
const RUB = 0.9;

/** A line of points at even steps along a bent one, with a smooth hand. */
export function evenly(line: readonly Spot2[], pieces: number): readonly Spot2[] {
  const ends = [line[0]!, ...line, line[line.length - 1]!];
  const fine: Spot2[] = [];
  for (let i = 1; i + 2 < ends.length; i += 1) {
    const [a, p, q, d] = [ends[i - 1]!, ends[i]!, ends[i + 1]!, ends[i + 2]!];
    for (let k = 0; k < 12; k += 1) {
      const t = k / 12;
      const bend = (n: 0 | 1): number =>
        0.5 *
        (2 * p[n] +
          (q[n] - a[n]) * t +
          (2 * a[n] - 5 * p[n] + 4 * q[n] - d[n]) * t * t +
          (3 * p[n] - a[n] - 3 * q[n] + d[n]) * t ** 3);
      fine.push([bend(0), bend(1)]);
    }
  }
  fine.push(line[line.length - 1]!);
  const upTo = [0];
  for (let i = 1; i < fine.length; i += 1)
    upTo.push(upTo[i - 1]! + Math.hypot(fine[i]![0] - fine[i - 1]![0], fine[i]![1] - fine[i - 1]![1])); // prettier-ignore
  const long = upTo[upTo.length - 1]!;
  return Array.from({ length: pieces + 1 }, (_, i) => {
    const want = (i / pieces) * long;
    const next = Math.max(1, upTo.findIndex((so) => so >= want - 1e-9));
    const share = (want - upTo[next - 1]!) / Math.max(1e-9, upTo[next]! - upTo[next - 1]!);
    const [p, q] = [fine[next - 1]!, fine[next]!];
    return [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share];
  }); // prettier-ignore
}

/** How fast after so long a time, on that slope. Never so slow that one sits there. */
export const faster = (mps: number, slope: number, deltaS: number, isTucked: boolean): number =>
  Math.max(
    START_MPS,
    mps + (slope * PULL - RUB - mps * mps * DRAG * (isTucked ? 0.6 : 1)) * deltaS,
  );

const shoes = (b: PlaceBuilder): void => {
  for (const side of [-1, 1]) {
    const x = side * 0.13;
    strut(b, [x, 0.2, -0.15], [x, 0.27, 0.32], 0.15, JEANS);
    strut(b, [x, 0.27, 0.32], [x, 0.13, 0.72], 0.12, JEANS);
    b.box(x, 0.05, 0.85, 0.11, 0.03, 0.3, SOLE);
    b.box(x, 0.08, 0.83, 0.1, 0.09, 0.24, SHOE);
    ball(b, x, 0.14, 0.76, [0.055, 0.09, 0.08], SHOE, 6, 4);
    b.box(x, 0.17, 0.85, 0.06, 0.02, 0.1, WHITE);
  }
};

const cardboard = (b: PlaceBuilder): void => {
  b.box(0, 0.01, 0.3, 0.56, 0.035, 1.45, CARD);
  // The front of it, bent up to hold on to.
  b.quad([-0.28, 0.03, 1.02], [0.28, 0.03, 1.02], [0.28, 0.3, 1.16], [-0.28, 0.3, 1.16], CARD_EDGE);
  b.quad([0.28, 0.03, 1.02], [-0.28, 0.03, 1.02], [-0.28, 0.3, 1.16], [0.28, 0.3, 1.16], CARD);
  b.box(0, 0.046, 0.3, 0.06, 0.004, 1.4, TAPE);
};

export function* seward(site: Site, { host, moveTo, hang }: SquareTools): Building<SquareLife> {
  const { b, ground, roll, solids } = site;
  const line = evenly(SEWARD.line, PIECES);
  const long = SEWARD.line
    .slice(1)
    .reduce((sum, [x, z], i) => sum + Math.hypot(x - SEWARD.line[i]![0], z - SEWARD.line[i]![1]), 0); // prettier-ignore
  const toward = line.map((_, i): Spot2 => {
    const [p, q] = [line[Math.max(0, i - 1)]!, line[Math.min(PIECES, i + 1)]!];
    const m = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[0] - p[0]) / m, (q[1] - p[1]) / m];
  });
  const beside = (i: number, right: number): Spot2 => [
    line[i]![0] - toward[i]![1] * right,
    line[i]![1] + toward[i]![0] * right,
  ];
  // It lies on the hill, and a slide goes down all the way: first the hill, then no step up.
  const hill = line.map((_, i) =>
    Math.max(...[-0.92, -0.45, 0, 0.45, 0.92].map((r) => ground(...beside(i, r)))),
  );
  const floor = [...hill].map((y) => y + LIFT_M);
  for (let i = PIECES - 1; i >= 0; i -= 1) floor[i] = Math.max(floor[i]!, floor[i + 1]! + 0.02);
  for (let turn = 0; turn < 6; turn += 1)
    for (let i = 1; i < PIECES; i += 1)
      floor[i] = Math.max(hill[i]! + LIFT_M, (floor[i - 1]! + floor[i + 1]!) / 2);
  yield;

  for (let i = 0; i < PIECES; i += 1) {
    const at = (n: number, k: number): Point => {
      const [right, up] = PROFILE[k]!;
      const [x, z] = beside(n, right);
      return [x, floor[n]! + up, z];
    };
    for (let k = 0; k + 1 < PROFILE.length; k += 1) {
      const flat = k === 3 || k === 7;
      const wears = flat ? WORN : k === 0 || k === 10 ? RIM : CONCRETE;
      b.quad(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), wears);
    }
    if (i % 9 === 8) yield;
  }
  // The platform at the top, and the sand at the foot.
  const [top, foot] = [line[0]!, line[PIECES]!];
  const [topYaw, footYaw] = [toward[0]!, toward[PIECES]!].map(([x, z]) => Math.atan2(x, z)) as [
    number,
    number,
  ];
  const back = (m: number, right = 0): Spot2 => [
    top[0] - toward[0]![0] * m - toward[0]![1] * right,
    top[1] - toward[0]![1] * m + toward[0]![0] * right,
  ];
  const deck = back(0.95);
  const deckY = Math.max(floor[0]!, ground(...deck) + 0.08, ground(...back(1.8)) + 0.05);
  b.at(deck[0], 0, deck[1], topYaw, () => {
    b.box(0, deckY - 1.4, 0, 2.6, 1.4, 2, CONCRETE);
  });
  const out = (m: number, right = 0): Spot2 => [
    foot[0] + toward[PIECES]![0] * m - toward[PIECES]![1] * right,
    foot[1] + toward[PIECES]![1] * m + toward[PIECES]![0] * right,
  ];
  const pit = out(1.1);
  const pitY = Math.max(ground(...pit), ground(...out(2))) + 0.05;
  b.at(pit[0], pitY, pit[1], footYaw, () => {
    b.box(0, -0.7, 0, 2.6, 0.7, 2.2, SAND);
    for (const side of [-1, 1]) b.box(side * 1.36, -0.7, 0, 0.14, 0.86, 2.3, WOOD);
  });
  yield;

  // What everybody leaves at the top for the next one.
  const pile = back(1.3, 1.75);
  const pileY = ground(...pile);
  b.at(pile[0], pileY, pile[1], topYaw + 0.4, () => {
    b.box(0, -0.6, 0, 1.2, 0.64, 1.2, CONCRETE);
    for (let i = 0; i < 5; i += 1)
      b.at(roll() * 0.12, 0.05 + i * 0.04, roll() * 0.12, roll() - 0.5, () => {
        b.box(0, 0, 0, 0.6 + roll() * 0.3, 0.03, 0.9, i % 2 === 0 ? CARD : CARD_EDGE);
      });
  });
  // The rule of the house, as it has really hung there for years.
  const board = back(-1.2, -1.9);
  const boardY = ground(...board);
  b.at(board[0], boardY, board[1], topYaw + Math.PI, () => {
    for (const side of [-1, 1]) b.box(side * 0.72, -0.4, 0, 0.09, 2.1, 0.09, WOOD);
    b.box(0, 0.85, 0.02, 1.62, 0.8, 0.06, paint(0x2f5f45));
    ['ADULTS MUST BE', 'ACCOMPANIED', 'BY A CHILD'].forEach((text, i) => {
      b.at(0, 1.42 - i * 0.22, 0.055, 0, () => {
        write(b, text, 0.13, WHITE, 0.022);
      });
    });
  });
  yield;

  // A fence along the outside of the bends, and a garden that has had its own ideas since.
  const rail: Point[] = [];
  for (let i = 5; i <= PIECES; i += 3) {
    const [x, z] = beside(i, -1.35);
    rail.push([x, ground(x, z), z]);
  }
  railing(b, rail, 0.95, IRON, 1);
  yield;
  const shrub = (x: number, z: number, r: number, slideY: number): void => {
    const y = ground(x, z);
    // On the roof next door.
    if (Math.abs(y - slideY) > 1.4) return;
    ball(b, x, y + r * 0.55, z, [r, r * 0.8, r], LEAF[Math.floor(roll() * 3)]!, 6, 4);
    const wears = BLOOMS[Math.floor(roll() * BLOOMS.length)]!;
    for (let i = 0; i < 3; i += 1) {
      const a = roll() * Math.PI * 2;
      const [px, pz] = [x + Math.sin(a) * r * 0.75, z + Math.cos(a) * r * 0.75];
      ball(b, px, y + r * (0.7 + roll() * 0.4), pz, [0.09, 0.08, 0.09], wears, 4, 3);
    }
  };
  for (let i = 1; i < PIECES; i += 1)
    for (const side of [-1, 1]) {
      if (roll() < 0.45) continue;
      shrub(...beside(i, side * (2.1 + roll() * 1.9)), 0.26 + roll() * 0.34, floor[i]!);
      if (i % 6 === 0) yield;
    }
  const seat = out(3.4, 2.4);
  bench(b, seat[0], ground(...seat), seat[1], footYaw + Math.PI);
  pillar(site, seat, 0.7, 0.9);
  pillar(site, board, 0.5, 1.8);
  // Whoever walks into the hollow of the slides goes over the rim, not through it.
  for (let i = 1; i < PIECES; i += 1) {
    const [x, z] = line[i]!;
    solids.push({ minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.7, maxZ: z + 0.7, maxY: floor[i]! + 0.3 }); // prettier-ignore
  }
  lathe(b, ...([foot[0], pitY - 0.02, foot[1]] as const), [[0.9, 0], [0.5, 0.05], [0, 0.07]], SAND, 9); // prettier-ignore
  yield;

  const sled = parkBuilder();
  cardboard(sled);
  shoes(sled);
  const mesh = hang('seward-cardboard', 'who goes down the slides of Seward Street', sled.finish());
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.rotation.order = 'YXZ';

  let along = 0;
  let mps = START_MPS;
  let ranS = 0;
  let bestS = Infinity;
  let isDown = true;
  const stop = (): void => {
    isDown = true;
    mesh.visible = false;
  };
  const height = (m: number): number => {
    const i = Math.min(PIECES - 1e-6, Math.max(0, (m / long) * PIECES));
    const n = Math.floor(i);
    return floor[n]! + (floor[n + 1]! - floor[n]!) * (i - n);
  };
  const pose = (): void => {
    const i = Math.min(PIECES - 1e-6, (along / long) * PIECES);
    const n = Math.floor(i);
    const [p, q] = [beside(n, CHUTE_M), beside(n + 1, CHUTE_M)];
    const share = i - n;
    const [d, e] = [toward[n]!, toward[n + 1]!];
    const yaw = Math.atan2(d[0] + (e[0] - d[0]) * share, d[1] + (e[1] - d[1]) * share);
    const drop = height(along - 0.5) - height(along + 0.5);
    mesh.position.set(
      p[0] + (q[0] - p[0]) * share,
      height(along) + 0.05,
      p[1] + (q[1] - p[1]) * share,
    );
    // Up the side in a bend, as far as the speed carries.
    const bend = Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]);
    mesh.rotation.set(Math.atan(drop), yaw, bend * mps * 0.35);
  };
  const isAtTop = (x: number, z: number): boolean =>
    Math.hypot(x - deck[0], z - deck[1]) < 1.9 || Math.hypot(x - pile[0], z - pile[1]) < 1.2;
  const go = {
    prompt: 'Slide down',
    run(): void {
      along = 0.2;
      mps = START_MPS;
      ranS = 0;
      isDown = false;
      mesh.visible = true;
      pose();
      host.mixer.cue('stepWood', { strength: 0.5, rate: 0.8 });
      host.mixer.cue('swing', { strength: 0.8, rate: 0.6 });
    },
  };
  const land = (): void => {
    stop();
    const [x, z] = out(1.7);
    const heading = footYaw;
    moveTo(x, z, heading, pitY);
    host.mixer.cue('flyLand', { strength: 0.8 });
    host.haptics.play('menuConfirm');
    if (ranS < bestS) host.mixer.musicBox([523, 659, 784].map((hz, i) => ({ hz, atS: i * 0.08 })));
    bestS = Math.min(bestS, ranS);
    host.note(`${ranS.toFixed(2)} s · best ${bestS.toFixed(2)} s`);
  };
  return {
    above: { solids: [], fromY: Infinity },
    get inSeat() {
      return !isDown;
    },
    landAt(x, z) {
      if (Math.hypot(x - deck[0], z - deck[1]) < 1.15) return deckY;
      return Math.hypot(x - pit[0], z - pit[1]) < 1.15 ? pitY : null;
    },
    step({ held, deltaS, camera, steerZ }) {
      if (isDown) return;
      if (!held) {
        const slope = height(along - 0.4) - height(along + 0.4);
        mps = faster(mps, slope / 0.8, deltaS, steerZ > 0.5);
        along += mps * deltaS;
        ranS += deltaS;
        if (along >= long) {
          land();
          return;
        }
        pose();
      }
      const { x, y, z } = mesh.position;
      const yaw = mesh.rotation.y;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      camera.position.set(x - sin * 0.35, y + EYES_M, z - cos * 0.35);
      camera.lookAt(x + sin * 4, y + EYES_M - 0.6 - Math.sin(mesh.rotation.x) * 4, z + cos * 4);
      camera.rotateZ(-mesh.rotation.z * 0.5);
    },
    offer: ({ onFoot, x, z }) => (isDown && onFoot && isAtTop(x, z) ? go : null),
    leave: stop,
  };
}
