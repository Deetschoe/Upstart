/** Burma Superstar, 309 Clement: salads that are mixed in front of you, and parasols overhead. */

import { balls, bowl, cup, fold, glass, heap, plate, round, soup, strands, strewn, wood, type Part } from '../dish.js'; // prettier-ignore
import { counterAt, framed, garland, hatch, jars, shelf } from '../fittings.js';
import { chop, clang, pour } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { ease, loose, pastime } from '../pastime.js';
import type { PlaceBuilder } from '../../place-builder.js';
import type { Restaurant } from '../restaurant.js';
import { banquette, tableFor } from '../seating.js';

const [RED, GOLD, TEAK, CREAM, JADE] = [0xa3202c, 0xe0b04c, 0x6b3f28, 0xf6ead0, 0x2f7a5c];
const BOWL = Object.freeze({ x: 1.8, y: 0.955, z: 6.3 });
/** What comes on the plate in its own little heap each: leaves, nuts, seeds, garlic, lemon. */
const HEAPS = [0x2f4a24, 0xd9a05a, 0xe0c23c, 0x8a5a30, 0xf3e6c8, 0xc8321f, 0x7db24a] as const;
const compass = (r: number, of: number, lift = 0.012): Part[] => HEAPS.slice(1).map((hex, i) => heap(Math.sin(i * 1.047) * r, Math.cos(i * 1.047) * r, of, hex, { n: 1, y: lift, fleck: 0xfaf4e4 })); // prettier-ignore

/** A paper umbrella, hung upside down, because the ceiling asked for it. */
function parasol(
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  hexes: readonly [number, number],
): void {
  // prettier-ignore
  const rim = (i: number): [number, number, number] => [x + Math.sin((i / 14) * Math.PI * 2) * r, y + r * 0.34, z + Math.cos((i / 14) * Math.PI * 2) * r]; // prettier-ignore
  for (let i = 0; i < 14; i += 1) {
    b.triangle([x, y, z], rim(i + 1), rim(i), { hex: hexes[i % 2] ?? hexes[0], glow: 0.35 });
    b.triangle([x, y + 0.01, z], rim(i), rim(i + 1), { hex: hexes[0] });
  }
  b.tin(x, y - 0.12, z, 0.012, 0.018, 0.14, { hex: GOLD }, { sides: 6 });
}

