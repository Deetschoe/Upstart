/** Pinecrest Diner, 401 Geary: open until it is tomorrow, with a jukebox that takes a coin and sides. */

import { balls, cup, fold, glass, heap, plate, round, slab, strewn, tray, wedge, type Part } from '../dish.js'; // prettier-ignore
import { condiments, counterAt, framed, griddle, hood, STEEL_PAINT, tube } from '../fittings.js';
import { jukebox, sizzle } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { bar, booth } from '../seating.js';

const [RED, CHROME, CREAM, TEAL, SYRUP, BUN] = [0xc4302c, 0xc3ccd1, 0xf8f1df, 0x3f9a96, 0x9a4f16, 0xd9994a]; // prettier-ignore
const BOX = Object.freeze({ x: 3.25, z: 5.7 });
const LIGHTS = [0xff4f6a, 0xffb53c, 0x4fe0a0, 0x4fa8ff] as const;
/** A diner measures potatoes by the shovel. */
const fries = (x: number, z: number): Part => slab(x, z, 0.1, 0.09, 0.03, 0xf0c04c, { n: 3, gap: 0.004 }); // prettier-ignore

export const RESTAURANT: Restaurant = {
  tagline: 'Breakfast is not a time. It is a position.',
  front: {
    body: CREAM,
    trim: RED,
    door: CHROME,
    awning: null,
    posts: 1,
    planters: false,
    sign: { ink: '#ffffff', ground: '#c4302c' },
    lettering: 'hand', // prettier-ignore
    // Neon over the door and three stripes of chrome, as a diner is legally required to have.
    trimmings: (b) => {
      for (let i = 0; i < 3; i += 1) b.box(0, 0.16 + i * 0.13, 0.2, 6.6, 0.05, 0.04, { hex: i === 1 ? RED : CHROME }); // prettier-ignore
      for (const side of [-1, 1])
        b.box(side * 3.2, 2.5, 0.3, 0.05, 0.9, 0.05, { hex: 0xff4f6a, glow: 1.2 });
    },
  },
  room: {
    size: [8, 8.8, 3],
    walls: { hex: 0xf3dfae },
    dado: { hex: RED, h: 1 },
    floor: { region: 'checker', hex: 0xffffff, tile: 1.6 },
    ceiling: CREAM,
    ambient: [0.66, 0.62, 0.57],
    shade: null,
    lamps: [[-2.6, 2, 2, 2.8, 0.65, [1, 0.9, 0.7]], [-2.6, 2, 4, 2.8, 0.65, [1, 0.9, 0.7]], [1.4, 2.2, 3, 3.2, 0.7], [-0.8, 2.2, 6.6, 3.2, 0.7], [3.2, 1.2, 5.2, 2.4, 0.8, [1, 0.5, 0.6]]], // prettier-ignore
  },
  counter: { x: -1.5, z: 5.9 },
  pass: { x: 0.4, z: 5.9 },
  waiter: { id: 'ticketAgent', says: ['Coffee. That was not a question, hon.', 'It is four in the morning somewhere in this room.', 'Eggs how? “Yes” is not how.'] }, // prettier-ignore
  staff: [{ id: 'office8', x: -1.5, z: 7.6, headingRad: Math.PI, says: ['I flipped my first pancake in ’84. It is still up there.', 'Everything is off menu if you say please.'] }], // prettier-ignore
  guests: [
    { id: 'securityOfficer', x: -2.75 - 0.29, z: 2 - 0.67, headingRad: 0, seated: true, says: ['I am on a break. The break has been on since Tuesday.'] }, // prettier-ignore
    { id: 'stealthFounder', x: 1.6 - 0.31 - 0.36, z: 2.85, headingRad: Math.PI / 2, seated: true, says: ['I cannot say what I am eating. It is pre-announcement. It is waffles.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Tall stack', line: 'Load-bearing pancakes. Permit pending.', price: 13, steams: true, parts: [plate(0.17, CREAM, RED), round(0, 0, 0.1, 0xe0a552, { n: 5, t: 0.02, top: 0xc9853a }), slab(0, 0, 0.04, 0.04, 0.02, 0xf9e07a, { y: 0.115, yaw: 0.4 }), strewn(0, 0, 0.08, SYRUP, 0.115, 9)] }, // prettier-ignore
    { name: 'Pinecrest burger', line: 'With fries, a pickle, and an unasked opinion.', price: 16, steams: true, parts: [tray(0.34, 0.24, RED, { lining: CREAM }), fries(0.09, 0), round(-0.07, 0, 0.058, BUN, { n: 1, t: 0.022 }), round(-0.07, 0, 0.066, 0x5a2f1c, { n: 1, t: 0.02, y: 0.024 }), round(-0.07, 0, 0.068, 0x7db24a, { n: 1, t: 0.008, y: 0.046 }), balls(-0.07, 0, 1, 0.058, BUN, { y: 0.052, flat: 0.55 })] }, // prettier-ignore
    { name: 'Three-egg omelet', line: 'Folded like a letter from the bank.', price: 14, steams: true, parts: [plate(0.17, CREAM, TEAL), heap(0.08, 0.02, 0.05, 0xc98a3c, { n: 2, fleck: 0xf0d08a }), fold(-0.04, 0, 0.19, 0xf6cf5c, { filling: 0xd9502e, tall: 0.05, yaw: 0.3 })] }, // prettier-ignore
    { name: 'Cherry pie', line: 'Damn fine. We have been asked not to say more.', price: 8, wide: 0.13, parts: [plate(0.13, CREAM, RED), wedge(0, 0, 0xa81f34, 0.09), strewn(0, 0, 0.05, 0xe9bf78, 0.05, 8), balls(0.06, 0.05, 1, 0.032, 0xfff8f0)] }, // prettier-ignore
    { name: 'Bottomless coffee', line: 'We checked. There is a bottom. We refill it.', price: 4, wide: 0.1, sips: true, steams: true, parts: [...cup(0, 0, 0x2f1a10, CREAM)] }, // prettier-ignore
    { name: 'Cherry milkshake', line: 'Comes with a straw and a workout.', price: 8, wide: 0.1, sips: true, parts: glass(0, 0, 0.044, 0.15, 0xf3a8b4, { foam: 0xfff8f0, straw: RED }) }, // prettier-ignore
  ],
  art: {
    // The road out of town, which every diner believes itself to be on.
    mural: cutouts('#f0935a', [
      ['#f8d06a', dot(128, 70, 30)],
      ['#7a4a78', 'M0 92l38-34 30 22 34-40 40 44 34-28 40 32 40-20V160H0z'],
      ['#4a2f58', 'M0 100l50-12 60 12 60-10 86 10v60H0z'],
      ['#2a2430', 'M60 160L122 96h12l62 64z'],
      ['#f8f1df', 'M126 100h4l1 8h-6zM125 116h6l2 12h-10zM122 138h12l3 22h-18z'],
      ['#3f9a96', 'M24 100h44v24H24z'],
      ['#c4302c', 'M20 94h52v7H20zM40 66h6v30h-6zM30 60h26v14H30z'],
      ['#f8d06a', 'M28 106h12v9H28zM44 106h12v9H44z'],
      ['#2f5a44', 'M206 128V84h9v44zM196 106v-14h5v9h6v5zM224 100V88h-5v7h-6v5z'],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      bar(kit, { x: 1.6, z: 3, long: 3.9, along: 'z', side: -1, front: { hex: RED }, top: { hex: CREAM }, stool: TEAL, seats: 5 }); // prettier-ignore
      for (let i = 0; i < 3; i += 1)
        b.box(1.27, 0.3 + i * 0.22, 3, 0.03, 0.04, 3.9, { hex: CHROME });
      for (const z of [1.6, 3, 4.4]) condiments(b, 1.7, z, [RED, 0xf0c04c, CREAM, 0x5a2f1c]);
      // Pie, under a dome, in the exact middle of everybody's sight.
      b.tin(1.72, 1.02, 2.3, 0.05, 0.17, 0.1, { hex: CHROME }, { sides: 12 });
      b.tin(1.72, 1.12, 2.3, 0.13, 0.15, 0.05, { hex: BUN }, { sides: 12, top: { hex: 0xa81f34 } });
      counterAt(kit, -1.5, 6.85, 3.2, { front: { hex: RED }, top: CREAM, till: 1.15 }, (y) => {
        // Two pots: with, and with less.
        for (const [dx, hex] of [[-1, 0x2f1a10], [-0.7, 0xf08a2c]] as const) { b.box(dx, y, 0, 0.24, 0.04, 0.24, { hex: CHROME }); b.tin(dx, y + 0.04, 0, 0.09, 0.06, 0.14, { hex: 0x2f1a10 }, { sides: 9 }); b.tin(dx, y + 0.18, 0, 0.06, 0.07, 0.03, { hex }, { sides: 9 }); } // prettier-ignore
        for (let i = 0; i < 6; i += 1) b.tin(0.05 + (i % 3) * 0.13, y + Math.floor(i / 3) * 0.08, 0, 0.045, 0.055, 0.075, { hex: CREAM }, { sides: 8 }); // prettier-ignore
      });
      griddle(kit, -1.5, 8.3, 2.4, STEEL_PAINT);
      kit.onWall('back', () => {
        hood(b, 1.5, 2.6);
      });
      kit.onWall('back', () => {
        framed(kit, -1.9, 1.5, 'menu', 1.9, 1.19, CHROME);
      });
    },
    (kit) => {
      const { b } = kit;
      for (const z of [2, 4]) booth(kit, -2.75, z, { bench: RED, top: CREAM, w: 1.6, tall: 1.2 });
      for (const z of [2, 4]) { condiments(b, -3.2, z, [RED, 0xf0c04c, CREAM]); tube(kit, -2.75, z, 1.3); } // prettier-ignore
      tube(kit, 1.6, 3, 2.6);
      tube(kit, -1.4, 6.9, 2.4);
      kit.onWall('west', () => {
        framed(kit, 1.4, 1.35, 'mural', 1.9, 1.19, CHROME);
      });
      kit.onWall('east', () => { framed(kit, -2.6, 1.35, 'poster', 0.8, 1.07, CHROME); framed(kit, -1.2, 1.35, 'posterTwo', 0.8, 1.07, CHROME); }); // prettier-ignore
      // The clock with red neon round it. Every number on it is a four.
      kit.onWall('west', () => { b.at(-2.2, 1.9, 0.04, 0, () => { for (let i = 0; i < 12; i += 1) { const [s, c] = [Math.sin(i * 0.5236), Math.cos(i * 0.5236)]; b.box(s * 0.3, c * 0.3 - 0.035, 0, 0.13, 0.07, 0.04, { hex: 0xff4f6a, glow: 1 }); b.box(s * 0.2, c * 0.2 - 0.02, 0.012, 0.03, 0.04, 0.01, { hex: 0x2a2430 }); } b.box(0, -0.2, -0.01, 0.4, 0.4, 0.02, { hex: CREAM }); b.box(0, 0, 0.02, 0.02, 0.17, 0.01, { hex: 0x2a2430 }); b.box(0.05, -0.01, 0.02, 0.12, 0.02, 0.01, { hex: 0x2a2430 }); }); }); // prettier-ignore
      // The jukebox itself.
      b.at(BOX.x + 0.4, 0, BOX.z, -Math.PI / 2, () => {
        b.box(0, 0, 0, 1, 0.95, 0.55, { region: 'wood', hex: 0x8a3a24 });
        b.box(0, 0.95, 0, 0.92, 0.22, 0.52, { region: 'wood', hex: 0x8a3a24 });
        b.box(0, 1.17, 0, 0.72, 0.17, 0.5, { region: 'wood', hex: 0x8a3a24 });
        b.box(0, 0.12, 0.28, 0.62, 0.42, 0.02, { hex: BUN });
        for (let i = 0; i < 5; i += 1)
          b.box(-0.24 + i * 0.12, 0.12, 0.295, 0.025, 0.42, 0.015, { hex: CHROME });
        b.box(0, 0.76, 0.28, 0.66, 0.42, 0.02, { hex: 0x2a2430 });
        b.box(0, 0.6, 0.31, 0.7, 0.12, 0.08, STEEL_PAINT);
        for (let i = 0; i < 8; i += 1) b.box(-0.28 + i * 0.08, 0.7, 0.32, 0.055, 0.03, 0.05, { hex: i % 2 === 0 ? CREAM : RED }); // prettier-ignore
      });
      kit.solid(BOX.x + 0.12, BOX.z - 0.5, 3.98, BOX.z + 0.5, 1.4);
    },
  ],
  // One coin, one tune, three tunes in all. The lights run, the record turns, the cook pretends not to dance.
  show: (stage) => {
    const at = [BOX.x + 0.1, 0, BOX.z] as const;
    const tubes = LIGHTS.map((hex, i) => loose(stage, `tube${String(i)}`, [...at], (b) => { b.at(0, 0, 0, -Math.PI / 2, () => { for (const side of [-1, 1]) b.box(side * (0.44 - i * 0.045), 0.1, 0, 0.04, 1.02 + i * 0.07, 0.04, { hex, glow: 1.3 }); b.box(0, 1.1 + i * 0.07, 0, 0.9 - i * 0.09, 0.04, 0.04, { hex, glow: 1.3 }); }); })); // prettier-ignore
    const record = loose(stage, 'record', [at[0] - 0.02, 0.97, at[2]], (b) => { b.at(0, 0, 0, -Math.PI / 2, () => { for (let i = 0; i < 12; i += 1) { const [a, c] = [i * 0.5236, (i + 1) * 0.5236]; b.triangle([0, 0, 0], [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0], [Math.cos(c) * 0.18, Math.sin(c) * 0.18, 0], { hex: i % 6 === 0 ? 0x5a5a62 : 0x101014 }); b.triangle([0, 0, 0.004], [Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.004], [Math.cos(c) * 0.06, Math.sin(c) * 0.06, 0.004], { hex: i % 6 < 3 ? RED : 0xf0c04c }); } }); }); // prettier-ignore
    const note = loose(stage, 'note', [at[0] - 0.15, 1.45, at[2]], (b) => { b.at(0, 0, 0, -Math.PI / 2, () => { b.box(-0.05, 0, 0, 0.07, 0.05, 0.02, { hex: LIGHTS[1], glow: 1 }); b.box(-0.02, 0, 0, 0.016, 0.2, 0.02, { hex: LIGHTS[1], glow: 1 }); b.box(0.02, 0.17, 0, 0.08, 0.035, 0.02, { hex: LIGHTS[1], glow: 1 }); }); }); // prettier-ignore
    const lastsS = 9;
    return pastime(stage, {
      x: BOX.x - 0.75,
      z: BOX.z,
      turns: [
        { prompt: 'to play a slow one', sound: () => jukebox(0), gain: 0.5, lastsS },
        { prompt: 'to play a fast one', sound: () => jukebox(1), gain: 0.5, lastsS },
        { prompt: 'to play B7', sound: () => jukebox(2), gain: 0.5, lastsS },
      ],
      took: (done) => {
        if (done === 3) stage.play(sizzle(), 0.4, -1.5, 8.3);
      },
      pose: (done, sinceS, _deltaS, t) => {
        const on = done > 0 && sinceS < 8.2;
        const beat = Math.floor(sinceS * (done === 1 ? 3 : 6));
        tubes.forEach((tube1, i) => { tube1.see(on ? (beat + i) % 4 < 2 : Math.floor(t * 0.7) % 4 === i); }); // prettier-ignore
        record.see(true);
        record.mesh.rotation.x = on ? -sinceS * 4 : 0;
        note.see(on);
        note.to(0, (sinceS * 0.35) % 0.7, Math.sin(sinceS * 3) * 0.15);
      },
    });
  },
};
