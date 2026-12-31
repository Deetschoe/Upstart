/** Yee's, on Grant Avenue: ducks in the window, a block, a cleaver, and a man who does not miss. */

import { balls, bowl, cup, heap, plate, roll, round, slab, soup, strewn, tray, type Part } from '../../places/eateries/dish.js'; // prettier-ignore
import { counterAt, framed, hood, isNear, pot, range, shelf, STEEL_PAINT, tube } from '../../places/eateries/fittings.js'; // prettier-ignore
import { chop, clang, slap } from '../../places/eateries/kitchen-sounds.js';
import { ease, loose } from '../../places/eateries/pastime.js';
import type { Restaurant } from '../../places/eateries/restaurant.js';
import { booth, tableFor } from '../../places/eateries/seating.js';
import { CREAM, GOLD, hangDuck, INK, RED, signOf, slips } from '../inside.js';

const [SKIN, MEAT, PORK, JADE] = [0xa8481a, 0xe6c3a0, 0xb8322a, 0x3f7a5c];
const [HALF, WHOLE] = [21, 38];
/** The chopping block, and the man behind it. */
const BLOCK = Object.freeze({ x: -0.35, y: 1.17, z: 5.2 });
const RAIL_Y = 2.35;

/** How thick a duck is where the cleaver comes down, from the tail to the neck. */
const GIRTH = [0.045, 0.072, 0.09, 0.098, 0.098, 0.09, 0.074, 0.05];
const SLICE_M = 0.044;
const slices = (z: number, gap: number, scale = 1): Part[] =>
  GIRTH.map((r, i) => roll((i - 3.5) * (SLICE_M + gap) * scale, z, SLICE_M * scale, r * scale, i % 3 === 1 ? 0xb9561f : SKIN, { n: 1, end: MEAT, flat: 0.72 })); // prettier-ignore

/** One bird chopped and put back together, as it should be served: `n` bites of it. */
const chopped = (x: number, z: number, long: number, n: number, yaw = 0): Part =>
  roll(x, z, long, 0.05, SKIN, { n, end: MEAT, flat: 0.75, yaw, stripe: 0xc8672a });
const pancakes = (x: number, z: number): Part =>
  round(x, z, 0.052, 0xf6ecd2, { n: 1, t: 0.022, top: 0xfbf4e2, dots: 0xe2c796 });
const dip = (x: number, z: number): Part[] => cup(x, z, 0x2e1510, 0xf6f1e6, 0.028);
const over = (...bits: Part[]): Part[] => [
  plate(0.15, 0xf6f1e6, RED),
  heap(-0.01, -0.03, 0.095, 0xfdfaf0, { n: 1, h: 0.05 }),
  roll(-0.09, 0.05, 0.13, 0.016, 0x4f8f3a, { n: 1, yaw: 0.6 }),
  ...bits,
];

