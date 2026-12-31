/** Boudin at the Wharf: sourdough from a mother of 1849, soup in a loaf, and a crocodile. */

import { balls, bowl, cup, fold, heap, plate, roll, round, soup, strewn, tray, type Part } from '../dish.js'; // prettier-ignore
import { counterAt, framed, globe, shelf } from '../fittings.js';
import { pour, slap } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { PlaceBuilder } from '../../place-builder.js';
import type { Restaurant } from '../restaurant.js';
import { bar, tableFor } from '../seating.js';

const [NAVY, CREAM, CRUST, DARK, GOLD] = [0x24344f, 0xf4ead2, 0xc98a3f, 0x8a5426, 0xe0ae52];
const CROCK = Object.freeze({ x: -3, y: 0.55, z: 5 });
/** A loaf with its top cut off, and the soup that takes the place of what was in it. */
const loaf = (inside: number, ...bits: Part[]): Part[] => [
  tray(0.32, 0.26, NAVY, { lift: 0.012, lining: 0xfaf6ea }),
  bowl(0.1, 0.085, CRUST, CREAM, {}),
  soup(0.085, inside, { y: 0.08 }, 4),
  ...bits,
  round(0.12, 0.05, 0.045, CRUST, { t: 0.03, n: 1, dots: DARK }),
];

/** Animals, baked. They look at whoever is thinking about ordering one. */
function beast(
  b: PlaceBuilder,
  kind: 'bear' | 'crab' | 'crocodile' | 'turtle',
  x: number,
  y: number,
  z: number,
  k = 1,
): void {
  // prettier-ignore
  const part = (dx: number, dz: number, r: number, h: number, hex = CRUST): void => b.tin(x + dx * k, y, z + dz * k, r * k, r * 0.7 * k, h * k, { hex }, { sides: 9 }); // prettier-ignore
  const eyes = (dx: number, dz: number, h: number): void => { for (const side of [-1, 1]) b.box(x + (dx + side * 0.03) * k, y + h * k, z + dz * k, 0.018 * k, 0.018 * k, 0.018 * k, { hex: 0x24140c }); }; // prettier-ignore
  if (kind === 'crocodile') {
    for (let i = 0; i < 9; i += 1) part(i * 0.1 - 0.4, Math.sin(i * 0.9) * 0.03, 0.035 + Math.sin(((i + 1) / 10) * Math.PI) * 0.06, 0.09); // prettier-ignore
    for (let i = 1; i < 8; i += 1) b.tin(x + (i * 0.1 - 0.4) * k, y + 0.085 * k, z, 0.025 * k, 0.004, 0.04 * k, { hex: DARK }, { sides: 4 }); // prettier-ignore
    for (const [dx, dz] of [[-0.2, 0.11], [0.15, 0.11], [-0.2, -0.11], [0.15, -0.11]] as const) part(dx, dz, 0.04, 0.05); // prettier-ignore
    for (const side of [-1, 1]) b.box(x + 0.3 * k, y + 0.09 * k, z + side * 0.03 * k, 0.02 * k, 0.03 * k, 0.02 * k, { hex: 0x24140c }); // prettier-ignore
    return;
  }
  part(0, 0, 0.16, 0.13);
  if (kind === 'crab') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) part(side * 0.2, -0.06 + i * 0.07, 0.03, 0.05, DARK);
      part(side * 0.17, 0.19, 0.06, 0.08);
      part(side * 0.12, 0.24, 0.03, 0.06, DARK);
    }
    return eyes(0, 0.1, 0.13);
  }
  part(0, 0.18, 0.08, 0.1);
  eyes(0, 0.23, 0.09);
  for (const [dx, dz] of [[-0.14, 0.12], [0.14, 0.12], [-0.13, -0.12], [0.13, -0.12]] as const) part(dx, dz, 0.05, 0.06); // prettier-ignore
  if (kind === 'bear') for (const side of [-1, 1]) part(side * 0.06, 0.17, 0.028, 0.14, DARK);
  else for (let i = 0; i < 5; i += 1) b.box(x + (i * 0.06 - 0.12) * k, y + 0.125 * k, z, 0.012 * k, 0.012, 0.2 * k, { hex: DARK }); // prettier-ignore
}

