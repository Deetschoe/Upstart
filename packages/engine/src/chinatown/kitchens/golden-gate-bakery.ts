/** Golden Gate Bakery, Grant Avenue: egg tarts, a queue, and a sign that says it is on holiday. */

import { balls, cup, plate, roll, round, slab, STEEL, strewn, tray, type Part } from '../../places/eateries/dish.js'; // prettier-ignore
import { counterAt, framed, shelf, STEEL_PAINT, tube } from '../../places/eateries/fittings.js';
import { clang, slap } from '../../places/eateries/kitchen-sounds.js';
import { ease, loose, pastime } from '../../places/eateries/pastime.js';
import type { Restaurant } from '../../places/eateries/restaurant.js';
import { bar } from '../../places/eateries/seating.js';
import type { PlaceBuilder } from '../../places/place-builder.js';
import { CREAM, GOLD, RED, signOf, slips } from '../inside.js';

const [PINK, CRUST, YOLK, BUN] = [0xf08aa0, 0xd99a4c, 0xf8c62c, 0xb9692c];
const TRAY = Object.freeze({ x: 1.3, y: 1.0, z: 5.75 });
const tart = (x: number, z: number, r = 0.045): Part =>
  round(x, z, r, CRUST, { n: 1, t: 0.028, top: YOLK });
const tarts = (n: number): Part[] =>
  Array.from({ length: n }, (_, i) => tart(((i % 3) - 1) * 0.095, n > 3 ? Math.floor(i / 3) * 0.1 - 0.05 : 0)); // prettier-ignore
const paper = (): Part => tray(0.32, 0.24, PINK, { lining: 0xfdf6ee });

/** Rows of something round on a tray, which is most of what a bakery is. */
function rows(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  across: number,
  deep: number,
  hex: number,
  top: number,
): void {
  // prettier-ignore
  b.box(x, y, z, across * 0.13 + 0.05, 0.02, deep * 0.13 + 0.04, STEEL_PAINT);
  for (let i = 0; i < across * deep; i += 1) b.tin(x + ((i % across) - (across - 1) / 2) * 0.13, y + 0.02, z + (Math.floor(i / across) - (deep - 1) / 2) * 0.13, 0.038, 0.055, 0.045, { hex }, { sides: 8, top: { hex: top } }); // prettier-ignore
}

