/** Down Round: vintage and thrift, mostly the merchandise of companies that are no longer with us. */

import { WARM, type RoomKit, type RoomPlan } from './room-kit.js';

const WIDTH = 9;
const DEPTH = 9;
const HEIGHT = 3.3;
const COUNTER_Z = 6.9;

const CLOTH = [0x2f7f86, 0xd9573b, 0xe9b23c, 0x3c5fa8, 0x5b8f55, 0x8a5aa8, 0xe8e2d6, 0xc98a8f];

/** A rail of hangers, seen from both sides. Runs along local x. */
function rail(kit: RoomKit, x: number, z: number, long: number, yaw: number, seed: number): void {
  const { b, wood } = kit;
  b.at(x, 0, z, yaw, () => {
    for (const end of [-1, 1]) {
      b.box(end * (long / 2), 0, 0, 0.04, 1.5, 0.04, { hex: wood.dark });
      b.box(end * (long / 2), 0, 0, 0.05, 0.04, 0.55, { hex: wood.dark });
    }
    b.box(0, 1.48, 0, long, 0.035, 0.035, { hex: wood.chrome });
    const count = Math.floor((long - 0.16) / 0.115);
    for (let i = 0; i < count; i += 1) {
      const at = -long / 2 + 0.12 + i * 0.115;
      const pick = (i * 5 + seed * 3) % CLOTH.length;
      const hex = CLOTH[pick] ?? 0xffffff;
      const drop = 0.68 + ((i * 7 + seed) % 4) * 0.07;
      b.box(at, 1.38 - drop, 0, 0.055, drop, 0.42, { hex });
      // Shoulders, or a coat is a plank.
      b.box(at, 1.38, 0, 0.045, 0.05, 0.26, { hex });
      for (const side of [-1, 1]) b.box(at, 1.0, side * 0.23, 0.045, 0.34, 0.07, { hex });
      b.box(at, 1.43, 0, 0.012, 0.06, 0.012, { hex: wood.chrome });
    }
  });
  const [half, thick] = [long / 2, 0.3];
  const along = Math.abs(Math.cos(yaw)) > 0.5;
  kit.solid(
    x - (along ? half : thick),
    z - (along ? thick : half),
    x + (along ? half : thick),
    z + (along ? thick : half),
    1.44,
  );
}

function mannequin(
  kit: RoomKit,
  x: number,
  z: number,
  yaw: number,
  top: number,
  legs: number,
  hat: number | null,
): void {
  const { b, wood } = kit;
  const skin = 0xeadfd0;
  b.at(x, 0, z, yaw, () => {
    b.tin(0, 0, 0, 0.26, 0.26, 0.05, { hex: wood.dark }, { sides: 12 });
    for (const side of [-1, 1]) {
      b.tin(side * 0.1, 0.05, 0, 0.07, 0.09, 0.8, { hex: legs }, { sides: 7 });
      b.at(side * 0.25, 0.78, 0, 0, () => {
        b.tin(0, 0, 0.02, 0.045, 0.07, 0.6, { hex: top }, { sides: 6 });
        b.tin(0, -0.1, 0.02, 0.035, 0.04, 0.11, { hex: skin }, { sides: 6 });
      });
    }
    b.tin(0, 0.82, 0, 0.17, 0.21, 0.6, { hex: top }, { sides: 9 });
    b.tin(0, 1.42, 0, 0.06, 0.055, 0.1, { hex: skin }, { sides: 7 });
    b.tin(0, 1.5, 0, 0.08, 0.11, 0.16, { hex: skin }, { sides: 9 });
    b.tin(0, 1.66, 0, 0.11, 0.05, 0.1, { hex: hat ?? skin }, { sides: 9 });
    if (hat !== null) b.box(0, 1.65, 0.12, 0.2, 0.025, 0.14, { hex: hat });
    b.box(0, 1.08, 0.2, 0.22, 0.1, 0.02, { hex: 0xffffff });
  });
  kit.solid(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 1.4);
}

