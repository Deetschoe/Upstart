/** Kevin's Noodle House, Irving Street: mint walls, wipeable tables, and a bowl for fourteen hours. */

import { balls, bowl, cup, glass, heap, leaf, plate, roll, round, soup, strands, strewn, tray, wedge, type Part } from '../dish.js'; // prettier-ignore
import { condiments, counterAt, framed, jars, pot, shelf, tube } from '../fittings.js';
import { pour } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { tableFor } from '../seating.js';

const [MINT, RED, YELLOW, STEEL_BLUE, RAW, COOKED] = [0xa9dcc4, 0xc9302c, 0xf6c945, 0x9fb4bd, 0xd9344a, 0x8a5a44]; // prettier-ignore
const BOWL = Object.freeze({ x: 1.75, y: 0.96, z: 6.2 });
/** Broth, noodles, and what makes one number on the menu different from the next. */
const pho = (broth: number, ...bits: Part[]): Part[] => [
  bowl(0.14, 0.085, 0xfafaf6, 0xe9ece8),
  soup(0.125, broth, { y: 0.066 }, 3),
  strands(0, 0, 0.085, 0xfaf4e4, { y: 0.05, n: 3 }),
  ...bits,
  strewn(0, 0, 0.09, 0x4f9a44, 0.088, 9),
];

