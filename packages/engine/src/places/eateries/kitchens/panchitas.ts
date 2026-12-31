/** Panchita's, 16th Street: a Salvadoran pupuseria the colour of a swimming pool. */

import { balls, cup, glass, heap, plate, roll, round, soup, bowl, strewn, type Part } from '../dish.js'; // prettier-ignore
import { counterAt, framed, garland, griddle, hatch, jars, shelf } from '../fittings.js';
import { sizzle, slap } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { booth, longTable } from '../seating.js';

const [POOL, BLUE, MANGO, WHITE, MASA] = [0x2fb0ad, 0x1f4fa0, 0xf5a93a, 0xfaf6ec, 0xf0dcae];
const COMAL = Object.freeze({ x: 1.9, z: 6.7 });
const HEAP = Object.freeze({ x: 1.25, y: 0.975, z: 6.5 });
/** The disc, and the pickled cabbage that belongs on it and never beside it. */
const pupusa = (x: number, z: number, hex: number): Part[] => [
  round(x, z, 0.072, hex, { n: 4, t: 0.022, dots: 0x9a6230 }),
  strewn(x, z, 0.045, 0xfaf4e4, 0.05, 6),
];

export const RESTAURANT: Restaurant = {
  tagline: 'Hot, round and stuffed. Aim for one of the three yourself.',
  hours: [9 * 60, 22 * 60],
  front: { body: POOL, trim: WHITE, door: BLUE, awning: [BLUE, WHITE], posts: 1, planters: true, sign: { ink: '#1f4fa0', ground: '#faf6ec' }, lettering: 'hand' }, // prettier-ignore
  room: {
    size: [6.6, 9, 2.9],
    walls: { hex: 0xf9e3a8 },
    dado: { hex: POOL, h: 1.2 },
    floor: { region: 'checker', hex: 0xd9e6e4, tile: 2 },
    ceiling: 0xf4f1e6,
    ambient: [0.66, 0.64, 0.58],
    shade: MANGO,
    lamps: [[-2.1, 1.95, 1.9, 2.7, 0.65], [-2.1, 1.95, 4, 2.7, 0.65], [1.75, 1.95, 2.2, 2.7, 0.65], [1.75, 1.95, 3.8, 2.6, 0.6], [1.5, 2, 6.2, 2.4, 0.6]], // prettier-ignore
  },
  counter: { x: -1.5, z: 5.9 },
  pass: { x: 0.25, z: 5.8 },
  waiter: { id: 'dogWalker', says: ['With your hands. A fork here is a cry for help.', 'The cabbage goes on top. It is free. It is also mandatory.', 'Loroco is a flower. Yes, you are eating flowers now.'] }, // prettier-ignore
  staff: [{ id: 'office6', x: -1.5, z: 7.7, headingRad: Math.PI, says: ['My grandmother did forty a minute. She also raised nine of us. At once.', 'Pat, turn, pat, turn. It should sound like polite applause.'] }], // prettier-ignore
  guests: [
    { id: 'lab3', x: -2.15 + 0.29, z: 2 + 0.67, headingRad: Math.PI, seated: true, says: ['Fourth pupusa. Peer review is ongoing.'] }, // prettier-ignore
    { id: 'newcomer', x: 1.8 + 0.7, z: 2.2, headingRad: -Math.PI / 2, seated: true, says: ['I came for the World Cup in June. I am still chewing.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Pupusa revuelta', line: 'Pork, beans, cheese. A committee that works.', price: 5, steams: true, parts: [plate(0.15, WHITE, POOL), ...cup(0.1, 0.05, 0xc8421c), ...pupusa(-0.02, -0.01, 0xdca75a)] }, // prettier-ignore
    { name: 'Loroco and cheese, two', line: 'A flower that tastes of a very good idea.', price: 9, steams: true, parts: [plate(0.17, WHITE, POOL), ...pupusa(0.07, 0.03, 0xe6c07c), ...pupusa(-0.07, -0.02, 0xe6c07c)] }, // prettier-ignore
    { name: 'Yuca con chicharrón', line: 'Two kinds of crunch and a salad for the doctor.', price: 12, parts: [plate(0.16, WHITE, BLUE), strewn(0, 0, 0.12, 0xb8d88a, 0.022, 12), ...[-0.05, 0.01, 0.07].map((z, i) => roll(-0.03, z, 0.13, 0.016, 0xf1dfae, { yaw: 0.3 - i * 0.3, n: 1 })), balls(0.05, 0, 3, 0.03, 0xa8552a, { ring: 0.035, y: 0.02 })] }, // prettier-ignore
    { name: 'Fried plantains', line: 'Dessert, disguised as a side. With cream.', price: 7, parts: [plate(0.14, WHITE, MANGO), ...[-0.045, 0, 0.045].map((z) => roll(0, z, 0.15, 0.022, 0xb9652a, { yaw: 0.15, n: 2, flat: 0.6 })), heap(0.07, 0.06, 0.035, 0xfdfaf0, { n: 1 })] }, // prettier-ignore
    { name: 'Sopa de res', line: 'A whole cow of comfort, with corn.', price: 14, wide: 0.15, steams: true, parts: [bowl(0.13, 0.075, 0x9c5a38, 0x6b3a22), soup(0.12, 0xc98f3a, { y: 0.06 }, 4), roll(0.03, 0.03, 0.06, 0.024, 0xf3cf4c, { y: 0.05, n: 1, end: 0xfaf0c8 }), balls(-0.03, -0.02, 2, 0.026, 0x7a4426, { ring: 0.03, y: 0.045 })] }, // prettier-ignore
    { name: 'Horchata de morro', line: 'Seeds, cinnamon, and a straw that means it.', price: 4, wide: 0.1, sips: true, parts: glass(0, 0, 0.042, 0.14, 0xd9bf98, { foam: 0xeedcc0, straw: BLUE }) }, // prettier-ignore
  ],
  art: {
    // The volcano at home, asleep, and the bird that every sign has on it.
    mural: cutouts('#8fd4e0', [
      ['#f7e0a0', dot(206, 34, 16)],
      ['#5a6fa8', 'M0 124L74 40Q88 28 102 40L186 124z'],
      ['#faf6ec', 'M74 40Q88 28 102 40L112 50Q100 60 92 50Q84 62 76 52Q70 58 64 52z'],
      ['#3f8a4c', 'M0 124Q70 96 128 116T256 104V160H0z'],
      ['#2fb0ad', 'M0 160V140Q70 126 140 140T256 132V160z'],
      ['#1f4fa0', 'M196 118Q170 110 172 88Q176 66 200 66Q222 68 220 92Q218 112 204 118L214 150 208 151 202 132 198 152 192 151z'], // prettier-ignore
      ['#f5a93a', 'M178 96Q184 116 204 112Q214 104 214 94Q196 102 178 96z'],
      [
        '#2fb0ad',
        'M176 82Q184 62 206 68Q196 78 176 82zM207 150a6 6 0 1 0 8 0zM191 151a6 6 0 1 0 8 0z',
      ],
      ['#24140c', `${dot(188, 82, 3.4)}M173 86l-20-3 20-4z`],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.5,
        6.85,
        3,
        { front: { region: 'tile', hex: BLUE }, top: WHITE, till: 0.9 },
        (y) => {
          // prettier-ignore
          // The cabbage, in jars as big as a child, and the red sauce in bottles.
          for (const x of [-0.45, -0.95]) {
          b.tin(x, y, 0, 0.17, 0.17, 0.3, { hex: 0xf3e2c4 }, { sides: 12 });
          b.tin(x, y + 0.08, 0, 0.173, 0.173, 0.05, { hex: 0xe0833c }, { sides: 12 });
          b.tin(x, y + 0.3, 0, 0.18, 0.18, 0.035, { hex: BLUE }, { sides: 12 });
        }
        },
      );
      const y = griddle(kit, COMAL.x, COMAL.z, 2.3, { region: 'tile', hex: MANGO }, 0.9);
      for (let i = 0; i < 5; i += 1) round(COMAL.x + 0.25 + (i % 3) * 0.28, COMAL.z - 0.18 + Math.floor(i / 3) * 0.3, 0.1, i % 2 === 0 ? 0xdca75a : MASA, { n: 1, t: 0.022, y, dots: 0x9a6230 }).build(b, 0); // prettier-ignore
      b.box(HEAP.x - 0.05, y, HEAP.z + 0.32, 0.42, 0.03, 0.26, { region: 'wood', hex: 0x9a6a40 });
      heap(HEAP.x - 0.05, HEAP.z + 0.32, 0.12, MASA, { n: 1, h: 0.1, y: y + 0.03 }).build(b, 0);
      hatch(kit, -1.6, 1.5, BLUE, 1.15);
      kit.onWall('back', () => {
        shelf(b, -1.7, 1.75, 2.4, BLUE);
        jars(b, -1.7, 1.75, 0.13, 2.2, 8, [MANGO, WHITE, 0xc8421c, 0x4f8a34], { h: 0.2, r: 0.09, lid: WHITE }); // prettier-ignore
      });
    },
    (kit) => {
      const { b } = kit;
      for (const z of [2, 4.05])
        booth(kit, -2.15, z, { bench: POOL, top: WHITE, w: 1.15, tall: 1.2 });
      // The picnic table that was meant for the pavement, and won.
      longTable(kit, 1.8, 3, 3.1, { top: MANGO, bench: BLUE, each: 0.78 });
      for (const z of [2.2, 3.8]) b.tin(1.8, 0.757, z, 0.05, 0.05, 0.15, { hex: 0xc8421c }, { sides: 8, top: { hex: WHITE } }); // prettier-ignore
      kit.onWall('west', () => {
        framed(kit, 1.45, 1.4, 'mural', 1.9, 1.19, WHITE);
        // The flag, which is also the colour scheme.
        for (const [i, hex] of [BLUE, WHITE, BLUE].entries()) b.box(-0.9, 1.95 - i * 0.2, 0.02, 1, 0.2, 0.012, { hex }); // prettier-ignore
      });
      kit.onWall('east', () => {
        framed(kit, -2.6, 1.4, 'poster', 0.8, 1.07, POOL);
        framed(kit, -1.2, 1.45, 'menu', 1.5, 0.94, BLUE);
        // Towels, hand-embroidered, too good to be used by anybody.
        for (let i = 0; i < 3; i += 1) for (const [j, hex] of [WHITE, MANGO, 0xe0457b, WHITE].entries()) b.box(0.25 + i * 0.62, 2.05 - j * 0.17, 0.02, 0.44, 0.17, 0.012 + (j % 2) * 0.006, { hex }); // prettier-ignore
      });
      for (const z of [1, 3, 5]) garland(b, [-3.25, 2.8, z], [3.25, 2.8, z], 0.2, 26, [BLUE, WHITE, MANGO], { r: 0.08, flag: true }); // prettier-ignore
      kit.plant(2.9, 5.2, 1.5, MANGO);
    },
  ],
  // A ball, three rounds of applause, and onto the iron.
  show: (stage) => {
    const { x, y, z } = HEAP;
    const make = (name: string, hex: number, dots?: number) => loose(stage, name, [x, y, z - 0.1], (b) => { b.tin(0, 0, 0, 0.1, 0.085, 0.024, { hex }, { sides: 13 }); if (dots !== undefined) for (let i = 0; i < 7; i += 1) b.tin(Math.sin(i * 2.4) * 0.028 * Math.sqrt(i), 0.024, Math.cos(i * 2.4) * 0.028 * Math.sqrt(i), 0.014, 0.012, 0.002, { hex: dots }, { sides: 6 }); }); // prettier-ignore
    const [raw, baked] = [make('raw', MASA), make('baked', 0xdca75a, 0x8a5426)];
    const pat = (prompt: string) => ({ prompt, sound: slap, gain: 0.7, lastsS: 0.35 });
    return pastime(stage, {
      x: x + 0.1,
      z: z - 0.8,
      turns: [
        pat('to pat a pupusa'),
        pat('to pat it again'),
        pat('to pat it flat'),
        { prompt: 'to lay it on the iron', sound: sizzle, gain: 0.6, lastsS: 2.6 },
        { prompt: 'to turn it', sound: sizzle, gain: 0.6, lastsS: 4 },
      ],
      pose: (done, sinceS) => {
        const flat = Math.min(3, done);
        const hop = done > 0 && done < 4 ? Math.sin(Math.min(1, sinceS / 0.3) * Math.PI) : 0;
        const over = done === 4 ? ease(sinceS / 0.5) : done === 5 ? 1 : 0;
        const turned = done === 5 ? ease(sinceS / 0.45) : 0;
        const [across, up] = [over * 0.36, 0.16 + hop * 0.1 - over * 0.16 + Math.sin(turned * Math.PI) * 0.2]; // prettier-ignore
        raw.see(turned < 0.5, 0.5 + flat * 0.17, 3.4 - flat * 0.8);
        raw.to(across, up, 0);
        raw.mesh.rotation.x = hop * Math.PI + turned * Math.PI;
        baked.see(turned >= 0.5 && sinceS < 3.4);
        baked.to(across, up, 0);
        if (done > 3 && Math.random() < 0.1) stage.puff(x + across, y + 0.06, z - 0.1, 0.08, 0.2);
      },
    });
  },
};