export const RESTAURANT: Restaurant = {
  tagline: 'Egg tarts. Open when open.',
  hours: [8 * 60, 20 * 60],
  front: { body: CREAM, trim: RED, door: GOLD, awning: [GOLD, CREAM], posts: 0, planters: false, propped: true, sign: { ink: '#b3261d', ground: '#f8d24a' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [5.6, 7.2, 3],
    walls: { hex: 0xfbe9c4 },
    dado: { region: 'tile', hex: 0xf3a8b4, h: 1.1 },
    back: { region: 'tile', hex: 0xfdf6e6 },
    floor: { region: 'checker', hex: 0xf2e2d0, tile: 1.4 },
    ceiling: 0xfdf8ea,
    ambient: [0.74, 0.7, 0.62],
    shade: null,
    lamps: [[0, 2.8, 2, 3.4, 0.5, [1, 0.96, 0.86]], [-0.8, 2, 4, 2.6, 0.75, [1, 0.8, 0.5]], [1.3, 2, 6, 2.2, 0.8, [1, 0.68, 0.36]]], // prettier-ignore
  },
  counter: { x: -1.3, z: 3.35 },
  pass: { x: 0.95, z: 3.6 },
  waiter: { id: 'grocer', says: ['Tarts are five minutes old. In ten minutes they are gone.', 'The sign says holiday. The sign has been wrong before.', 'One per person? No. One per hand.'] }, // prettier-ignore
  staff: [
    { id: 'tailor', x: -1.1, z: 5, headingRad: Math.PI, says: ['Cash is quicker. You are holding up eleven people.', 'Closed next week. Or the week after. You will see it on the door.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'biohacker', x: 1.86, z: 1.375, headingRad: Math.PI / 2, seated: true, says: ['My sensor says no. My sensor has never had an egg tart.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Two egg tarts', line: 'Hot, and shaking with excitement. That makes two of you.', price: 6, steams: true, parts: [paper(), tart(-0.055, 0, 0.052), tart(0.06, 0.01, 0.052)] }, // prettier-ignore
    { name: 'Box of six egg tarts', line: 'For the office. The office will not hear about it.', price: 16, steams: true, parts: [paper(), ...tarts(5)] }, // prettier-ignore
    { name: 'Baked pork bun', line: 'Shiny outside, honest inside.', price: 4, steams: true, parts: [paper(), round(0, 0, 0.075, BUN, { n: 3, t: 0.055, top: 0xd98a3c }), strewn(0, 0, 0.04, 0xfaf0d6, 0.07, 6)] }, // prettier-ignore
    { name: 'Cocktail bun', line: 'No cocktail. Somebody should have said.', price: 3, parts: [paper(), roll(0, 0, 0.17, 0.045, 0xd9943c, { n: 3, end: 0xfaf0d6, stripe: 0xf6dc8a, flat: 0.8, yaw: 0.3 })] }, // prettier-ignore
    { name: 'Moon cake', line: 'As heavy as the moon, and in season all year.', price: 7, parts: [plate(0.13, STEEL), slab(0, 0, 0.12, 0.12, 0.045, 0xb9743a, { n: 2, top: 0xd9a05a }), balls(0, 0, 1, 0.018, YOLK, { y: 0.058 })] }, // prettier-ignore
    { name: 'Milk tea', line: 'Strained through a stocking. A new one. Mostly.', price: 4, wide: 0.08, sips: true, steams: true, parts: [...cup(0, 0, 0xc08a58, 0xfaf6ea, 0.045)] }, // prettier-ignore
  ],
  art: {
    fascia: signOf('金門餅家'),
    strip: slips(['蛋撻', '叉燒包', '雞尾包', '菠蘿包', '月餅', '老婆餅', '奶茶'], '#ffd9dc'),
    // The most photographed thing in the shop, and nobody is ever pleased to see it.
    board: (c, w, h) => {
      c.fillStyle = '#fdf6e6';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#b3261d';
      c.textAlign = 'center';
      c.font = `700 22px 'Kaiti TC','PingFang TC',serif`;
      c.fillText('東主有喜', w / 2, 34);
      c.font = `800 17px 'Marker Felt',cursive`;
      c.fillText('ON', w / 2, 60);
      c.fillText('VACATION', w / 2, 78);
      c.font = `700 11px 'Marker Felt',cursive`;
      c.fillText('(back at 2)', w / 2, 98);
    },
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1,
        4.2,
        2.9,
        { front: { region: 'tile', hex: 0xfdf0dc }, top: 0xf6f1e6, till: 1.05 },
        (y) => {
          // prettier-ignore
          rows(b, -1.05, y, 0, 5, 4, CRUST, YOLK);
          rows(b, -0.3, y, 0, 4, 4, BUN, 0xd98a3c);
          for (let i = 0; i < 4; i += 1)
            b.box(0.45, y + i * 0.1, 0, 0.34, 0.09, 0.3, { hex: PINK });
          b.box(0.45, y + 0.4, 0, 0.012, 0.004, 0.31, { hex: RED });
        },
      );
      // The rack: tarts all the way up.
      for (const [x, z] of [[-2.55, 6.3], [-1.75, 6.3], [-2.55, 6.85], [-1.75, 6.85]] as const) b.box(x, 0, z, 0.03, 1.9, 0.03, STEEL_PAINT); // prettier-ignore
      for (let i = 0; i < 6; i += 1) rows(b, -2.15, 0.25 + i * 0.29, 6.58, 5, 4, i % 2 === 0 ? CRUST : BUN, i % 2 === 0 ? YOLK : 0xd98a3c); // prettier-ignore
      kit.solid(-2.6, 6.2, -1.7, 7);
    },
    (kit) => {
      const { b } = kit;
      const { x, y } = TRAY;
      // The oven, and the marble its trays land on.
      b.box(x, 0, 6.75, 1.9, 1.9, 0.8, { hex: 0x9aa2a6 });
      for (const up of [0.45, 1.15]) {
        b.box(x, up, 6.33, 1.5, 0.5, 0.05, { hex: 0x3a3532 });
        b.box(x, up + 0.08, 6.3, 1.3, 0.3, 0.01, { hex: 0xffa042, glow: 1.15 });
        b.box(x, up + 0.52, 6.28, 1.2, 0.035, 0.05, STEEL_PAINT);
      }
      kit.solid(x - 0.95, 6.3, x + 0.95, 7.2);
      b.box(x, 0, TRAY.z, 1.7, y - 0.05, 0.6, { region: 'wood', hex: 0xe6cfa4 });
      b.box(x, y - 0.05, TRAY.z, 1.76, 0.05, 0.66, { hex: 0xf3efe8 });
      kit.solid(x - 0.88, TRAY.z - 0.33, x + 0.88, TRAY.z + 0.33, 1);
      bar(kit, { x: 2.5, z: 1.7, long: 2.6, along: 'z', side: -1, front: { hex: PINK }, top: { hex: CREAM }, stool: RED, seats: 4, deep: 0.56 }); // prettier-ignore
      bar(kit, { x: -2.5, z: 1.5, long: 2, along: 'z', side: 1, front: { hex: PINK }, top: { hex: CREAM }, stool: RED, seats: 3, deep: 0.56 }); // prettier-ignore
      tube(kit, 0, 2, 2.2);
      kit.onWall('west', () => {
        framed(kit, 1.9, 1.5, 'strip', 2, 0.62, RED);
        framed(kit, -0.6, 1.3, 'menu', 1.3, 0.82, GOLD);
      });
      kit.onWall('east', () => {
        framed(kit, -2, 1.35, 'poster', 0.8, 1.05, RED);
        framed(kit, -0.9, 1.35, 'posterTwo', 0.8, 1.05, RED);
        // Cakes in boxes nobody has opened since the wedding.
        shelf(b, 1.1, 1.6, 1.5, CREAM);
        for (let i = 0; i < 4; i += 1) b.box(0.55 + i * 0.36, 1.6, 0.13, 0.3, 0.16 + (i % 2) * 0.08, 0.22, { hex: i % 2 === 0 ? RED : PINK }); // prettier-ignore
      });
    },
  ],
  // A tray out of the oven, and the whole tray is still moving. It will stop if you leave it alone.
  show: (stage) => {
    const { x, y, z } = TRAY;
    const at = [x, y, z - 0.02] as const;
    const pan = loose(stage, 'tray', at, (b) => { b.box(0, 0, 0, 0.86, 0.025, 0.5, STEEL_PAINT); for (let i = 0; i < 15; i += 1) b.tin(((i % 5) - 2) * 0.16, 0.025, (Math.floor(i / 5) - 1) * 0.15, 0.045, 0.066, 0.045, { hex: CRUST }, { sides: 10, top: { hex: 0xf2dca6 } }); }); // prettier-ignore
    // The custard is on its own, so that it can.
    const custard = [0, 1, 2].map((row) => loose(stage, `custard${String(row)}`, [at[0], at[1] + 0.066, at[2] + (row - 1) * 0.15], (b) => { for (let i = 0; i < 5; i += 1) { b.tin((i - 2) * 0.16, 0, 0, 0.058, 0.05, 0.012, { hex: YOLK }, { sides: 10, top: { hex: 0xffd84a } }); b.box((i - 2) * 0.16 - 0.015, 0.0125, 0.012, 0.022, 0.002, 0.01, { hex: 0xfff0b0 }); } })); // prettier-ignore
    let shake = 0;
    const poke = { sound: slap, gain: 0.3, lastsS: 0.35 };
    return pastime(stage, {
      x,
      z: z - 0.85,
      turns: [
        { prompt: 'to pull out a tray', sound: () => clang(420, 0.5), gain: 0.35, lastsS: 0.9 },
        { ...poke, prompt: 'to nudge it' },
        { ...poke, prompt: 'to nudge it again' },
        { ...poke, prompt: 'to not stop now', lastsS: 4.5 },
      ],
      took: (done) => {
        shake = done === 1 ? 0.6 : shake + 0.7;
      },
      pose: (done, sinceS, deltaS, t) => {
        const out = done === 0 ? 0 : done === 1 ? ease(sinceS / 0.6) : 1;
        const goes = done === 4 ? ease((sinceS - 3.6) / 0.6) : 0;
        shake *= Math.exp(-deltaS * 0.9);
        const [dx, dz] = [goes * 1.1, (1 - out) * 0.75];
        const isThere = out > 0 && goes < 1;
        pan.see(isThere);
        pan.to(dx, Math.sin(Math.min(1, out) * Math.PI) * 0.08, dz);
        custard.forEach((one, row) => {
          const wave = Math.sin(t * 17 + row * 1.1) * shake;
          one.see(isThere, 1 - wave * 0.07, 1 + wave * 0.9);
          one.to(dx + Math.sin(t * 19 + row) * shake * 0.011, Math.sin(Math.min(1, out) * Math.PI) * 0.08, dz + Math.cos(t * 15 + row) * shake * 0.007); // prettier-ignore
        });
        if (isThere && Math.random() < deltaS * 7) stage.puff(x + (Math.random() - 0.5) * 0.7, y + 0.12, z, 0.1, 0.18); // prettier-ignore
      },
    });
  },
};
