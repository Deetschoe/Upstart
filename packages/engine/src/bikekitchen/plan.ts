/**
 * The workshop: concrete, strip lights, and more bicycles over your head than on the floor.
 */

import type { CafePlan } from '../places/cafe-plan.js';
import { WHITE, type RoomKit } from '../places/room-kit.js';
import { ball, strut } from '../sights/shapes.js';
import { CREAM, KITCHEN_ART, ORANGE } from './art.js';
import { bicycle, wheel } from './bicycle.js';
import { DESK, FREE_RACK, HALL, JAR } from './floor.js';
import { FRONT_COLOURS, KITCHEN_OWN_FRONT } from './front.js';
import { KITCHEN_FRONT_M, KITCHEN_NAME } from './site.js';
import { welcome } from './state.js';
import { createKitchenVisit } from './visit.js';

const { width: W, depth: D, height: H } = HALL;
const STEEL = 0x8f969b;
const DARK = 0x2f3236;
const PLY = 0xb98d58;
const RED = 0xb23a2e;
const PAINTS = [ORANGE, 0x3f8f96, 0xd8b23c, 0xc9d2d4, 0x7c3f5a, 0x4d7a4a, 0x2f4f8a, RED];
const paintOf = (i: number): number => PAINTS[i % PAINTS.length] ?? ORANGE;

/** Where a bicycle is held up, how high, and which way it points. */
const STANDS = [
  { x: -1.75, z: 4.5, yaw: 0.5, hex: 0x3f8f96, front: false },
  { x: 1.55, z: 5.9, yaw: -0.4, hex: 0xd8b23c, front: true },
  { x: -1.75, z: 7.7, yaw: 0.25, hex: 0x7c3f5a, front: true },
] as const;

const BENCH = Object.freeze({ x: -W / 2 + 0.42, from: 2.9, to: 9.1 });

/** Up under the roof, one behind the other, each by its front wheel. */
function hung({ b }: RoomKit): void {
  const rows = [
    { x: -3.5, from: 1.5, count: 8, step: 1.12 },
    { x: 0.15, from: 3.3, count: 7, step: 1.05 },
    { x: 3.5, from: 4.6, count: 6, step: 1.1 },
  ];
  rows.forEach(({ x, from, count, step }, row) => {
    b.box(x, H - 0.32, from + ((count - 1) * step) / 2, 0.06, 0.06, count * step, { hex: STEEL });
    for (let i = 0; i < count; i += 1) {
      const odd = (i * 5 + row * 3) % 7;
      const z = from + i * step;
      b.at(x, H - 1.24, z, 0.5 + (odd - 3) * 0.09, () => {
        // Bare frames every now and then: those are the ones that will be finished next week.
        bicycle(b, {
          hex: paintOf(i * 3 + row),
          pitchRad: Math.PI / 2,
          front: odd !== 2,
          back: odd !== 2 && odd !== 5,
          bars: odd !== 5,
          saddle: odd !== 6,
          sides: 8,
        });
      });
      strut(b, [x, H - 0.34, z], [x, H - 0.4, z], 0.03, { hex: RED }, 3);
    }
  });
}

/** A post with a claw, and somebody's bicycle in it by the seat tube. */
function stands(kit: RoomKit): void {
  const { b } = kit;
  STANDS.forEach(({ x, z, yaw, hex, front }) => {
    b.at(x, 0, z, yaw, () => {
      b.tin(-0.34, 0, 0, 0.3, 0.28, 0.04, { hex: DARK }, { sides: 8 });
      strut(b, [-0.34, 0.04, 0], [-0.34, 1.42, 0], 0.06, { hex: RED });
      strut(b, [-0.34, 1.42, -0.1], [0, 1.34, -0.13], 0.05, { hex: DARK });
      b.at(0, 0.98, 0, 0, () => {
        bicycle(b, { hex, front, sides: 12 });
      });
      if (!front) wheel(b, [0.5, 0.36, 0.66], 0.33);
      // A tray, and what was in the bicycle until now.
      b.box(-0.34, 0.86, 0.02, 0.36, 0.03, 0.26, { hex: STEEL });
      for (let i = 0; i < 4; i += 1) {
        b.box(-0.45 + i * 0.075, 0.89, 0.04 - (i % 2) * 0.07, 0.04, 0.03, 0.04, { hex: 0x55595d });
      }
    });
    kit.solid(x - 0.5, z - 0.5, x + 0.36, z + 0.5);
  });
}

