/** Vital Tea Leaf, Grant Avenue: a wall of tins, a long table, and tea from a great height. */

import { balls, cup, plate, round, slab, tray, type Part } from '../../places/eateries/dish.js'; // prettier-ignore
import { framed, isNear, shelf } from '../../places/eateries/fittings.js';
import { pour } from '../../places/eateries/kitchen-sounds.js';
import { ease, loose } from '../../places/eateries/pastime.js';
import type { Restaurant } from '../../places/eateries/restaurant.js';
import { bar, tableFor } from '../../places/eateries/seating.js';
import { cutouts, dot } from '../../places/eateries/mural.js';
import { ball, strut } from '../../sights/shapes.js';
import { GOLD, INK, lantern, lattice, signOf, slips } from '../inside.js';

const [ROSE, BAMBOO, CLAY, TEA, WHITE] = [0x7a4a30, 0xc9a86a, 0x9a4a30, 0xc88a34, 0xf6f1e6];
const TINS = [0x2f6a4a, 0xb3261d, 0xd9a03a, 0x2c5a8a, 0x7a3a5a, 0xe6d6b4] as const;
/** The tasting table, and the cup on it that is meant. */
const CUP = Object.freeze({ x: 0.2, y: 0.79, z: 4.7 });
const PET = Object.freeze({ x: 0.9, y: 0.79, z: 4.72 });
/** How high the pot goes, in metres over the cup, and what she thinks of it. */
const HEIGHTS = [
  [0.18, 'to pour'],
  [0.55, 'to pour from higher'],
  [1.05, 'to pour from up there'],
  [1.55, 'to pour from the ceiling'],
] as const;
const SAYS = [
  'Correct. Also dull.',
  'Now it has some air in it. It says thank you.',
  'Not a drop beside. Somebody has practised with rent money.',
  'She has stopped talking. That has not happened since spring.',
];
const POURS_S = 1.7;

const teaIn = (hex: number, ware = WHITE): Part[] => [
  tray(0.24, 0.17, BAMBOO, { wood: true }),
  ...cup(0.04, 0, hex, ware, 0.038),
  balls(-0.07, 0, 1, 0.03, CLAY, { y: 0.022 }),
];

