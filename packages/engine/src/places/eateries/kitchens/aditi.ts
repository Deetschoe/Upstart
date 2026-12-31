/** Aditi, 1101 Valencia: Andhra cooking under gold arches, and a griddle played like a drum. */

import { STEEL, balls, bowl, cup, fold, glass, heap, plate, roll, slab, strewn, tile, tray, wedge, wood } from '../dish.js'; // prettier-ignore
import { arch, counterAt, framed, griddle, hatch, jars, shelf } from '../fittings.js';
import { clang } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { booth, tableFor } from '../seating.js';

const [PLUM, TEAL, GOLD, PAROTTA] = [0x6a1f4e, 0x1f7a80, 0xe0ae52, 0xe2b56c];
const IRON = Object.freeze({ x: 2, z: 7.9 });
const strike = (hz: number) => (): Float32Array => clang(hz, 0.16);

export const RESTAURANT: Restaurant = {
  tagline: 'If you hear a drummer, that is lunch.',
  hours: [11 * 60 + 30, 14 * 60 + 30],
  again: [17 * 60, 22 * 60],
  front: { body: PLUM, trim: GOLD, door: TEAL, awning: null, posts: 1, planters: false, bare: true, sign: { ink: '#ffdc90', ground: '#4a1238' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [7, 9.4, 3.3],
    walls: { hex: 0x2a8a8d },
    dado: { hex: PLUM, h: 1.05 },
    floor: { region: 'wood', hex: 0x8a5440, tile: 1.3 },
    ceiling: 0x3a1230,
    ambient: [0.46, 0.42, 0.4],
    shade: GOLD,
    lamps: [[-2.4, 1.95, 2, 2.8, 0.75], [-2.4, 1.95, 4.4, 2.8, 0.75], [2.2, 1.95, 2.6, 2.8, 0.75], [2.2, 1.95, 4.9, 2.6, 0.7], [1.9, 2.2, 7.4, 2.8, 0.8]], // prettier-ignore
  },
  counter: { x: -1.3, z: 6.5 },
  pass: { x: 0.35, z: 6.3 },
  waiter: { id: 'newcomer', says: ['The gobi is cauliflower. People apologise to it afterwards.', 'Sixty-five is not the price. Nobody agrees what it is.', 'He is not angry at the bread. That is the recipe.'] }, // prettier-ignore
  staff: [{ id: 'office4', x: -1.3, z: 8.2, headingRad: Math.PI, says: ['Boneless biryani. The bones have been told.', 'The blades are there. Two, four, two, four. Not on the fingers.'] }], // prettier-ignore
  guests: [
    { id: 'promptPoet', x: -2.6 + 0.29, z: 2 - 0.67, headingRad: 0, seated: true, says: ['I asked for a poem about gobi manchurian. It said no. It was eating.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Chicken kothu parotta', line: 'Flatbread, egg, curry and four hundred blows.', price: 15, steams: true, parts: [plate(0.15, 0x24201e), heap(0, 0, 0.115, PAROTTA, { n: 4, h: 0.065, fleck: 0xa8542a }), strewn(0, 0, 0.09, 0x3f8a3c, 0.07, 7), wedge(0.1, 0.07, 0xb7d24a)] }, // prettier-ignore
    { name: 'Vijayawada biryani', line: 'Boneless. All the work has been done for you.', price: 17, steams: true, parts: [bowl(0.13, 0.07, 0xb5773a, 0x8a4c22), heap(0, 0, 0.105, 0xf3d27c, { y: 0.045, n: 4, h: 0.06, fleck: 0xc9551f }), slab(-0.03, 0.02, 0.05, 0.04, 0.03, 0x9a4420, { y: 0.09 }), slab(0.04, -0.02, 0.045, 0.04, 0.03, 0x9a4420, { y: 0.09, yaw: 1 })] }, // prettier-ignore
    { name: 'Gobi manchurian', line: 'Indian, Chinese, cauliflower. All three win.', price: 12, parts: [plate(0.14, 0xf6f1e6, TEAL), balls(0, 0, 5, 0.035, 0xa8321a, { ring: 0.065, flat: 0.85 }), balls(0, 0, 1, 0.036, 0xb83a1e, { y: 0.045 }), strewn(0, 0, 0.09, 0x5aa04a, 0.075, 9)] }, // prettier-ignore
    { name: 'Mysore masala dosa', line: 'Red inside. It is a warning, politely.', price: 14, wide: 0.2, steams: true, parts: [tray(0.38, 0.26, STEEL), cup(-0.12, -0.08, 0xf3efdf), cup(-0.03, -0.08, 0xc8641f), fold(0.02, 0.04, 0.3, 0xd9913f, { filling: 0xb8352a, tall: 0.07 }), roll(0.02, 0.07, 0.2, 0.018, 0xe8c04a, { n: 2 })] }, // prettier-ignore
    { name: 'Paneer 65', line: 'Cheese that lifts weights.', price: 13, parts: [plate(0.13, 0xf6f1e6, PLUM), ...[[-0.05, -0.03], [0.04, -0.04], [-0.02, 0.04], [0.06, 0.03]].map(([x = 0, z = 0]) => slab(x, z, 0.05, 0.045, 0.036, 0xc6401f, { yaw: x * 14, top: 0xd9582c })), strewn(0, 0, 0.08, 0x2f6b34, 0.05, 6)] }, // prettier-ignore
    { name: 'Mango lassi', line: 'The fire brigade.', price: 5, wide: 0.1, sips: true, parts: [...glass(0, 0, 0.038, 0.13, 0xf2a62c, { foam: 0xf8c862, straw: PLUM })] }, // prettier-ignore
  ],
  art: {
    // A peacock, who thinks this is all about him.
    mural: cutouts('#f4c66a', [
      ['#1f7a80', 'M128 128C60 150 10 110 14 58C50 20 206 20 242 58C246 110 196 150 128 128z'],
      ['#2aa39a', 'M128 124C76 138 40 106 42 68C72 40 184 40 214 68C216 106 180 138 128 124z'],
      ['#6a1f4e', [30, 62, 96, 128, 160, 194, 226].map((x) => dot(x, 40 + Math.abs(x - 128) * 0.22, 11)).join('')], // prettier-ignore
      ['#f6c945', [30, 62, 96, 128, 160, 194, 226].map((x) => dot(x, 40 + Math.abs(x - 128) * 0.22, 6)).join('')], // prettier-ignore
      ['#1b3f8a', 'M112 160C100 116 122 104 120 80C118 62 140 58 142 76C146 104 162 118 148 160z'],
      ['#f6c945', 'M120 74l-16 6 16 5z'],
      ['#ffffff', dot(129, 74, 3.5)],
      ['#f6c945', `M130 62l-8-20 5-1 5 20 5-20 5 2-6 20z${dot(122, 40, 3)}${dot(134, 38, 3)}${dot(143, 42, 3)}`], // prettier-ignore
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(kit, -1.3, 7.45, 2.6, { front: { hex: PLUM }, top: GOLD, till: 0.7 }, (y) => {
        // The elephant everybody touches for luck, made of what elephants of brass are made of.
        const brass = { hex: 0xc8963a };
        b.box(-0.6, y + 0.1, 0.02, 0.24, 0.13, 0.13, brass);
        for (const [x, z] of [[-0.69, -0.02], [-0.69, 0.06], [-0.51, -0.02], [-0.51, 0.06]] as const) b.box(x, y, z, 0.045, 0.11, 0.045, brass); // prettier-ignore
        b.box(-0.77, y + 0.14, 0.02, 0.11, 0.11, 0.1, brass);
        b.box(-0.83, y + 0.03, 0.02, 0.03, 0.15, 0.03, brass);
        b.box(-0.6, y + 0.23, 0.02, 0.13, 0.02, 0.15, { hex: 0xb8352a });
      });
      griddle(kit, IRON.x, IRON.z, 2.3, tile(0x8a3a64));
      hatch(kit, -1.3, 1.5, GOLD, 1.15);
      kit.onWall('east', () => {
        for (const y of [1.45, 1.9]) shelf(b, 3.1, y, 2, 0x5a2c3e);
        jars(b, 3.1, 1.45, 0.13, 1.8, 8, [0xc9441f, GOLD, 0x6f4a2a, 0x7d8f3a], { h: 0.2 });
        jars(b, 3.1, 1.9, 0.13, 1.7, 6, [0xb5773a, 0xc8963a], { r: 0.09, h: 0.13, lid: 0x8a4c22 });
      });
    },
    (kit) => {
      const { b } = kit;
      for (const z of [2, 4.4]) booth(kit, -2.6, z, { bench: PLUM, top: 0xc98a4a, w: 1.3, tall: 1.3 }); // prettier-ignore
      for (const z of [2.6, 4.9]) tableFor(kit, 2.2, z, 'wens', { w: 0.9, d: 0.8, chair: TEAL, cloth: 0xf6e4c0, top: 0xf6e4c0 }); // prettier-ignore
      // Arches all along, gold, with the dark behind them. One has the bird in it.
      kit.onWall('west', () => {
        for (const x of [2.7, 0.3, -2.9]) {
          arch(b, x, 1.2, 1.5, 1.7, { hex: GOLD });
          arch(b, x, 1.2, 1.32, 1.6, { hex: 0x174e56 }, 0.03);
          b.tin(x, 1.2, 0.08, 0.13, 0.09, 0.16, { hex: 0xb5773a }, { sides: 9 });
          kit.leaves(x, 1.36, 0.1, 0.4, 7);
        }
      });
      kit.onWall('east', () => {
        framed(kit, -1, 1.35, 'mural', 2.5, 1.56, GOLD);
      });
      // Bells over the way in, for nobody to hit their head on, except the tall.
      for (const [x, y] of [
        [-0.9, 2.5],
        [-0.45, 2.35],
        [0, 2.55],
        [0.45, 2.35],
        [0.9, 2.5],
      ] as const) {
        b.box(x, y + 0.13, 1.3, 0.012, 3.17 - y, 0.012, { hex: 0x8a6a2c });
        b.tin(x, y, 1.3, 0.085, 0.035, 0.13, { hex: 0xd8a640 }, { sides: 9, under: { hex: 0x5a3c14 } }); // prettier-ignore
      }
      kit.plant(-3.05, 6.1, 1.2, GOLD);
    },
  ],
  // Two blades, one griddle, and the whole street knows about it.
  show: (stage) => {
    const { x, z } = IRON;
    const y = 0.97;
    const whole = loose(stage, 'parotta', [x, y, z], (b) => { for (const [dx, dz] of [[-0.12, 0], [0.12, 0.03]] as const) b.tin(dx, 0, dz, 0.15, 0.15, 0.02, { hex: PAROTTA }, { sides: 14, top: { hex: 0xeac98a } }); }); // prettier-ignore
    const bits = loose(stage, 'bits', [x, y, z], (b) => { for (let i = 0; i < 60; i += 1) { const [turn, out] = [i * 2.4, 0.3 * Math.sqrt(i / 60)]; b.at(Math.cos(turn) * out, 0, Math.sin(turn) * out * 0.8, i, () => { b.box(0, 0, 0, 0.055, 0.014 + (0.3 - out) * 0.16, 0.04, { hex: [PAROTTA, 0xc98a44, 0xa8542a, 0x6fa03c][i % 4] ?? PAROTTA }); }); } }); // prettier-ignore
    const blades = [-1, 1].map((side) => loose(stage, `blade${String(side)}`, [x + side * 0.17, y + 0.02, z - 0.1], (b) => { b.box(0, 0, 0, 0.13, 0.1, 0.008, { hex: STEEL }); b.box(0, 0.1, 0, 0.13, 0.03, 0.03, wood(0x8a5a34)); })); // prettier-ignore
    const hits = Array.from({ length: 6 }, (_, i) => ({ prompt: 'to chop', sound: strike(i % 2 === 0 ? 760 : 1020), gain: 0.5, lastsS: 0.12 })); // prettier-ignore
    return pastime(stage, {
      x,
      z: z - 0.85,
      turns: [
        ...hits,
        { prompt: 'to scrape it together', sound: strike(1240), gain: 0.5, lastsS: 5 },
      ],
      pose: (done, sinceS) => {
        whole.see(done < 3, 1 + done * 0.1, 1);
        bits.see(done >= 3, done === 7 ? 0.72 : 1.05 + (6 - done) * 0.08, done === 7 ? 2.2 : 1);
        blades.forEach((blade, i) => {
          const isHis = (done + i) % 2 === 0;
          const drop = Math.min(1, sinceS / 0.09);
          blade.to(0, done === 0 || done === 7 ? 0 : isHis ? 0.17 * drop : 0.17 * (1 - drop), (done % 3) * 0.06); // prettier-ignore
        });
      },
      took: () => {
        stage.puff(x, y + 0.05, z, 0.09, 0.2);
      },
    });
  },
};