export const RESTAURANT: Restaurant = {
  tagline: 'Point at one. That one is now yours.',
  hours: [9 * 60, 22 * 60],
  front: {
    body: RED,
    trim: GOLD,
    door: JADE,
    awning: [RED, CREAM],
    posts: 0,
    planters: false,
    sign: { ink: '#ffe08a', ground: '#a3211a' },
    lettering: 'serif', // prettier-ignore
    // The advertisement: a rail of them, still warm.
    trimmings: (b) => {
      for (const side of [-1, 1]) {
        b.box(side * 2.05, 2.36, 0.24, 2.1, 0.03, 0.03, STEEL_PAINT);
        for (let i = 0; i < 6; i += 1) hangDuck(b, side * (1.22 + i * 0.33), RAIL_Y, 0.24, i % 2 === 0 ? SKIN : 0xb9561f); // prettier-ignore
      }
    },
  },
  room: {
    size: [6.6, 8.8, 3.1],
    walls: { hex: 0xf4ead2 },
    dado: { region: 'tile', hex: 0xe9ded0, h: 1.2 },
    back: { region: 'tile', hex: 0xf3efe6 },
    floor: { region: 'tile', hex: 0xb4604a, tile: 1.2 },
    ceiling: 0xf1ede2,
    ambient: [0.66, 0.64, 0.58],
    shade: null,
    lamps: [[-1.7, 2.9, 2.2, 3.4, 0.5, [1, 0.97, 0.88]], [1.7, 2.9, 2.2, 3.4, 0.5, [1, 0.97, 0.88]], [-0.6, 2.7, 4.9, 2.6, 0.95, [1, 0.8, 0.52]], [-2.4, 2.7, 4.8, 2.4, 0.8, [1, 0.74, 0.46]], [0, 2.8, 7.2, 3, 0.5]], // prettier-ignore
  },
  counter: { x: -2.35, z: 4.3 },
  pass: { x: 1.6, z: 4.5 },
  waiter: { id: 'lupe', says: ['Half or whole. That is the menu. The rest is reading.', 'Skin first. Then the pancake. Then nobody talks.', 'Rice is on the table before you want it. You will want it.'] }, // prettier-ignore
  staff: [
    { id: 'sushiChef', x: BLOCK.x - 0.05, z: 6.02, headingRad: Math.PI, hands: 'cut', says: ['Thirty-one years, ten fingers. Do the sum.', 'You want to try? Pick one. Mind the thumb. Mine, too.', 'No, not into slices. Into duck.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'gus', x: 2.3 - 0.29, z: 1.75 - 0.67, headingRad: 0, seated: true, says: ['I came for a half. A half is a whole that you regret.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Half a roast duck', line: 'With pancakes, plum sauce and no small talk.', price: HALF, wide: 0.2, steams: true, parts: [tray(0.4, 0.26, 0xf6f1e6, { lining: 0xfdfaf0 }), pancakes(0.13, -0.05), ...dip(0.13, 0.07), strewn(-0.02, 0, 0.1, 0x6fae4c, 0.02, 12), chopped(-0.055, 0.01, 0.22, 4, 0.12)] }, // prettier-ignore
    { name: 'A whole roast duck', line: 'For four people, or one with a plan.', price: WHOLE, wide: 0.24, steams: true, parts: [tray(0.48, 0.32, 0xf6f1e6, { lining: 0xfdfaf0 }), pancakes(0.17, -0.08), ...dip(0.17, 0.08), strewn(-0.03, 0, 0.14, 0x6fae4c, 0.02, 16), chopped(-0.06, -0.065, 0.26, 2, 0.08), chopped(-0.06, 0.065, 0.26, 2, 0.08)] }, // prettier-ignore
    { name: 'Duck over rice', line: 'The rice has been waiting for this all day.', price: 12, steams: true, parts: over(chopped(0.02, 0.015, 0.16, 2, 0.2)) }, // prettier-ignore
    { name: 'Honey roast pork', line: 'The ends are burnt on purpose. Ask for the ends.', price: 12, steams: true, parts: over(slab(0.02, 0.02, 0.17, 0.07, 0.03, PORK, { n: 3, y: 0.045, top: 0xd24a34, yaw: 0.15 })) }, // prettier-ignore
    { name: 'Soy sauce chicken noodles', line: 'The duck gets the window. This gets the regulars.', price: 11, steams: true, sips: true, isSoup: true, parts: [bowl(0.13, 0.08, 0xf6f1e6, 0xe6ddca), soup(0.115, 0xb5702c, { y: 0.062 }, 2), roll(0, 0, 0.14, 0.03, 0x9a5a24, { n: 2, y: 0.075, end: 0xf4e3c4 }), strewn(0, 0, 0.09, 0x5fa044, 0.085, 9)] }, // prettier-ignore
    { name: 'Chrysanthemum tea', line: 'Cools you down. You were going to need it.', price: 3, wide: 0.08, sips: true, steams: true, parts: [...cup(0, 0, 0xe0b548, 0xf6f1e6, 0.045), balls(0, 0, 3, 0.012, 0xfaf0c0, { ring: 0.018, y: 0.075 })] }, // prettier-ignore
  ],
  art: {
    fascia: signOf('余記燒臘'),
    strip: slips(['燒鴨', '叉燒', '燒肉', '油雞', '白切雞', '鴨腿飯', '燒鴨麵']),
    stripTwo: slips(['例湯', '炒菜', '白飯', '荷葉餅', '菊花茶', '酸梅醬'], '#f6d8c8'),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.1,
        5.2,
        4.1,
        { front: { region: 'tile', hex: 0xf3ead6 }, top: 0xd5d8d6, till: 1.6 },
        (y) => {
          // prettier-ignore
          // Warm trays under the lamp, what came off the hooks this morning.
          [PORK, 0xc98a4a, 0x8a4a28].forEach((hex, i) => {
          b.box(0.05 + i * 0.4, y, 0, 0.36, 0.06, 0.44, STEEL_PAINT);
          for (let k = 0; k < 6; k += 1) b.box(0.05 + i * 0.4, y + 0.05, -0.16 + k * 0.064, 0.27 - (k % 2) * 0.04, 0.06, 0.05, { hex }); // prettier-ignore
        });
        },
      );
      const { x, y, z } = BLOCK;
      b.tin(x, y - 0.1, z, 0.29, 0.28, 0.1, { region: 'wood', hex: 0xb98452 }, { sides: 16, top: { hex: 0xe6cfa4 } }); // prettier-ignore
      // Over the glass: the ducks, a side of pork, and the empty hook of the one before.
      b.box(-1.1, RAIL_Y + 0.01, 4.98, 4.1, 0.03, 0.03, STEEL_PAINT);
      for (const at of [-3, 0.9]) b.box(at, 1.05, 4.98, 0.035, RAIL_Y - 1.03, 0.035, STEEL_PAINT);
      for (let i = 0; i < 6; i += 1) hangDuck(b, -2.78 + i * 0.29, RAIL_Y, 4.98, i % 2 === 0 ? SKIN : 0xb9561f); // prettier-ignore
      b.box(0.52, RAIL_Y - 0.72, 4.98, 0.3, 0.62, 0.09, { hex: 0xd9a05a }, { hex: 0xc07a34 });
      for (let i = 0; i < 4; i += 1) b.box(0.52, RAIL_Y - 0.64 + i * 0.14, 5.03, 0.29, 0.02, 0.02, { hex: 0x9a5220 }); // prettier-ignore
      kit.onWall('front', () => { for (const side of [-1, 1]) for (let i = 0; i < 4; i += 1) hangDuck(b, side * (1.35 + i * 0.38), RAIL_Y, 0.12); }); // prettier-ignore
    },
    (kit) => {
      const { b } = kit;
      range(kit, -1.4, 8.2, 2.6, Math.PI, (y) => {
        pot(b, -0.8, y, 0, 0.26, 0.34, 0x9aa2a6, 0x7a3d18);
        pot(b, -0.05, y, 0, 0.24, 0.22, 0x3a3532, 0xc98a3a);
        pot(b, 0.75, y, 0, 0.24, 0.3, 0x9aa2a6, 0xf6f1e6);
      });
      // The oven: a steel drum, taller than the cook, with ten birds in it.
      b.tin(1.5, 0.12, 7.9, 0.5, 0.5, 1.6, STEEL_PAINT, { sides: 16 });
      b.tin(1.5, 1.72, 7.9, 0.52, 0.18, 0.24, { hex: 0x8d9698 }, { sides: 16 });
      b.box(1.5, 0.5, 7.42, 0.4, 0.2, 0.06, { hex: 0xff8a34, glow: 1.3 });
      b.box(1.5, 1.95, 7.9, 0.16, 1.15, 0.16, { hex: 0x8d9698 });
      kit.solid(1, 7.4, 2, 8.4);
      kit.onWall('back', () => {
        hood(b, 1.4, 2.7);
        shelf(b, -2.55, 1.6, 1.2, 0x8d9698);
        for (let i = 0; i < 4; i += 1) b.tin(-2.95 + i * 0.27, 1.6, 0.14, 0.09, 0.1, 0.12, { hex: 0xf6f1e6 }, { sides: 9, top: { hex: 0x3f6fa8 } }); // prettier-ignore
      });
      for (const [bx, bz] of [[-2.45, 1.75], [2.3, 1.75]] as const) booth(kit, bx, bz, { bench: JADE, top: 0xe9ded0, tall: 1.1 }); // prettier-ignore
      tableFor(kit, 2.45, 3.85, 'ns', { chair: RED, top: 0xe9ded0 });
      for (const [bx, bz] of [
        [-2.05, 1.75],
        [2.75, 1.75],
        [2.7, 3.85],
      ] as const) {
        // Chopsticks, and the tea that was there before you.
        b.tin(bx, 0.757, bz, 0.035, 0.04, 0.11, { hex: RED }, { sides: 7 });
        for (let i = 0; i < 4; i += 1) b.box(bx - 0.015 + (i % 2) * 0.03, 0.8, bz - 0.012 + (i > 1 ? 0.024 : 0), 0.008, 0.19, 0.008, { hex: INK }); // prettier-ignore
        b.tin(bx, 0.757, bz - 0.16, 0.06, 0.05, 0.11, { hex: 0xd5d8d6 }, { sides: 9 });
      }
      for (const tx of [-1.6, 1.6]) tube(kit, tx, 2.4, 2.2);
      kit.onWall('west', () => {
        framed(kit, 1.9, 1.5, 'strip', 2.5, 0.8, RED);
        framed(kit, -0.4, 1.35, 'poster', 0.8, 1.05, GOLD);
      });
      kit.onWall('east', () => {
        framed(kit, -2.2, 1.5, 'stripTwo', 2.3, 0.76, RED);
        framed(kit, 0.3, 1.4, 'menu', 1.6, 1, GOLD);
      });
    },
  ],
  // Pick a duck and take the cleaver to it. Whoever orders one has it chopped by the cook.
  show: (stage) => {
    const { x, y, z } = BLOCK;
    const { host } = stage;
    const at = [x, y - 0.012, z] as const;
    const whole = loose(stage, 'duck', at, (b) => {
      for (const part of slices(0, 0)) part.build(b, 0);
      roll(0.225, 0, 0.12, 0.022, 0xb9561f, { n: 1, y: 0.05 }).build(b, 0);
    });
    const cut = loose(stage, 'cuts', at, (b) => { for (const part of slices(0, 0.013)) part.build(b, 0); }); // prettier-ignore
    const cleaver = loose(stage, 'cleaver', [x, y, z + 0.02], (b) => {
      b.box(0, 0, -0.02, 0.007, 0.1, 0.22, { hex: 0xc9d0d3 });
      b.box(0, 0.05, 0.17, 0.028, 0.03, 0.15, { hex: 0x3a2018 });
    });
    const each = (whole.mesh.geometry.index?.count ?? 0) / (GIRTH.length + 1);
    const eachCut = (cut.mesh.geometry.index?.count ?? 0) / GIRTH.length;
    /** How many times it has been hit, or -1 before there is a duck on the block. */
    let hits = -1;
    let sinceS = 9;
    /** How many the cook still has to do, by himself. */
    let owed = 0;
    let isSmall = false;
    /** Started with the first step: a dish of the right price is a duck to be cut up. */
    let stop: (() => void) | null = null;
    const listen = (): (() => void) => {
      let had = host.wallet.dollars;
      return host.wallet.watch((dollars) => {
        const paid = had - dollars;
        had = dollars;
        if (paid !== HALF && paid !== WHOLE) return;
        [hits, sinceS, owed, isSmall] = [-1, 0.4, GIRTH.length + 1, paid === HALF];
      });
    };
    const hit = (): void => {
      hits += 1;
      sinceS = 0;
      if (hits === 0) stage.play(slap(), 0.6, x, z);
      else stage.play(chop(), 0.95, x, z);
      if (hits === GIRTH.length) stage.play(clang(1240, 0.3), 0.12, x, z);
    };
    return {
      step(deltaS): void {
        stop ??= listen();
        sinceS += deltaS;
        if (owed > 0 && sinceS > (hits < 1 ? 0.45 : 0.17)) {
          owed -= 1;
          hit();
        }
        // On the plate and gone: the next one is yours if you like.
        const isDone = hits === GIRTH.length;
        const goes = isDone ? ease((sinceS - 0.9) / 0.6) : 0;
        if (goes >= 1) [hits, isSmall] = [-1, false];
        const lies = hits < 0 ? 0 : hits === 0 ? ease(sinceS / 0.3) : 1;
        const count = Math.max(0, hits);
        const wide = isSmall && hits > 0 ? 0.55 : 1;
        whole.see(hits >= 0 && !isDone);
        whole.to(0, (1 - lies) * 0.75, (1 - lies) * -0.2);
        whole.mesh.rotation.z = (1 - lies) * 1.4;
        whole.mesh.scale.z = wide;
        whole.mesh.geometry.setDrawRange(count * each, Infinity);
        cut.see(count > 0);
        cut.mesh.scale.z = wide;
        cut.mesh.geometry.setDrawRange(0, count * eachCut);
        cut.to(goes * 0.6, goes * 0.12, goes * 0.25);
        const fall = count > 0 && sinceS < 0.16 ? 1 - sinceS / 0.16 : 0;
        const rests = hits < 0 || goes > 0;
        cleaver.to(rests ? 0.24 : (Math.min(count, 7) - 3.5) * 0.05, rests ? 0.02 : 0.05 + 0.24 * (1 - fall), rests ? 0.05 : 0.02); // prettier-ignore
        cleaver.mesh.rotation.x = rests ? 0 : -0.35 * (1 - fall);
        if (hits >= 0 && Math.random() < deltaS * 5) stage.puff(x, y + 0.12, z, 0.09, 0.2);
      },
      prompt: (spot) => {
        if (owed > 0 || hits === GIRTH.length || !isNear(spot, x, 4.35, 0.95)) return null;
        if (hits < 0) return 'to pick a duck';
        return sinceS > 0.12 ? 'to chop' : null;
      },
      use: () => {
        if (owed === 0 && hits < GIRTH.length) hit();
      },
      dispose: () => stop?.(),
    };
  },
};