function furnish(kit: RoomKit): void {
  const { b, wood } = kit;
  const pink = { hex: 0xeebfc6 };
  const plum = 0x5b2f63;

  kit.onWall('west', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1, pink);
    // Folded things on pine, floor to eyeline.
    b.at(-0.7, 0, 0, 0, () => {
      for (let i = 0; i < 4; i += 1) {
        const y = 0.12 + i * 0.46;
        b.box(0, y - 0.04, 0.2, 3.4, 0.04, 0.4, { region: 'wood' });
        kit.goods(0, y, 0.19, 3.3, 0.35, 0.32, { region: 'folded' });
      }
      for (const x of [-1.72, 0, 1.72]) {
        b.box(x, 0, 0.2, 0.05, 1.9, 0.42, { region: 'wood', hex: 0xb98a62 });
      }
      b.box(0, 1.88, 0.2, 3.5, 0.04, 0.42, { region: 'wood' });
      for (const [x, hex] of [
        [-1.3, 0xd9573b],
        [-0.8, 0xe9b23c],
        [-0.3, 0x3c5fa8],
        [0.3, 0x2f7f86],
        [0.8, 0x8a5aa8],
        [1.3, 0x5b8f55],
      ] as const) {
        b.tin(x, 1.92, 0.2, 0.13, 0.09, 0.14, { hex }, { sides: 9 });
        b.box(x, 1.92, 0.35, 0.17, 0.02, 0.13, { hex });
      }
    });
    kit.poster(2.3, 1.35, 'posterAgents');
  });
  kit.solid(-WIDTH / 2, 3.45, -WIDTH / 2 + 0.44, 7);

  kit.onWall('east', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1, pink);
    // The mirror, which is honest, and the curtain, which is not long enough.
    b.box(-1.9, 0.2, 0.05, 1.06, 1.96, 0.08, { hex: 0xd9b25c });
    b.box(-1.9, 0.27, 0.06, 0.92, 1.82, 0.09, { hex: 0xb9d2da }, { hex: 0xcfe4ea, glow: 1 });
    b.quad([-2.2, 0.5, 0.107], [-2.05, 0.5, 0.107], [-1.6, 1.9, 0.107], [-1.75, 1.9, 0.107], {
      hex: 0xf4fbfd,
      glow: 1.1,
    });
    kit.poster(-0.6, 1.35, 'posterFog');
    b.box(1.1, 2.2, 0.55, 1.6, 0.05, 0.05, { hex: 0xd9b25c });
    for (const x of [0.55, 0.95, 1.65]) b.panel(x, 0.18, 0.56, 0.42, 2.02, { region: 'curtain' });
    b.box(0.3, 0, 0.29, 0.06, 2.35, 0.58, { hex: 0xf7ead8 });
    b.box(1.9, 0, 0.29, 0.06, 2.35, 0.58, { hex: 0xf7ead8 });
    b.panel(2.35, 1.5, 0.02, 0.4, 0.4, { region: 'noteThree' });
  });
  kit.solid(WIDTH / 2 - 0.6, DEPTH / 2 + 0.25, WIDTH / 2, DEPTH / 2 + 1.95);

  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, { hex: plum });
    b.tiledPanel(0, 0, 0.01, WIDTH, 1, 1, { hex: 0x7a4a80 });
    // The sign over the till, lit.
    b.box(0, 2.28, 0.05, 4.2, 0.7, 0.08, { hex: 0xd9b25c });
    b.panel(0, 2.32, 0.1, 4.1, 0.61, { region: 'fasciaClothes', glow: 1.05 });
    for (const [x, region] of [
      [-3.2, 'posterMeetup'],
      [3.2, 'posterCofounder'],
    ] as const) {
      kit.poster(x, 1.35, region);
    }
    b.box(0, 1.45, 0.14, 4.4, 0.04, 0.28, { region: 'wood' });
    kit.goods(0, 1.49, 0.13, 4.2, 0.4, 0.22, { region: 'folded' });
  });

  b.at(0, 0, COUNTER_Z, Math.PI, () => {
    kit.counter(3.4, 0.7, 1.02, { hex: 0x8c5a94 }, 0xf7ead8);
    for (let i = 0; i < 5; i += 1) {
      b.box(-1.36 + i * 0.68, 0.14, 0.36, 0.58, 0.74, 0.02, { hex: 0xa877af });
    }
    kit.till(-0.3, 1.03, 0, 0);
    b.box(0.75, 1.03, 0, 0.5, 0.05, 0.36, { hex: 0xd9573b });
    b.box(0.75, 1.08, 0, 0.48, 0.05, 0.35, { hex: 0xe9b23c });
    b.box(0.75, 1.13, 0, 0.46, 0.05, 0.34, { hex: 0x3c5fa8 });
    b.tin(-1.35, 1.03, 0, 0.07, 0.09, 0.16, { hex: 0xf7ead8 }, { sides: 8 });
    kit.leaves(-1.35, 1.17, 0, 0.36, 6);
  });
  kit.solid(-1.76, COUNTER_Z - 0.42, 1.76, COUNTER_Z + 0.4);

  rail(kit, -2.3, 2.5, 2.4, 0, 1);
  rail(kit, 1.7, 3.05, 2.6, Math.PI / 2, 3);
  rail(kit, 3.3, 6.95, 1.9, Math.PI / 2, 5);

  mannequin(kit, -1.4, 0.95, 0.25, 0x4b5260, 0x2f3a52, 0xd9573b);
  mannequin(kit, 1.45, 0.95, -0.25, 0xe9b23c, 0x5b8f55, null);

  // A crate of records. Everybody who comes in flips through it. Nobody owns a player.
  b.at(-1.8, 0, 4.7, 0, () => {
    b.box(0, 0.42, 0, 1.1, 0.34, 0.5, { region: 'wood', hex: 0xb98a62 }, { region: 'records' });
    b.box(0, 0.74, 0.02, 1.02, 0.09, 0.4, { hex: wood.dark }, { region: 'records' });
    for (const x of [-0.48, 0.48]) b.box(x, 0, 0, 0.06, 0.42, 0.42, { hex: wood.dark });
  });
  b.at(-1.8, 0, 4.7, Math.PI, () => {
    b.panel(0, 0.42, 0.256, 1.1, 0.34, { region: 'records' });
  });
  kit.solid(-2.37, 4.42, -1.23, 4.98, 0.8);

  b.quad([-1.5, 0.012, 6.2], [1.1, 0.012, 6.2], [1.1, 0.012, 3.5], [-1.5, 0.012, 3.5], {
    region: 'rug',
  });
  b.quad([2.3, 0.012, 3.4], [4.1, 0.012, 3.4], [4.1, 0.012, 1.9], [2.3, 0.012, 1.9], {
    region: 'rug',
    hex: 0xcfd6ff,
  });

  kit.plant(-4.05, 0.65, 1.2, 0xe9b23c);
  kit.plant(4.05, 0.65, 1.0, 0x2f7f86);
  kit.pendant(-2.35, COUNTER_Z - 0.1, 2.12, 0xe9b23c);
  kit.pendant(2.35, COUNTER_Z - 0.1, 2.12, 0xe9b23c);
  kit.pendant(-1.8, 4.7, 2.2, 0xc2574a);
  // Down both sides, because across the middle they hang in front of the sign.
  for (const x of [-3.7, 3.7]) {
    kit.bulbs([x, 3.15, 0.3], [x, 3.15, 4.5], 0.4);
    kit.bulbs([x, 3.15, 4.5], [x, 3.15, 8.7], 0.4);
  }

  kit.shopfront(pink);
  kit.ceiling(0xf3dfe0);
  kit.floor(2, { region: 'wood', hex: 0xe9c9a4 });
}

