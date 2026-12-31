/** La Taqueria, 2889 Mission: white arches, no rice in anything, and burritos finished on the iron. */

import { bowl, fold, glass, heap, plate, roll, soup, strewn, tray, wedge, type Part } from '../dish.js'; // prettier-ignore
import { arch, condiments, counterAt, framed, garland, griddle, hood, jars, pot, range } from '../fittings.js'; // prettier-ignore
import { chop, sizzle } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { tableFor } from '../seating.js';

const [WHITE, RED, GREEN, BROWN, PALE, GOLDEN] = [0xf7f2e6, 0xb5342a, 0x2f7a4b, 0x7a4a2a, 0xefdcb4, 0xcf8f3c]; // prettier-ignore
const IRON = Object.freeze({ x: 2.55, z: 6.7 });
const basket = (): Part => tray(0.32, 0.22, RED, { lift: 0.022, lining: 0xfaf4e6 });
/** Two tortillas, what is in them, and what falls out. */
const taco = (x: number, meat: number): Part[] => [
  fold(x, 0, 0.13, PALE, { yaw: 1.5, filling: meat, tall: 0.055 }),
  strewn(x, 0, 0.045, 0x4f9a44, 0.062, 6),
];

export const RESTAURANT: Restaurant = {
  tagline: 'There is no rice in the burrito. There was a meeting about it, in 1973.',
  hours: [11 * 60, 20 * 60 + 45],
  front: {
    body: WHITE,
    trim: BROWN,
    door: GREEN,
    awning: null,
    posts: 0,
    planters: false,
    sign: { ink: '#b5342a', ground: '#f7f2e6' },
    lettering: 'serif', // prettier-ignore
    // A little roof of tiles over the letters, because every arch needs one.
    trimmings: (b) => {
      for (let i = 0; i < 24; i += 1) b.tin(-3.3 + i * 0.287, 3.62, 0.18, 0.13, 0.1, 0.3, { hex: i % 2 === 0 ? 0xb5532e : 0x9c4526 }, { sides: 6 }); // prettier-ignore
    },
  },
  room: {
    size: [8.4, 9, 3.3],
    walls: { hex: WHITE },
    dado: { hex: 0xb5532e, h: 0.5 },
    floor: { region: 'tile', hex: 0xb8633c, tile: 2.4 },
    ceiling: 0xe9dcc2,
    ambient: [0.64, 0.6, 0.54],
    shade: 0x3a2a20,
    lamps: [[-2.4, 2.1, 2, 2.9, 0.7], [-2.4, 2.1, 4.2, 2.8, 0.65], [2.4, 2.1, 2, 2.9, 0.7], [2.4, 2.1, 4.2, 2.8, 0.65], [-0.8, 2.2, 6.9, 3, 0.7]], // prettier-ignore
  },
  counter: { x: -1.4, z: 5.75 },
  pass: { x: 0.35, z: 5.55 },
  waiter: { id: 'busDriver', says: ['Dorado. Say it at the counter. It is not on the board, it is on the iron.', 'Rice? In here we do not shout.', 'Green is hot. Red is also hot. The napkin is mild.'] }, // prettier-ignore
  staff: [{ id: 'office7', x: -1.4, z: 7.55, headingRad: Math.PI, says: ['Forearm size. We do not do thigh size. Have some respect.', 'The iron is there. Until it is golden, not until you are bored.'] }], // prettier-ignore
  guests: [
    { id: 'skater', x: -2.7, z: 2 + 0.67, headingRad: Math.PI, seated: true, says: ['Best in America. There was a chart. The chart is still crying.'] }, // prettier-ignore
    { id: 'infraEngineer', x: 2.7 - 0.67, z: 4.1, headingRad: Math.PI / 2, seated: true, says: ['One foil wrapper. Zero downtime.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Carnitas burrito, dorado', line: 'Gold on the outside. No rice. Do not bring it up.', price: 14, steams: true, parts: [basket(), roll(0.05, 0.01, 0.13, 0.042, 0xc9ccd0, { yaw: 0.35, n: 1, end: 0xaeb4ba }), roll(-0.055, -0.02, 0.13, 0.04, GOLDEN, { yaw: 0.35, n: 4, end: 0x8a5a34, stripe: 0x9a6226 })] }, // prettier-ignore
    { name: 'Tacos de carnitas', line: 'Two each side of a decision.', price: 11, parts: [basket(), ...taco(-0.07, 0x9a5a30), ...taco(0.05, 0x9a5a30), wedge(0.13, 0.06, 0x9ccc3c)] }, // prettier-ignore
    { name: 'Taco dorado', line: 'Crisp, then soft, then cheese, then silence.', price: 7, parts: [basket(), fold(0, 0, 0.18, GOLDEN, { filling: 0x7a3d20, tall: 0.075 }), strewn(0, 0, 0.06, 0xfaf6ea, 0.08, 8), strewn(0, 0, 0.06, 0x7db24a, 0.085, 5)] }, // prettier-ignore
    { name: 'Chips and guacamole', line: 'It is extra. You know it is extra.', price: 6, parts: [plate(0.15, WHITE, GREEN), bowl(0.06, 0.045, 0x3a3634, 0x2c2a28, { x: -0.05 }), heap(-0.05, 0, 0.05, 0x86b049, { y: 0.03, n: 2 }), ...[0, 1, 2, 3].map((i) => fold(0.05 + (i % 2) * 0.05, -0.06 + i * 0.04, 0.07, 0xe3b04e, { yaw: i * 1.3, tall: 0.03 }))] }, // prettier-ignore
    { name: 'Horchata', line: 'So this is where the rice went.', price: 4, wide: 0.1, sips: true, parts: [...glass(0, 0, 0.042, 0.14, 0xf3e8d2, { foam: 0xfdf8ec, straw: RED }), strewn(0, 0, 0.022, 0xa8642c, 0.145, 5)] }, // prettier-ignore
    { name: 'Pozole', line: 'Weekends only. It is always the weekend in here.', price: 12, wide: 0.13, steams: true, parts: [bowl(0.11, 0.065, 0x9c5a38, 0x6b3a22), soup(0.1, 0xb5441f, { y: 0.055 }, 4), strewn(0, 0, 0.07, 0xfaf4e4, 0.064, 9), strewn(0, 0, 0.06, 0x9cc46a, 0.068, 5)] }, // prettier-ignore
  ],
  art: {
    // The street outside, as it would be if it had been painted by somebody in love with it.
    mural: cutouts('#f3b34c', [
      ['#f7e0a0', dot(128, 62, 38)],
      ['#c8582f', 'M0 160V96L34 84 62 100 96 70 128 98 168 74 206 98 256 80V160z'],
      ['#2f7a4b', 'M0 160V126Q60 108 128 124T256 118V160z'],
      ['#1f5a38', 'M34 134V92q0-10 8-10t8 10v14q8 0 8-12h9q1 22-17 24v16zM34 116q-16-2-15-20h8q0 8 7 9z'], // prettier-ignore
      ['#1f5a38', 'M214 136V84q0-10 8-10t8 10v24q9 0 9-14h8q1 24-17 25v17z'],
      ['#7b3f98', 'M98 160Q98 112 128 112T158 160z'],
      ['#a8643c', `${dot(128, 94, 17)}`],
      ['#24140c', 'M108 96Q104 68 128 70Q152 68 148 96Q142 82 128 82Q114 82 108 96z'],
      ['#e0457b', `${dot(113, 76, 8)}${dot(128, 70, 9)}${dot(143, 76, 8)}`],
      ['#ffffff', `${dot(121, 94, 3.2)}${dot(135, 94, 3.2)}M121 102h14q-7 7-14 0z`],
      ['#b5342a', 'M0 0h256v8H0z'],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.4,
        6.7,
        4.2,
        { front: { region: 'tile', hex: 0x3d6fa8 }, top: 0xe9dcc2, till: 1.2 },
        (y) => {
          // prettier-ignore
          // Everything that goes into it, in a row, and where the rice would be: nothing.
          [0x7a3d20, 0x9a5a30, 0x3a2420, 0x86b049, 0xfaf6ea, 0xc21f2a].forEach((hex, i) => {
          b.box(-1.85 + i * 0.36, y, 0.04, 0.33, 0.06, 0.4, { hex: 0xb4bcc0 });
          if (i !== 2) b.box(-1.85 + i * 0.36, y + 0.055, 0.04, 0.28, 0.014, 0.35, { hex });
        });
        },
      );
      const y = griddle(kit, IRON.x, IRON.z, 2.2, { region: 'tile', hex: 0x3d6fa8 });
      for (let i = 0; i < 4; i += 1) b.tin(IRON.x - 0.8 + (i % 2) * 0.24, y, IRON.z + 0.16 - Math.floor(i / 2) * 0.25, 0.1, 0.1, 0.006, { hex: PALE }, { sides: 11 }); // prettier-ignore
      range(kit, -1.2, 8.45, 3, Math.PI, (h) => {
        pot(b, -1, h, 0, 0.26, 0.34, 0x9aa2a6, 0x9a5a30);
        pot(b, -0.3, h, 0, 0.22, 0.24, 0x9aa2a6, 0x5a2a1c);
        pot(b, 0.6, h, 0, 0.24, 0.16, 0x3a3532, 0xb5441f);
      });
      kit.onWall('back', () => {
        hood(b, 1.2, 3.1);
        for (const x of [-1.2, -2.9])
          arch(b, x, 1.2, 1.3, 1.5, { hex: x < -2 ? 0x3d6fa8 : 0xf3b34c });
      });
    },
    (kit) => {
      const { b } = kit;
      for (const side of [-1, 1]) {
        for (const z of [2, 4.1]) {
          tableFor(kit, side * 2.7, z, side > 0 && z > 3 ? 'nwe' : 'nswe', { w: 0.84, d: 0.84, chair: side < 0 ? BROWN : 0x9c4526, top: 0xc98a4a }); // prettier-ignore
          condiments(b, side * 2.7, z, [0x4f8a34, 0xb5342a, 0xe0932c]);
        }
      }
      // The arches: a white one round each of the paintings, a blind one in between.
      kit.onWall('west', () => {
        arch(b, 0.9, 0.5, 3.1, 2.55, { hex: 0xb5532e });
        framed(kit, 0.9, 0.95, 'mural', 2.4, 1.5, WHITE);
        arch(b, 3.35, 0.5, 1.3, 2.1, { hex: 0xf3b34c });
      });
      kit.onWall('east', () => {
        for (const x of [-3.2, -1.3, 0.6]) arch(b, x, 0.5, 1.5, 2.3, { hex: x === -1.3 ? 0x3d6fa8 : 0xf3b34c }); // prettier-ignore
        framed(kit, -3.2, 1.05, 'poster', 0.8, 1.07, BROWN);
        framed(kit, -1.3, 1.2, 'menu', 1.24, 0.78, BROWN);
        framed(kit, 0.6, 1.05, 'posterTwo', 0.8, 1.07, BROWN);
        jars(b, 2.4, 1.62, 0.12, 1.1, 4, [0x4f8a34, 0xb5342a], { h: 0.2 });
      });
      for (const z of [1.2, 3, 4.9]) garland(b, [-4.15, 3.1, z], [4.15, 3.1, z], 0.3, 31, [0xe0457b, 0x3d9a8a, 0xf3b34c, 0x7b3f98, WHITE], { r: 0.12, flag: true }); // prettier-ignore
      kit.plant(-3.75, 0.7, 1.3, 0xb5532e);
      kit.plant(3.75, 5.6, 1.5, 0x3d6fa8);
    },
  ],
  // Dorado: lay it down, lean on it, turn it, and do not touch it before it is time.
  show: (stage) => {
    const { x, z } = IRON;
    const y = 0.985;
    const burrito = (name: string, hex: number, stripe: number) => loose(stage, name, [x + 0.1, y, z - 0.1], (b) => { roll(0, 0, 0.27, 0.05, hex, { n: 1, end: 0x8a5a34, stripe }).build(b, 0); }); // prettier-ignore
    const [pale, gold] = [burrito('pale', PALE, 0xd9bd8a), burrito('gold', GOLDEN, 0x9a6226)];
    const iron = loose(stage, 'iron', [x + 0.1, y + 0.12, z - 0.1], (b) => { b.box(0, 0, 0, 0.36, 0.03, 0.18, { hex: 0x3a3634 }); b.box(0, 0.03, 0, 0.03, 0.06, 0.03, { hex: 0x3a3634 }); b.box(0, 0.09, 0, 0.16, 0.03, 0.035, { region: 'wood', hex: BROWN }); }); // prettier-ignore
    return pastime(stage, {
      x: x - 0.1,
      z: z - 0.85,
      turns: [
        { prompt: 'to lay it on the iron', sound: sizzle, gain: 0.5, lastsS: 1.2 },
        { prompt: 'to lean on it', sound: sizzle, gain: 0.8, lastsS: 2 },
        { prompt: 'to turn it', sound: sizzle, gain: 0.6, lastsS: 1.4 },
        { prompt: 'to cut it', sound: chop, gain: 0.6, lastsS: 4 },
      ],
      pose: (done, sinceS) => {
        const [falls, turns] = [done === 1 ? 1 - ease(sinceS / 0.3) : 0, done === 3 ? ease(sinceS / 0.45) : 0]; // prettier-ignore
        const isGold = done > 3 || (done === 3 && turns > 0.5);
        pale.see(done > 0 && !isGold);
        pale.to(0, falls * 0.3 + Math.sin(turns * Math.PI) * 0.18, 0);
        pale.mesh.rotation.x = turns * Math.PI;
        // Cut in two it opens like a book, and somebody carries it off.
        const parted = done === 4 ? ease(sinceS / 0.3) : 0;
        gold.see(isGold && !(done === 4 && sinceS > 3), 1 + parted * 0.12);
        gold.to(0, Math.sin(turns * Math.PI) * 0.18, 0);
        gold.mesh.rotation.y = parted * 0.6;
        const down = done === 2 ? ease(sinceS / 0.25) * ease((1.9 - sinceS) / 0.3) : 0;
        iron.see(true);
        iron.to(0.55 * (1 - down), -0.1 * (1 - down) - 0.03 * down, 0.1 * (1 - down));
        if (done > 0 && done < 4 && Math.random() < 0.08 + down * 0.3) stage.puff(x + 0.1, y + 0.1, z - 0.1, 0.09, 0.2); // prettier-ignore
      },
    });
  },
};
