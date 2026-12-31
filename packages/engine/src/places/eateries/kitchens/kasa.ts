/** Kasa, 18th Street in the Castro: Indian home cooking in a roll, eaten standing or nearly so. */

import { balls, bowl, glass, heap, plate, roll, round, STEEL, strewn, tray, wedge, type Part } from '../dish.js'; // prettier-ignore
import { counterAt, framed, griddle, hood, jars, shelf } from '../fittings.js';
import { sizzle, slap } from '../kitchen-sounds.js';
import { loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { bar } from '../seating.js';

const [ORANGE, LIME, MAGENTA, WHITE, ROTI] = [0xf47b20, 0xa4c639, 0xc2185b, 0xfaf6ee, 0xe6c48a];
const IRON = Object.freeze({ x: 1.45, z: 7 });
/** In its paper from halfway down, so that it can be held and walked with. */
const wrap = (hex: number, yaw: number, z: number): Part[] => [
  roll(0.03, z, 0.13, 0.034, ORANGE, { yaw, n: 1, end: WHITE }),
  roll(-0.05, z + yaw * 0.08, 0.13, 0.032, ROTI, { yaw, n: 3, end: hex, stripe: 0xb98444 }),
];

export const RESTAURANT: Restaurant = {
  tagline: 'Dinner at home, minus the home.',
  hours: [11 * 60, 22 * 60],
  front: { body: ORANGE, trim: WHITE, door: MAGENTA, awning: [LIME, WHITE], posts: 0, planters: false, sign: { ink: '#faf6ee', ground: '#c2185b' }, lettering: 'sans' }, // prettier-ignore
  room: {
    size: [5.4, 8.2, 3],
    walls: { hex: WHITE },
    dado: { hex: ORANGE, h: 0.62 },
    back: { region: 'tile', hex: LIME },
    floor: { region: 'tile', hex: 0xcfc8bc, tile: 1.6 },
    ceiling: WHITE,
    ambient: [0.7, 0.68, 0.64],
    shade: MAGENTA,
    lamps: [[-1.7, 2, 1.9, 2.4, 0.55], [-1.7, 2, 3.7, 2.4, 0.55], [1.7, 2, 1.9, 2.4, 0.55], [1.7, 2, 3.7, 2.4, 0.55], [0, 2.1, 6, 2.6, 0.7]], // prettier-ignore
  },
  counter: { x: -1.1, z: 5.3 },
  pass: { x: 0.35, z: 5.2 },
  waiter: { id: 'fogWatcher', says: ['Kati roll, naan roll, super kati roll. It escalates.', 'Hold it by the paper. The paper is structural.', 'Two hands. One for the roll, one for the regrets.'] }, // prettier-ignore
  staff: [{ id: 'dogWalker', x: -1.1, z: 7.1, headingRad: Math.PI, says: ['A burrito went on a gap year. This came back.', 'Flip one if you like. High. It knows the way down.'] }], // prettier-ignore
  guests: [
    { id: 'funemployed', x: -2.15 + 0.67, z: 1.94, headingRad: -Math.PI / 2, seated: true, says: ['This is a working lunch. I am working on it.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Chicken tikka kati roll', line: 'Rolled tight. Trust the process and the paper.', price: 9, parts: [tray(0.28, 0.2, 0x8a5a34, { lining: 0xf4e9d2 }), ...wrap(0xd8561f, 0.3, 0)] }, // prettier-ignore
    { name: 'Super kati roll', line: 'Two of them. Nobody is counting. You are.', price: 13, parts: [tray(0.3, 0.24, 0x8a5a34, { lining: 0xf4e9d2 }), ...wrap(0xd8561f, 0.3, -0.045), ...wrap(0x4f7a34, 0.3, 0.05)] }, // prettier-ignore
    { name: 'Lamb naan roll', line: 'Naan was a blanket all along.', price: 12, parts: [tray(0.28, 0.2, 0x8a5a34, { lining: 0xf4e9d2 }), ...wrap(0x7a3d20, -0.25, 0)] }, // prettier-ignore
    { name: 'Samosas', line: 'Two pyramids. Older than some and hotter.', price: 7, parts: [plate(0.13, STEEL), ...[-0.045, 0.05].map((x) => heap(x, 0, 0.05, 0xc98a3c, { n: 2, h: 0.07 })), balls(0, 0.08, 1, 0.022, 0x4f8a3c)] }, // prettier-ignore
    { name: 'Rice plate', line: 'The roll, unrolled, for people with a chair.', price: 13, steams: true, parts: [bowl(0.13, 0.05, WHITE, 0xe4ded0), heap(-0.04, 0, 0.07, 0xfaf4e4, { y: 0.03, n: 2, fleck: LIME }), heap(0.05, 0.01, 0.055, 0xd8561f, { y: 0.032, n: 2 }), round(0.02, -0.07, 0.045, ROTI, { n: 1, y: 0.05, dots: 0xb98444 }), wedge(0.08, 0.06, LIME)] }, // prettier-ignore
    { name: 'Mango lassi', line: 'A nap with a straw in it.', price: 5, wide: 0.1, sips: true, parts: [...glass(0, 0, 0.038, 0.13, 0xf5a72c, { foam: 0xf9cc70, straw: LIME }), strewn(0, 0, 0.02, 0xd8561f, 0.135, 4)] }, // prettier-ignore
  ],
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(kit, -1.1, 6.25, 2.4, { front: { hex: MAGENTA }, top: WHITE, till: -0.6 }, (y) => {
        // Rolls in their paper, standing in a rack like umbrellas.
        b.box(0.45, y, 0.02, 0.9, 0.12, 0.24, { hex: LIME });
        for (let i = 0; i < 5; i += 1) b.tin(0.1 + i * 0.175, y + 0.06, 0.02, 0.05, 0.055, 0.18, { hex: ORANGE }, { sides: 8, top: { hex: ROTI } }); // prettier-ignore
      });
      const y = griddle(kit, IRON.x, IRON.z, 2.1, { region: 'tile', hex: WHITE });
      for (const [dx, dz] of [[-0.68, 0.12], [0.66, 0.1]] as const) b.tin(IRON.x + dx, y, IRON.z + dz, 0.15, 0.15, 0.007, { hex: ROTI }, { sides: 14, top: { hex: 0xdab273 } }); // prettier-ignore
      kit.onWall('back', () => {
        hood(b, -IRON.x, 2.2, 2.05, 0.95);
        shelf(b, 1.2, 1.5, 2.1, MAGENTA);
        jars(b, 1.2, 1.5, 0.13, 1.9, 9, [0xc9441f, 0xe0a52c, 0x7d8f3a, 0x6f4a2a], { h: 0.18, lid: MAGENTA }); // prettier-ignore
      });
    },
    (kit) => {
      const { b } = kit;
      // Two bars along the walls and nothing in the middle but the queue.
      for (const side of [-1, 1] as const) {
        bar(kit, { x: side * 2.36, z: 2.8, long: 3.44, along: 'z', side: side === 1 ? -1 : 1, front: { hex: side === 1 ? LIME : MAGENTA }, top: { hex: WHITE }, stool: side === 1 ? MAGENTA : LIME, seats: 4, deep: 0.62 }); // prettier-ignore
      }
      // Bunting for a holiday that is every day: stripes from the ceiling, wall to wall.
      const cloth = [ORANGE, LIME, MAGENTA, 0xf6c945];
      for (let i = 0; i < 9; i += 1) b.box(0, 2.72 - Math.sin(((i % 3) / 3) * Math.PI) * 0.12, 0.9 + i * 0.55, 5.38, 0.012, 0.3, { hex: cloth[i % 4] ?? ORANGE }); // prettier-ignore
      kit.onWall('west', () => {
        framed(kit, 1.3, 1.25, 'menu', 1.8, 1.12, MAGENTA);
        big(1.3 - 1.75);
      });
      kit.onWall('east', () => {
        for (const [x, art] of [[-2.2, 'poster'], [-1.2, 'posterTwo'], [-0.2, 'poster']] as const) framed(kit, x, 1.2, art, 0.8, 1.07, x === -1.2 ? LIME : ORANGE); // prettier-ignore
      });
      function big(x: number): void {
        // A roll as tall as a child, sticking out of the wall.
        b.box(x, 1.2, 0.12, 0.42, 0.62, 0.2, { hex: ORANGE });
        b.box(x, 1.82, 0.12, 0.36, 0.42, 0.17, { hex: ROTI });
        for (const [dx, hex] of [[-0.1, 0x4f8a3c], [0.02, 0xd8561f], [0.12, 0x4f8a3c]] as const) b.box(x + dx, 2.24, 0.12, 0.1, 0.09, 0.12, { hex }); // prettier-ignore
      }
    },
  ],
  // Up it goes. The third time it goes to the ceiling, because somebody always tries.
  show: (stage) => {
    const { x, z } = IRON;
    const y = 0.975;
    const bread = loose(stage, 'roti', [x, y, z - 0.05], (b) => { b.tin(0, 0, 0, 0.17, 0.17, 0.012, { hex: ROTI }, { sides: 16, top: { hex: 0xefd6a4 }, under: { hex: 0xb98444 } }); for (let i = 0; i < 9; i += 1) b.tin(Math.sin(i * 2.4) * 0.045 * Math.sqrt(i), 0.012, Math.cos(i * 2.4) * 0.045 * Math.sqrt(i), 0.018, 0.014, 0.003, { hex: 0x9a6230 }, { sides: 6 }); }); // prettier-ignore
    const flip = (prompt: string) => ({ prompt, sound: slap, gain: 0.7, lastsS: 1.3 });
    let hasLanded = true;
    return pastime(stage, {
      x,
      z: z - 0.85,
      turns: [
        flip('to flip it'),
        flip('to flip it higher'),
        { ...flip('to show off'), lastsS: 3.4 },
      ],
      pose: (done, sinceS) => {
        const [high, airS] = [
          [0, 0.1],
          [0.45, 0.7],
          [0.85, 0.95],
          [1.72, 1.5],
        ][done] ?? [0, 0.1];
        const t = Math.min(1, sinceS / (airS ?? 1));
        bread.see(true);
        bread.to(0, (high ?? 0) * 4 * t * (1 - t), 0);
        bread.mesh.rotation.x = done === 0 ? 0 : -t * Math.PI * 2 * done;
        if (t < 1) hasLanded = false;
        else if (!hasLanded) {
          hasLanded = true;
          stage.play(sizzle(), 0.5, x, z);
          stage.puff(x, y, z, 0.1, 0.25);
        }
      },
    });
  },
};