export const CLOTHES_SHOP: RoomPlan = Object.freeze({
  id: 'clothes-shop',
  name: 'Down Round',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.52, 0.46, 0.45] as const,
  lamps: Object.freeze([
    { x: -1.8, y: 2.15, z: COUNTER_Z - 0.3, reachM: 1.8, power: 0.6, tint: WARM },
    { x: 1.8, y: 2.15, z: COUNTER_Z - 0.3, reachM: 1.8, power: 0.6, tint: WARM },
    { x: -1.8, y: 2.2, z: 4.6, reachM: 1.7, power: 0.6, tint: WARM },
    { x: -2.6, y: 2.8, z: 2.2, reachM: 2, power: 0.45, tint: WARM },
    { x: 2.6, y: 2.8, z: 2.6, reachM: 2, power: 0.45, tint: WARM },
    { x: 3, y: 2.6, z: 6.4, reachM: 1.6, power: 0.4, tint: WARM },
  ]),
  counter: Object.freeze({ x: 0, z: COUNTER_Z - 0.95, reachM: 1.8 }),
  counterPrompt: 'to try things on',
  staff: Object.freeze([
    {
      id: 'tailor',
      x: 0,
      z: COUNTER_Z + 0.85,
      headingRad: Math.PI,
      says: Object.freeze([
        'Down Round. Everything is priced at the last valuation. So, cheap.',
        'That hoodie raised forty million. The zip still works. Mostly.',
        'I can take it in, let it out, or pivot it to a tote.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'vinylSeller', x: -1.8, z: 3.95, headingRad: 0 },
    { id: 'optimist', x: 2.9, z: 2.6, headingRad: Math.PI / 2 },
  ] as const),
  tagline: 'Vintage, thrift and liquidated merchandise.',
  menu: Object.freeze([]),
  front: Object.freeze({
    width: 7.6,
    body: 0x6a3a72,
    trim: 0xf2c7cd,
    door: 0x6a3a72,
    awning: [0xf6dbe0, 0x8a4f93] as const,
    posts: 1,
    planters: true,
  } as const),
  furnish,
});