export const RESTAURANT: Restaurant = {
  tagline: 'You put your name down in 2019. Your table is ready.',
  hours: [11 * 60 + 30, 21 * 60 + 30],
  front: { body: RED, trim: GOLD, door: TEAK, awning: [GOLD, RED], posts: 1, planters: true, sign: { ink: '#f3cf6c', ground: '#7a1620' }, lettering: 'hand' }, // prettier-ignore
  room: {
    size: [6.6, 9.2, 3.3],
    walls: { hex: 0xc9893c },
    dado: { region: 'wood', hex: TEAK, h: 0.95 },
    back: { hex: RED },
    floor: { region: 'wood', hex: 0x8a5232, tile: 1.1 },
    ceiling: 0x4a1a1c,
    ambient: [0.48, 0.42, 0.36],
    shade: null,
    lamps: [[-1.9, 2, 2.2, 2.8, 0.75, [1, 0.85, 0.6]], [-1.9, 2, 4.6, 2.8, 0.75, [1, 0.85, 0.6]], [1.8, 2, 2.6, 2.8, 0.75, [1, 0.85, 0.6]], [1.8, 2, 4.4, 2.6, 0.7, [1, 0.85, 0.6]], [0.2, 2.1, 6.4, 3, 0.75]], // prettier-ignore
  },
  counter: { x: -1.5, z: 6.1 },
  pass: { x: 0.2, z: 6.1 },
  waiter: { id: 'plantDealer', says: ['I mix it for you. Do not help. People help. It is a mess.', 'It has caffeine in it, the salad. Plan your evening.', 'The superstar? It is the salad. It always was.'] }, // prettier-ignore
  staff: [{ id: 'office1', x: -1.5, z: 7.9, headingRad: Math.PI, says: ['Two hours’ wait? Low season.', 'Fermented tea. In a leaf. For months. More patient than the queue.'] }], // prettier-ignore
  guests: [
    { id: 'optimist', x: -3.3 + 0.36, z: 2, headingRad: Math.PI / 2, seated: true, says: ['I ate a salad at nine and cleaned the flat at four in the morning.'] }, // prettier-ignore
    { id: 'gateAgent', x: 1.85, z: 2 + 0.67, headingRad: Math.PI, seated: true, says: ['My turn came up while I was abroad. I flew back.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Tea leaf salad', line: 'It is mixed at the table. So is your heartbeat.', price: 18, wide: 0.19, parts: [plate(0.185, CREAM, RED), ...compass(0.11, 0.045), heap(0, 0, 0.06, HEAPS[0], { n: 2 })] }, // prettier-ignore
    { name: 'Rainbow salad', line: 'Twenty-two ingredients. We dare you to name nine.', price: 19, wide: 0.18, parts: [plate(0.175, CREAM, GOLD), strands(-0.03, 0.02, 0.08, 0xf0d28a, { n: 2 }), strands(0.04, -0.02, 0.07, 0xf08a3c, { n: 2, y: 0.03 }), ...[0x7a3f98, 0x6fae4a, 0xd8486a].map((hex, i) => heap(Math.sin(i * 2.1) * 0.08, Math.cos(i * 2.1) * 0.08, 0.04, hex, { n: 1, y: 0.03 }))] }, // prettier-ignore
    { name: 'Platha and curry', line: 'Bread in eighty layers. Pull, do not cut.', price: 14, steams: true, parts: [plate(0.17, CREAM, JADE), ...cup(0.09, 0.03, 0xd9862c, JADE, 0.045), round(-0.05, 0, 0.085, 0xe2b565, { n: 4, dots: 0x9a6230 }), round(-0.05, 0, 0.055, 0xecc884, { n: 1, y: 0.03 })] }, // prettier-ignore
    { name: 'Pumpkin pork stew', line: 'A carriage, before midnight, with ginger.', price: 21, wide: 0.15, steams: true, parts: [bowl(0.13, 0.07, JADE, 0x1f5a44), soup(0.12, 0xb5622c, { y: 0.055 }, 4), balls(0, 0, 4, 0.03, 0xf0932c, { ring: 0.055, y: 0.045 }), balls(0, 0, 2, 0.027, 0x7a3d20, { ring: 0.025, y: 0.05 })] }, // prettier-ignore
    { name: 'Samusa soup', line: 'Somebody dropped a samosa in it. A genius.', price: 15, wide: 0.15, steams: true, parts: [bowl(0.13, 0.07, RED, 0x7a1620), soup(0.12, 0xc9923c, { y: 0.055 }, 4), ...[-0.04, 0.045].map((x) => fold(x, 0, 0.09, 0xd9a050, { yaw: x * 20, tall: 0.05, y: 0.045 })), strewn(0, 0, 0.08, 0x4f9a44, 0.07, 7)] }, // prettier-ignore
    { name: 'Ginger lemonade', line: 'Bites first. You started it.', price: 6, wide: 0.1, sips: true, parts: glass(0, 0, 0.04, 0.14, 0xf3e08a, { foam: 0xfdf8dc, straw: RED }) }, // prettier-ignore
  ],
  art: {
    // Golden roofs, a red sun, three balloons. It is on every wall of every such restaurant, for a reason.
    mural: cutouts('#f3b25c', [
      ['#c8321f', dot(66, 62, 30)],
      ['#a8642c', 'M0 124Q60 108 128 120T256 114V160H0z'],
      ['#6b3f28', 'M150 128V108h-8l12-14h-4l12-16 10-30 10 30 12 16h-4l12 14h-8v20z'],
      ['#e0b04c', 'M157 128v-18h30v18zM160 92l12-16 12 16zM170 50h4l2 22h-8z'],
      [
        '#6b3f28',
        'M214 130v-14h-5l8-10 6-20 6 20 8 10h-5v14zM30 132v-12h-4l7-8 5-16 5 16 7 8h-4v12z',
      ],
      ['#2f7a5c', 'M0 140Q40 126 90 138T190 134T256 140V160H0z'],
      ['#7a1620', 'M100 34a13 13 0 1 1 26 0q0 10-9 17h-8q-9-7-9-17zM109 54h8v6h-8z'],
      ['#f6ead0', 'M206 32a10 10 0 1 1 20 0q0 8-7 13h-6q-7-5-7-13zM213 47h6v5h-6z'],
      ['#2f7a5c', 'M132 18a7 7 0 1 1 14 0q0 5-5 9h-4q-5-4-5-9z'],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(kit, -1.5, 7.05, 2.9, { front: wood(TEAK), top: GOLD, till: 0.95 }, (y) => {
        // prettier-ignore
        jars(b, -0.75, y, 0, 1.1, 5, [0x2f4a24, 0xd9a05a, 0xe0c23c, 0x8a5a30, 0xc8321f], { r: 0.08, h: 0.17, lid: GOLD }); // prettier-ignore
        // The list, on a clipboard, with a pencil on a string. It is long.
        b.box(0.35, y, 0.1, 0.24, 0.02, 0.32, { hex: TEAK });
        b.box(0.35, y + 0.02, 0.1, 0.2, 0.006, 0.27, { hex: 0xfdfaf0 });
        for (let i = 0; i < 9; i += 1) b.box(0.34, y + 0.026, -0.01 + i * 0.026, 0.14 - (i % 3) * 0.02, 0.002, 0.008, { hex: 0x3a4a6a }); // prettier-ignore
      });
      hatch(kit, -1.6, 1.5, GOLD, 1.15);
      const { x, y, z } = BOWL;
      b.box(x, 0, z + 0.15, 1.7, y - 0.05, 0.95, wood(TEAK));
      b.box(x, y - 0.05, z + 0.15, 1.76, 0.05, 1.01, { hex: GOLD });
      HEAPS.slice(1).forEach((hex, i) => { b.tin(x - 0.68 + i * 0.27, y, z + 0.42, 0.08, 0.115, 0.07, { hex: CREAM }, { sides: 10, top: { hex } }); }); // prettier-ignore
      kit.solid(x - 0.88, z - 0.36, x + 0.88, z + 0.66, 1);
      kit.onWall('back', () => {
        shelf(b, -1.8, 1.75, 2.2, GOLD);
        jars(b, -1.8, 1.75, 0.13, 2, 8, [RED, JADE, GOLD, CREAM], { r: 0.09, h: 0.2, neck: 0.08 }); // prettier-ignore
        // Puppets on their strings, who have watched the queue since the beginning.
        [-0.5, -0.08, 0.34].forEach((x, i) => {
          const hex = [RED, JADE, 0x3f5fa8][i] ?? RED;
          b.box(x, 2.6, 0.12, 0.34, 0.03, 0.03, wood(TEAK));
          for (const dx of [-0.14, 0, 0.14])
            b.box(x + dx, 2.15, 0.12, 0.006, 0.46, 0.006, { hex: 0xf6ead0 });
          b.tin(x, 1.5, 0.12, 0.15, 0.06, 0.34, { hex }, { sides: 8 });
          b.tin(x, 1.84, 0.12, 0.09, 0.09, 0.05, { hex: GOLD }, { sides: 8 });
          b.tin(x, 1.89, 0.12, 0.055, 0.065, 0.13, { hex: 0xb9784c }, { sides: 9 });
          b.tin(x, 2.02, 0.12, 0.07, 0.008, 0.16, { hex: GOLD }, { sides: 7 });
          for (const side of [-1, 1]) { b.at(x + side * 0.13, 1.7, 0.12, 0, () => { b.box(0, 0, 0, 0.13, 0.05, 0.05, { hex }); }); b.box(x + side * 0.022, 1.96, 0.18, 0.012, 0.012, 0.008, { hex: 0x24140c }); } // prettier-ignore
        });
      });
    },
    (kit) => {
      const { b } = kit;
      banquette(kit, 'west', [2, 3.4, 4.8], { bench: RED, chair: TEAK, top: 0x8a5232 });
      for (const z of [2, 4]) tableFor(kit, 1.85, z, z < 3 ? 'ns' : 'nw', { w: 0.9, d: 0.72, chair: TEAK, cloth: GOLD, top: 0x8a5232 }); // prettier-ignore
      const pairs = [
        [RED, GOLD],
        [JADE, CREAM],
        [0xd8486a, CREAM],
        [GOLD, RED],
        [0x3f5fa8, GOLD],
      ] as const;
      [[-1.9, 1.5, 0.62], [-0.4, 2.7, 0.75], [1.5, 1.6, 0.6], [-1.9, 4, 0.7], [1.7, 3.8, 0.75], [0, 5, 0.6]].forEach(([x = 0, z = 0, r = 0.6], i) => { parasol(b, x, 2.72 - (i % 2) * 0.14, z, r, pairs[i % 5] ?? pairs[0]); }); // prettier-ignore
      kit.onWall('east', () => { framed(kit, -1.4, 1.35, 'mural', 2.2, 1.38, GOLD); framed(kit, 0.9, 1.4, 'menu', 1.5, 0.94, TEAK); }); // prettier-ignore
      kit.onWall('west', () => { for (const x of [2.6, 1.2, -0.2]) framed(kit, x, 1.4, x === 1.2 ? 'posterTwo' : 'poster', 0.7, 0.94, x === 1.2 ? JADE : GOLD); }); // prettier-ignore
      for (const z of [0.9, 5.8]) garland(b, [-3.25, 3.05, z], [3.25, 3.05, z], 0.18, 22, [GOLD, RED, JADE], { r: 0.06 }); // prettier-ignore
      kit.plant(2.85, 3, 1.6, GOLD);
    },
  ],
  // Seven heaps, a squeeze of lemon, two spoons. In that order, and fast.
  show: (stage) => {
    const { x, y, z } = BOWL;
    const at = [x, y, z - 0.06] as const;
    stage.piece('salad-plate', (b) => { b.tin(0, 0, 0, 0.13, 0.27, 0.05, { hex: CREAM }, { sides: 18, top: { hex: 0xe9dcc0 } }); }, ...at); // prettier-ignore
    const neat = HEAPS.map((hex, i) => loose(stage, `heap${String(i)}`, [at[0], at[1] + 0.05, at[2]], (b) => { const [r, turn] = i === 0 ? [0, 0] : [0.155, i * 1.047]; b.tin(Math.sin(turn) * r, 0, Math.cos(turn) * r, 0.07, 0.03, 0.05, { hex }, { sides: 8 }); })); // prettier-ignore
    const mixed = loose(stage, 'mixed', [at[0], at[1] + 0.05, at[2]], (b) => { b.tin(0, 0, 0, 0.19, 0.08, 0.075, { hex: 0x5a7a34 }, { sides: 12 }); for (let i = 0; i < 40; i += 1) { const r = 0.028 * Math.sqrt(i); b.at(Math.sin(i * 2.4) * r, 0.08 - r * 0.33, Math.cos(i * 2.4) * r, i, () => { b.box(0, 0, 0, 0.035, 0.018, 0.02, { hex: HEAPS[i % 7] ?? JADE }); }); } }); // prettier-ignore
    const spoon = (name: string, side: number) => loose(stage, name, [at[0], at[1] + 0.09, at[2]], (b) => { b.tin(side * 0.06, 0, 0, 0.03, 0.04, 0.018, { hex: GOLD }, { sides: 8 }); b.at(side * 0.06, 0.02, 0, side * 0.4, () => { b.box(0, 0, -0.14, 0.016, 0.014, 0.26, { hex: GOLD }); }); }); // prettier-ignore
    const [left, right] = [spoon('left', -1), spoon('right', 1)];
    const lemon = loose(stage, 'lemon', [at[0], at[1] + 0.3, at[2]], (b) => { b.tin(0, 0, 0, 0.012, 0.045, 0.045, { hex: 0xf0d23c }, { sides: 9 }); for (let i = 0; i < 4; i += 1) b.box((i % 2) * 0.02 - 0.01, -0.07 - i * 0.05, 0, 0.01, 0.022, 0.01, { hex: 0xf9eeb0 }); }); // prettier-ignore
    const stir = { prompt: 'to mix it', sound: () => clang(520, 0.14), gain: 0.35, lastsS: 0.45 };
    return pastime(stage, {
      x,
      z: z - 0.95,
      turns: [
        { prompt: 'to squeeze the lemon', sound: pour, gain: 0.35, lastsS: 1 },
        stir,
        { ...stir, prompt: 'to mix it faster', sound: () => clang(640, 0.14) },
        { ...stir, prompt: 'to finish with a flourish', sound: chop, gain: 0.5, lastsS: 4 },
      ],
      pose: (done, sinceS) => {
        const stirred = Math.max(0, done - 1);
        const blend = stirred === 0 ? 0 : (stirred - 1 + ease(sinceS / 0.4)) / 3;
        neat.forEach((one, i) => {
          one.see(blend < 0.6, 1 - blend * 0.6, 1 - blend * 0.5);
          one.mesh.rotation.y = blend * (3 + i * 0.4);
        });
        mixed.see(blend > 0.3, 0.6 + blend * 0.45, 0.5 + blend * 0.5);
        mixed.mesh.rotation.y = blend * 7;
        const turn = blend * Math.PI * 4;
        const busy = stirred > 0 && sinceS < 0.45 ? 1 : 0;
        for (const [one, side] of [
          [left, -1],
          [right, 1],
        ] as const) {
          one.see(true);
          one.to(busy === 1 ? Math.sin(turn + (side < 0 ? Math.PI : 0)) * 0.1 : side * 0.3, busy === 1 ? Math.abs(Math.sin(turn * 2)) * 0.05 : -0.06, busy === 1 ? Math.cos(turn) * 0.06 : 0); // prettier-ignore
          one.mesh.rotation.y = busy * turn;
        }
        lemon.see(done === 1 && sinceS < 0.9);
        lemon.to(0, Math.sin(sinceS * 12) * 0.01, 0);
      },
    });
  },
};
