/** Brenda's French Soul Food, 652 Polk: New Orleans in the Tenderloin, under a cloud of sugar. */

import { balls, bowl, glass, heap, plate, round, soup, strewn, tray, wedge, type Part } from '../dish.js'; // prettier-ignore
import { counterAt, framed, globe, hatch, jars, shelf } from '../fittings.js';
import { slap } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { bar, tableFor } from '../seating.js';

const [BLACK, CREAM, BRASS, OLIVE, DOUGH, SUGAR] = [0x1f1f21, 0xf4ecd8, 0xc79a4c, 0x6a7340, 0xd9963c, 0xffffff]; // prettier-ignore
const PLATTER = Object.freeze({ x: 2.05, y: 0.96, z: 6.8 });
/** Four pillows. The sugar is not a topping, it is weather. */
const beignets = (inside: number): Part[] => [
  plate(0.17, CREAM, BLACK),
  balls(0, 0, 3, 0.05, DOUGH, { ring: 0.07, flat: 0.8 }),
  balls(0, 0, 1, 0.05, DOUGH, { y: 0.06, flat: 0.8, tip: inside }),
  strewn(0, 0, 0.12, SUGAR, 0.09, 16),
];

export const RESTAURANT: Restaurant = {
  tagline: 'Do not wear black. Do not inhale. Do not share.',
  hours: [8 * 60, 21 * 60],
  front: { body: BLACK, trim: BRASS, door: 0x7a2a20, awning: null, posts: 2, planters: true, sign: { ink: '#e6c27a', ground: '#1f1f21' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [7, 9.4, 3.6],
    walls: { region: 'brick', hex: 0xb0604a },
    dado: { region: 'wood', hex: BLACK, h: 1.25 },
    floor: { region: 'wood', hex: 0x6b4630, tile: 0.9 },
    ceiling: 0x2b2a2a,
    ambient: [0.44, 0.4, 0.36],
    shade: null,
    lamps: [[-1.6, 2.3, 2, 3, 0.75, [1, 0.86, 0.62]], [1.6, 2.3, 2, 3, 0.75, [1, 0.86, 0.62]], [-1.6, 2.3, 4.6, 3, 0.75, [1, 0.86, 0.62]], [1.6, 2.3, 4.6, 3, 0.7, [1, 0.86, 0.62]], [1.4, 2.2, 7.2, 2.8, 0.75]], // prettier-ignore
  },
  counter: { x: -1.5, z: 6.4 },
  pass: { x: 0.45, z: 6.5 },
  waiter: { id: 'barista', says: ['Baby, you are too thin for that jacket.', 'Grits first. Decisions after.', 'If you cough, cough away from the beignets.'] }, // prettier-ignore
  staff: [{ id: 'office12', x: -1.5, z: 8.2, headingRad: Math.PI, says: ['One of the four has crawfish in it. Good luck.', 'More sugar. No. More.'] }], // prettier-ignore
  guests: [
    { id: 'lab1', x: -1.55, z: 2.1 - 0.67, headingRad: 0, seated: true, says: ['I came in black. I leave in grey.'] }, // prettier-ignore
    { id: 'busDriver', x: 0.55, z: 4.2 + 0.67, headingRad: Math.PI, seated: true, says: ['My route goes past here. Today it goes to here.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Beignet flight', line: 'Plain, chocolate, apple, crawfish. Take-off in icing sugar.', price: 16, parts: beignets(0x5a3018) }, // prettier-ignore
    { name: 'Crawfish beignets', line: 'A doughnut with a passport and a temper.', price: 15, steams: true, parts: beignets(0xd9502e) }, // prettier-ignore
    { name: 'Shrimp and grits', line: 'Porridge, if porridge had been loved.', price: 21, wide: 0.17, steams: true, parts: [bowl(0.15, 0.055, CREAM, 0xe9dfc4), soup(0.135, 0xf6e3a0, { y: 0.04 }, 3), balls(0, 0, 5, 0.026, 0xf0855a, { ring: 0.06, y: 0.045, long: 1.3, tip: 0xfbd2b8 }), strewn(0, 0, 0.09, 0x4f9a44, 0.07, 8)] }, // prettier-ignore
    { name: 'Gumbo', line: 'The roux was stirred for an hour. So was the cook.', price: 12, wide: 0.15, steams: true, parts: [bowl(0.13, 0.07, BLACK, 0x2f2a28), soup(0.12, 0x6b3418, { y: 0.055 }, 4), heap(0, 0, 0.045, 0xfdfaf0, { y: 0.05, n: 1 }), balls(0, 0, 3, 0.024, 0x9a3a20, { ring: 0.075, y: 0.05 })] }, // prettier-ignore
    { name: 'Fried chicken', line: 'Three pieces, one biscuit, no meetings afterwards.', price: 20, steams: true, parts: [tray(0.34, 0.24, BLACK, { lining: CREAM }), ...[[-0.08, -0.03], [0.02, 0.04], [0.07, -0.05]].map(([x = 0, z = 0]) => balls(x, z, 1, 0.05, 0xb5682a, { flat: 0.8, long: 1.4, tip: 0xd98f42 })), round(-0.1, 0.06, 0.036, 0xe9bf78, { n: 2, t: 0.022 })] }, // prettier-ignore
    { name: 'Watermelon tea', line: 'Sweet. Then sweeter. Then you.', price: 5, wide: 0.1, sips: true, parts: [...glass(0, 0, 0.04, 0.14, 0xe0563c, { straw: BLACK }), wedge(0.045, 0.02, 0xe6485a)] }, // prettier-ignore
  ],
  art: {
    // A balcony, a moon, and a trombone from the window over it.
    mural: cutouts('#24304a', [
      ['#f6e3a0', dot(206, 34, 17)],
      ['#7a3a2c', 'M0 40h176v120H0z'],
      ['#2f5a44', 'M18 62h12v50H18zM54 62h12v50H54zM96 62h12v50H96zM132 62h12v50h-12z'],
      ['#f3b95a', 'M30 60h24v52H30zM108 60h24v52h-24z'],
      ['#1a1a1c', 'M0 112h188v5H0zM0 134h188v4H0zM0 34h188v6H0zM180 40h5v120h-5zM88 40h4v120h-4z'],
      ['#1a1a1c', [...Array(15).keys()].map((i) => `M${String(4 + i * 12)} 116h2v20h-2zM${String(i * 12)} 124h10v2h-10z`).join('')], // prettier-ignore
      ['#1a1a1c', `${dot(120, 78, 8)}M110 112q0-28 10-28t12 28z`],
      ['#d8ab4e', 'M124 80l66-14v-3l-66 13zM150 80l46-9 18-14v28l-18-9-46 8z'],
      [
        '#f4ecd8',
        `${dot(222, 78, 4)}M225 78V58l12 4v4l-9-3v15z${dot(236, 100, 4)}M239 100V80h3v20z`,
      ],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.5,
        7.35,
        3,
        { front: { region: 'wood', hex: BLACK }, top: CREAM, till: 1.1 },
        (y) => {
          // prettier-ignore
          // Hot sauces, in the order of regret.
          [OLIVE, BRASS, 0xd9502e, 0x9a1f1c].forEach((hex, i) => { b.tin(-1.05 + i * 0.13, y, 0.05, 0.03, 0.03, 0.12, { hex }, { sides: 7 }); b.tin(-1.05 + i * 0.13, y + 0.12, 0.05, 0.03, 0.012, 0.07, { hex }, { sides: 7 }); }); // prettier-ignore
          // Biscuits under glass that nobody ever has to dust.
          b.tin(0.1, y, 0, 0.05, 0.15, 0.09, { hex: BRASS }, { sides: 10 });
          for (let i = 0; i < 6; i += 1) b.tin(0.1 + Math.sin(i * 1.05) * 0.08, y + 0.09, Math.cos(i * 1.05) * 0.08, 0.045, 0.04, 0.06, { hex: 0xe9bf78 }, { sides: 8, top: { hex: DOUGH } }); // prettier-ignore
        },
      );
      hatch(kit, -1.7, 1.5, BRASS, 1.2);
      const { x, y, z } = PLATTER;
      b.box(x, 0, z + 0.12, 1.7, y - 0.05, 0.92, { region: 'wood', hex: BLACK });
      b.box(x, y - 0.05, z + 0.12, 1.76, 0.05, 0.98, { hex: CREAM });
      for (let i = 0; i < 3; i += 1) b.tin(x + 0.62, y + i * 0.05, z + 0.3, 0.12, 0.17, 0.045, { hex: CREAM }, { sides: 12 }); // prettier-ignore
      kit.solid(x - 0.88, z - 0.38, x + 0.88, z + 0.62, 1);
      kit.onWall('back', () => { shelf(b, -1.7, 1.75, 2.1, BRASS); jars(b, -1.7, 1.75, 0.13, 1.9, 7, [0xa8283c, OLIVE, BRASS, 0xf0a03c], { h: 0.2, lid: BLACK }); }); // prettier-ignore
    },
    (kit) => {
      const { b } = kit;
      for (const [x, z] of [
        [-1.55, 2.1],
        [0.55, 2.1],
        [-1.55, 4.2],
        [0.55, 4.2],
      ] as const) {
        // prettier-ignore
        tableFor(kit, x, z, 'ns', { w: 0.82, d: 0.72, chair: BLACK, top: CREAM });
        b.tin(x + 0.26, 0.757, z - 0.2, 0.03, 0.035, 0.12, { hex: 0x9a1f1c }, { sides: 7 });
      }
      // The wall bar, for those who came alone and want to watch the street for the rest of it.
      bar(kit, { x: 2.95, z: 3.4, long: 3.6, along: 'z', side: -1, front: { region: 'wood', hex: BLACK }, top: { hex: CREAM }, stool: 0x7a2a20, seats: 4, deep: 0.5 }); // prettier-ignore
      kit.onWall('west', () => {
        // One mirror as long as the wall, so that the queue can see itself waiting.
        b.box(1.2, 1.5, 0.03, 4.2, 1.25, 0.05, { hex: BLACK });
        b.box(1.2, 1.57, 0.06, 4.06, 1.11, 0.01, { hex: 0x8a8f92, glow: 0.12 });
        for (let i = 0; i < 5; i += 1) b.at(-0.5 + i * 0.85, 1.75, 0.07, 0, () => { b.quad([-0.05, -0.15, 0], [0.06, -0.15, 0], [0.32, 0.85, 0], [0.21, 0.85, 0], { hex: 0xaab0b3 }); }); // prettier-ignore
        for (const x of [0, 1.2, 2.4]) b.box(x, 1.5, 0.07, 0.05, 1.25, 0.03, { hex: BLACK });
        framed(kit, -2.3, 1.5, 'menu', 1.3, 0.81, BRASS);
      });
      kit.onWall('east', () => { framed(kit, -1.3, 1.55, 'mural', 2.1, 1.31, BRASS); framed(kit, -3.6, 1.55, 'poster', 0.8, 1.07, BRASS); framed(kit, 0.6, 1.55, 'posterTwo', 0.8, 1.07, BRASS); }); // prettier-ignore
      for (const [x, z] of [[-1.55, 2.1], [0.55, 2.1], [-1.55, 4.2], [0.55, 4.2], [-1.5, 6.9]] as const) globe(kit, x, 2.55, z, 0.15, 0xffe9bd, BRASS); // prettier-ignore
      kit.plant(-3.05, 6.1, 1.5, 0x7a2a20);
    },
  ],
  // The sieve. It does not stop when it is enough; it stops when one cannot see any more.
  show: (stage) => {
    const { x, y, z } = PLATTER;
    const at = [x - 0.15, y, z - 0.05] as const;
    stage.piece('platter', (b) => { b.tin(0, 0, 0, 0.2, 0.27, 0.025, { hex: BLACK }, { sides: 16 }); for (let i = 0; i < 7; i += 1) { const [r, turn] = i === 6 ? [0, 0] : [0.15, i * 1.047]; b.at(Math.sin(turn) * r, i === 6 ? 0.075 : 0.025, Math.cos(turn) * r, turn, () => { b.tin(0, 0, 0, 0.055, 0.08, 0.04, { hex: 0xb9742c }, { sides: 7 }); b.tin(0, 0.04, 0, 0.08, 0.045, 0.04, { hex: DOUGH }, { sides: 7 }); }); } }, ...at); // prettier-ignore
    const layers = [0, 1, 2].map((layer) =>
      loose(stage, `sugar${String(layer)}`, [...at], (b) => {
        // prettier-ignore
        for (let i = 0; i < 7; i += 1) {
        const [r, turn] = i === 6 ? [0, 0] : [0.15, i * 1.047];
        const [px, pz, top] = [Math.sin(turn) * r, Math.cos(turn) * r, i === 6 ? 0.155 : 0.105];
        if (layer < 2) b.tin(px, top - 0.005 + layer * 0.012, pz, 0.055 + layer * 0.012, 0.035, 0.016 + layer * 0.01, { hex: SUGAR }, { sides: 7 }); // prettier-ignore
        else b.tin(px, 0.03, pz, 0.12, 0.05, 0.16 + (i === 6 ? 0.07 : 0), { hex: SUGAR }, { sides: 9 });
      }
      }),
    );
    const sieve = loose(stage, 'sieve', [...at], (b) => { b.tin(0, 0, 0, 0.05, 0.1, 0.07, { hex: 0xb4bcc0 }, { sides: 12, top: { hex: SUGAR } }); b.box(0.21, 0.05, 0, 0.24, 0.02, 0.025, { hex: BLACK }); }); // prettier-ignore
    const flakes = loose(stage, 'flakes', [...at], (b) => { for (let i = 0; i < 26; i += 1) b.box(Math.sin(i * 2.4) * 0.028 * Math.sqrt(i), (i % 7) * 0.03, Math.cos(i * 2.4) * 0.028 * Math.sqrt(i), 0.008, 0.012, 0.008, { hex: SUGAR, glow: 0.3 }); }); // prettier-ignore
    const tap = { prompt: 'to sugar them', sound: slap, gain: 0.35, lastsS: 0.7 };
    return pastime(stage, {
      x: x - 0.1,
      z: z - 0.95,
      turns: [tap, { ...tap, prompt: 'to add more' }, { ...tap, prompt: 'to add more than that', lastsS: 4 }], // prettier-ignore
      took: (done) => {
        for (let i = 0; i < done * 2; i += 1) stage.puff(at[0], y + 0.2, at[2], 0.14, 0.25 + done * 0.05); // prettier-ignore
      },
      pose: (done, sinceS) => {
        layers.forEach((layer, i) => { layer.see(done > i, 1, ease((sinceS + (done > i + 1 ? 9 : 0)) / 0.6)); }); // prettier-ignore
        const busy = done > 0 && sinceS < 0.7;
        sieve.see(true);
        sieve.to(busy ? Math.sin(sinceS * 40) * 0.03 : 0.3, busy ? 0.36 : 0.1, busy ? 0 : 0.12);
        flakes.see(busy);
        flakes.to(0, 0.16 - ((sinceS * 0.9) % 0.12), 0);
      },
    });
  },
};