/** The long bench: a pegboard with a drawn outline for every tool, and most of the tools. */
function bench(kit: RoomKit): void {
  const { b } = kit;
  const { x, from, to } = BENCH;
  const long = to - from;
  const middle = (from + to) / 2;
  b.box(x, 0.86, middle, 0.8, 0.08, long, { region: 'wood', hex: 0xd0a878 });
  for (const z of [from + 0.1, middle, to - 0.1]) {
    b.box(x, 0, z, 0.7, 0.86, 0.1, { hex: 0x6f5232 });
  }
  b.box(x, 0.24, middle, 0.7, 0.05, long, { hex: 0x6f5232 });
  // Under it: boxes that say what they are, to people who can read the handwriting.
  for (let i = 0; i < 6; i += 1) {
    const z = from + 0.55 + i * 1.02;
    b.box(x, 0.29, z, 0.56, 0.34 + (i % 3) * 0.06, 0.72, { hex: i % 2 === 0 ? 0xa8804f : 0x8a96a0 }); // prettier-ignore
  }
  // On it: a vice, a truing stand with a wheel in it, oil, a radio.
  b.at(x + 0.2, 0.94, from + 0.7, 0, () => {
    b.box(0, 0, 0, 0.2, 0.14, 0.16, { hex: 0x2f5a8a });
    b.box(0.18, 0.06, 0, 0.12, 0.14, 0.18, { hex: 0x2f5a8a });
    strut(b, [0.24, 0.1, -0.14], [0.24, 0.1, 0.14], 0.025, { hex: STEEL }, 3);
  });
  b.at(x, 0.94, middle - 0.35, 0.12, () => {
    b.box(0, 0, 0, 0.3, 0.05, 0.3, { hex: DARK });
    for (const side of [-0.09, 0.09]) {
      strut(b, [side, 0.05, 0], [side, 0.44, 0], 0.03, { hex: RED });
    }
    wheel(b, [0, 0.44, 0], 0.33, DARK, 14);
  });
  for (const [i, hex] of [0xd8b23c, 0x3a6f4a, 0xd9dcde].entries()) {
    b.tin(x - 0.12, 0.94, to - 1.5 + i * 0.16, 0.045, 0.03, 0.2, { hex }, { sides: 7 });
  }
  b.box(x - 0.1, 0.94, to - 0.6, 0.18, 0.24, 0.42, { hex: 0xc6492f });
  b.box(x + 0.0, 0.98, to - 0.7, 0.02, 0.16, 0.16, { hex: DARK });
  kit.solid(-W / 2, from, x + 0.42, to);

  // Local x of this wall is z of the room.
  kit.onWall('west', () => {
    b.at(middle - D / 2, 0, 0, 0, () => {
      b.box(0, 1.22, 0.02, long, 1.24, 0.04, { hex: PLY });
      for (let i = 0; i < 20; i += 1) {
        const at = -long / 2 + 0.24 + i * 0.3;
        const y = i % 2 === 0 ? 1.92 : 1.5;
        const drop = 0.16 + ((i * 7) % 5) * 0.04;
        // What hung here is out on loan, and has been since spring.
        if (i % 6 === 4) {
          b.box(at, y, 0.045, 0.07, 0.3, 0.01, { hex: CREAM });
          b.box(at, y + 0.02, 0.05, 0.045, 0.26, 0.01, { hex: PLY });
          continue;
        }
        const grip = [RED, 0x2f5a8a, DARK, 0xd8b23c][i % 4] ?? RED;
        b.box(at, y + 0.12, 0.06, 0.035, drop, 0.025, { hex: STEEL });
        b.box(at, y, 0.06, 0.05, 0.14, 0.035, { hex: grip });
        if (i % 3 === 0) b.box(at, y + 0.12 + drop, 0.06, 0.1, 0.05, 0.03, { hex: STEEL });
      }
      b.panel(0, 2.52, 0.2, 3.4, 0.62, { art: 'strip', glow: 0.8 });
      b.box(0, 2.48, 0.1, long, 0.05, 0.24, { hex: 0x6f5232 });
    });
  });
}

