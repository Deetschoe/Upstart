/** Liguria Bakery, Stockton and Filbert: focaccia since 1911, and nothing at all besides. */

import { cup, glass, heap, slab, strewn, tray, type Part } from '../dish.js';
import { counterAt, framed, shelf, tube } from '../fittings.js';
import { chop, clang, slap } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { bar } from '../seating.js';

const [WHITE, GREEN, CRUST, CRUMB, PAPER] = [0xf6f3ea, 0x2f5a44, 0xd9a050, 0xf3e2b8, 0xfbfaf4];
const BLOCK = Object.freeze({ x: 1.75, y: 0.945, z: 4.25 });
/** A slab on its paper, with holes where the fingers went in and whatever goes on top. */
const slabs = (top: number, ...bits: Part[]): Part[] => [
  tray(0.34, 0.24, PAPER, { lift: 0.008, lining: 0xf0ede2 }),
  slab(-0.06, 0, 0.15, 0.18, 0.045, CRUST, { top, n: 3 }),
  slab(0.09, 0.01, 0.1, 0.17, 0.045, CRUST, { top, n: 2, yaw: 0.12 }),
  ...bits,
];

export const RESTAURANT: Restaurant = {
  tagline: 'Focaccia. If you wanted something else, you wanted another shop.',
  hours: [8 * 60, 13 * 60],
  front: { body: WHITE, trim: GREEN, door: GREEN, awning: null, posts: 0, planters: false, bare: true, sign: { ink: '#2f5a44', ground: '#f6f3ea' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [5.6, 6.6, 3.4],
    walls: { hex: WHITE },
    back: { region: 'brick', hex: 0xc4694a },
    floor: { region: 'tile', hex: 0xe6e2d8, tile: 1.1 },
    ceiling: 0xf6f3ea,
    ambient: [0.72, 0.72, 0.7],
    shade: null,
    lamps: [
      [0, 3, 2.2, 3.4, 0.6, [0.95, 0.98, 1]],
      [0.5, 1, 5.9, 1.5, 0.7, [1, 0.55, 0.25]],
    ],
  },
  counter: { x: -1, z: 3.3 },
  pass: { x: 0.85, z: 3.3 },
  waiter: { id: 'nimby', says: ['We open at eight. We close when it is gone. It is going.', 'Plain, onion, olive, rosemary, pizza, raisin. That was the tour.', 'My father wrapped it like this. So did the string.'] }, // prettier-ignore
  staff: [{ id: 'office8', x: -1, z: 5, headingRad: Math.PI, says: ['Same oven since 1911. We have changed the bread, daily.', 'No, we do not deliver. You are the delivery.'] }], // prettier-ignore
  guests: [
    { id: 'tourist', x: -1.84, z: 1.45 - 2 / 3, headingRad: -Math.PI / 2, seated: true, says: ['I flew eleven hours and got the last onion one. Worth it.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Rosemary focaccia', line: 'Oil, salt, rosemary, a hundred years.', price: 7, parts: slabs(CRUMB, strewn(0, 0, 0.09, 0x4a6a3a, 0.06, 9)) }, // prettier-ignore
    { name: 'Onion focaccia', line: 'Bring one to a meeting. The meeting is over.', price: 7, parts: slabs(0xf0dba6, strewn(0, 0, 0.1, 0x6f9a44, 0.06, 14), strewn(0, 0, 0.09, 0xfaf6ea, 0.062, 8)) }, // prettier-ignore
    { name: 'Pizza focaccia', line: 'Not pizza. It has merely met a tomato.', price: 8, parts: slabs(0xc23b22, strewn(0, 0, 0.09, 0x6f9a44, 0.06, 8)) }, // prettier-ignore
    { name: 'Black olive focaccia', line: 'One olive per dimple. There is a system.', price: 8, parts: slabs(CRUMB, strewn(0, 0, 0.095, 0x2a2230, 0.062, 12)) }, // prettier-ignore
    { name: 'Raisin focaccia', line: 'Breakfast, according to people who are ninety.', price: 7, parts: slabs(0xe9c27a, strewn(0, 0, 0.09, 0x4a2430, 0.062, 11), strewn(0, 0, 0.08, 0xffffff, 0.065, 9)) }, // prettier-ignore
    { name: 'Espresso', line: 'From next door. Do not ask how it got here.', price: 3, wide: 0.08, sips: true, steams: true, parts: [cup(0, 0, 0x2a150c, 0xfaf6ea, 0.03), heap(0.06, 0.02, 0.014, 0xfaf6ea, { n: 1 }), ...glass(-0.08, -0.02, 0.022, 0.07, 0xdcebf0)] }, // prettier-ignore
  ],
  art: {
    // The shop, a hundred years ago, with the same queue in front of it.
    mural: cutouts('#d9c4a0', [
      ['#c4ab82', 'M0 118h256v42H0z'],
      ['#efe2c6', 'M40 24h176v96H40z'],
      ['#6b4a34', 'M34 18h188v10H34zM52 52h44v52H52zM160 52h44v52h-44zM112 52h32v68h-32z'],
      ['#f6ecd2', 'M56 56h36v30H56zM164 56h36v30h-36zM117 57h22v32h-22zM58 34h140v10H58z'],
      ['#b98a52', 'M60 78h12v8H60zM76 74h12v12H76zM168 76h28v10h-28z'],
      ['#4a3426', `${[22, 74, 100, 176, 206].map((x, i) => `${dot(x, 100 - (i % 2) * 5, 6)}M${String(x - 8)} ${String(142)}V${String(113 - (i % 2) * 5)}q8-8 16 0v29zM${String(x - 8)} ${String(96 - (i % 2) * 5)}h16v-3h-3v-5h-10v5h-3z`).join('')}`], // prettier-ignore
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1,
        4.25,
        2.8,
        { front: { region: 'wood', hex: 0xc9b08a }, top: 0xe9e6df, till: 0.95 },
        (y) => {
          // prettier-ignore
          // Sheets of it as they came out of the oven, and there are fewer every minute.
          [[-0.95, CRUMB], [-0.35, 0xc23b22], [0.25, 0xe9c27a]].forEach(([x = 0, hex = 0], i) => {
          for (let k = 0; k < 3 - i; k += 1) b.box(x, y + k * 0.055, 0, 0.52, 0.045, 0.42, { hex: CRUST });
          b.box(x, y + (2 - i) * 0.055 + 0.045, 0, 0.48, 0.006, 0.38, { hex });
          for (let k = 0; k < 12; k += 1) b.tin(x - 0.18 + (k % 4) * 0.12, y + (2 - i) * 0.055 + 0.05, -0.12 + Math.floor(k / 4) * 0.12, 0.016, 0.02, 0.003, { hex: CRUST }, { sides: 6 }); // prettier-ignore
        });
        },
      );
      // The block it is cut and wrapped on, a roll of white paper, and the string overhead.
      const { x, y, z } = BLOCK;
      b.box(x, 0, z, 1.5, y - 0.05, 0.8, { region: 'wood', hex: 0xc9b08a });
      b.box(x, y - 0.05, z, 1.56, 0.05, 0.86, { region: 'wood', hex: 0xf0d8ac });
      kit.solid(x - 0.78, z - 0.43, x + 0.78, z + 0.43, 1);
      b.at(x, y + 0.02, z + 0.3, 0, () => { b.box(0, 0, 0, 0.7, 0.13, 0.13, { hex: PAPER }); b.box(0, 0.04, 0, 0.84, 0.05, 0.05, { hex: 0x3a3634 }); }); // prettier-ignore
      b.tin(x + 0.55, 1.85, z, 0.05, 0.12, 0.16, { hex: 0xf3ead6 }, { sides: 10 });
      b.box(x + 0.55, 2, z, 0.012, 1.4, 0.012, { hex: 0x3a3634 });
      // An oven with a door like a safe, in a wall as old as the shop.
      kit.onWall('back', () => {
        b.box(-0.5, 0.75, 0.06, 1.7, 1, 0.12, { hex: 0x2c2a2b });
        b.box(-0.5, 0.95, 0.13, 1.3, 0.5, 0.04, { hex: 0x4a4442 });
        b.box(-0.5, 1.02, 0.16, 1.1, 0.3, 0.01, { hex: 0xff8a34, glow: 1.2 });
        b.box(-0.5, 1.5, 0.17, 0.9, 0.035, 0.035, { hex: 0xb4bcc0 });
        shelf(b, 1.55, 1.3, 1.7, 0xc9b08a);
        for (let i = 0; i < 4; i += 1) b.box(1 + i * 0.36, 1.3, 0.13, 0.31, 0.12 + (i % 2) * 0.08, 0.2, { hex: PAPER }); // prettier-ignore
        for (const x2 of [0.6, 0.72]) b.box(x2, 0.3, 0.06, 0.035, 2.4, 0.03, { region: 'wood', hex: 0xf0d8ac }); // prettier-ignore
      });
    },
    (kit) => {
      const { b } = kit;
      for (const side of [-1, 1] as const) bar(kit, { x: side * 2.48, z: 1.45, long: 2, along: 'z', side: side === 1 ? -1 : 1, front: { hex: WHITE }, top: { region: 'wood', hex: 0xf0d8ac }, stool: GREEN, seats: 3, deep: 0.56 }); // prettier-ignore
      tube(kit, 0, 2.2, 2.2);
      kit.onWall('west', () => {
        framed(kit, 1.75, 1.35, 'mural', 1.7, 1.06, 0x3a2a20);
        framed(kit, 0, 1.4, 'menu', 1.2, 0.75, GREEN);
      });
      kit.onWall('east', () => {
        // The board. It gets shorter in the course of the morning.
        b.box(-1.7, 1.2, 0.015, 1.4, 1.3, 0.03, { hex: 0x24302a });
        b.box(-1.7, 2.28, 0.04, 0.7, 0.09, 0.01, { hex: 0xf6f3ea });
        for (let i = 0; i < 6; i += 1) {
          b.box(-2.02 + (i % 2) * 0.05, 2.08 - i * 0.14, 0.04, 0.55 - (i % 3) * 0.1, 0.05, 0.01, { hex: 0xdfe6da }); // prettier-ignore
          if (i > 1) b.box(-1.95, 2.1 - i * 0.14, 0.05, 0.85, 0.014, 0.01, { hex: 0xe05a44 });
        }
        framed(kit, 0.2, 1.35, 'poster', 0.8, 1.07, GREEN);
      });
    },
  ],
  // Cut, wrap, string. It takes four seconds and thirty years.
  show: (stage) => {
    const { x, y, z } = BLOCK;
    const at = (name: string, build: Parameters<typeof loose>[3]) => loose(stage, name, [x - 0.1, y, z - 0.14], build); // prettier-ignore
    const half = (name: string, side: number) => at(name, (b) => { b.box(side * 0.105, 0, 0, 0.2, 0.045, 0.28, { hex: CRUST }); b.box(side * 0.105, 0.045, 0, 0.185, 0.005, 0.26, { hex: CRUMB }); for (let i = 0; i < 6; i += 1) b.tin(side * (0.055 + (i % 2) * 0.09), 0.048, -0.08 + Math.floor(i / 2) * 0.08, 0.012, 0.016, 0.003, { hex: 0x4a6a3a }, { sides: 5 }); }); // prettier-ignore
    const [left, right] = [half('left', -1), half('right', 1)];
    const knife = at('knife', (b) => { b.box(0, 0, 0.02, 0.006, 0.055, 0.34, { hex: 0xb4bcc0 }); b.box(0, 0.01, -0.2, 0.025, 0.035, 0.13, { hex: 0x2c2a2b }); }); // prettier-ignore
    const parcel = at('parcel', (b) => { b.box(0, 0, 0, 0.44, 0.07, 0.3, { hex: PAPER }); b.box(0, 0.07, 0.02, 0.4, 0.006, 0.12, { hex: 0xe4e0d2 }); }); // prettier-ignore
    const string = at('string', (b) => { b.box(0, 0, 0, 0.448, 0.084, 0.012, { hex: 0xc0392b }); b.box(0, 0, 0, 0.012, 0.084, 0.308, { hex: 0xc0392b }); for (const side of [-1, 1]) b.at(side * 0.03, 0.084, 0, side * 0.5, () => { b.box(0, 0, 0, 0.055, 0.02, 0.014, { hex: 0xc0392b }); }); }); // prettier-ignore
    return pastime(stage, {
      x: x - 0.1,
      z: z - 0.9,
      turns: [
        { prompt: 'to cut it', sound: chop, gain: 0.7, lastsS: 0.8 },
        { prompt: 'to wrap it', sound: slap, gain: 0.4, lastsS: 0.9 },
        { prompt: 'to tie the string', sound: () => clang(880, 0.9), gain: 0.25, lastsS: 4 },
      ],
      pose: (done, sinceS) => {
        const stroke = done === 1 ? Math.min(1, sinceS / 0.3) : 0;
        const apart = done === 1 ? ease((sinceS - 0.2) / 0.3) * 0.025 : 0;
        left.see(done < 2);
        right.see(done < 2);
        left.to(-apart, 0, 0);
        right.to(apart, 0, 0);
        knife.see(done < 2);
        knife.to(stroke === 0 || stroke === 1 ? 0.4 : 0, stroke === 0 || stroke === 1 ? 0 : 0.18 * (1 - stroke), 0); // prettier-ignore
        const folds = done === 2 ? ease(sinceS / 0.4) : 1;
        // Tied, it slides away over the wood, and the next sheet is there.
        const goes = done === 3 ? ease((sinceS - 2) / 0.8) : 0;
        parcel.see(done >= 2 && goes < 1, 1 + (1 - folds) * 0.35, 0.3 + folds * 0.7);
        parcel.to(goes * 0.5, 0, goes * 0.2);
        string.see(done === 3 && goes < 1);
        string.to(goes * 0.5, (1 - ease(sinceS / 0.3)) * 0.5, goes * 0.2);
      },
    });
  },
};
