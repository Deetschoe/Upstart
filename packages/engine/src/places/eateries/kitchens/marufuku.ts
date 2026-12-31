/** Marufuku, on the upper floor of Japan Center: one bar bent round one cook and four tall pots. */

import { balls, bowl, cup, fold, glass, heap, plate, roll, round, soup, strands, strewn, type Part } from '../dish.js'; // prettier-ignore
import { counterAt, framed, garland, pot, shelf } from '../fittings.js';
import { pour } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { bar, tableFor } from '../seating.js';

const [CEDAR, INK, RED, PAPER, BROTH] = [0xc98f56, 0x22252b, 0xc2331f, 0xf7ead0, 0xf0dcb4];
const BATH = Object.freeze({ x: 2.2, y: 0.93, z: 6.4 });
/** Broth like milk, noodles like thread, and the egg cut so that everybody can see the yolk. */
const ramen = (broth: number, meat: number, ...bits: Part[]): Part[] => [
  bowl(0.14, 0.095, INK, 0x8a2a1c),
  soup(0.125, broth, { y: 0.076 }, 3),
  strands(0.02, 0.02, 0.08, 0xf3dfa0, { y: 0.06, n: 3 }),
  balls(-0.03, -0.03, 2, 0.04, meat, { ring: 0.045, y: 0.076, flat: 0.35 }),
  round(0.07, -0.03, 0.026, 0xfdf6e6, { y: 0.088, n: 1, t: 0.014 }),
  round(0.07, -0.03, 0.014, 0xf0932c, { y: 0.102, n: 1, t: 0.005 }),
  ...bits,
];