/** Wheels on hooks, tyres in a heap, and drawers with one of whatever it is stuck on the front. */
function wheels(kit: RoomKit): void {
  const { b } = kit;
  const x = W / 2 - 0.16;
  for (let i = 0; i < 9; i += 1) {
    const z = 4.5 + i * 0.68;
    b.at(x - (i % 2) * 0.05, 2.12, z, (i % 3) * 0.05, () => {
      wheel(b, [0, 0, 0], i % 4 === 3 ? 0.25 : 0.33, i % 4 === 1 ? CREAM : 0x26262a, 12);
    });
  }
  b.box(W / 2 - 0.05, 2.46, 7.2, 0.08, 0.08, 6.2, { hex: 0x6f5232 });
  kit.onWall('east', () => {
    // Seen from inside, +x of this wall runs back towards the door.
    b.at(D / 2 - 7.35, 0, 0, 0, () => {
      b.box(0, 0, 0.2, 3.5, 0.7, 0.4, { hex: DARK });
      b.panel(-0.86, 0.72, 0.36, 1.68, 0.52, { art: 'stripTwo', glow: 0.85 });
      b.panel(0.86, 0.72, 0.36, 1.68, 0.52, { art: 'strip', glow: 0.85 });
      b.box(0, 0.7, 0.17, 3.5, 0.6, 0.34, { hex: 0x3a3d42 });
      b.box(0, 1.3, 0.18, 3.5, 0.04, 0.38, { hex: 0x6f5232 });
      for (let i = 0; i < 5; i += 1) {
        b.box(-1.4 + i * 0.68, 0.1, 0.41, 0.56, 0.48, 0.02, { hex: paintOf(i + 2) });
      }
    });
  });
  kit.solid(W / 2 - 0.46, 5.5, W / 2, 9.2);
  for (const [z, high] of [
    [10.1, 6],
    [10.85, 4],
  ] as const) {
    for (let i = 0; i < high; i += 1) {
      const lean = ((i * 3) % 4) * 0.02;
      b.tin(W / 2 - 0.5 + lean, i * 0.075, z, 0.34, 0.34, 0.066, { hex: 0x232327 }, { sides: 10, top: { hex: 0x34343a } }); // prettier-ignore
    }
  }
  kit.solid(W / 2 - 0.9, 9.7, W / 2, 11.3, 0.5);
}

/** The free ones, noses to the wall, under a board that is honest about them. */
function freeOnes(kit: RoomKit): void {
  const { b } = kit;
  const { x, z } = FREE_RACK;
  const rust = [0x8a5a3c, 0x6f7a5a, 0x96684a];
  rust.forEach((hex, i) => {
    b.at(x - (i % 2) * 0.12, 0.33, z - 0.8 + i * 0.8, Math.PI / 2 + (i - 1) * 0.06, () => {
      bicycle(b, { hex, bars: i !== 2, sides: i === 1 ? 7 : 10 });
    });
  });
  b.box(W / 2 - 0.3, 0.3, z, 0.05, 0.05, 2.5, { hex: STEEL });
  b.box(W / 2 - 0.3, 0.02, z, 0.05, 0.05, 2.5, { hex: STEEL });
  for (let i = 0; i < 7; i += 1) {
    b.box(W / 2 - 0.3, 0.05, z - 1.2 + i * 0.4, 0.03, 0.26, 0.03, { hex: STEEL });
  }
  kit.onWall('east', () => {
    b.box(D / 2 - z, 1.32, 0.03, 0.92, 1.08, 0.04, { hex: 0x7c5a38 });
    b.panel(D / 2 - z, 1.36, 0.06, 0.84, 0.98, { art: 'board', glow: 0.95 });
  });
  kit.solid(x - 0.85, z - 1.2, W / 2, z + 1.2);
}

