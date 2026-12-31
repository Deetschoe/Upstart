/** Cafe Ethiopia, 878 Valencia: one tray for everybody, no forks, and coffee as an event. */

import { cup, glass, heap, leaf, plate, roll, round, strewn, tray, type Part } from '../dish.js';
import { counterAt, framed, garland, hatch, jars, shelf } from '../fittings.js';
import { pour, sizzle } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { basketTable, tableFor } from '../seating.js';

const [GREEN, SUN, RED, CLAY, INJERA] = [0x2f7a4b, 0xf0c445, 0xb23a2c, 0x9c5a38, 0xcdb79a];
const [WAT, LENTIL, GREENS, BEET] = [0x8e2a16, 0xd9862c, 0x3f7038, 0x8a2a4e];
const COALS = Object.freeze({ x: 2.05, y: 0.42, z: 5.6 });

/** What is eaten off is eaten too: the tray is bread. */
const bread = (): Part => round(0, 0, 0.17, INJERA, { n: 2, t: 0.008, dots: 0xa8906e });

export const RESTAURANT: Restaurant = {
  tagline: 'There are no forks. You have been carrying the right tool all along.',
  hours: [8 * 60, 21 * 60],
  front: { body: GREEN, trim: SUN, door: RED, awning: null, posts: 1, planters: false, bare: true, sign: { ink: '#fbeec1', ground: '#b23a2c' }, lettering: 'hand' }, // prettier-ignore
  room: {
    size: [6.8, 8.6, 2.9],
    walls: { hex: 0xe9b35c },
    dado: { hex: 0xb9683c, h: 0.7 },
    floor: { region: 'wood', hex: 0x7a4c34, tile: 1.2 },
    ceiling: 0x6b3a26,
    ambient: [0.5, 0.43, 0.35],
    shade: 0xd9b26a,
    lamps: [[-1.8, 1.85, 2.3, 2.7, 0.8, [1, 0.78, 0.5]], [-1.6, 1.85, 4.9, 2.6, 0.75, [1, 0.78, 0.5]], [2, 1.85, 2.9, 2.6, 0.75, [1, 0.78, 0.5]], [2.05, 0.8, 5.5, 1.5, 0.6, [1, 0.5, 0.25]], [-1, 2, 6.8, 2.4, 0.6]], // prettier-ignore
  },
  counter: { x: -1.6, z: 6.2 },
  pass: { x: 0.4, z: 6.2 },
  waiter: { id: 'plantDealer', says: ['If somebody feeds you by hand, that is love. Or they want your lentils.', 'Tear, pinch, eat. The bread is the plate, the spoon and the bill.', 'Three rounds of coffee. Leaving after one is noticed.'] }, // prettier-ignore
  staff: [{ id: 'office9', x: -1.6, z: 7.8, headingRad: Math.PI, says: ['The beans are green when we start. So are the guests.', 'Pour it from high up. It is braver, and it cools.'] }], // prettier-ignore
  guests: [
    { id: 'muralist', x: -1.8 + Math.sin(Math.PI / 4) * 0.8, z: 2.3 + Math.cos(Math.PI / 4) * 0.8, headingRad: Math.PI * 1.25, seated: true, says: ['I am painting this. Later. From memory. With my hands.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Veggie combination', line: 'A palette. You are the painter and the canvas.', price: 16, wide: 0.19, parts: [plate(0.185, 0xe8e4da), bread(), heap(0, 0, 0.042, WAT, { n: 1 }), ...[LENTIL, GREENS, SUN, BEET, 0xb9793c].map((hex, i) => heap(Math.sin(i * 1.257) * 0.105, Math.cos(i * 1.257) * 0.105, 0.042, hex, { n: 1, fleck: 0xf3ead6 }))] }, // prettier-ignore
    { name: 'Doro wat', line: 'Chicken, chillies, an egg. Sunday, on a weekday.', price: 18, wide: 0.19, steams: true, parts: [plate(0.185, 0xe8e4da), bread(), heap(0, 0, 0.09, WAT, { n: 2 }), roll(-0.03, 0, 0.1, 0.022, 0x7a3218, { y: 0.05, yaw: 0.5, n: 1, end: 0xf3ead6 }), round(0.05, 0.04, 0.025, 0xfbf6ea, { t: 0.02, y: 0.05, n: 1, dots: SUN })] }, // prettier-ignore
    { name: 'Kitfo', line: 'Minced, buttered, warmed by a look.', price: 19, parts: [leaf(0.32, 0.26), roll(-0.09, 0.03, 0.13, 0.022, INJERA, { yaw: 1.2, n: 2 }), heap(0.03, -0.01, 0.065, 0x9c2f22, { n: 3, fleck: SUN }), heap(0.11, 0.05, 0.03, 0xf3efdf, { n: 1 })] }, // prettier-ignore
    { name: 'Fish tibs', line: 'In a clay pan, still arguing with the onions.', price: 18, steams: true, parts: [tray(0.36, 0.24, CLAY, { lift: 0.03, lining: 0x5a3020 }), strewn(0, 0, 0.12, 0xe9d9e2, 0.04, 9), ...[-0.08, 0, 0.08].map((x, i) => roll(x, (i % 2) * 0.05 - 0.02, 0.08, 0.02, 0xd9a05a, { yaw: i, n: 1 })), strewn(0, 0, 0.12, GREENS, 0.055, 8)] }, // prettier-ignore
    { name: 'Tej', line: 'Honey wine, from a flask that is also a lab.', price: 9, wide: 0.1, sips: true, parts: [...glass(0, 0, 0.05, 0.085, 0xe8a52c), ...glass(0, 0, 0.02, 0.14, 0xe8a52c, { n: 1 })] }, // prettier-ignore
    { name: 'Buna', line: 'Coffee, from where coffee is from.', price: 4, wide: 0.08, sips: true, steams: true, parts: [plate(0.055, 0xfaf6ea, RED), cup(0, 0, 0x2a150c, 0xfaf6ea, 0.032)] }, // prettier-ignore
  ],
  art: {
    // Three faces with very large eyes, the way they are painted at home.
    mural: cutouts('#e8a83c', [
      ['#2f7a4b', 'M0 116Q64 92 128 116T256 116V160H0z'],
      ['#b23a2c', 'M20 160Q22 118 52 116Q82 118 84 160zM172 160Q174 118 204 116Q234 118 236 160z'],
      ['#f6ecd2', 'M88 160Q90 104 128 102Q166 104 168 160zM24 82Q52 24 80 82L78 128H26zM176 82Q204 24 232 82L230 128H178zM100 66Q128 6 156 66L154 116H102z'], // prettier-ignore
      ['#7a4428', 'M34 82Q52 56 70 82Q70 112 52 116Q34 112 34 82zM186 82Q204 56 222 82Q222 112 204 116Q186 112 186 82zM109 66Q128 36 147 66Q147 98 128 102Q109 98 109 66z'], // prettier-ignore
      ['#ffffff', [44, 60, 196, 212].map((x) => dot(x, 84, 6)).join('') + dot(119, 68, 7) + dot(137, 68, 7)], // prettier-ignore
      ['#24140c', [45, 61, 195, 211].map((x) => dot(x, 84, 3.4)).join('') + dot(120, 68, 4) + dot(136, 68, 4) + 'M47 104h10v2H47zM199 104h10v2h-10zM122 90h12v2h-12z'], // prettier-ignore
      ['#b23a2c', 'M0 0h256v7H0zM0 153h256v7H0z'],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.6,
        7.15,
        2.6,
        { front: { region: 'wood', hex: 0x8a5232 }, top: 0xd9a566, till: 0.8 },
        (y) => {
          // prettier-ignore
          // Honey wine in round flasks, in a row, glowing.
          for (const x of [-0.9, -0.6, -0.3]) {
          b.tin(x, y, 0, 0.09, 0.09, 0.12, { hex: 0xe8a52c, glow: 0.5 }, { sides: 10 });
          b.tin(x, y + 0.12, 0, 0.08, 0.025, 0.05, { hex: 0xe8a52c, glow: 0.4 }, { sides: 10 });
          b.tin(x, y + 0.17, 0, 0.025, 0.03, 0.13, { hex: 0xdcebf0 }, { sides: 8 });
        }
        },
      );
      hatch(kit, -1.6, 1.3, GREEN, 1.15);
      // The low table of the ceremony, with grass strewn round it and the coals in front.
      const { x, z } = COALS;
      b.tin(x, 0.004, z, 0.95, 0.95, 0.004, { hex: 0x6a8a3a }, { sides: 16 });
      for (let i = 0; i < 40; i += 1) b.at(x + Math.sin(i * 2.4) * (0.4 + (i % 9) * 0.07), 0.01, z + Math.cos(i * 2.4) * (0.4 + (i % 9) * 0.07), i, () => { b.box(0, 0, 0, 0.2, 0.008, 0.015, { hex: i % 2 === 0 ? 0x86a848 : 0x5a7a30 }); }); // prettier-ignore
      b.box(x + 0.25, 0, z + 0.45, 1.2, 0.36, 0.45, { region: 'wood', hex: 0x6b3a22 });
      b.box(x + 0.25, 0.36, z + 0.45, 1.26, 0.03, 0.5, { hex: 0x4a2616 });
      for (let i = 0; i < 6; i += 1) b.tin(x + (i % 3) * 0.13, 0.39, z + 0.38 + Math.floor(i / 3) * 0.13, 0.02, 0.036, 0.045, { hex: 0xfaf6ea }, { sides: 8, top: { hex: i % 2 === 0 ? RED : 0x2a150c } }); // prettier-ignore
      b.tin(x - 0.05, 0, z - 0.1, 0.13, 0.19, 0.34, { hex: CLAY }, { sides: 10, top: { hex: 0xff7a2a, glow: 1.3 } }); // prettier-ignore
      kit.solid(x - 0.35, z - 0.28, x + 0.9, z + 0.72, 0.6);
    },
    (kit) => {
      const { b } = kit;
      basketTable(kit, -1.8, 2.3, [SUN, RED]);
      basketTable(kit, -1.7, 4.7, [0xf3ead6, GREEN]);
      basketTable(kit, 2, 2.7, [0xf3ead6, RED]);
      tableFor(kit, 0.35, 4.2, 'ew', { w: 0.7, d: 0.7, chair: GREEN, top: 0xc98a4a });
      // Baskets as big as cartwheels, flat on the wall, and every one of them a different sun.
      const suns = [[SUN, RED, GREEN], [0xf3ead6, GREEN, SUN], [RED, SUN, 0xf3ead6], [0xf3ead6, RED, BEET]] as const; // prettier-ignore
      kit.onWall('west', () => {
        suns.forEach((hexes, i) => {
          const [x, y] = [2.7 - i * 1.15, i % 2 === 0 ? 1.95 : 1.6];
          [0.46, 0.34, 0.22, 0.1].forEach((r, ring) => { disc(kit, x, y, r, hexes[ring % 3] ?? SUN, 0.02 + ring * 0.012, ring % 2 === 0 ? 18 : 9); }); // prettier-ignore
        });
      });
      kit.onWall('east', () => {
        framed(kit, -1.7, 1.15, 'mural', 2.3, 1.44, 0x4a2616);
        shelf(b, 1.3, 1.9, 1.7, 0x6b3a22);
        jars(b, 1.3, 1.9, 0.13, 1.5, 5, [0x3a2014, CLAY, 0x2a150c], { r: 0.09, h: 0.14, neck: 0.12, lid: SUN }); // prettier-ignore
      });
      for (const z of [1.3, 3.6, 5.9]) garland(b, [-3.35, 2.75, z], [3.35, 2.75, z], 0.22, 27, [GREEN, SUN, RED], { r: 0.075, flag: true }); // prettier-ignore
      kit.plant(-3.05, 6, 1.1, CLAY);
    },
  ],
  // Roast them, wave the smoke about, then pour from as high as you dare.
  show: (stage) => {
    const { x, y, z } = COALS;
    const pan = (hex: number) => loose(stage, `pan${String(hex)}`, [x - 0.05, y, z - 0.1], (b) => { b.tin(0, 0, 0, 0.13, 0.15, 0.035, { hex: 0x2c2a2b }, { sides: 12, top: { hex: 0x3a3634 } }); b.box(0, 0.02, -0.28, 0.025, 0.02, 0.3, { region: 'wood', hex: 0x7a4c2a }); for (let i = 0; i < 26; i += 1) b.box(Math.sin(i * 2.4) * 0.022 * Math.sqrt(i), 0.036, Math.cos(i * 2.4) * 0.022 * Math.sqrt(i), 0.018, 0.012, 0.013, { hex }); }); // prettier-ignore
    const [green, brown] = [pan(0x9aa860), pan(0x3a1e10)];
    const jug = loose(stage, 'jebena', [x + 0.6, 0.39, z + 0.45], (b) => { b.tin(0, 0, 0, 0.05, 0.1, 0.08, { hex: 0x2a1a14 }, { sides: 11 }); b.tin(0, 0.08, 0, 0.1, 0.03, 0.09, { hex: 0x2a1a14 }, { sides: 11 }); b.tin(0, 0.17, 0, 0.03, 0.035, 0.12, { hex: 0x3a241a }, { sides: 8, top: { hex: SUN } }); b.box(-0.11, 0.1, 0, 0.1, 0.025, 0.025, { hex: 0x2a1a14 }); }); // prettier-ignore
    const stream = loose(stage, 'stream', [x + 0.24, 0.42, z + 0.44], (b) => { b.box(0, 0, 0, 0.009, 0.62, 0.009, { hex: 0x3a1e10 }); }); // prettier-ignore
    return pastime(stage, {
      x,
      z: z - 0.75,
      turns: [
        { prompt: 'to roast the beans', sound: sizzle, gain: 0.5, lastsS: 2 },
        { prompt: 'to shake the pan', sound: sizzle, gain: 0.7, lastsS: 2.2 },
        { prompt: 'to pour', sound: pour, gain: 0.8, lastsS: 4.5 },
      ],
      pose: (done, sinceS) => {
        const shaken = done === 1 || done === 2 ? Math.sin(sinceS * 26) * 0.03 * Math.max(0, 1 - sinceS / 1.8) : 0; // prettier-ignore
        green.see(done < 2);
        brown.see(done >= 2);
        green.to(shaken, Math.abs(shaken), 0);
        brown.to(shaken * 1.5, Math.abs(shaken) * 1.5, 0);
        if (done > 0 && done < 3 && sinceS < 1.6 && Math.random() < 0.35) stage.puff(x - 0.05, y + 0.06, z - 0.1, 0.11, 0.26); // prettier-ignore
        const up = done === 3 ? ease(sinceS / 0.5) * ease((3 - sinceS) / 0.6) : 0;
        jug.to(-up * 0.23, up * 0.6, 0);
        jug.mesh.rotation.z = up * 1.1;
        stream.see(done === 3 && sinceS > 0.6 && sinceS < 2.3);
      },
    });
  },
};

/** A flat round thing on the wall, in slices of two colours if there are few of them. */
function disc(
  kit: Parameters<Restaurant['furnish'][number]>[0],
  x: number,
  y: number,
  r: number,
  hex: number,
  out: number,
  n: number,
): void {
  // prettier-ignore
  const at = (i: number): [number, number, number] => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r, out]; // prettier-ignore
  for (let i = 0; i < n; i += 1) kit.b.triangle([x, y, out + 0.01], at(i), at(i + 1), { hex });
}
