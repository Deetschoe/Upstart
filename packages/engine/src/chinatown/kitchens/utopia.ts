/** Utopia, off Waverly Place: nine clay pots on nine flames, and forty minutes, no less. */

import { bowl, cup, heap, plate, roll, slab, soup, strewn, balls, type Part } from '../../places/eateries/dish.js'; // prettier-ignore
import { counterAt, framed, hood, isNear, jars, shelf } from '../../places/eateries/fittings.js';
import { clang, sizzle } from '../../places/eateries/kitchen-sounds.js';
import { ease, loose } from '../../places/eateries/pastime.js';
import type { Restaurant } from '../../places/eateries/restaurant.js';
import { banquette, tableFor } from '../../places/eateries/seating.js';
import { cutouts, dot } from '../../places/eateries/mural.js';
import { bubble } from '../tones.js';
import { CREAM, INK, lantern, lattice, RED, signOf, slips } from '../inside.js';

const [CLAY, SOOT, RICE, GOLDEN, TEAL] = [0xb9744a, 0x4a342a, 0xfdf6e4, 0xc98a34, 0x2f6a70];
const STOVE = Object.freeze({ x: 1.35, y: 0.86, z: 5.95 });
/** The one in the middle of the front row is yours. */
const MINE = Object.freeze({ x: STOVE.x, y: STOVE.y + 0.07, z: STOVE.z - 0.24 });
/** Between two quarter turns, before the rice minds. */
const QUARTER_S = 2.4;
const BURNS_S = 11;

const inPot = (...bits: Part[]): Part[] => [
  bowl(0.13, 0.1, CLAY, 0x6a4030),
  heap(0, 0, 0.11, RICE, { n: 2, y: 0.06, h: 0.03 }),
  ...bits,
];

