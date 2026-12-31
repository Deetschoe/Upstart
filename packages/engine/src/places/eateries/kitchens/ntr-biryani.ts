/** NTR Biryani, 1142 Valencia: rice sealed into its pot with dough, in a room like a film poster. */

import { STEEL, balls, bowl, cup, glass, heap, leaf, plate, roll, strewn, tray, wedge } from '../dish.js'; // prettier-ignore
import { counterAt, framed, garland, hood, pot } from '../fittings.js';
import { chop, clang } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { longTable } from '../seating.js';

const [YELLOW, RED, INK, COPPER] = [0xf4c430, 0xb8281f, 0x24201e, 0xc27a45];
const POT = Object.freeze({ x: 1.7, y: 0.62, z: 7.6 });

export const RESTAURANT: Restaurant = {
  tagline: 'One pot. When it is empty we go home.',
  hours: [11 * 60 + 30, 14 * 60 + 30],
  again: [17 * 60, 22 * 60],
  front: { body: INK, trim: YELLOW, door: RED, awning: null, posts: 0, planters: false, bare: true, sign: { ink: '#24201e', ground: '#f4c430' }, lettering: 'sans' }, // prettier-ignore
  room: {
    size: [7.6, 9.6, 3.4],
    walls: { hex: YELLOW },
    dado: { hex: INK, h: 0.8 },
    back: { region: 'brick', hex: 0x8a3a2c },
    floor: { region: 'tile', hex: 0x8d8b86, tile: 1.8 },
    ceiling: INK,
    ambient: [0.56, 0.52, 0.45],
    shade: RED,
    lamps: [[-1.75, 2.1, 2.2, 2.9, 0.8], [-1.75, 2.1, 4.6, 2.9, 0.8], [1.75, 2.1, 2.2, 2.9, 0.8], [1.75, 2.1, 4.6, 2.9, 0.8], [1.7, 0.75, 7.3, 2, 0.8, [1, 0.5, 0.2]]], // prettier-ignore
  },
  counter: { x: -1.9, z: 6.7 },
  pass: { x: 0, z: 6.4 },
  waiter: { id: 'vinylSeller', says: ['Biryani, biryani or biryani. There is also biryani.', 'Gongura is a leaf. A sour one. It holds grudges.', 'The raita is there for a reason. The reason is in the rice.'] }, // prettier-ignore
  staff: [{ id: 'growthHacker', x: -1.9, z: 8.4, headingRad: Math.PI, says: ['The dough keeps the steam in and the impatient out.', 'Knock the seal off that one. Stand back. No, further.'] }], // prettier-ignore
  guests: [
    { id: 'office7', x: -1.75 - 0.7, z: 3.1, headingRad: Math.PI / 2, seated: true, says: ['The single serving feeds three. We are one. We are winning.'] }, // prettier-ignore
    { id: 'biohacker', x: 1.75 + 0.7, z: 3.9, headingRad: -Math.PI / 2, seated: true, says: ['My ring says I am asleep. It has never had avakaya.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Dum biryani', line: 'Slept under dough for two hours. So did the cook.', price: 16, steams: true, parts: [bowl(0.135, 0.075, COPPER, 0x8a4c22), heap(0, 0, 0.11, 0xf5d88a, { y: 0.05, n: 4, h: 0.06, fleck: 0xe0862c }), roll(0.01, 0.01, 0.1, 0.022, 0x8a4220, { yaw: 0.6, y: 0.11, n: 1, end: 0xf3ead6 }), strewn(0, 0, 0.09, 0x3f8a3c, 0.1, 8)] }, // prettier-ignore
    { name: 'Gongura chicken biryani', line: 'Sour leaves, hot rice, no regrets until later.', price: 17, steams: true, parts: [leaf(0.32, 0.25), heap(0, 0, 0.115, 0xd9c26a, { n: 4, h: 0.07, fleck: 0x3d6b2c }), strewn(0, 0, 0.09, 0x2f5a26, 0.075, 12), cup(0.12, -0.07, 0xf6f3ea)] }, // prettier-ignore
    { name: 'Chicken 65', line: 'Year, chillies or days. Pick a story.', price: 12, parts: [plate(0.14, 0x24201e), balls(0, 0, 6, 0.03, 0xc3341a, { ring: 0.07, flat: 0.8 }), balls(0, 0, 2, 0.032, 0xd2451f, { y: 0.04 }), strewn(0, 0, 0.09, 0x3f8a3c, 0.075, 6), wedge(0.1, 0.07, 0xf0d23c)] }, // prettier-ignore
    { name: 'Punugulu', line: 'Small, round, gone.', price: 8, parts: [tray(0.28, 0.2, STEEL, { lining: 0xf1ead8 }), cup(0.09, -0.05, 0xf3efdf), balls(-0.03, 0.01, 5, 0.026, 0xc98836, { ring: 0.05 }), balls(-0.03, 0.01, 2, 0.026, 0xd69a48, { y: 0.045 })] }, // prettier-ignore
    { name: 'Mysore bonda', line: 'A cloud that fell in the fryer and liked it.', price: 8, parts: [plate(0.13, STEEL), cup(0, -0.07, 0xb8352a), balls(0, 0.03, 3, 0.042, 0xc88a3c, { ring: 0.05 })] }, // prettier-ignore
    { name: 'Buttermilk', line: 'Salted. Drink first, ask after.', price: 3, wide: 0.09, sips: true, parts: [...glass(0, 0, 0.036, 0.11, 0xf4f1e2, { ware: STEEL, foam: 0xfffdf4 })] }, // prettier-ignore
  ],
  art: {
    // The film of the restaurant. The pot plays the lead and does its own stunts.
    mural: cutouts('#b8281f', [
      ['#f4c430', Array.from({ length: 12 }, (_, i) => { const at = (turn: number): string => `${String(Math.round(128 + Math.cos(turn) * 230))} ${String(Math.round(92 + Math.sin(turn) * 230))}`; return `M128 92L${at((i * Math.PI) / 6)}L${at((i * Math.PI) / 6 + 0.26)}z`; }).join('')], // prettier-ignore
      ['#24201e', 'M70 76h116q14 66-22 72H92Q56 142 70 76z'],
      ['#c27a45', 'M76 80h104q12 58-18 62H94Q64 138 76 80z'],
      ['#fbf4e2', 'M66 70q62-14 124 0v11q-62-8-124 0z'],
      ['#24201e', 'M88 66q40-46 80 0q-40-9-80 0z'],
      ['#ffffff', `${dot(108, 102, 9)}${dot(148, 102, 9)}`],
      ['#24201e', `${dot(110, 103, 4)}${dot(146, 103, 4)}M92 88l26 7-1 5-27-6zM164 88l-26 7 1 5 27-6zM128 120q-20-10-34 8 18 6 34-2 16 8 34 2-14-18-34-8z`], // prettier-ignore
      ['#24201e', 'M0 148h256v12H0z'],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(kit, -1.9, 7.65, 2.6, { front: { hex: RED }, top: INK, till: 0 }, (y) => {
        for (const x of [-0.95, -0.7, 0.75, 1]) for (let i = 0; i < 4; i += 1) b.box(x, y + i * 0.055, 0.05, 0.2, 0.05, 0.16, { hex: i % 2 === 0 ? 0xf4f1e8 : YELLOW }); // prettier-ignore
      });
      // A row of copper pots over a trench of coals, big enough to hide in.
      b.box(1.7, 0, 7.9, 3.6, 0.5, 1.5, { region: 'brick', hex: 0xb3614a });
      b.box(1.7, 0.5, 7.2, 3.5, 0.04, 0.12, { hex: 0xff7a24, glow: 1.4 });
      kit.solid(-0.1, 7.15, 3.5, 8.65, 1.3);
      for (const x of [0.65, 2.75]) {
        pot(b, x, 0.56, 7.95, 0.46, 0.55, COPPER, 0xf0cf74);
        b.tin(x, 1.09, 7.95, 0.48, 0.48, 0.05, { hex: 0xf0dfb8 }, { sides: 14 });
        b.tin(x, 1.14, 7.95, 0.47, 0.1, 0.12, { hex: tin(x) }, { sides: 14 });
        b.tin(x, 1.26, 7.95, 0.05, 0.05, 0.06, { hex: INK }, { sides: 7 });
      }
      pot(b, POT.x, 0.56, POT.z, 0.46, 0.5, COPPER, 0xf2cf72);
      kit.onWall('back', () => {
        hood(b, -1.7, 3.6, 2.15, 1.3);
      });
    },
    (kit) => {
      const { b } = kit;
      for (const x of [-1.75, 1.75]) longTable(kit, x, 3.5, 3.6, { top: 0xe9c98f, bench: RED, each: 0.8 }); // prettier-ignore
      for (const x of [-1.75, 1.75]) for (const z of [2.3, 3.5, 4.7]) b.tin(x, 0.757, z, 0.05, 0.065, 0.2, { hex: STEEL }, { sides: 9 }); // prettier-ignore
      kit.onWall('west', () => {
        framed(kit, 1, 1.05, 'mural', 3.2, 2, INK);
        framed(kit, -2.4, 1.3, 'menu', 1.7, 1.06, RED);
      });
      kit.onWall('east', () => {
        for (const [x, art] of [[-2.6, 'poster'], [-1.5, 'posterTwo'], [-0.4, 'poster'], [0.7, 'posterTwo']] as const) framed(kit, x, 1.15, art, 0.9, 1.2, INK); // prettier-ignore
      });
      // Chillies and limes over the way in, against envy.
      garland(b, [-3.7, 3, 1.4], [3.7, 3, 1.4], 0.35, 34, [RED, 0xc8351f, 0x8fbf3a, RED], {
        r: 0.04,
      });
    },
  ],
  // Knock off the seal, lift the lid, and lose sight of the room.
  show: (stage) => {
    const { x, z } = POT;
    const y = 1.06;
    const seal = [0, 1, 2].map((k) => loose(stage, `seal${String(k)}`, [x, y, z], (b) => { for (let i = 0; i < 5; i += 1) { const turn = ((k * 5 + i) / 15) * Math.PI * 2; b.at(Math.cos(turn) * 0.46, 0, Math.sin(turn) * 0.46, -turn, () => { b.box(0, 0, 0, 0.09, 0.07, 0.2, { hex: i % 2 === 0 ? 0xf0dfb8 : 0xe3cd9c }); }); } })); // prettier-ignore
    const lid = loose(stage, 'lid', [x, y + 0.05, z], (b) => { b.tin(0, 0, 0, 0.47, 0.1, 0.12, { hex: COPPER }, { sides: 16 }); b.tin(0, 0.12, 0, 0.05, 0.05, 0.06, { hex: INK }, { sides: 7 }); }); // prettier-ignore
    const knock = { prompt: 'to knock off the seal', sound: chop, gain: 0.9, lastsS: 0.35 };
    let steamS = 0;
    return pastime(stage, {
      x,
      z: z - 1.05,
      reachM: 1.2,
      turns: [knock, knock, knock, { prompt: 'to lift the lid', sound: () => clang(300, 0.7), gain: 0.6, lastsS: 7 }], // prettier-ignore
      pose: (done, sinceS, deltaS) => {
        seal.forEach((piece, k) => {
          const fall = done === k + 1 ? Math.min(1, sinceS / 0.4) : done > k ? 1 : 0;
          piece.see(fall < 1);
          piece.to(0, -fall * fall * 0.6, -fall * 0.35);
        });
        const up = done === 4 ? ease(sinceS / 0.8) * ease((7 - sinceS) / 0.8) : 0;
        lid.to(up * 0.35, up * 0.75, up * 0.1);
        lid.mesh.rotation.z = -up * 0.5;
        steamS -= deltaS;
        if (up < 0.3 || steamS > 0) return;
        steamS = 0.05;
        stage.puff(x + (Math.random() - 0.5) * 0.7, y + 0.05, z + (Math.random() - 0.5) * 0.5, 0.26, 0.3); // prettier-ignore
      },
    });
  },
};

/** Lids go missing and are replaced by whatever lid there is. */
function tin(x: number): number {
  return x < 1 ? 0xb4bcc0 : COPPER;
}