export const RESTAURANT: Restaurant = {
  tagline: 'The dough is older than the bridge, and fed more often than you.',
  hours: [9 * 60, 21 * 60],
  front: { body: NAVY, trim: GOLD, door: 0x7a3a24, awning: [NAVY, CREAM], posts: 2, planters: true, sign: { ink: '#e0ae52', ground: '#24344f' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [9.4, 9.6, 4],
    walls: { region: 'brick', hex: 0xb96a4a },
    dado: { hex: CREAM, h: 1 },
    back: { region: 'tile', hex: CREAM },
    floor: { region: 'wood', hex: 0xb98a5a, tile: 1.6 },
    ceiling: 0x2c2a2b,
    ambient: [0.6, 0.55, 0.48],
    shade: NAVY,
    lamps: [[-2.6, 2.4, 2.2, 3.2, 0.7], [2.6, 2.4, 2.2, 3.2, 0.7], [0, 2.4, 4, 3, 0.6], [1.6, 2.2, 6.6, 3, 0.75], [1, 1.2, 9, 1.8, 0.7, [1, 0.6, 0.3]]], // prettier-ignore
  },
  counter: { x: 1.4, z: 5.85 },
  pass: { x: -1.6, z: 5.9 },
  waiter: { id: 'fogWatcher', says: ['Eat the soup, then eat the bowl. We have no dishwasher. We have never needed one.', 'The sour is not a flavour. It is a tenant. Since 1849.', 'A gull took a crocodile yesterday. We are all still processing it.'] }, // prettier-ignore
  staff: [
    { id: 'office3', x: 1.4, z: 7.75, headingRad: Math.PI, says: ['In the fire of 1906 she was carried out in a bucket. The dough, not my aunt.', 'Go and feed her, over there. Then push her down. She likes to be told.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'tourist', x: 2.8, z: 2.1 - 0.67, headingRad: 0, seated: true, says: ['I ate the plate. Nobody stopped me. I love this country.'] }, // prettier-ignore
    { id: 'biohacker', x: -2.8 + 0.67, z: 2.1, headingRad: -Math.PI / 2, seated: true, says: ['A 177-year-old culture. I would kill for those retention numbers.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Clam chowder in a loaf', line: 'The bowl is the best part. Do not tell the soup.', price: 13, steams: true, parts: loaf(0xf6eed8, strewn(0, 0, 0.06, 0x4f8a3c, 0.088, 7), strewn(0, 0, 0.055, 0xe9c27a, 0.09, 5)) }, // prettier-ignore
    { name: 'Tomato soup in a loaf', line: 'Same bowl. Different sunset.', price: 12, steams: true, parts: loaf(0xd9481f, heap(0, 0, 0.025, 0xfdfaf0, { y: 0.084, n: 1, h: 0.01 })) }, // prettier-ignore
    { name: 'Crab sandwich', line: 'Leans to one side, like everyone on this pier.', price: 22, parts: [plate(0.16, 0xffffff, NAVY), round(-0.01, 0, 0.09, CRUST, { n: 3, t: 0.03, long: 1.3 }), strewn(-0.01, 0, 0.09, 0x86b049, 0.045, 9), heap(-0.01, 0, 0.08, 0xf6d9c4, { n: 2, y: 0.045, h: 0.03, fleck: 0xe0562c }), round(0.01, 0.01, 0.088, 0xd9a050, { n: 3, t: 0.03, y: 0.075, long: 1.3, dots: DARK })] }, // prettier-ignore
    { name: 'A bear', line: 'Sourdough. It has seen things. Start with an ear.', price: 9, wide: 0.17, parts: [tray(0.32, 0.26, 0xb98a5a, { wood: true }), balls(0, 0.02, 1, 0.075, CRUST, { flat: 0.7 }), balls(0, 0.02, 4, 0.03, CRUST, { ring: 0.085, flat: 0.7 }), balls(0, -0.075, 1, 0.045, 0xd9a050, { flat: 0.9 }), balls(0, -0.085, 2, 0.017, DARK, { ring: 0.035, y: 0.05 })] }, // prettier-ignore
    { name: 'Fries, garlic', line: 'You will be sitting alone on the ferry.', price: 8, parts: [tray(0.26, 0.2, 0x7a3a24, { lining: 0xfaf6ea }), ...[0, 1, 2, 3, 4, 5].map((i) => roll(Math.sin(i * 2) * 0.03, i * 0.02 - 0.05, 0.12, 0.009, 0xf0c85a, { yaw: i * 0.9, y: 0.02 + (i % 3) * 0.014, n: 1 })), strewn(0, 0, 0.07, 0x4f8a3c, 0.066, 8)] }, // prettier-ignore
    { name: 'Hot chocolate', line: 'For the fog. The fog is from July.', price: 5, wide: 0.09, sips: true, steams: true, parts: [plate(0.06, 0xffffff, NAVY), cup(0, 0, 0x4a2a1c, 0xffffff, 0.038), heap(0, 0, 0.02, 0xfdfaf0, { y: 0.045, n: 1 }), fold(0.045, 0.03, 0.04, CRUST, { tall: 0.015 })] }, // prettier-ignore
  ],
  art: {
    // 1849: a ship, a hill with nothing on it, and a man with a bucket he will not put down.
    mural: cutouts('#f0dcae', [
      ['#e0ae52', dot(60, 48, 24)],
      ['#b98a5a', 'M0 116Q60 60 128 92T256 70V160H0z'],
      ['#3f6f8a', 'M0 160V120Q70 108 132 124T256 116V160z'],
      [
        '#4a2a1c',
        'M150 118h78l-12 20h-56zM166 118V42h4v76zM198 118V34h4v84zM144 122l-14-10 2-3 18 9z',
      ],
      ['#faf6ea', 'M172 48q24 10 20 34h-20zM204 40q26 14 22 42h-22zM164 52v28h-18q2-20 18-28z'],
      ['#24344f', 'M62 150V104q0-14 14-14t14 14v46z'],
      ['#a8643c', dot(76, 78, 11)],
      ['#4a2a1c', 'M60 74h32v-4h-7V58H67v12h-7zM68 84q8 14 16 0v8q-8 6-16 0z'],
      ['#8a5426', 'M92 116h26l-4 26H96z'],
      ['#faf6ea', `${dot(100, 114, 6)}${dot(108, 111, 7)}${dot(114, 115, 5)}`],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        1.4,
        6.8,
        5,
        { front: { region: 'wood', hex: 0x8a5a3a }, top: CREAM, till: -1.3 },
        (y) => {
          // prettier-ignore
          // The whole zoo, warm.
          beast(b, 'crocodile', 1.6, y + 0.06, -0.05, 1.1);
          beast(b, 'turtle', 0.75, y + 0.06, -0.05);
          beast(b, 'crab', 0.2, y + 0.06, -0.05, 0.95);
          beast(b, 'bear', -0.4, y + 0.06, -0.05);
          b.box(0.85, y, -0.04, 3, 0.06, 0.56, { region: 'wood', hex: 0xe9c48a });
        },
      );
      kit.onWall('back', () => {
        // Behind the glass they bake, all day long, and pretend not to be looked at.
        b.box(-0.6, 0.55, 0.05, 6, 1.95, 0.02, { hex: 0xf3e2b8 });
        for (const x of [-2.4, 0.4]) { b.box(x, 0.7, 0.1, 1.5, 1.2, 0.1, { hex: 0x4a4e52 }); for (const y of [0.85, 1.2, 1.55]) { b.box(x, y, 0.16, 1.3, 0.24, 0.01, { hex: 0xff9a44, glow: 0.95 }); for (let i = 0; i < 4; i += 1) b.tin(x - 0.45 + i * 0.3, y, 0.2, 0.1, 0.06, 0.1, { hex: CRUST }, { sides: 8 }); } } // prettier-ignore
        b.box(-1, 0.55, 0.45, 0.9, 0.35, 0.6, { region: 'wood', hex: 0xe9c48a });
        for (let i = 0; i < 6; i += 1) b.tin(-1.28 + (i % 3) * 0.28, 0.9, 0.32 + Math.floor(i / 3) * 0.25, 0.1, 0.06, 0.09, { hex: CREAM }, { sides: 9 }); // prettier-ignore
        for (let i = 0; i < 5; i += 1)
          b.box(-3.6 + i * 1.5, 0.55, 0.78, 0.07, 1.95, 0.07, { hex: NAVY });
        for (const y of [0.5, 2.46]) b.box(-0.6, y, 0.78, 6.07, 0.07, 0.09, { hex: NAVY });
        b.box(-0.6, 0, 0.78, 6, 0.5, 0.06, { hex: NAVY });
      });
      // She lives in a crock behind a rope, like a painting.
      const { x, y, z } = CROCK;
      b.tin(x, 0, z, 0.62, 0.56, 0.12, { region: 'brick', hex: 0x9c5a40 }, { sides: 14, top: { hex: CREAM } }); // prettier-ignore
      b.tin(x, 0.12, z, 0.3, 0.42, 0.34, { hex: 0xe6dcc8 }, { sides: 16 });
      b.tin(x, 0.46, z, 0.42, 0.4, 0.11, { hex: 0xe6dcc8 }, { sides: 16, top: { hex: 0x9a8a70 } });
      b.tin(x, 0.38, z, 0.425, 0.428, 0.07, { hex: NAVY }, { sides: 16 });
      kit.solid(x - 0.5, z - 0.5, x + 0.5, z + 0.5, y);
      for (const side of [-1, 1]) b.tin(x + side * 0.78, 0, z - 0.45, 0.03, 0.02, 0.8, { hex: GOLD }, { sides: 7 }); // prettier-ignore
    },
    (kit) => {
      const { b } = kit;
      for (const side of [-1, 1]) for (const z of side < 0 ? [2.1] : [2.1, 4.3]) tableFor(kit, side * 2.8, z, 'nswe', { w: 0.9, d: 0.9, chair: NAVY, top: 0xe9c48a }); // prettier-ignore
      bar(kit, { x: 0, z: 3.3, long: 2.4, along: 'z', side: 1, front: { region: 'brick', hex: 0xb96a4a }, top: { hex: CREAM }, stool: GOLD, seats: 3 }); // prettier-ignore
      for (const [x, z] of [[-2.8, 2.1], [2.8, 2.1], [2.8, 4.3]] as const) globe(kit, x, 2.5, z, 0.2, 0xfff1cf); // prettier-ignore
      kit.onWall('west', () => {
        framed(kit, 0.3, 1.25, 'mural', 2.8, 1.75, NAVY);
      });
      kit.onWall('east', () => {
        framed(kit, -2.8, 1.3, 'poster', 0.9, 1.2, NAVY);
        framed(kit, -0.6, 1.4, 'menu', 1.8, 1.12, NAVY);
        for (const y of [1.3, 1.85]) {
          shelf(b, 2.6, y, 2.6, 0x8a5a3a, 0.34);
          for (let i = 0; i < 6; i += 1) b.tin(1.55 + i * 0.42, y, 0.17, 0.16, 0.09, 0.16, { hex: i % 2 === 0 ? CRUST : 0xb9782f }, { sides: 9 }); // prettier-ignore
        }
      });
      // The rail that carries the baskets from the ovens to the shop and never hurries.
      for (const x of [-1.5, 0.9]) b.box(x, 3.3, 4.6, 0.04, 0.04, 8.4, { hex: GOLD });
      for (const z of [0.5, 8.7]) b.box(-0.3, 3.3, z, 2.44, 0.04, 0.04, { hex: GOLD });
      for (const z of [0.5, 4.6, 8.7]) for (const x of [-1.5, 0.9]) b.box(x, 3.34, z, 0.03, 0.66, 0.03, { hex: 0x4a4442 }); // prettier-ignore
    },
  ],
  // Feed her, and she comes up over the edge. Push her down, and she sighs.
  show: (stage) => {
    const { x, y, z } = CROCK;
    const dough = loose(stage, 'mother', [x, y, z], (b) => { b.tin(0, 0, 0, 0.39, 0.33, 0.1, { hex: 0xf3e6c6 }, { sides: 15 }); b.tin(0, 0.1, 0, 0.33, 0.16, 0.07, { hex: 0xf6ecd2 }, { sides: 15 }); for (let i = 0; i < 7; i += 1) b.tin(Math.sin(i * 2.4) * 0.09 * Math.sqrt(i), 0.125, Math.cos(i * 2.4) * 0.09 * Math.sqrt(i), 0.03, 0.012, 0.045, { hex: 0xfdf6e2 }, { sides: 7 }); }); // prettier-ignore
    const lid = loose(stage, 'lid', [x, y + 0.02, z], (b) => { b.tin(0, 0, 0, 0.42, 0.36, 0.05, { hex: NAVY }, { sides: 16 }); b.tin(0, 0.05, 0, 0.05, 0.07, 0.07, { hex: GOLD }, { sides: 9 }); }); // prettier-ignore
    const flour = loose(stage, 'flour', [x, y + 0.1, z], (b) => { for (let i = 0; i < 24; i += 1) b.box(Math.sin(i * 2.4) * 0.05 * Math.sqrt(i), (i % 5) * 0.09, Math.cos(i * 2.4) * 0.05 * Math.sqrt(i), 0.022, 0.022, 0.022, { hex: 0xffffff }); }); // prettier-ignore
    // Four baskets, one after the other, round and round under the ceiling.
    const [wide, deep, all] = [2.4, 8.2, 21.2];
    const baskets = [0, 1, 2, 3].map((i) => loose(stage, `basket${String(i)}`, [-1.5, 2.85, 0.5], (b) => { b.box(0, 0.1, 0, 0.42, 0.13, 0.42, { region: 'wood', hex: 0xb98a5a }); for (const [dx, dz] of [[-0.1, -0.1], [0.1, -0.06], [0, 0.11]] as const) b.tin(dx, 0.2, dz, 0.11, 0.06, 0.1, { hex: CRUST }, { sides: 8 }); for (const side of [-1, 1]) b.box(side * 0.2, 0.2, 0, 0.012, 0.27, 0.012, { hex: GOLD }); b.box(0, 0.45, 0, 0.42, 0.012, 0.03, { hex: GOLD }); })); // prettier-ignore
    let pushed = 0;
    return pastime(stage, {
      x: x + 0.1,
      z: z - 0.95,
      reachM: 1.2,
      turns: [
        { prompt: 'to feed the mother', sound: pour, gain: 0.6, lastsS: 3 },
        { prompt: 'to push her down', sound: slap, gain: 0.8, lastsS: 0.5 },
        { prompt: 'to push her down', sound: slap, gain: 0.8, lastsS: 0.5 },
        { prompt: 'to close the lid', sound: slap, gain: 0.5, lastsS: 4 },
      ],
      took: (done) => {
        pushed = done === 2 || done === 3 ? 1 : 0;
      },
      pose: (done, sinceS, deltaS, t) => {
        pushed = Math.max(0, pushed - deltaS * 2.5);
        const breath = Math.sin(t * 1.4) * 0.02;
        const risen = done === 0 ? 0.7 : done === 1 ? 0.7 + ease((sinceS - 0.6) / 2.2) * 1.5 : done === 2 ? 1.7 : done === 3 ? 1.1 : 0.55; // prettier-ignore
        const sat = Math.sin(pushed * Math.PI) * 0.35;
        dough.see(
          true,
          1 + (risen > 1 ? (risen - 1) * 0.12 : 0) + sat * 0.15,
          risen + breath - sat,
        );
        flour.see(done === 1 && sinceS < 0.6);
        flour.to(0, 0.5 - sinceS * 1.1, 0);
        // The lid lies beside her, and tips when she is in a mood.
        const shut = done === 4 ? ease(sinceS / 0.4) * ease((3.8 - sinceS) / 0.4) : 0;
        lid.see(true);
        lid.to((1 - shut) * 0.72, -0.43 * (1 - shut) + shut * 0.1 + Math.sin(shut * Math.PI) * 0.4, 0.1 * (1 - shut)); // prettier-ignore
        baskets.forEach((one, i) => {
          const at = (t * 0.45 + (i * all) / 4) % all;
          one.see(true);
          if (at < deep) one.to(0, 0, at);
          else if (at < deep + wide) one.to(at - deep, 0, deep);
          else if (at < deep * 2 + wide) one.to(wide, 0, deep * 2 + wide - at);
          else one.to(all - at, 0, 0);
          one.mesh.rotation.z = Math.sin(t * 2 + i) * 0.03;
        });
      },
    });
  },
};