export const RESTAURANT: Restaurant = {
  tagline: 'Twenty hours for the broth, eight minutes for you. Slurp, it is polite.',
  hours: [11 * 60 + 30, 22 * 60],
  front: {
    body: INK,
    trim: CEDAR,
    door: CEDAR,
    awning: null,
    posts: 0,
    planters: false,
    bare: true,
    sign: { ink: '#f7ead0', ground: '#c2331f' },
    lettering: 'sans', // prettier-ignore
    // A curtain in five parts over the door, which one walks through with a small bow.
    trimmings: (b) => {
      for (let i = 0; i < 5; i += 1) {
        b.box(-0.48 + i * 0.24, 1.95, 0.24, 0.225, 0.42, 0.014, { hex: RED });
        b.tin(-0.48 + i * 0.24, 2.1, 0.25, 0.05, 0.05, 0.004, { hex: PAPER }, { sides: 8 });
      }
      for (const x of [-2.6, 2.6]) { b.tin(x, 2.02, 0.34, 0.09, 0.16, 0.1, { hex: RED, glow: 0.6 }, { sides: 10 }); b.tin(x, 2.12, 0.34, 0.16, 0.16, 0.2, { hex: RED, glow: 0.7 }, { sides: 10 }); b.tin(x, 2.32, 0.34, 0.16, 0.09, 0.1, { hex: RED, glow: 0.6 }, { sides: 10 }); } // prettier-ignore
    },
  },
  room: {
    size: [6.6, 8.8, 2.9],
    walls: { region: 'wood', hex: 0x8a5a3a },
    back: { hex: INK },
    floor: { region: 'tile', hex: 0x4a4c50, tile: 2.6 },
    ceiling: 0x1c1a1a,
    ambient: [0.36, 0.32, 0.29],
    shade: null,
    lamps: [[-0.7, 1.95, 3.4, 2.9, 0.9, [1, 0.8, 0.55]], [-0.7, 1.95, 5, 2.6, 0.8, [1, 0.8, 0.55]], [2.4, 1.8, 2.2, 2.6, 0.85, [1, 0.6, 0.42]], [2.2, 1.9, 6.2, 2.4, 0.8, [1, 0.8, 0.55]], [-2.4, 1.8, 1.4, 2.2, 0.6, [1, 0.6, 0.42]]], // prettier-ignore
  },
  counter: { x: -0.7, z: 6.05 },
  pass: { x: 1.35, z: 5.2 },
  waiter: { id: 'sushiChef', says: ['Noise is praise. You are being very quiet.', 'Noodles: soft, medium, hard, extra hard. We respect extra hard.', 'Finish the broth. There is a message at the bottom. It says: more.'] }, // prettier-ignore
  staff: [{ id: 'office5', x: -0.7, z: 7.8, headingRad: Math.PI, says: ['Shake it. No, like you mean it. Water is the enemy.', 'The pots talk at four in the morning. Mostly about pork.'] }], // prettier-ignore
  guests: [
    { id: 'infraEngineer', x: -0.7 - 0.31 - 0.36 - 0.0, z: 3.2, headingRad: Math.PI / 2, seated: true, says: ['Eight minutes, start to finish. That is my entire SLA.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Hakata tonkotsu', line: 'White as milk, loud as a train.', price: 18, wide: 0.17, steams: true, parts: ramen(BROTH, 0xc98a5c, strewn(-0.02, 0.07, 0.04, 0x6fae4a, 0.092, 7)) }, // prettier-ignore
    { name: 'Red miso ramen', line: 'The same train, on fire, on time.', price: 19, wide: 0.17, steams: true, parts: ramen(0xc4551f, 0xa8643c, heap(0, 0.05, 0.03, 0xb5241a, { y: 0.086, n: 1 })) }, // prettier-ignore
    { name: 'Chicken paitan', line: 'For those who promised somebody no pork.', price: 19, wide: 0.17, steams: true, parts: ramen(0xf3e2a4, 0xf0d8b8, strewn(0, 0.06, 0.05, 0x2f5a34, 0.092, 7)) }, // prettier-ignore
    { name: 'Pork buns', line: 'A taco that studied abroad. Two.', price: 11, parts: [plate(0.14, INK, RED), ...[-0.055, 0.055].map((x) => fold(x, 0, 0.11, 0xfdf8ee, { yaw: 1.5, filling: 0xa8643c, tall: 0.055 }))] }, // prettier-ignore
    { name: 'Gyoza', line: 'Six, joined at the hip by a crisp skirt.', price: 9, parts: [plate(0.15, INK, CEDAR), round(0, 0, 0.1, 0xd9a050, { t: 0.006, n: 1, long: 1.2 }), ...[-0.075, -0.045, -0.015, 0.015, 0.045, 0.075].map((x) => roll(x, 0, 0.09, 0.016, 0xf0d29a, { yaw: 1.4, n: 1 })), ...cup(0.1, 0.08, 0x3a1e14, INK, 0.026)] }, // prettier-ignore
    { name: 'Yuzu soda', line: 'A lemon with a degree.', price: 5, wide: 0.1, sips: true, parts: glass(0, 0, 0.036, 0.13, 0xf0e08a, { foam: 0xfdfbe6 }) }, // prettier-ignore
  ],
  art: {
    // The sea off Fukuoka, drawn large, with a bowl on it in place of a boat.
    mural: cutouts('#f0dcb4', [
      ['#c2331f', dot(190, 54, 34)],
      [
        '#2a4a6a',
        'M0 112Q26 58 70 62Q104 66 100 96Q88 78 70 84Q56 96 74 112Q120 132 160 110T256 112V160H0z',
      ],
      ['#f7ead0', 'M62 62Q100 60 102 96L94 90 96 80 86 82 86 72 76 76 72 66 62 70zM0 126Q40 116 80 130T160 130T256 126V131Q220 124 160 135T80 135T0 131zM0 144Q40 134 80 148T160 148T256 144V148Q220 142 160 152T80 152T0 148z'], // prettier-ignore
      ['#22252b', 'M138 92h84q-4 34-30 36h-24q-26-2-30-36z'],
      ['#c2331f', 'M138 92h84l-1 8h-82z'],
      ['#f3dfa0', 'M146 92q8-14 20-6 10-10 20-2 14-6 26 8z'],
      ['#c98f56', 'M206 90l18-56 4 1-16 56zM212 90l26-50 3 2-22 50z'],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      // The bar, bent twice, and the only light that matters above it.
      const how = { side: -1, front: { region: 'wood', hex: 0x5a3a26 }, top: { region: 'wood', hex: 0xf0c48a }, stool: RED } as const; // prettier-ignore
      bar(kit, { ...how, x: -0.7, z: 4, long: 3.2, along: 'z', seats: 4 });
      bar(kit, { ...how, x: 0.55, z: 2.1, long: 3.1, along: 'x', seats: 4, deep: 0.62 });
      counterAt(
        kit,
        -0.7,
        7,
        2.6,
        { front: { region: 'wood', hex: 0x5a3a26 }, top: 0xf0c48a, till: 0.9 },
        (y) => {
          // prettier-ignore
          for (let i = 0; i < 12; i += 1) b.tin(-1.05 + (i % 4) * 0.2, y + Math.floor(i / 4) * 0.06, 0, 0.05, 0.09, 0.06, { hex: i % 2 === 0 ? INK : RED }, { sides: 9 }); // prettier-ignore
        },
      );
      // Four pots, taller than some of the guests, never off.
      b.box(-0.7, 0, 8.4, 3.8, 0.6, 0.7, { hex: 0x8d9698 });
      kit.solid(-2.6, 8, 1.2, 8.8, 1);
      for (let i = 0; i < 4; i += 1) { pot(b, -2.15 + i * 0.95, 0.6, 8.4, 0.36, 0.75, 0xaeb8bd, BROTH); b.tin(-2.15 + i * 0.95, 0.585, 8.4, 0.24, 0.16, 0.03, { hex: 0x5fa8ff, glow: 1.4 }, { sides: 9 }); } // prettier-ignore
      // And the bath the noodles jump into, with its baskets.
      const { x, y, z } = BATH;
      b.box(x, 0, z + 0.1, 1.4, y - 0.02, 0.85, { hex: 0x9aa4a8 });
      b.box(x, y - 0.02, z + 0.1, 1.46, 0.02, 0.91, { hex: 0xb4bcc0 });
      b.box(x - 0.1, y, z + 0.05, 1, 0.012, 0.5, { hex: 0xe6e2c4 });
      for (let i = 0; i < 3; i += 1) if (i !== 1) { b.tin(x - 0.42 + i * 0.32, y + 0.01, z + 0.05, 0.1, 0.115, 0.05, { hex: 0x7a8286 }, { sides: 10, top: { hex: 0xf3dfa0 } }); b.box(x - 0.42 + i * 0.32, y + 0.06, z - 0.22, 0.02, 0.02, 0.35, { hex: INK }); } // prettier-ignore
      kit.solid(x - 0.73, z - 0.35, x + 0.73, z + 0.55, 1);
    },
    (kit) => {
      const { b } = kit;
      tableFor(kit, 2.55, 3.95, 'ns', { w: 0.9, d: 0.76, chair: INK, top: 0xf0c48a });
      // Slats along the walls, close together, with the light behind them.
      for (const side of [-1, 1]) for (let i = 0; i < 17; i += 1) b.box(side * 3.24, 0, 0.5 + i * 0.32, 0.07, 2.9, 0.06, { region: 'wood', hex: CEDAR }); // prettier-ignore
      // Beams, lanterns in a row, and one curtain between the guests and the pots.
      for (const z of [1.2, 3.1, 5])
        b.box(0, 2.66, z, 6.6, 0.14, 0.12, { region: 'wood', hex: 0x4a2e20 });
      for (const [x, z, k] of [
        [-0.7, 2.6, 1],
        [-0.7, 3.7, 1],
        [-0.7, 4.8, 1],
        [0.7, 2.1, 1],
        [1.9, 2.1, 1],
        [2.55, 3.95, 1.5],
        [-2.5, 1.2, 1.5],
      ] as const) {
        // prettier-ignore
        const [r, y] = [0.13 * k, 2.02 - (k - 1) * 0.1];
        b.tin(x, y, z, r * 0.6, r, r * 0.6, { hex: RED, glow: 0.75 }, { sides: 11 });
        b.tin(x, y + r * 0.6, z, r, r, r * 1.2, { hex: 0xe04a2c, glow: 0.95 }, { sides: 11 });
        b.tin(x, y + r * 1.8, z, r, r * 0.6, r * 0.6, { hex: RED, glow: 0.75 }, { sides: 11 });
        b.box(x, y + r * 2.4, z, 0.012, 2.9 - y - r * 2.4, 0.012, { hex: INK });
      }
      for (let i = 0; i < 7; i += 1) b.box(-1.85 + i * 0.4, 2.12, 7.35, 0.37, 0.5, 0.012, { hex: i % 2 === 0 ? 0x2a4a6a : 0x33587c }); // prettier-ignore
      kit.onWall('back', () => { framed(kit, 0.7, 1.55, 'mural', 1.8, 1.12, CEDAR); shelf(b, -2, 1.6, 1.6, CEDAR); for (let i = 0; i < 7; i += 1) b.tin(-2.65 + i * 0.22, 1.6, 0.13, 0.055, i % 2 === 0 ? 0.045 : 0.06, 0.24, { hex: [0x2f5a44, INK, PAPER, 0x6a3a20][i % 4] ?? INK }, { sides: 8 }); }); // prettier-ignore
      kit.onWall('west', () => {
        framed(kit, 3.1, 1.3, 'menu', 1.3, 0.81, CEDAR);
      });
      garland(b, [1.3, 2.62, 5], [3.2, 2.62, 5], 0.02, 6, [PAPER, RED], { r: 0.1, flag: true });
      kit.onWall('east', () => {
        framed(kit, -3.2, 1.3, 'poster', 0.75, 1, RED);
      });
    },
  ],
  // In, wait, up, and shake the basket until not a drop follows.
  show: (stage) => {
    const { x, y, z } = BATH;
    const at = [x - 0.1, y + 0.01, z + 0.05] as const;
    const basket = loose(stage, 'basket', [...at], (b) => { b.tin(0, 0, 0, 0.09, 0.115, 0.16, { hex: 0x8d9698 }, { sides: 11, top: { hex: 0xf3dfa0 } }); b.box(0, 0.15, -0.29, 0.024, 0.024, 0.36, { hex: INK }); for (const dx of [-0.04, 0.02, 0.06]) b.box(dx, 0.16, 0.01, 0.018, 0.03, 0.1, { hex: 0xe9cf86 }); }); // prettier-ignore
    const drops = loose(stage, 'drops', [...at], (b) => { for (let i = 0; i < 10; i += 1) b.box(Math.sin(i * 2.4) * 0.1, (i % 4) * 0.06, Math.cos(i * 2.4) * 0.1, 0.012, 0.03, 0.012, { hex: 0xeef4e6 }); }); // prettier-ignore
    const flick = { prompt: 'to shake it', sound: pour, gain: 0.7, lastsS: 0.4 };
    return pastime(stage, {
      x: x - 0.15,
      z: z - 0.9,
      turns: [
        { prompt: 'to drop the noodles in', sound: pour, gain: 0.5, lastsS: 2.4 },
        { ...flick, prompt: 'to lift them out', lastsS: 0.7 },
        flick,
        flick,
        { ...flick, lastsS: 2.2 },
      ],
      pose: (done, sinceS, _deltaS, t) => {
        const up = done === 0 ? 0.42 : done === 1 ? 0.42 * (1 - ease(sinceS / 0.3)) - 0.1 : done === 2 ? -0.1 + 0.52 * ease(sinceS / 0.4) : 0.42; // prettier-ignore
        const flickS = done > 2 && sinceS < 0.32 ? sinceS / 0.32 : 0;
        const drop = Math.sin(flickS * Math.PI) * 0.26;
        basket.see(true);
        basket.to(0, up - drop, 0);
        basket.mesh.rotation.x = done === 1 ? Math.sin(t * 9) * 0.03 : -drop * 0.9;
        drops.see(done > 1 && sinceS < 0.5);
        drops.to(0, 0.24 - sinceS * 0.55, 0);
        if (Math.random() < 0.12) stage.puff(x - 0.1 + (Math.random() - 0.5) * 0.7, y + 0.1, z + 0.05, 0.13, 0.2); // prettier-ignore
      },
    });
  },
};