export const RESTAURANT: Restaurant = {
  tagline: 'Fourteen hours in the pot. Ninety seconds to your table. Do the maths.',
  hours: [10 * 60, 20 * 60 + 30],
  front: { body: MINT, trim: 0xfafaf6, door: 0x2f8a6a, awning: [RED, YELLOW], posts: 0, planters: false, sign: { ink: '#f6c945', ground: '#c9302c' }, lettering: 'sans' }, // prettier-ignore
  room: {
    size: [6.1, 8.8, 2.8],
    walls: { hex: MINT },
    dado: { region: 'tile', hex: 0xfafaf6, h: 0.95 },
    floor: { region: 'tile', hex: 0xe2d9c6, tile: 1.8 },
    ceiling: 0xfafaf6,
    ambient: [0.78, 0.8, 0.78],
    shade: null,
    lamps: [[-1.3, 2.4, 2.4, 3.2, 0.5, [0.92, 1, 0.98]], [1.3, 2.4, 2.4, 3.2, 0.5, [0.92, 1, 0.98]], [0, 2.4, 6, 3, 0.5, [0.92, 1, 0.98]]], // prettier-ignore
  },
  counter: { x: -1.3, z: 5.4 },
  pass: { x: 0.35, z: 5.35 },
  waiter: { id: 'funemployed', says: ['Number five. You look like a number five.', 'Smell first. Then sauce. In that order, or my uncle comes out.', 'Your bowl was ready before you were. It always is.'] }, // prettier-ignore
  staff: [{ id: 'office10', x: -1.3, z: 7.15, headingRad: Math.PI, says: ['Who is Kevin? Everybody asks. Kevin is a feeling.', 'The beef goes in raw. The soup does the rest. Watch.'] }], // prettier-ignore
  guests: [
    { id: 'nightCoder', x: -1.9 + 0.67, z: 2, headingRad: -Math.PI / 2, seated: true, says: ['This fixed something in me. I had not filed a ticket.'] }, // prettier-ignore
    { id: 'lab5', x: 1.9, z: 3.7 + 0.67, headingRad: Math.PI, seated: true, says: ['Large. No, the other large.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'No. 1, everything', line: 'Rare, brisket, tendon, tripe. No further questions.', price: 14, wide: 0.17, steams: true, parts: pho(0xb9863f, balls(0.02, 0.02, 5, 0.026, COOKED, { ring: 0.06, y: 0.062, flat: 0.5 }), balls(-0.03, -0.03, 2, 0.026, RAW, { ring: 0.03, y: 0.066, flat: 0.4 })) }, // prettier-ignore
    { name: 'No. 5, rare beef', line: 'It arrives pink. Blink, and it is not.', price: 13, wide: 0.17, steams: true, parts: pho(0xc49348, balls(0, 0.01, 5, 0.03, RAW, { ring: 0.055, y: 0.064, flat: 0.4 })) }, // prettier-ignore
    { name: 'Spicy beef noodle soup', line: 'From Hue. The north and south politely sweat.', price: 14, wide: 0.17, steams: true, parts: pho(0xc4401f, balls(0, 0, 4, 0.028, COOKED, { ring: 0.055, y: 0.062, flat: 0.6 }), wedge(0.06, 0.05, 0x9ccc3c)) }, // prettier-ignore
    { name: 'Summer rolls', line: 'The filling can see you.', price: 8, parts: [plate(0.15, 0xfafaf6, RED), ...[-0.04, 0.04].map((z) => roll(-0.02, z, 0.16, 0.026, 0xf0ece0, { n: 2, end: 0xf0937a, stripe: 0x8fc48a })), cupOf(0.1, 0, 0xa8642c)] }, // prettier-ignore
    { name: 'Broken rice, pork chop', line: 'The rice was an accident. The chop was not.', price: 14, steams: true, parts: [plate(0.17, 0xfafaf6, MINT), heap(-0.05, 0, 0.065, 0xfdfaf0, { n: 2 }), round(0.05, 0.01, 0.065, 0x9a4a22, { n: 2, t: 0.024, long: 1.2, dots: 0x5a2a14 }), balls(-0.05, 0, 1, 0.022, YELLOW, { y: 0.045, flat: 0.5 }), leaf(0.05, 0.03)] }, // prettier-ignore
    { name: 'Iced coffee', line: 'Condensed milk, condensed Tuesday.', price: 5, wide: 0.1, sips: true, parts: [tray(0.12, 0.12, STEEL_BLUE, { lift: 0.004 }), ...glass(0, 0, 0.042, 0.13, 0x5a3520, { foam: 0x9a6a44, straw: RED })] }, // prettier-ignore
  ],
  art: {
    // A calendar from 2009, for the picture. Nobody has the heart.
    mural: cutouts('#bfe6e0', [
      ['#f6c945', dot(44, 38, 16)],
      [
        '#5a9a8a',
        'M20 120Q28 50 48 46Q66 52 70 120zM84 120Q92 30 114 26Q138 34 142 120zM168 120Q176 62 198 58Q220 66 226 120z',
      ],
      ['#3f7a6c', 'M100 120Q104 60 114 26Q138 34 142 120zM190 120Q190 80 198 58Q220 66 226 120z'],
      ['#2f8a9a', 'M0 112h256v48H0z'],
      ['#8a4a2a', 'M120 134h70l-10 14h-50z'],
      ['#c9302c', 'M150 132V72q34 8 36 56zM146 132V82q-24 10-26 46z'],
      ['#8a2018', 'M150 92q22 2 31 14l-31-4zM150 110q26 0 35 10l-35-1z'],
      ['#fafaf6', 'M20 142h50v2H20zM60 150h40v2H60zM200 144h40v2h-40z'],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.3,
        6.35,
        2.8,
        { front: { region: 'tile', hex: 0x4fa88a }, top: 0xf4f1e6, till: 0.95 },
        (y) => {
          // prettier-ignore
          // The cat that waves everybody in and has never once been tipped.
          b.tin(-0.2, y, 0.05, 0.08, 0.1, 0.16, { hex: YELLOW }, { sides: 10 });
          b.tin(-0.2, y + 0.16, 0.05, 0.07, 0.08, 0.11, { hex: YELLOW }, { sides: 10 });
          for (const side of [-1, 1]) { b.tin(-0.2 + side * 0.05, y + 0.26, 0.05, 0.025, 0.004, 0.045, { hex: YELLOW }, { sides: 4 }); b.box(-0.2 + side * 0.03, y + 0.21, 0.126, 0.016, 0.016, 0.006, { hex: 0x24140c }); } // prettier-ignore
          b.box(-0.2, y + 0.14, 0.12, 0.1, 0.03, 0.03, { hex: RED });
          for (let i = 0; i < 8; i += 1) b.tin(-1.2 + (i % 4) * 0.16, y + Math.floor(i / 4) * 0.05, -0.05, 0.05, 0.075, 0.05, { hex: 0xfafaf6 }, { sides: 9 }); // prettier-ignore
        },
      );
      // Pots a person could move into.
      b.box(-0.2, 0, 8.3, 4.6, 0.75, 0.8, { hex: 0xb4bcc0 });
      kit.solid(-2.5, 7.9, 2.1, 8.7, 1);
      for (const [x, hex] of [[-1.9, 0xb9863f], [-0.9, 0xc49348], [0.1, 0xc4401f], [1.1, 0xb9863f]] as const) { pot(b, x, 0.75, 8.3, 0.36, 0.6, 0xaeb8bd, hex); b.tin(x, 0.73, 8.3, 0.22, 0.16, 0.025, { hex: 0x5fa8ff, glow: 1.3 }, { sides: 9 }); } // prettier-ignore
      const { x, y, z } = BOWL;
      b.box(x, 0, z + 0.1, 1.5, y - 0.05, 0.9, { region: 'tile', hex: 0x4fa88a });
      b.box(x, y - 0.05, z + 0.1, 1.56, 0.05, 0.96, { hex: 0xf4f1e6 });
      pot(b, x + 0.45, y, z + 0.12, 0.23, 0.3, 0xaeb8bd, 0xb9863f);
      for (const [dx, hex] of [[-0.55, 0x7fb84a], [-0.32, 0xf3ead6]] as const) { b.tin(x + dx, y, z + 0.35, 0.09, 0.12, 0.06, { hex: STEEL_BLUE }, { sides: 10, top: { hex } }); } // prettier-ignore
      kit.solid(x - 0.78, z - 0.38, x + 0.78, z + 0.58, 1);
    },
    (kit) => {
      const { b } = kit;
      const tops = [YELLOW, 0xfafaf6, 0xf0937a];
      [
        [-1.9, 2],
        [-1.9, 3.9],
        [0, 3],
        [1.9, 1.8],
        [1.9, 3.7],
      ].forEach(([x = 0, z = 0], i) => {
        tableFor(kit, x, z, x === 0 ? 'ns' : 'nse'.replace('e', x < 0 ? 'e' : 'w'), { w: 0.82, d: 0.76, chair: i % 2 === 0 ? RED : 0x3f8a74, top: tops[i % 3] ?? YELLOW }); // prettier-ignore
        condiments(b, x, z, [0x5a1a10, RED, 0x4f8a34, 0xb4bcc0]);
        b.tin(x - 0.18, 0.757, z - 0.12, 0.045, 0.045, 0.13, { hex: 0x3f8a74 }, { sides: 8 });
        for (const dx of [-0.02, 0.01, 0.03]) b.box(x - 0.18 + dx, 0.8, z - 0.12, 0.008, 0.2, 0.008, { region: 'wood', hex: 0xd9a566 }); // prettier-ignore
      });
      for (const z of [2.2, 4.4]) for (const x of [-1.2, 1.2]) tube(kit, x, z, 1.4);
      // The altar on the floor by the wall, with oranges, and a light that is never out.
      b.box(2.8, 0, 5, 0.42, 0.5, 0.55, { hex: RED });
      b.box(2.86, 0.5, 5, 0.3, 0.42, 0.5, { hex: 0xa01f1c });
      b.box(2.72, 0.56, 5, 0.03, 0.3, 0.36, { hex: YELLOW, glow: 0.7 });
      for (let i = 0; i < 4; i += 1) b.tin(2.66, 0.5 + (i === 3 ? 0.07 : 0), 4.92 + (i % 3) * 0.08, 0.04, 0.025, 0.07, { hex: 0xf08a2c }, { sides: 8 }); // prettier-ignore
      kit.solid(2.55, 4.7, 3.05, 5.3, 1);
      kit.onWall('west', () => { framed(kit, 1.3, 1.25, 'mural', 1.7, 1.06, RED); framed(kit, -0.7, 1.3, 'menu', 1.5, 0.94, 0x2f8a6a); }); // prettier-ignore
      kit.onWall('east', () => {
        framed(kit, -2.6, 1.25, 'poster', 0.75, 1, RED);
        framed(kit, -0.6, 1.25, 'posterTwo', 0.75, 1, YELLOW);
        // A clock that is right about the soup.
        b.tin(-1.6, 1.62, 0.03, 0.2, 0.2, 0.01, { hex: 0xfafaf6 }, { sides: 4 });
      });
      kit.onWall('back', () => { shelf(b, -1.4, 1.75, 2, STEEL_BLUE); jars(b, -1.4, 1.75, 0.13, 1.8, 8, [YELLOW, 0x6b3a22, 0xf3ead6, RED], { h: 0.2, lid: RED }); shelf(b, 1.4, 1.75, 2.2, STEEL_BLUE); for (let i = 0; i < 6; i += 1) b.tin(0.55 + i * 0.34, 1.75, 0.13, 0.07, 0.13, 0.1 + (i % 2) * 0.06, { hex: 0xfafaf6 }, { sides: 9 }); }); // prettier-ignore
      kit.plant(-2.75, 5.1, 1.4, YELLOW);
    },
  ],
  moving: [
    {
      name: 'fan',
      at: [0, 2.45, 3.1],
      build: (b) => {
        b.tin(0, 0, 0, 0.06, 0.08, 0.3, { hex: 0x8d9698 }, { sides: 8 });
        for (let i = 0; i < 4; i += 1) b.at(0, 0.05, 0, (i * Math.PI) / 2, () => { b.box(0.42, 0, 0, 0.68, 0.02, 0.15, { hex: 0xfafaf6 }); }); // prettier-ignore
      },
      turn: (seconds) => [0, seconds * 5, 0],
    },
  ],
  // The ladle, held high, and the beef going from red to brown under it.
  show: (stage) => {
    const { x, y, z } = BOWL;
    const at = [x - 0.15, y, z - 0.08] as const;
    stage.piece('big-bowl', (b) => { b.tin(0, 0, 0, 0.09, 0.19, 0.12, { hex: 0xfafaf6 }, { sides: 14, top: { hex: 0xe9ece8 } }); strands(0, 0, 0.13, 0xfaf4e4, { y: 0.12, n: 1 }).build(b, 0); }, ...at); // prettier-ignore
    const slices = (name: string, hex: number) => loose(stage, name, [at[0], at[1] + 0.155, at[2]], (b) => { for (let i = 0; i < 6; i += 1) b.tin(Math.sin(i * 1.05) * 0.075, (i % 2) * 0.006, Math.cos(i * 1.05) * 0.075, 0.05, 0.045, 0.01, { hex }, { sides: 9 }); }); // prettier-ignore
    const [raw, cooked] = [slices('raw', RAW), slices('cooked', COOKED)];
    const broth = loose(stage, 'broth', [at[0], at[1] + 0.12, at[2]], (b) => { b.tin(0, 0, 0, 0.175, 0.18, 0.036, { hex: 0xb9863f }, { sides: 14 }); }); // prettier-ignore
    const herbs = loose(stage, 'herbs', [at[0], at[1] + 0.175, at[2]], (b) => { for (let i = 0; i < 12; i += 1) b.box(Math.sin(i * 2.4) * 0.036 * Math.sqrt(i), 0, Math.cos(i * 2.4) * 0.036 * Math.sqrt(i), 0.022, 0.012, 0.014, { hex: 0x4f9a44 }); }); // prettier-ignore
    const ladle = loose(stage, 'ladle', [at[0], at[1], at[2]], (b) => { b.tin(0, 0, 0, 0.05, 0.075, 0.06, { hex: 0xb4bcc0 }, { sides: 10, top: { hex: 0xb9863f } }); b.box(0.2, 0.06, 0.06, 0.34, 0.014, 0.02, { hex: 0xb4bcc0 }); }); // prettier-ignore
    const stream = loose(stage, 'stream', [at[0], at[1] + 0.16, at[2]], (b) => { b.box(0, 0, 0, 0.022, 0.4, 0.022, { hex: 0xc99a52 }); }); // prettier-ignore
    return pastime(stage, {
      x: x - 0.1,
      z: z - 0.95,
      turns: [
        { prompt: 'to pour the broth', sound: pour, gain: 0.8, lastsS: 4.2 },
        { prompt: 'to add the herbs', sound: pour, gain: 0.3, lastsS: 5 },
      ],
      pose: (done, sinceS) => {
        const wet = done === 0 ? 0 : done === 1 ? ease((sinceS - 0.4) / 1.5) : 1;
        const isEnd = done === 2 && sinceS > 4;
        const browned = done === 1 ? sinceS > 3 : done === 2;
        broth.see(wet > 0 && !isEnd, 0.8 + wet * 0.2, 0.2 + wet * 0.8);
        raw.see(!browned || isEnd);
        cooked.see(browned && !isEnd);
        herbs.see(done === 2 && !isEnd);
        herbs.to(0, (1 - ease(sinceS / 0.3)) * 0.25, 0);
        const held = done === 1 ? ease(sinceS / 0.35) * ease((2.6 - sinceS) / 0.4) : 0;
        ladle.see(true);
        ladle.to(0.6 * (1 - held), 0.36 * (1 - held) + held * 0.52, 0.2 * (1 - held));
        ladle.mesh.rotation.x = -held * 0.6;
        stream.see(done === 1 && sinceS > 0.35 && sinceS < 2.1);
        if (wet > 0 && !isEnd && Math.random() < 0.16)
          stage.puff(at[0], y + 0.25, at[2], 0.11, 0.22);
      },
    });
  },
};

function cupOf(x: number, z: number, hex: number): Part {
  return cup(x, z, hex)[1] ?? soup(0.03, hex);
}