export const RESTAURANT: Restaurant = {
  tagline: 'Three hundred teas. Sit. This will take a while.',
  hours: [10 * 60, 20 * 60],
  front: { body: ROSE, trim: BAMBOO, door: 0x2f6a4a, awning: null, posts: 2, planters: true, sign: { ink: '#f6e2b4', ground: '#4a2a1c' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [5.6, 7, 3],
    walls: { hex: 0xe9dcc0 },
    dado: { region: 'wood', hex: ROSE, h: 0.8 },
    back: { region: 'wood', hex: 0x8a5a3a },
    floor: { region: 'wood', hex: 0x9a6a48, tile: 1.4 },
    ceiling: 0xe6d6b4,
    ambient: [0.56, 0.52, 0.45],
    shade: null,
    lamps: [[-0.4, 2.2, 4.3, 2.8, 0.95, [1, 0.82, 0.56]], [-1.8, 2, 1.5, 2.4, 0.7, [1, 0.76, 0.5]], [1.8, 2, 1.5, 2.4, 0.7, [1, 0.76, 0.5]], [0.4, 2.4, 6.3, 2.4, 0.7]], // prettier-ignore
  },
  counter: { x: 1.75, z: 4.35 },
  pass: { x: 1.8, z: 5.15 },
  waiter: { id: 'fogWatcher', says: ['Boiling? You want to cook it or drink it?', 'First pour is for the frog. The frog has standards.', 'Smell. No, smell again. You were thinking about yourself.'] }, // prettier-ignore
  staff: [
    { id: 'tailor', x: 0.65, z: 5.55, headingRad: Math.PI, says: ['This one is for the liver. That one is for the wallet.', 'Taste is free. Leaving with nothing is what costs you.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'doomer', x: -1.9, z: 1.5 + 0.67, headingRad: Math.PI, seated: true, says: ['Eleventh cup. I am calm, and I can hear the traffic lights.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Jasmine pearls', line: 'They open in the cup. More than can be said of most.', price: 5, wide: 0.12, sips: true, steams: true, parts: teaIn(0xd9c86a) }, // prettier-ignore
    { name: 'Iron Goddess oolong', line: 'She is merciful. The price is iron.', price: 7, wide: 0.12, sips: true, steams: true, parts: teaIn(0xc8a03a, 0x9ec4b0) }, // prettier-ignore
    { name: 'Twenty-year pu-erh', line: 'Older than your company. Better kept, too.', price: 12, wide: 0.12, sips: true, steams: true, parts: teaIn(0x4a1a10, CLAY) }, // prettier-ignore
    { name: 'Tea eggs', line: 'Marbled by breaking them a little, and waiting.', price: 4, parts: [plate(0.11, WHITE, 0x2f6a4a), balls(0, 0, 3, 0.03, 0xc99a6a, { ring: 0.045, long: 1.25, tip: 0x7a4a2c })] }, // prettier-ignore
    { name: 'Almond biscuits', line: 'Dry on purpose. See: tea.', price: 4, parts: [plate(0.12, WHITE, 0x2f6a4a), round(-0.035, 0.01, 0.045, 0xe6bf7c, { n: 2, t: 0.016, dots: 0xc98a3a }), slab(0.06, -0.02, 0.05, 0.05, 0.03, 0xd9b45a, { n: 1, yaw: 0.4 })] }, // prettier-ignore
  ],
  art: {
    fascia: signOf('一片葉茶莊'),
    strip: slips(['茉莉', '鐵觀音', '普洱', '龍井', '大紅袍', '白牡丹', '菊花'], '#e9dcc0', '#2f6a4a'), // prettier-ignore
    // Tea on a hillside, in rows, and the one who has to climb it.
    mural: cutouts('#f0e2c0', [
      ['#d9c08a', dot(198, 38, 19)],
      ['#a8bfa0', 'M0 74q46-52 96-14t92-22 68 18v104H0z'],
      ['#5f8f5a', 'M0 108q60-54 128-16t128-20v88H0z'],
      ['#3f6f42', 'M0 118q60-52 128-15t128-20v9Q190 78 128 110T0 126zM0 136q60-50 128-14t128-20v9q-66 6-128 20T0 145zM0 153q60-48 128-12t128-19v9q-66 6-128 18l-60 11H0z'],
      ['#b3261d', 'M92 92l8-20h9l8 20zM99 92h4v9h-4zM106 92h4v9h-4z'],
      ['#c9a86a', 'M94 68l11-10 11 10zM116 80h12v9h-12z'],
    ]), // prettier-ignore
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      // One side is for her and one is for whoever has time.
      bar(kit, { x: -0.55, z: 4.7, long: 3.4, along: 'x', side: -1, front: { region: 'wood', hex: ROSE }, top: { region: 'wood', hex: 0xa8703c }, stool: 0x2f6a4a, seats: 0, deep: 0.62 }); // prettier-ignore
      // Both stools at the end away from the pot, or sitting down comes before tasting.
      for (const x of [-2, -1.35]) {
        b.tin(x, 0.4, 4.03, 0.19, 0.19, 0.07, { hex: 0x2f6a4a }, { sides: 10 });
        b.tin(x, 0, 4.03, 0.05, 0.05, 0.4, { hex: GOLD }, { sides: 6, top: null });
        b.tin(x, 0, 4.03, 0.16, 0.035, 0.05, { hex: INK }, { sides: 8 });
        kit.seat(x, 4.03, 0);
      }
      for (const { x, y, z } of [CUP]) {
        b.box(x + 0.2, y - 0.035, z, 1.25, 0.035, 0.36, { region: 'wood', hex: BAMBOO });
        for (let i = 0; i < 9; i += 1) b.box(x - 0.33 + i * 0.13, y, z, 0.05, 0.004, 0.32, { hex: INK }); // prettier-ignore
        b.tin(x, y, z, 0.028, 0.045, 0.045, { hex: WHITE }, { sides: 10, top: { hex: TEA } });
        for (let i = 0; i < 4; i += 1) b.tin(x - 0.95 + i * 0.11, y - 0.035, z + 0.02, 0.026, 0.04, 0.04, { hex: WHITE }, { sides: 9, top: { hex: TINS[i + 1] ?? TEA } }); // prettier-ignore
      }
      // What it is all sold by: a scale, and a tin that is open.
      b.box(1.75, 0, 5.75, 1.2, 0.95, 0.5, { region: 'wood', hex: ROSE });
      b.box(1.75, 0.95, 5.75, 1.26, 0.04, 0.56, { region: 'wood', hex: BAMBOO });
      kit.solid(1.1, 5.45, 2.4, 6.05, 1);
      b.at(1.75, 0.99, 5.75, Math.PI, () => { kit.till(0.3, 0, 0, 0); b.tin(-0.3, 0, 0, 0.12, 0.12, 0.05, { hex: GOLD }, { sides: 12 }); }); // prettier-ignore
      kit.onWall('back', () => {
        // Drawers below, tins above: three hundred of them, if you believe the sign.
        b.box(0, 0, 0.17, 5.4, 1, 0.34, { region: 'wood', hex: ROSE });
        for (let i = 0; i < 36; i += 1) {
          const [dx, dy] = [-2.45 + (i % 12) * 0.445, 0.08 + Math.floor(i / 12) * 0.3];
          b.panel(dx, dy, 0.345, 0.4, 0.26, { hex: 0x9a6440 });
          b.panel(dx, dy + 0.1, 0.35, 0.1, 0.06, { hex: GOLD });
        }
        for (let row = 0; row < 3; row += 1) {
          shelf(b, 0, 1.42 + row * 0.46, 5.3, 0x6a3a24, 0.24);
          for (let i = 0; i < 16; i += 1) { const hex = TINS[(i * 5 + row * 2) % TINS.length] ?? TEA; b.tin(-2.5 + i * 0.333, 1.42 + row * 0.46, 0.13, 0.095, 0.095, 0.25, { hex }, { sides: 8, top: { hex: GOLD } }); b.panel(-2.5 + i * 0.333, 1.5 + row * 0.46, 0.228, 0.08, 0.1, { hex: 0xf6ead2 }); } // prettier-ignore
        }
      });
      kit.solid(-2.75, 6.6, 2.75, 7);
    },
    (kit) => {
      const { b } = kit;
      tableFor(kit, -1.9, 1.5, 'nse', { chair: ROSE, top: 0xa8703c });
      tableFor(kit, 1.9, 1.5, 'nsw', { chair: ROSE, top: 0xa8703c });
      for (const x of [-1.9, 1.9]) {
        b.tin(x, 0.757, 1.5, 0.05, 0.065, 0.08, { hex: CLAY }, { sides: 9 });
        b.tin(x, 0.837, 1.5, 0.045, 0.012, 0.03, { hex: CLAY }, { sides: 8 });
        lantern(kit, x, 2, 1.5, 0.18, 0xffd9a0);
      }
      // Birdcages, with nobody at home. The birds are out in the square.
      for (const [x, z] of [
        [-1.6, 3.4],
        [0.6, 3.1],
      ] as const) {
        b.tin(x, 2.1, z, 0.17, 0.17, 0.02, { hex: BAMBOO }, { sides: 12 });
        for (let i = 0; i < 12; i += 1) { const a = (i / 12) * Math.PI * 2; const [cx, cz] = [Math.cos(a) * 0.165, Math.sin(a) * 0.165]; b.box(x + cx, 2.12, z + cz, 0.008, 0.26, 0.008, { hex: BAMBOO }); strut(b, [x + cx, 2.38, z + cz], [x, 2.5, z], 0.008, { hex: BAMBOO }, 3); } // prettier-ignore
        b.box(x, 2.5, z, 0.01, 0.5, 0.01, { hex: INK });
        b.box(x, 2.2, z, 0.3, 0.012, 0.012, { hex: 0x6a3a24 });
      }
      kit.onWall('west', () => { framed(kit, 0.2, 1.15, 'mural', 2.1, 1.3, ROSE); lattice(b, -1.9, 1.05, 0.03, 0.9, 1.5, ROSE); }); // prettier-ignore
      kit.onWall('east', () => { framed(kit, -0.3, 1.35, 'strip', 2.2, 0.7, ROSE); framed(kit, 2.2, 1.2, 'poster', 0.8, 1.05, ROSE); }); // prettier-ignore
      kit.plant(2.4, 3.1, 1.4, CLAY);
    },
  ],
  // Four pours, each from higher, and the last of the pot goes over the frog. The frog answers.
  show: (stage) => {
    const { host } = stage;
    const pot = loose(stage, 'teapot', [CUP.x + 0.19, CUP.y, CUP.z], (b) => {
      ball(b, 0, 0.055, 0, [0.075, 0.055, 0.07], { hex: CLAY }, 10, 6);
      b.tin(0, 0.1, 0, 0.035, 0.02, 0.012, { hex: 0x7a3a24 }, { sides: 8 });
      ball(b, 0, 0.12, 0, [0.013, 0.013, 0.013], { hex: 0x7a3a24 }, 6, 4);
      strut(b, [-0.06, 0.045, 0], [-0.14, 0.095, 0], 0.022, { hex: CLAY }, 4);
      for (const [p, q] of [[[0.06, 0.08, 0], [0.12, 0.08, 0]], [[0.12, 0.085, 0], [0.12, 0.03, 0]], [[0.12, 0.035, 0], [0.065, 0.03, 0]]] as const) strut(b, p, q, 0.014, { hex: CLAY }, 4); // prettier-ignore
    });
    const frog = loose(stage, 'frog', [PET.x, PET.y, PET.z], (b) => {
      ball(b, 0, 0.03, 0, [0.05, 0.034, 0.05], { hex: 0x7a4a2c }, 9, 5);
      ball(b, 0, 0.055, -0.03, [0.036, 0.024, 0.03], { hex: 0x8a5634 }, 8, 5);
      for (const side of [-1, 1]) { ball(b, side * 0.02, 0.078, -0.036, [0.011, 0.012, 0.011], { hex: GOLD }, 6, 4); b.box(side * 0.045, 0.001, 0.02, 0.022, 0.02, 0.05, { hex: 0x7a4a2c }); } // prettier-ignore
      b.tin(0, 0.045, -0.062, 0.008, 0.008, 0.006, { hex: GOLD }, { sides: 6 });
    });
    const water = (name: string, hex: number) => loose(stage, name, [0, 0, 0], (b) => { b.box(0, 0, 0, 0.009, 1, 0.009, { hex }); }); // prettier-ignore
    const stream = water('stream', TEA);
    // The frog's answer goes in an arc of six pieces.
    const arc = Array.from({ length: 6 }, (_, i) => water(`squirt${String(i)}`, i % 2 === 0 ? 0xd9ecf0 : 0xb4d8e4)); // prettier-ignore
    let done = 0;
    let sinceS = 9;
    let height = 0;
    const last = HEIGHTS.length;
    const isPouring = (): boolean => done > 0 && sinceS < POURS_S;
    return {
      step(deltaS, t): void {
        sinceS += deltaS;
        if (done > last && sinceS > 5) done = 0;
        const overFrog = done > last;
        const goal = isPouring() ? (overFrog ? 0.2 : (HEIGHTS[done - 1]?.[0] ?? 0)) : 0;
        height += (goal - height) * Math.min(1, deltaS * 7);
        const tips = isPouring() ? ease(sinceS / 0.35) * ease((POURS_S - sinceS) / 0.3) : 0;
        const side = overFrog ? ease(sinceS / 0.3) * ease((POURS_S + 0.4 - sinceS) / 0.4) * (PET.x - CUP.x) : 0; // prettier-ignore
        pot.see(true);
        pot.to(side - height * 0.03, height, 0);
        pot.mesh.rotation.z = tips * 0.75;
        const flows = tips > 0.8 && height > goal * 0.7;
        stream.see(flows);
        const [sx, sy] = [CUP.x + side + 0.035, CUP.y + height + 0.02];
        const lands = CUP.y + (overFrog ? 0.07 : 0.04);
        stream.to(sx, lands, CUP.z + Math.sin(t * 30) * 0.002);
        stream.mesh.scale.set(1, Math.max(0.01, sy - lands), 1);
        if (flows && Math.random() < deltaS * 12) stage.puff(sx, lands + 0.05, CUP.z, 0.07, 0.22);
        // It has thought about it. Now it is sure.
        const spits = overFrog && sinceS > 1.5 && sinceS < 3.4;
        frog.see(true, 1, spits ? 0.86 + Math.sin(t * 26) * 0.05 : 1);
        arc.forEach((one, i) => {
          one.see(spits);
          if (!spits) return;
          const at = (k: number): readonly [number, number] => [0.13 * k, 0.05 + 0.115 * k - 0.024 * k * k]; // prettier-ignore
          const [[a, up], [c, to]] = [at(i), at(i + 1)];
          one.to(PET.x, PET.y + up, PET.z - 0.06 - a);
          one.mesh.scale.set(1, Math.hypot(c - a, to - up), 1);
          one.mesh.rotation.x = Math.atan2(-(c - a), to - up);
        });
      },
      prompt: (at) => {
        if (isPouring() || (done > last && sinceS < 5) || !isNear(at, -0.1, 3.75, 1.05))
          return null;
        return done < last ? (HEIGHTS[done]?.[1] ?? null) : 'to give the frog its share';
      },
      use: () => {
        if (isPouring() || done > last) return;
        [done, sinceS] = [done + 1, 0];
        stage.play(pour(), 0.75, CUP.x, CUP.z);
        host.note(done > last ? 'The frog is clay. It has never missed anybody.' : (SAYS[done - 1] ?? '')); // prettier-ignore
      },
    };
  },
};