export const RESTAURANT: Restaurant = {
  tagline: 'Rice, a pot, a flame. The best part is stuck to the bottom.',
  hours: [11 * 60, 22 * 60],
  front: { body: TEAL, trim: CREAM, door: CLAY, awning: null, posts: 1, planters: true, sign: { ink: '#fbeccb', ground: '#234f54' }, lettering: 'hand' }, // prettier-ignore
  room: {
    size: [6, 7.4, 2.9],
    walls: { hex: 0xf0dcc0 },
    dado: { hex: TEAL, h: 0.9 },
    back: { region: 'brick', hex: 0xa86048 },
    floor: { region: 'wood', hex: 0xa87450, tile: 1.3 },
    ceiling: 0xe9d8bc,
    ambient: [0.54, 0.5, 0.44],
    shade: CLAY,
    lamps: [[-1.9, 2, 1.7, 2.6, 0.7], [-1.9, 2, 3.6, 2.6, 0.7], [1.6, 2, 2.4, 2.8, 0.7], [1.35, 1.75, 5.7, 2.6, 0.9, [1, 0.62, 0.3]]], // prettier-ignore
  },
  counter: { x: -1.5, z: 4.75 },
  pass: { x: 0.1, z: 5 },
  waiter: { id: 'grocer', says: ['Forty minutes. We start when you sit. We started when you parked.', 'Soy sauce first, then lid, then you wait. You will not wait.', 'Scrape the bottom. That is not burnt. That is the reward.'] }, // prettier-ignore
  staff: [
    { id: 'plantDealer', x: 1.3, z: 6.95, headingRad: Math.PI, says: ['A quarter turn. Then another. A pot has four sides, like a square, but round.', 'You hear that crackle? That is the rice, thanking you.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'promptPoet', x: 1.9, z: 2.4 + 0.67, headingRad: Math.PI, seated: true, says: ['The crust is the poem. The rest is the introduction.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Sausage & bacon clay pot', line: 'Both cured. Neither sorry.', price: 14, steams: true, parts: inPot(roll(-0.03, -0.03, 0.11, 0.014, 0x9a2a20, { n: 1, y: 0.1, yaw: 0.4 }), slab(0.03, 0.03, 0.08, 0.035, 0.014, 0x8a3a24, { n: 1, y: 0.095, top: 0xd9a08a }), strewn(0, 0, 0.08, 0x5fa044, 0.105, 8)) }, // prettier-ignore
    { name: 'Chicken & mushroom clay pot', line: 'The mushroom did the work. The chicken got the name.', price: 14, steams: true, parts: inPot(balls(0, 0, 2, 0.032, 0x4a2c1c, { ring: 0.05, y: 0.095, flat: 0.5 }), slab(0, 0, 0.09, 0.045, 0.02, 0xd9a86a, { n: 1, y: 0.095, yaw: 0.8 }), strewn(0, 0, 0.08, 0x5fa044, 0.115, 7)) }, // prettier-ignore
    { name: 'Eel clay pot', line: 'Slippery on Monday. Glazed by Friday.', price: 17, steams: true, parts: inPot(...[-0.03, 0.035].map((z) => roll(0, z, 0.13, 0.017, 0x5a2a18, { n: 1, y: 0.105, yaw: 0.2, stripe: 0x8a4a24, end: 0xe6cfa4 })), strewn(0, 0, 0.08, 0xfaf0d6, 0.12, 8)) }, // prettier-ignore
    { name: 'Greens with garlic', line: 'So that you can tell somebody you had them.', price: 9, steams: true, parts: [plate(0.14, CREAM, TEAL), ...[-0.045, 0, 0.045].map((z, i) => roll(0, z, 0.2, 0.015, 0x3f8a3c, { n: 1, yaw: i * 0.1 - 0.1, end: 0xd9ecc0 })), strewn(0, 0, 0.09, 0xfaf0d6, 0.045, 9)] }, // prettier-ignore
    { name: 'Soup of the day', line: 'It has been the day since Tuesday.', price: 5, wide: 0.12, sips: true, isSoup: true, steams: true, parts: [bowl(0.1, 0.07, CREAM, 0xe6ddca), soup(0.088, 0xc9a04a, { y: 0.055 }, 3), balls(0, 0, 3, 0.009, 0xb8322a, { ring: 0.04, y: 0.064 }), ...cup(0.13, 0, 0x2e1510, CLAY, 0.02)] }, // prettier-ignore
  ],
  art: {
    fascia: signOf('仙境煲仔飯'),
    strip: slips(['臘味飯', '北菇滑雞', '白鱔飯', '鹹魚肉餅', '蒜蓉菜心', '老火湯']),
    // Hills, water, a man in a boat who is also waiting.
    mural: cutouts('#e9e0c8', [
      ['#c4cdb8', 'M0 78c26-44 44-10 62-34s34-30 52 8 40-14 62-6 44 20 80-12v126H0z'],
      ['#8fa898', 'M0 104c30-40 52-8 78-30s46 34 74 14 66-34 104 6v66H0z'],
      ['#d9e4dc', 'M0 118h256v42H0z'],
      ['#5a7a70', 'M0 118c20-24 40-26 58-4 12 4 20 2 26 4zM196 118c14-26 38-30 60-14v14z'],
      ['#b3261d', dot(204, 32, 13)],
      ['#4a342a', 'M112 134q22 10 46 0l-4 9h-37zM130 134v-12h7v12zM128 119l5-6 6 6zM137 126l20-14v2l-19 14z'], // prettier-ignore
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.7,
        5.55,
        2.2,
        { front: { region: 'wood', hex: 0x8a5a3a }, top: 0xd9b88a, till: 0.6 },
        (y) => {
          // prettier-ignore
          jars(b, -0.3, y, 0, 0.7, 5, [0x3a1a10, 0x7a3a20, 0xc9a04a], { r: 0.045, h: 0.12, neck: 0.05 });
        },
      );
      // The hearth: brick, nine rings of blue, and a pot on every one.
      const { x, y, z } = STOVE;
      b.box(x, 0, z, 2.1, y - 0.06, 1.05, { region: 'brick', hex: 0xb8683f });
      b.box(x, y - 0.06, z, 2.16, 0.06, 1.11, { hex: 0x3a3532 });
      for (let i = 0; i < 6; i += 1) {
        const [px, pz] = [x + ((i % 3) - 1) * 0.62, z + (i < 3 ? -0.24 : 0.28)];
        b.tin(px, y, pz, 0.17, 0.14, 0.05, { hex: 0x4f9aff, glow: 1.3 }, { sides: 10, top: { hex: 0xffb04a, glow: 1.4 } }); // prettier-ignore
        for (let k = 0; k < 3; k += 1) b.at(px, y + 0.05, pz, k * 1.05, () => { b.box(0, 0, 0, 0.36, 0.018, 0.02, { hex: 0x2c2a2b }); }); // prettier-ignore
        if (i === 1) continue;
        b.tin(px, y + 0.07, pz, 0.13, 0.19, 0.14, { hex: i % 2 === 0 ? CLAY : 0xa8623c }, { sides: 14, top: null }); // prettier-ignore
        b.tin(px, y + 0.21, pz, 0.2, 0.09, 0.055, { hex: SOOT }, { sides: 14 });
        b.tin(px, y + 0.265, pz, 0.025, 0.035, 0.03, { hex: SOOT }, { sides: 7 });
        b.box(px + 0.24, y + 0.16, pz, 0.14, 0.03, 0.035, { hex: 0xa8623c });
      }
      kit.solid(x - 1.08, z - 0.56, x + 1.08, z + 0.56, 1);
      kit.onWall('back', () => {
        hood(b, -x, 2.4, 2.05, 1);
        lattice(b, 1.7, 1.2, 0.05, 1.7, 1.2, INK);
        shelf(b, 1.7, 1.05, 1.9, 0x8a5a3a);
        for (let i = 0; i < 5; i += 1) b.tin(1.02 + i * 0.34, 1.05, 0.14, 0.09, 0.12, 0.1, { hex: i % 2 === 0 ? CLAY : 0xa8623c }, { sides: 9, top: { hex: SOOT } }); // prettier-ignore
      });
    },
    (kit) => {
      banquette(kit, 'west', [1.55, 3.2], { bench: TEAL, chair: CLAY, top: 0xc99a6a });
      tableFor(kit, 1.9, 2.4, 'ns', { chair: CLAY, top: 0xc99a6a });
      tableFor(kit, 2.3, 0.95, 'w', { chair: CLAY, top: 0xc99a6a, w: 0.7, d: 0.7 });
      lantern(kit, 0, 2.1, 0.9, 0.17);
      kit.onWall('west', () => {
        framed(kit, 1.3, 1.4, 'mural', 1.9, 1.18, 0x6a3a24);
      });
      kit.onWall('east', () => {
        framed(kit, -1.5, 1.5, 'strip', 2.1, 0.66, RED);
        framed(kit, 0.8, 1.35, 'menu', 1.4, 0.87, 0x6a3a24);
      });
      kit.plant(-2.6, 0.5, 1.2, CLAY);
    },
  ],
  // Turn the pot, a quarter at a time, and then see what you have done to the rice.
  show: (stage) => {
    const at = [MINE.x, MINE.y, MINE.z] as const;
    const pot = loose(stage, 'pot', at, (b) => { b.tin(0, 0, 0, 0.13, 0.19, 0.14, { hex: CLAY }, { sides: 16, top: { hex: 0x5a3626 } }); b.box(0.24, 0.09, 0, 0.14, 0.03, 0.035, { hex: 0xa8623c }); b.tin(0, 0.06, 0, 0.162, 0.17, 0.018, { hex: 0xe6c08a }, { sides: 16, top: null }); }); // prettier-ignore
    const lid = loose(stage, 'pot-lid', [at[0], at[1] + 0.14, at[2]], (b) => { b.tin(0, 0, 0, 0.2, 0.09, 0.055, { hex: SOOT }, { sides: 16 }); b.tin(0, 0.055, 0, 0.025, 0.035, 0.03, { hex: SOOT }, { sides: 8 }); }); // prettier-ignore
    const rice = (name: string, hex: number, fleck: number) => loose(stage, name, [at[0], at[1] + 0.125, at[2]], (b) => { b.tin(0, 0, 0, 0.17, 0.12, 0.035, { hex }, { sides: 14 }); for (let i = 0; i < 26; i += 1) { const r = 0.028 * Math.sqrt(i); b.box(Math.sin(i * 2.4) * r, 0.03, Math.cos(i * 2.4) * r, 0.022, 0.012, 0.012, { hex: i % 5 === 0 ? fleck : hex }); } for (const [dx, dz] of [[-0.05, 0.02], [0.03, -0.05], [0.05, 0.04]] as const) b.box(dx, 0.034, dz, 0.07, 0.016, 0.03, { hex: 0x9a2a20 }); }); // prettier-ignore
    const ends = {
      pale: rice('pale', RICE, 0xe6dcc0),
      golden: rice('golden', 0xf0cf84, GOLDEN),
      black: rice('black', 0x3a2a20, 0x1a1210),
    };
    type End = keyof typeof ends;
    const says: Readonly<Record<End, string>> = {
      pale: 'Pale. You looked too soon. Everybody does.',
      golden: 'Golden all round. The cook nods. He does not do that.',
      black: 'Charcoal. Somebody will say it is meant to be like that.',
    };
    /** How long the side over the flame has had, and the most and the least any side has got. */
    let sideS = 0;
    let turns = 0;
    let isBurnt = false;
    let isPale = false;
    let end: End | null = null;
    let sinceS = 9;
    let turned = 0;
    return {
      step(deltaS, t): void {
        sinceS += deltaS;
        if (end !== null && sinceS > 5) [end, turns, isBurnt, isPale, sideS] = [null, 0, false, false, 0]; // prettier-ignore
        if (end === null) sideS += deltaS;
        turned += (turns - turned) * Math.min(1, deltaS * 7);
        const up = end === null ? 0 : ease(sinceS / 0.4) * ease((5 - sinceS) / 0.4);
        pot.see(true);
        pot.mesh.rotation.y = turned * (Math.PI / 2);
        const rattle = end === null && sideS > QUARTER_S ? Math.abs(Math.sin(t * 22)) * 0.006 : 0;
        lid.see(true);
        lid.to(up * 0.3, up * 0.18 + rattle, up * -0.1);
        lid.mesh.rotation.z = -up * 0.8;
        for (const key of ['pale', 'golden', 'black'] as const) ends[key].see(end === key);
        const smokes = end === null ? (sideS > QUARTER_S ? 5 : 1.5) : 12;
        if (Math.random() < deltaS * smokes) stage.puff(at[0] + (Math.random() - 0.5) * 0.2, at[1] + 0.2, at[2], end === 'black' ? 0.2 : 0.12, 0.24); // prettier-ignore
      },
      prompt: (spot) => {
        if (end !== null || sinceS < 0.5 || !isNear(spot, at[0], at[2] - 1.1, 0.95)) return null;
        return turns < 4 ? `to turn the pot, ${String(turns + 1)} of 4` : 'to lift the lid';
      },
      use: () => {
        if (end !== null) return;
        sinceS = 0;
        if (turns < 4) {
          if (turns > 0) {
            isPale ||= sideS < QUARTER_S;
            isBurnt ||= sideS > BURNS_S;
          }
          [turns, sideS] = [turns + 1, 0];
          stage.play(bubble(), 0.35, at[0], at[2]);
          return;
        }
        isPale ||= sideS < QUARTER_S;
        end = isBurnt ? 'black' : isPale ? 'pale' : 'golden';
        stage.play(sizzle(), end === 'golden' ? 0.8 : 0.4, at[0], at[2]);
        if (end === 'golden') stage.play(clang(990, 0.9), 0.2, at[0], at[2]);
        stage.host.note(says[end]);
      },
    };
  },
};