function desk(kit: RoomKit): void {
  const { b } = kit;
  const { x, z } = DESK;
  b.at(x, 0, z, Math.PI, () => {
    b.box(0, 0, 0, 2.7, 0.98, 0.62, { region: 'wood', hex: 0xa9835a });
    b.box(0, 0.98, 0, 2.86, 0.06, 0.74, { hex: 0x6f5232 });
    // Stickers of every shop, ride and band that has been through.
    for (let i = 0; i < 9; i += 1) {
      const y = 0.22 + ((i * 5) % 7) * 0.08;
      b.box(-1.15 + i * 0.28, y, 0.32, 0.17, 0.11, 0.01, { hex: paintOf(i * 2 + 1) });
    }
    b.box(0.2, 1.04, 0.05, 0.5, 0.02, 0.36, { hex: CREAM });
    strut(b, [0.34, 1.07, 0.12], [0.44, 1.07, -0.02], 0.014, { hex: 0x2b5aa8 }, 3);
    // The bell off something.
    ball(b, 0.78, 1.07, 0.08, [0.07, 0.06, 0.07], { hex: STEEL }, 8, 4);
  });
  // The jar, and what it has in it.
  b.tin(JAR.x, 1.04, z, 0.085, 0.085, 0.05, { hex: 0xb7833a }, { sides: 9 });
  b.tin(JAR.x, 1.09, z, 0.09, 0.08, 0.19, { hex: 0xb9cfce }, { sides: 9 });
  b.tin(JAR.x, 1.28, z, 0.085, 0.085, 0.03, { hex: RED }, { sides: 9 });
  b.box(JAR.x, 1.12, z - 0.09, 0.1, 0.08, 0.01, { hex: CREAM });
  kit.solid(x - 1.45, z - 0.38, x + 1.45, z + 0.38);
}

function walls(kit: RoomKit): void {
  const { b } = kit;
  const concrete = { hex: 0xb9b6ac };
  for (const side of ['west', 'east'] as const) {
    kit.onWall(side, () => {
      b.tiledPanel(0, 0, 0, D, 1.1, 1, { hex: 0x5f8a8c });
      b.tiledPanel(0, 1.1, 0, D, H - 1.1, 1, concrete);
      // Joints of the formwork.
      for (const y of [2.4, 3.6]) b.box(0, y, 0.004, D, 0.02, 0.008, { hex: 0x9d9a91 });
    });
  }
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, W, H, 1, concrete);
    b.box(0.6, 1.36, 0.02, 4.7, 2.92, 0.04, { hex: 0x143f45 });
    b.panel(0.6, 1.4, 0.05, 4.54, 2.84, { art: 'mural', glow: 0.95 });
    b.box(-3.3, 1.26, 0.03, 2.3, 1.48, 0.05, { hex: STEEL });
    b.panel(-3.3, 1.3, 0.06, 2.2, 1.4, { art: 'menu', glow: 1 });
    b.panel(3.95, 1.5, 0.03, 0.9, 1.2, { art: 'poster', glow: 0.95 });
  });
  kit.onWall('west', () => {
    b.panel(-D / 2 + 1.5, 1.45, 0.03, 0.96, 1.28, { art: 'posterTwo', glow: 0.95 });
  });
  // Pipes and ducts, and the strips of light between them.
  for (const x of [-1.75, 1.85]) {
    b.box(x, H - 0.62, 6.2, 0.2, 0.06, 7.6, { hex: 0xfff6dc, glow: 1.25 });
    b.box(x, H - 0.56, 6.2, 0.28, 0.08, 7.7, { hex: 0xe6e6e0 });
  }
  strut(b, [W / 2 - 0.4, H - 0.3, 0.2], [W / 2 - 0.4, H - 0.3, D], 0.16, { hex: 0x9aa0a2 });
  strut(b, [-W / 2 + 0.3, H - 0.2, 0.2], [-W / 2 + 0.3, H - 0.2, D], 0.09, { hex: RED });
  for (const z of [3, 6, 9]) b.box(0, H - 0.24, z, W, 0.24, 0.22, { hex: 0xa5a298 });
}

