/** Sam Wo, over Clay Street: up the stairs, open until three, and a lift for the noodles only. */

import { balls, bowl, cup, glass, heap, plate, roll, round, slab, soup, strands, strewn, type Part } from '../../places/eateries/dish.js'; // prettier-ignore
import { counterAt, framed, jars, shelf } from '../../places/eateries/fittings.js';
import { clang, slap } from '../../places/eateries/kitchen-sounds.js';
import { ease, loose, pastime } from '../../places/eateries/pastime.js';
import type { Restaurant } from '../../places/eateries/restaurant.js';
import { booth, tableFor } from '../../places/eateries/seating.js';
import { css, fill, type ArtPainter } from '../../places/cafe-art.js';
import { CREAM, GOLD, INK, lantern, lattice, RED, signOf, slips } from '../inside.js';

const [JADE, DEEP, BROWN] = [0x3fa07a, 0x1f5a48, 0x6a3a24];
/** The shaft in the back wall, and the shelf the box stops at. */
const LIFT = Object.freeze({ x: 1.75, y: 1.02, z: 7.62 });

const ware = (hex: number): Part => plate(0.15, 0xf0ece0, hex);
/** From up here: roofs, a string of lanterns, and somebody else's kitchen. */
const above: ArtPainter = (c, w, h, { night }) => {
  fill(c, night ? '#141c34' : '#a9d0e4', 0, 0, w, h);
  fill(c, night ? '#2a2f4c' : '#c9805a', 0, h * 0.34, w * 0.44, h);
  fill(c, night ? '#3a2a3c' : '#e6cfa4', w * 0.44, h * 0.22, w * 0.3, h);
  fill(c, night ? '#22384a' : '#8fb0a0', w * 0.74, h * 0.4, w * 0.3, h);
  fill(c, night ? '#1f5a48' : '#2f7a5e', w * 0.41, h * 0.19, w * 0.36, 7);
  fill(c, night ? '#1f5a48' : '#2f7a5e', w * 0.46, h * 0.13, w * 0.26, 6);
  for (let i = 0; i < 18; i += 1) {
    const [x, y] = [12 + (i % 9) * 27, h * (i < 9 ? 0.5 : 0.74)];
    fill(c, night && i % 3 !== 1 ? '#ffcf74' : night ? '#10162a' : '#4a5a68', x, y, 14, 18);
  }
  c.strokeStyle = INK_LINE;
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(0, h * 0.3);
  c.quadraticCurveTo(w / 2, h * 0.52, w, h * 0.28);
  c.stroke();
  for (let i = 0; i < 9; i += 1) {
    const t = (i + 0.5) / 9;
    c.fillStyle = night ? '#ff5a34' : '#cf2f22';
    c.beginPath();
    c.ellipse(t * w, h * (0.3 + Math.sin(t * Math.PI) * 0.1) + 8, 7, 6, 0, 0, 7);
    c.fill();
  }
};
const INK_LINE = css(INK);

