/** Swan Oyster Depot, 1517 Polk: one marble counter, eighteen stools, and no other plans. */

import { balls, bowl, glass, heap, leaf, plate, round, soup, strewn, wedge, type Part } from '../dish.js'; // prettier-ignore
import { framed, globe, shelf } from '../fittings.js';
import { clang, chop, pour } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { bar } from '../seating.js';

const [WHITE, NAVY, MARBLE, ICE, SHELL, PINK] = [0xf6f3ea, 0x23405c, 0xe8e6e4, 0xdfeef2, 0x8d8a84, 0xe9786a]; // prettier-ignore
const BED = Object.freeze({ x: 0.95, y: 0.95, z: 8.75 });
/** On ice, open, with something bright on top. */
const shells = (n: number): Part[] => [
  plate(0.17, 0xc7ced2),
  heap(0, 0, 0.14, ICE, { n: 1, h: 0.03, fleck: 0xffffff }),
  balls(0, 0, n, 0.03, SHELL, { ring: 0.1, y: 0.03, flat: 0.4, long: 1.4, tip: 0xf0e6d6 }),
  wedge(0, 0, 0xf0d23c),
];

export const RESTAURANT: Restaurant = {
  tagline: 'Eighteen stools since 1912. The queue is the waiting room.',
  hours: [8 * 60, 14 * 60 + 30],
  front: { body: WHITE, trim: NAVY, door: NAVY, awning: [NAVY, WHITE], posts: 0, planters: false, sign: { ink: '#23405c', ground: '#f6f3ea' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [4.9, 10.6, 3.5],
    walls: { hex: 0xf0e8d4 },
    dado: { region: 'tile', hex: WHITE, h: 1.3 },
    floor: { region: 'tile', hex: 0x8a9298, tile: 0.7 },
    ceiling: 0xf4efe2,
    ambient: [0.68, 0.68, 0.66],
    shade: null,
    lamps: [[-0.3, 2.4, 2.2, 3, 0.6], [-0.3, 2.4, 4.6, 3, 0.6], [-0.3, 2.4, 7, 3, 0.6], [1, 2.3, 8.8, 2.4, 0.6]], // prettier-ignore
  },
  counter: { x: -0.75, z: 8.55 },
  pass: { x: 1.05, z: 7.4 },
  waiter: { id: 'busDriver', says: ['Sit. Left stool wobbles. It has always wobbled. It is protected.', 'Cash. And do not read the menu, it is just the wall.', 'You came at noon? Bold. Everybody else came yesterday.'] }, // prettier-ignore
  staff: [{ id: 'office11', x: -0.75, z: 10, headingRad: Math.PI, says: ['Twist, do not stab. It is an oyster, not a password.', 'We are cousins. All of us. Don’t ask in which direction.'] }], // prettier-ignore
  guests: [
    { id: 'investor', x: -0.6 - 0.71, z: 2.2, headingRad: Math.PI / 2, seated: true, says: ['I queued two hours. I have staff for that. They queued behind me.'] }, // prettier-ignore
    { id: 'fogWatcher', x: -0.6 - 0.71, z: 5.4, headingRad: Math.PI / 2, seated: true, says: ['Same stool since 1981. It knows me.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Six oysters', line: 'They were in the bay an hour ago. So were you, in traffic.', price: 21, parts: shells(6) }, // prettier-ignore
    { name: 'Crab cocktail', line: 'A shipwreck in a glass, all survivors delicious.', price: 19, wide: 0.13, parts: [plate(0.11, WHITE, NAVY), ...glass(0, 0, 0.055, 0.09, 0xc9341f, { n: 1 }), heap(0, 0, 0.06, 0xf6d9c4, { y: 0.09, n: 3, h: 0.05, fleck: 0xe0562c }), wedge(0.08, 0.05, 0xf0d23c)] }, // prettier-ignore
    { name: 'Clam chowder', line: 'Thin, on purpose. Boston may write a letter.', price: 9, wide: 0.13, steams: true, parts: [bowl(0.105, 0.06, WHITE, 0xe6e2d8), soup(0.095, 0xf4ecd6, { y: 0.05 }, 4), strewn(0, 0, 0.07, 0xe9c27a, 0.06, 6), strewn(0, 0, 0.06, 0x4f8a3c, 0.062, 5)] }, // prettier-ignore
    { name: 'Sicilian sashimi', line: 'Not on the board. You did not hear it from me.', price: 29, parts: [plate(0.17, WHITE, NAVY), ...[0, 1, 2, 3, 4, 5].map((i) => round(Math.sin(i * 1.05) * 0.09, Math.cos(i * 1.05) * 0.09, 0.034, [PINK, 0xf3cfc0, 0xc8344a][i % 3] ?? PINK, { n: 1, t: 0.012, long: 1.4 })), strewn(0, 0, 0.13, 0x3f5a34, 0.03, 9), strewn(0, 0, 0.12, 0xe8e0c0, 0.032, 7)] }, // prettier-ignore
    { name: 'Smoked trout', line: 'On rye, with the respect of a small nap.', price: 14, parts: [leaf(0.3, 0.2), ...[-0.07, 0.07].flatMap((x) => [round(x, 0, 0.055, 0x7a4c2c, { n: 2, t: 0.016 }), heap(x, 0, 0.04, 0xe8b094, { n: 1, y: 0.028, h: 0.018 })]), strewn(0, 0, 0.09, 0x6f9a44, 0.05, 6)] }, // prettier-ignore
    { name: 'Anchor-style steam beer', line: 'It is ten in the morning. We do not judge. We pour.', price: 7, wide: 0.1, sips: true, parts: glass(0, 0, 0.04, 0.13, 0xc9822c, { foam: 0xfdf6e4 }) }, // prettier-ignore
  ],
  art: {
    // Whoever painted it had seen a crab, but possibly only the one.
    mural: cutouts('#9cc4cc', [
      ['#f6f3ea', 'M0 118Q32 106 64 118T128 118T192 118T256 118V160H0z'],
      ['#23405c', 'M0 134Q32 122 64 134T128 134T192 134T256 134V160H0z'],
      ['#d9502e', 'M70 78Q74 40 128 40Q182 40 186 78Q176 112 128 114Q80 112 70 78z'],
      ['#d9502e', 'M72 66Q40 60 38 34Q28 20 46 14Q42 28 54 30Q60 18 52 12Q74 14 66 34Q64 48 82 54zM184 66Q216 60 218 34Q228 20 210 14Q214 28 202 30Q196 18 204 12Q182 14 190 34Q192 48 174 54z'], // prettier-ignore
      ['#a83418', 'M74 92L44 102 40 120 34 118 38 98 70 84zM84 104L62 118 60 134 54 133 56 114 78 98zM182 92L212 102 216 120 222 118 218 98 186 84zM172 104L194 118 196 134 202 133 200 114 178 98z'], // prettier-ignore
      ['#ffffff', `${dot(112, 44, 9)}${dot(144, 44, 9)}`],
      ['#24140c', `${dot(114, 45, 4.5)}${dot(142, 45, 4.5)}M104 84q24 16 48 0l-3-4q-21 12-42 0z`],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      // The counter. That is the restaurant.
      bar(kit, { x: -0.6, z: 4.5, long: 6.4, along: 'z', side: -1, front: { region: 'tile', hex: WHITE }, top: { hex: MARBLE }, stool: NAVY, seats: 8, deep: 0.7 }); // prettier-ignore
      for (let i = 0; i < 14; i += 1) b.box(-0.6 + Math.sin(i * 2.7) * 0.2, 0.756, 1.6 + i * 0.44, 0.3, 0.002, 0.02, { hex: 0xc4c6c8 }); // prettier-ignore
      // Behind it the ice, and everything that lay in the sea this morning.
      b.box(2.05, 0, 3.4, 0.75, 0.8, 3.9, { region: 'tile', hex: WHITE });
      b.box(2.05, 0.8, 3.4, 0.7, 0.07, 3.8, { hex: ICE });
      for (let i = 0; i < 9; i += 1) {
        const z = 1.75 + i * 0.41;
        if (i % 3 === 0) for (let k = 0; k < 6; k += 1) b.tin(1.88 + (k % 2) * 0.2, 0.87, z - 0.1 + Math.floor(k / 2) * 0.13, 0.05, 0.07, 0.03, { hex: SHELL }, { sides: 7, top: { hex: 0xf0e6d6 } }); // prettier-ignore
        else if (i % 3 === 1) { b.tin(2.02, 0.87, z, 0.17, 0.1, 0.07, { hex: 0xd9502e }, { sides: 9 }); for (const side of [-1, 1]) for (const dz of [-0.09, 0, 0.09]) b.box(2.02 + side * 0.2, 0.87, z + dz, 0.12, 0.025, 0.03, { hex: 0xc04424 }); } // prettier-ignore
        else for (const dx of [-0.12, 0.1]) b.at(2 + dx, 0.87, z, 0.3, () => { b.box(0, 0, 0, 0.1, 0.06, 0.34, { hex: 0x9ab0ba }); b.box(0, 0.02, 0.22, 0.12, 0.02, 0.09, { hex: 0x7f98a4 }); }); // prettier-ignore
      }
      kit.solid(1.65, 1.4, 2.45, 5.4, 1);
    },
    (kit) => {
      const { b } = kit;
      // Where one pays, at the far end, on more marble.
      kit.b.at(-0.75, 0, 9.35, Math.PI, () => { kit.counter(1.9, 0.6, 1.05, { region: 'tile', hex: WHITE }, MARBLE); kit.till(-0.4, 1.06, 0, 0); b.tin(0.45, 1.06, 0, 0.12, 0.16, 0.16, { hex: 0xc7ced2 }, { sides: 10, top: { hex: ICE } }); }); // prettier-ignore
      kit.solid(-1.7, 9.05, 0.2, 9.65, 1.06);
      const { x, y, z } = BED;
      b.box(x + 0.25, 0, z + 0.15, 1.5, y - 0.09, 0.85, { region: 'tile', hex: WHITE });
      b.box(x + 0.25, y - 0.09, z + 0.15, 1.56, 0.05, 0.91, { hex: MARBLE });
      b.box(x + 0.25, y - 0.04, z + 0.2, 1.4, 0.04, 0.72, { hex: ICE });
      for (let i = 0; i < 14; i += 1) b.tin(x + 0.3 + (i % 5) * 0.15, y, z + 0.2 + Math.floor(i / 5) * 0.14, 0.045, 0.06, 0.03, { hex: SHELL }, { sides: 7 }); // prettier-ignore
      kit.solid(x - 0.52, z - 0.3, x + 1.03, z + 0.6, y);
      kit.onWall('east', () => {
        // The menu is the wall: boards, painted by hand and corrected by other hands.
        for (let i = 0; i < 9; i += 1) { b.box(-3.6 + (i % 3) * 0.95, 1.55 + Math.floor(i / 3) * 0.44, 0.02, 0.88, 0.38, 0.025, { hex: i % 2 === 0 ? 0xfdfaf0 : 0xf3e6b8 }); b.box(-3.66 + (i % 3) * 0.95, 1.76 + Math.floor(i / 3) * 0.44, 0.036, 0.6, 0.07, 0.006, { hex: i % 4 === 0 ? 0xc0392b : NAVY }); b.box(-3.6 + (i % 3) * 0.95, 1.64 + Math.floor(i / 3) * 0.44, 0.036, 0.44, 0.04, 0.006, { hex: 0x6a7278 }); } // prettier-ignore
        framed(kit, 0.6, 1.5, 'mural', 1.9, 1.19, NAVY);
        shelf(b, 2.9, 1.6, 1.5, 0x8a5a3a);
        for (let i = 0; i < 8; i += 1) b.tin(2.28 + i * 0.18, 1.6, 0.13, 0.04, 0.04, 0.19, { hex: i % 3 === 0 ? 0x4a7a3c : 0x7a3a1c }, { sides: 7 }); // prettier-ignore
      });
      kit.onWall('west', () => {
        for (const [x2, art] of [[3.6, 'poster'], [1.9, 'menu'], [0.2, 'posterTwo'], [-1.4, 'poster']] as const) framed(kit, x2, 1.6, art, art === 'menu' ? 1.3 : 0.7, art === 'menu' ? 0.81 : 0.93, NAVY); // prettier-ignore
        // A swordfish nobody admits to having caught.
        b.box(-3.3, 2.2, 0.1, 1.1, 0.26, 0.14, { hex: 0x4a6a86 });
        b.box(-3.3, 2.18, 0.1, 0.9, 0.08, 0.13, { hex: 0xdfe6ea });
        b.box(-2.45, 2.32, 0.1, 0.65, 0.03, 0.03, { hex: 0x3a5468 });
        b.box(-3.95, 2.12, 0.1, 0.1, 0.46, 0.04, { hex: 0x3a5468 });
        b.box(-3.15, 2.46, 0.1, 0.18, 0.2, 0.04, { hex: 0x3a5468 });
      });
      for (const z2 of [2.2, 4.6, 7]) globe(kit, -0.3, 2.45, z2, 0.17, 0xfff6e0, NAVY);
    },
  ],
  // Knife in, twist, lid off, lemon. The pearl is one in seven, like in no sea at all.
  show: (stage) => {
    const { x, y, z } = BED;
    const spot = [x, y + 0.03, z - 0.02] as const;
    const base = loose(stage, 'shell', [...spot], (b) => { b.tin(0, 0, 0, 0.09, 0.13, 0.04, { hex: SHELL }, { sides: 11, top: { hex: 0xefe6da } }); b.tin(0.01, 0.041, 0, 0.09, 0.05, 0.016, { hex: 0xcfc3b0 }, { sides: 9 }); b.tin(0.05, 0.043, 0.01, 0.03, 0.02, 0.012, { hex: 0x6f6a66 }, { sides: 7 }); }); // prettier-ignore
    const lid = loose(stage, 'lid', [...spot], (b) => { b.tin(0, 0.042, 0, 0.13, 0.06, 0.035, { hex: 0x9c988e }, { sides: 11 }); for (const r of [0.1, 0.075]) b.tin(0, 0.05 + (0.1 - r) * 0.5, 0, r + 0.012, r, 0.012, { hex: 0x77736c }, { sides: 11 }); }); // prettier-ignore
    const knife = loose(stage, 'knife', [...spot], (b) => { b.box(0, 0.035, -0.17, 0.018, 0.006, 0.12, { hex: 0xc7ced2 }); b.box(0, 0.025, -0.28, 0.035, 0.03, 0.12, { region: 'wood', hex: 0x8a5a3a }); }); // prettier-ignore
    const lemon = loose(stage, 'lemon', [...spot], (b) => { b.tin(0, 0, 0, 0.035, 0.012, 0.03, { hex: 0xf0d23c }, { sides: 9 }); }); // prettier-ignore
    const pearl = loose(stage, 'pearl', [...spot], (b) => { b.tin(-0.04, 0.055, 0.02, 0.012, 0.018, 0.014, { hex: 0xffffff, glow: 0.6 }, { sides: 8 }); b.tin(-0.04, 0.069, 0.02, 0.018, 0.008, 0.012, { hex: 0xffffff, glow: 0.6 }, { sides: 8 }); }); // prettier-ignore
    let count = 0;
    return pastime(stage, {
      x: x - 0.05,
      z: z - 0.95,
      turns: [
        { prompt: 'to put the knife in', sound: chop, gain: 0.5, lastsS: 0.5 },
        { prompt: 'to twist', sound: () => clang(300, 0.25), gain: 0.5, lastsS: 0.9 },
        { prompt: 'to add lemon', sound: pour, gain: 0.35, lastsS: 0.9 },
        { prompt: 'to slurp it', sound: pour, gain: 0.8, lastsS: 1.8 },
      ],
      took: (done) => {
        if (done === 1) count += 1;
        if (done === 2 && count % 7 === 3) stage.play(clang(1760, 1.6), 0.5, x, z);
      },
      pose: (done, sinceS) => {
        const opened = done === 2 ? ease(sinceS / 0.6) : done > 2 ? 1 : 0;
        const goes = done === 4 ? ease(sinceS / 0.5) : 0;
        base.see(goes < 1);
        base.to(0, goes * 0.45, -goes * 0.4);
        base.mesh.rotation.x = -goes * 0.7;
        lid.see(true);
        lid.to(-opened * 0.3, Math.sin(opened * Math.PI) * 0.16 - opened * 0.045, 0);
        lid.mesh.rotation.z = opened * Math.PI * 0.94;
        knife.see(done < 3);
        knife.to(done === 0 ? 0.24 : opened * 0.24, 0, done === 0 ? 0 : 0.06 * ease(sinceS / 0.2) - opened * 0.06); // prettier-ignore
        knife.mesh.rotation.z = done === 2 ? Math.sin(sinceS * 14) * 0.5 * (1 - opened) : 0;
        lemon.see(done === 3 && sinceS < 0.8);
        lemon.to(0, 0.16 - sinceS * 0.05, 0);
        pearl.see(done >= 2 && count % 7 === 3);
      },
    });
  },
};