export const BIKE_KITCHEN: CafePlan = Object.freeze({
  id: 'bike-kitchen',
  name: KITCHEN_NAME,
  size: HALL,
  ambient: [0.5, 0.5, 0.5] as const,
  lamps: Object.freeze([
    ...[3.4, 6.2, 9].flatMap((z) =>
      [-1.75, 1.85].map((x) => ({ x, y: H - 0.7, z, reachM: 2.7, power: 0.44, tint: WHITE })),
    ),
    { x: 0, y: 2.3, z: 0.6, reachM: 2.6, power: 0.45, tint: [0.9, 0.95, 1] as const },
  ]),
  counter: Object.freeze({ x: DESK.x, z: DESK.z - 1, reachM: 0.8 }),
  counterPrompt: 'to ask at the desk',
  staff: Object.freeze([
    {
      id: 'skater',
      x: -1.7,
      z: 2.1,
      headingRad: 2.5,
      hands: 'arms-crossed',
      // Asked anew at every visit: it depends on what became of the last one.
      get says(): readonly string[] {
        return welcome();
      },
    },
    {
      id: 'muralist',
      x: 0.6,
      z: 11.3,
      headingRad: Math.PI,
      says: Object.freeze([
        'Sign in. First name is fine. First letter is fine.',
        'We do not fix it for you. We stand next to you while you fix it.',
      ]),
    },
    {
      id: 'plantDealer',
      x: -2.5,
      z: 5.7,
      headingRad: -2.2,
      hands: 'hands-on-hips',
      says: Object.freeze([
        'There is always one part left over. Put it in the drawer. That is what the drawer is.',
        'Righty tighty. Except this one. And that one.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    {
      id: 'optimist',
      x: 0.75,
      z: 5.5,
      headingRad: 1.2,
      hands: 'explain',
      says: Object.freeze(['It was a flat tyre when I came in. That was in March.']),
    },
    {
      id: 'newcomer',
      x: -0.7,
      z: 7.6,
      headingRad: -1.6,
      hands: 'shrug',
      says: Object.freeze(['Do you know which way round a wheel goes?']),
    },
  ] as const),
  tagline: 'Fix it yourself. We will watch.',
  menu: Object.freeze([]),
  front: Object.freeze({
    width: KITCHEN_FRONT_M,
    ...FRONT_COLOURS,
    awning: null,
    posts: 0,
    planters: false,
    own: KITCHEN_OWN_FRONT,
    sign: { ink: '#f4ecd8', ground: '#1d5c63' },
    lettering: 'hand',
  } as const),
  art: KITCHEN_ART,
  selfService: createKitchenVisit,
  furnish(kit: RoomKit): void {
    walls(kit);
    bench(kit);
    stands(kit);
  },
  furnishMore: Object.freeze([
    hung,
    (kit: RoomKit): void => {
      wheels(kit);
      freeOnes(kit);
      desk(kit);
      kit.shopfront({ hex: 0xb9b6ac });
      kit.ceiling(0x9c9a92);
      kit.floor(2, { hex: 0xa7a49a });
    },
  ]),
});