export const RESTAURANT: Restaurant = {
  tagline: 'Upstairs. No forks, no kindness, no last call before three.',
  hours: [17 * 60, 27 * 60],
  front: { body: DEEP, trim: RED, door: RED, awning: null, posts: 1, planters: false, sign: { ink: '#ffd75e', ground: '#7a1f18' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [6.2, 8, 2.7],
    walls: { hex: 0x8fc4a8 },
    dado: { region: 'wood', hex: BROWN, h: 0.95 },
    back: { region: 'brick', hex: 0xb9a08a },
    floor: { region: 'wood', hex: 0x8a5a3a, tile: 1.2 },
    ceiling: 0xd9c8a0,
    ambient: [0.46, 0.45, 0.4],
    shade: null,
    lamps: [[-2, 2, 1.8, 2.4, 0.8, [1, 0.6, 0.36]], [-2, 2, 4.2, 2.4, 0.8, [1, 0.6, 0.36]], [2, 2, 3.4, 2.4, 0.8, [1, 0.6, 0.36]], [0.6, 2.3, 6.2, 2.6, 0.8, [1, 0.86, 0.6]]], // prettier-ignore
  },
  counter: { x: -0.7, z: 5.35 },
  pass: { x: 0.55, z: 5.9 },
  waiter: { id: 'fogWatcher', says: ['You. Sit. No, there.', 'You look like chow fun. I have written chow fun.', 'Rudest waiter in the city, they say. They did not tip.'] }, // prettier-ignore
  staff: [
    { id: 'vinylSeller', x: -1.2, z: 7, headingRad: Math.PI, hands: 'arms-crossed', says: ['The kitchen is downstairs. The noodles take the lift. You took the stairs.', 'Two in the morning is dinner. Ask any cook.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'nightCoder', x: -2 - 0.29, z: 4.2 - 0.67, headingRad: 0, seated: true, says: ['I shipped at one. I am eating at two. We roll back at three.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Raw fish salad', line: 'Everybody stands up and throws it. That is the recipe.', price: 14, parts: [ware(DEEP), heap(0, 0, 0.09, 0xf6f0e4, { n: 3, h: 0.05, fleck: 0xe0783a }), strewn(0, 0, 0.09, 0xb8322a, 0.055, 9), strewn(0, 0, 0.09, 0x5fa044, 0.058, 9)] }, // prettier-ignore
    { name: 'Beef chow fun', line: 'Wide noodles, high fire, low patience.', price: 12, steams: true, parts: [ware(RED), strands(0, 0, 0.1, 0xc98a4a, { y: 0.03, n: 3 }), slab(0.01, 0.01, 0.1, 0.08, 0.014, 0x6a3420, { n: 2, y: 0.05, yaw: 0.5 }), strewn(0, 0, 0.09, 0x6fae4c, 0.06, 10)] }, // prettier-ignore
    { name: 'Jook', line: 'Rice that gave up, and is better for it.', price: 8, steams: true, sips: true, isSoup: true, parts: [bowl(0.13, 0.08, 0xf0ece0, 0xe6ddca), soup(0.115, 0xf6efdc, { y: 0.064 }, 4), roll(0.05, 0, 0.1, 0.012, 0xd9a24a, { n: 1, y: 0.08, yaw: 0.8 }), strewn(-0.03, 0, 0.06, 0x5fa044, 0.078, 7)] }, // prettier-ignore
    { name: 'Noodle rolls with pork', line: 'Cold, rolled, cut. So are the remarks.', price: 9, parts: [ware(DEEP), ...[-0.045, 0.045].map((z) => roll(0, z, 0.2, 0.027, 0xf6f0e4, { n: 2, end: 0xb8322a, flat: 0.85 })), balls(0.11, 0, 1, 0.014, 0xe0b030)] }, // prettier-ignore
    { name: 'Fried wontons', line: 'Twelve on the plate. Count when I am not looking.', price: 7, parts: [ware(RED), balls(-0.03, 0, 5, 0.032, 0xd99a44, { ring: 0.065, flat: 0.7, tip: 0xc07a2c }), ...cup(0.1, 0.05, 0xd8461f, 0xf0ece0, 0.026)] }, // prettier-ignore
    { name: 'Beer', line: 'Cold. It is in the fridge. You know where that is.', price: 5, wide: 0.1, sips: true, isStrong: true, parts: [...glass(0, 0, 0.034, 0.12, 0xe6b03a, { foam: 0xfdf8ec }), round(0.09, 0.02, 0.022, 0xd99a44, { n: 1, t: 0.01 })] }, // prettier-ignore
  ],
  art: {
    fascia: signOf('三和粥粉麵'),
    view: above,
    strip: slips(['魚生', '牛河', '皮蛋粥', '豬腸粉', '炸雲吞', '炒麵', '啤酒'], '#e9d6a4'),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.4,
        6.15,
        2.6,
        { front: { region: 'wood', hex: BROWN }, top: 0xb98452, till: 0.7 },
        (y) => {
          // prettier-ignore
          // The spike with every bill since the place opened.
          b.tin(-0.8, y, 0, 0.07, 0.06, 0.02, { hex: INK }, { sides: 8 });
          for (let i = 0; i < 9; i += 1) b.at(-0.8, y + 0.02 + i * 0.022, 0, i * 0.8, () => { b.box(0, 0, 0, 0.11, 0.008, 0.08, { hex: i % 2 === 0 ? 0xfdfaf0 : 0xf4d8dc }); }); // prettier-ignore
        },
      );
      kit.onWall('back', () => {
        shelf(b, 1.6, 1.5, 2.2, BROWN);
        jars(b, 1.6, 1.5, 0.13, 2, 8, [0x2f7a3c, 0x7a3a20, 0xe6b03a], { r: 0.045, h: 0.17, neck: 0.08, lid: GOLD }); // prettier-ignore
        // The shaft, with its door slid up and a light in it.
        const at = -LIFT.x;
        b.box(at, 0, 0.03, 1.05, 2.4, 0.06, { region: 'wood', hex: BROWN });
        b.panel(at, LIFT.y, 0.065, 0.8, 0.95, { hex: 0x3a2a1c, glow: 0.5 });
        b.box(at, 0, 0.22, 1.05, LIFT.y - 0.05, 0.44, { region: 'wood', hex: 0x9a5a34 });
        b.box(at, LIFT.y - 0.05, 0.22, 1.1, 0.05, 0.48, { hex: 0xb4bcc0 });
        for (const side of [-1, 1]) b.box(at + side * 0.43, LIFT.y, 0.08, 0.03, 1.3, 0.03, { hex: 0xb4bcc0 }); // prettier-ignore
        b.tin(at + 0.62, 1.5, 0.08, 0.06, 0.06, 0.03, { hex: GOLD }, { sides: 9 });
      });
      kit.solid(LIFT.x - 0.55, 7.5, LIFT.x + 0.55, 8, 1.2);
    },
    (kit) => {
      const { b } = kit;
      // The booths: jade, high, and with a screen between, for people nobody should see eating.
      for (const [x, z] of [
        [-2, 1.8],
        [-2, 4.2],
        [2, 3.4],
      ] as const) {
        booth(kit, x, z, { bench: JADE, top: CREAM, w: 1.3, tall: 1.35 });
        for (const side of [-1, 1]) lattice(b, x, 1.39, z + side * 0.97, 1.34, 0.75, RED);
        b.tin(x, 0.757, z, 0.05, 0.045, 0.1, { hex: 0xf6f1e6 }, { sides: 8 });
        lantern(kit, x, 2.02, z, 0.15);
      }
      tableFor(kit, 2.1, 1.35, 'ew', { chair: DEEP, top: CREAM });
      // The head of the stairs everybody has just come up.
      for (let i = 0; i < 4; i += 1) b.box(-0.84 + i * 0.01, 0, 0.35 + i * 0.13, 0.03, 0.86, 0.03, { region: 'wood', hex: RED }); // prettier-ignore
      b.box(-0.82, 0.86, 0.545, 0.06, 0.05, 0.5, { region: 'wood', hex: RED });
      kit.solid(-0.88, 0.3, -0.76, 0.8, 1);
      kit.onWall('west', () => {
        framed(kit, 1.1, 1.45, 'strip', 2.3, 0.7, RED);
      });
      kit.onWall('east', () => { framed(kit, -2.2, 1.35, 'poster', 0.72, 0.96, GOLD); framed(kit, 1.7, 1.3, 'menu', 1.4, 0.87, RED); }); // prettier-ignore
    },
  ],
  // The lift. It takes one bowl, no people, and it answers the bell when it feels like it.
  show: (stage) => {
    const { x, y, z } = LIFT;
    const at = [x, y, z] as const;
    const box = loose(stage, 'lift', at, (b) => {
      for (const up of [0, 0.44])
        b.box(0, up, 0, 0.72, 0.03, 0.3, { region: 'wood', hex: 0xc98a4a });
      for (const side of [-1, 1]) b.box(side * 0.345, 0, 0, 0.03, 0.46, 0.3, { region: 'wood', hex: 0xb4743a }); // prettier-ignore
      b.box(0, 0.47, 0, 0.02, 1.2, 0.02, { hex: 0xd9c8a0 });
    });
    const bowlOf = (name: string, hex: number, ear: boolean) =>
      loose(stage, name, at, (b) => {
        // prettier-ignore
        b.tin(0, 0.03, 0, 0.07, 0.14, 0.1, { hex: 0xf6f1e6 }, { sides: 12, top: { hex } });
        if (ear) { b.box(0.05, 0.12, 0, 0.01, 0.01, 0.26, { hex: INK }); b.box(0.02, 0.12, 0, 0.01, 0.01, 0.26, { hex: INK }); } // prettier-ignore
      else b.box(0, 0.14, 0.02, 0.17, 0.002, 0.11, { hex: 0xfdfaf0 });
      });
    const [full, empty] = [bowlOf('full', 0xc98a4a, true), bowlOf('note', 0xe6ddca, false)];
    const notes = ['The kitchen has written: NO.', 'The kitchen has written: STILL NO.', 'The kitchen has written: WHO IS THIS.', 'The kitchen has written: FINE. TUESDAY.']; // prettier-ignore
    let answered = 0;
    return pastime(stage, {
      x,
      z: z - 0.85,
      turns: [
        { prompt: 'to ring for the lift', sound: () => clang(1560, 1.1), gain: 0.4, lastsS: 2.9 },
        { prompt: 'to send it back with a note', sound: () => slap(), gain: 0.4, lastsS: 5.4 },
      ],
      pose: (done, sinceS, deltaS) => {
        if (done === 2 && sinceS >= 4.3 && sinceS - deltaS < 4.3) {
          stage.host.note(notes[answered % notes.length] ?? '');
          answered += 1;
        }
        const down = -1.25;
        // Up with the noodles, down with the note, up with the answer.
        const lift = done === 0 ? 0 : done === 1 ? ease((sinceS - 0.6) / 2) : sinceS < 2.4 ? 1 - ease((sinceS - 0.4) / 1.6) : ease((sinceS - 2.6) / 1.6); // prettier-ignore
        const jolt = lift > 0 && lift < 1 ? Math.sin(sinceS * 31) * 0.006 : 0;
        const isIn = lift > 0.32;
        box.see(isIn);
        box.to(0, down * (1 - lift) + jolt, 0);
        full.see(isIn && (done === 1 || (done === 2 && sinceS < 2.4)));
        full.to(0, down * (1 - lift) + jolt, 0);
        empty.see(isIn && done === 2 && sinceS >= 2.4);
        empty.to(0, down * (1 - lift) + jolt, 0);
        if (done === 1 && lift === 1 && Math.random() < 0.08) stage.puff(x, y + 0.2, z - 0.1, 0.1, 0.2); // prettier-ignore
      },
    });
  },
};
