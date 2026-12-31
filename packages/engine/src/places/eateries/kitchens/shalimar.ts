/** Shalimar, Jones Street in the Tenderloin: clay ovens, steel trays and no ceremony at all. */

import { fold, glass, heap, plate, roll, round, slab, soup, bowl, STEEL, stick, strewn, tray, wedge } from '../dish.js'; // prettier-ignore
import { condiments, counterAt, framed, hood, isNear, jars, pot, range, shelf, STEEL_PAINT, tube } from '../fittings.js'; // prettier-ignore
import { clang, slap } from '../kitchen-sounds.js';
import type { Restaurant } from '../restaurant.js';
import { booth, tableFor } from '../seating.js';

const [GREEN, ORANGE, BRICK, NAAN] = [0x0f6b52, 0xe4682a, 0xa94c35, 0xf0d6a2];
/** The mouth of the oven with room beside it, where a hand can reach in. */
const OVEN = Object.freeze({ x: -2.35, z: 7.5, top: 0.98 });
/** How steeply a naan hangs on the clay, facing whoever slapped it there. */
const LEAN = 0.8;
const BAKES_S = 4.5;

export const RESTAURANT: Restaurant = {
  tagline: 'Order there. Sit here. Tea is over by the wall.',
  hours: [12 * 60, 23 * 60 + 30],
  front: {
    body: GREEN,
    trim: 0xf3ead6,
    door: ORANGE,
    awning: [GREEN, 0xf3ead6],
    posts: 1,
    planters: false,
    sign: { ink: '#fff3d2', ground: '#0f6b52' },
    lettering: 'serif',
    // Skewers in the window, as long as an arm.
    trimmings: (b) => {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i += 1) {
          const x = side * (1.25 + i * 0.16);
          b.box(x, 1.5, 0.3, 0.014, 0.95, 0.014, STEEL_PAINT);
          for (let k = 0; k < 4; k += 1) b.tin(x, 1.58 + k * 0.17, 0.3, 0.05, 0.045, 0.12, { hex: k % 2 === 0 ? 0xc8461f : 0xd98a34 }, { sides: 6 }); // prettier-ignore
        }
      }
    },
  },
  room: {
    size: [7.2, 9.4, 3.2],
    walls: { hex: 0xf2ecdb },
    dado: { region: 'tile', hex: 0x6fae98, h: 1.35 },
    back: { region: 'tile', hex: 0xe9e4d6 },
    floor: { region: 'tile', hex: 0xb98d72, tile: 1.1 },
    ceiling: 0xe9e6dc,
    ambient: [0.62, 0.63, 0.6],
    shade: null,
    lamps: [[-1.8, 2.9, 2.6, 3.4, 0.5, [0.95, 1, 0.98]], [1.8, 2.9, 2.6, 3.4, 0.5, [0.95, 1, 0.98]], [1.8, 2.9, 5.2, 3.2, 0.45, [0.95, 1, 0.98]], [-2.35, 1.1, 7.5, 2.2, 1, [1, 0.5, 0.2]], [1.2, 2.6, 7.6, 2.6, 0.5]], // prettier-ignore
  },
  counter: { x: 0.9, z: 5.7 },
  pass: { x: -0.75, z: 5.9 },
  waiter: { id: 'busDriver', says: ['Number? We have no numbers. I remember faces.', 'Bread comes when bread is ready. That is about now.', 'Tea is free. It has always been free. Do not write that down.'] }, // prettier-ignore
  staff: [
    { id: 'robotaxiHater', x: 1.2, z: 7.15, headingRad: Math.PI, says: ['How hot? You say medium. Everybody says medium. Nobody means it.', 'Go on, slap one on the wall of the oven. Quick hand.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'nightCoder', x: 2.55 - 0.29, z: 1.9 - 0.67, headingRad: 0, seated: true, says: ['I said hot. I would like to un-say hot.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Lamb biryani', line: 'The pot was sealed with dough. You are the opening.', price: 15, steams: true, parts: [plate(0.15, STEEL), heap(0, 0, 0.115, 0xf0cf74, { n: 4, h: 0.07, fleck: 0xd9762c }), balls3(0x7a3d20), strewn(0, 0, 0.08, 0x3f8a3c, 0.075, 7)] }, // prettier-ignore
    { name: 'Tandoori chicken', line: 'Went in yellow. Came out with opinions.', price: 13, steams: true, parts: [tray(0.36, 0.24, 0x2c2a2b, { wood: true }), strewn(0, 0, 0.13, 0xe9e2ea, 0.03, 12), roll(-0.04, -0.035, 0.19, 0.04, 0xc8421c, { yaw: 0.25, n: 2 }), roll(0.03, 0.05, 0.19, 0.04, 0xcf4b1e, { yaw: 0.2, n: 2 }), wedge(0.13, 0.05, 0xf0d23c)] }, // prettier-ignore
    { name: 'Chicken tikka masala', line: 'Three cities claim it. This one just cooks it.', price: 14, steams: true, parts: [plate(0.15, STEEL), bowl(0.085, 0.05, 0xb5773a, 0x8a4c22, { x: -0.03 }), soup(0.078, 0xe07a2c, { x: -0.03, y: 0.05 }, 3), fold(0.09, 0.02, 0.15, NAAN, { yaw: 0.9, tall: 0.04 })] }, // prettier-ignore
    { name: 'Seekh kebab', line: 'A sword, but lunch.', price: 9, wide: 0.19, parts: [tray(0.38, 0.2, STEEL), strewn(0, -0.03, 0.12, 0x5aa04a, 0.03, 9), ...[-0.03, 0.04].flatMap((z) => [stick([-0.18, 0.045, z], [0.18, 0.045, z], STEEL, 0.006), roll(0, z, 0.25, 0.022, 0x8a4a28, { n: 2 })])] }, // prettier-ignore
    { name: 'Garlic naan', line: 'Off the wall. That is where it is baked.', price: 3, steams: true, parts: [plate(0.14, STEEL), round(0, 0, 0.1, NAAN, { n: 4, dots: 0x9a6230, long: 1.3 }), strewn(0, 0, 0.09, 0x4a8a3c, 0.026, 8)] }, // prettier-ignore
    { name: 'Milk tea', line: 'From the urn. Sweet enough to hold up a spoon.', price: 1, wide: 0.075, sips: true, steams: true, parts: [...glass(0, 0, 0.036, 0.085, 0xb8773f, { ware: 0xf4f1e8, foam: 0xd9ab74 })] }, // prettier-ignore
  ],
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        1.2,
        6.45,
        3.2,
        { front: { region: 'tile', hex: 0x3f8a74 }, top: 0xd5d8d6, till: -0.6 },
        (y) => {
          // prettier-ignore
          // What there is today, in trays: point at it.
          [0xd9701f, 0x5b7d2c, 0x9a3b1c, 0xe0b64a].forEach((hex, i) => {
          b.box(0.1 + i * 0.32, y, 0, 0.29, 0.07, 0.42, STEEL_PAINT);
          b.box(0.1 + i * 0.32, y + 0.06, 0, 0.25, 0.015, 0.37, { hex });
        });
        },
      );
      range(kit, 1.9, 8.75, 2.6, Math.PI, (y) => {
        pot(b, -0.85, y, 0, 0.24, 0.3, 0x9aa2a6, 0xf0cf74);
        pot(b, -0.2, y, 0.02, 0.2, 0.14, 0x3a3532, 0xc9551f);
        pot(b, 0.4, y, 0, 0.21, 0.2, 0x9aa2a6, 0x55702a);
        for (const x of [-0.85, -0.2, 0.4, 0.95]) b.tin(x, y - 0.005, 0, 0.12, 0.09, 0.015, { hex: 0x5fa8ff, glow: 1.4 }, { sides: 8 }); // prettier-ignore
      });
      kit.onWall('back', () => {
        hood(b, -1.9, 2.7);
        shelf(b, 1.4, 1.75, 3.1, 0x8d9698, 0.32);
        for (let i = 0; i < 5; i += 1) b.tin(0.25 + i * 0.52, 1.75, 0.16, 0.19, 0.2, 0.05 + (i % 3) * 0.05, STEEL_PAINT, { sides: 11 }); // prettier-ignore
      });
    },
    (kit) => {
      const { b } = kit;
      // The oven: a clay jar in a brick block, and the fire at the bottom of it.
      const { x, z, top } = OVEN;
      b.box(x, 0, z + 0.05, 1.7, top - 0.07, 1.25, { region: 'brick', hex: BRICK });
      b.box(x, top - 0.07, z + 0.05, 1.76, 0.07, 1.31, { hex: 0xd9cfbd });
      b.tin(x, top, z, 0.4, 0.34, 0.1, { hex: 0xb8683f }, { sides: 16, top: { hex: 0x3a160c } });
      for (const [r, hex, glow] of [[0.31, 0x5a1a0a, 0.2], [0.22, 0xd9480f, 0.9], [0.12, 0xffa032, 1.4]] as const) b.tin(x, top + 0.1, z - 0.02, r, r, 0.012 - r * 0.03, { hex }, { sides: 14, top: { hex, glow } }); // prettier-ignore
      kit.solid(x - 0.88, z - 0.62, x + 0.88, z + 0.7, 1);
      // Balls of dough, waiting their turn.
      for (let i = 0; i < 6; i += 1) b.tin(x + 0.52 + (i % 2) * 0.16, top, z - 0.3 + Math.floor(i / 2) * 0.17, 0.05, 0.06, 0.05, { hex: 0xfaf0d6 }, { sides: 7 }); // prettier-ignore
      for (const dx of [-0.62, -0.72]) b.box(x + dx, 0, z - 0.68, 0.016, 1.75, 0.016, STEEL_PAINT);
      for (const [bx, bz] of [
        [-2.5, 1.9],
        [2.55, 1.9],
        [2.55, 4],
      ] as const) {
        booth(kit, bx, bz, { bench: ORANGE, top: 0xd9e4dc, tall: 1.05 });
        condiments(b, bx + 0.4, bz, [0x5d8a34, 0x7a3a20]);
      }
      for (const tz of [2, 4]) tableFor(kit, 0, tz, 'ns', { w: 0.7, d: 0.7, chair: 0x3f8a74, top: 0xd9e4dc }); // prettier-ignore
      // Tea, water, plates: everything that is nobody's job.
      b.box(-3.25, 0, 5, 0.6, 0.9, 1.5, { hex: 0xcfd3d0 });
      kit.solid(-3.6, 4.25, -2.95, 5.75, 1.3);
      b.tin(-3.25, 0.9, 4.65, 0.17, 0.17, 0.42, STEEL_PAINT, { sides: 12, top: { hex: 0x2c2a2b } });
      b.box(-3.05, 1, 4.65, 0.12, 0.04, 0.04, { hex: 0x2c2a2b });
      for (let i = 0; i < 6; i += 1) b.tin(-3.3 + (i % 2) * 0.14, 0.9, 5.05 + Math.floor(i / 2) * 0.13, 0.036, 0.045, 0.1 + (i % 3) * 0.06, { hex: 0xf4f1e8 }, { sides: 7 }); // prettier-ignore
      for (const tx of [-1.8, 1.8]) tube(kit, tx, 2.9, 2.4);
      tube(kit, 1.2, 7.2, 2, 'x');
      kit.onWall('east', () => {
        framed(kit, -1.8, 1.55, 'mural', 2.1, 1.3, 0xc9a24a);
        shelf(b, 2.6, 1.7, 2, 0x8d9698);
        jars(b, 2.6, 1.7, 0.13, 1.9, 9, [0xc8461f, 0xe0b030, 0x6b4a2c, 0x8a9a3a, 0xf0e4c8], { h: 0.19, lid: ORANGE }); // prettier-ignore
      });
      kit.onWall('west', () => {
        framed(kit, 2.6, 1.55, 'menu', 1.8, 1.12, GREEN);
      });
    },
  ],
  art: {
    // The garden the place is called after, as it is on every calendar of it.
    mural: (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#f3a35c');
      sky.addColorStop(1, '#fbe3b0');
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#2f7a56';
      c.fillRect(0, h * 0.58, w, h);
      for (const x of [16, 52, w - 52, w - 16]) {
        c.beginPath();
        c.ellipse(x, h * 0.45, 9, 34, 0, 0, 7);
        c.fill();
      }
      c.fillStyle = '#fff7e4';
      c.fillRect(w * 0.32, h * 0.38, w * 0.36, h * 0.22);
      c.fillRect(w * 0.4, h * 0.28, w * 0.2, h * 0.12);
      c.beginPath();
      c.arc(w / 2, h * 0.27, 15, Math.PI, 0);
      c.fill();
      c.fillStyle = '#c98a4a';
      for (let i = 0; i < 5; i += 1) {
        c.beginPath();
        c.arc(w * (0.36 + i * 0.07), h * 0.52, 5, Math.PI, 0);
        c.rect(w * (0.36 + i * 0.07) - 5, h * 0.52, 10, 13);
        c.fill();
      }
      c.fillStyle = '#7fc4d0';
      c.beginPath();
      c.moveTo(w * 0.46, h * 0.62);
      c.lineTo(w * 0.54, h * 0.62);
      c.lineTo(w * 0.72, h);
      c.lineTo(w * 0.28, h);
      c.fill();
    },
  },
  // Slap a naan on the wall of the oven, wait for it to blister, hook it out, watch it leave.
  show: (stage) => {
    const { x, z, top } = OVEN;
    const spot = { x: x + 0.05, y: top + 0.19, z: z + 0.17 };
    const raw = stage.piece('dough', (b) => { b.tin(0, 0, 0, 0.13, 0.12, 0.012, { hex: 0xfaf0d6 }, { sides: 14 }); }, spot.x, spot.y, spot.z); // prettier-ignore
    const done = stage.piece('naan', (b) => { round(0, 0, 0.14, NAAN, { n: 4, dots: 0x8a5426, long: 1.25, y: 0 }).build(b, 0); round(0, 0, 0.14, NAAN, { n: 1, dots: 0x8a5426, long: 1.25, y: 0, t: 0.02 }).build(b, 0); }, spot.x, spot.y, spot.z); // prettier-ignore
    const [rawY, homeX] = [raw.position.y, raw.position.x];
    let since = -1;
    let isOut = false;
    let count = 0;
    raw.visible = false;
    done.visible = false;
    return {
      step: (deltaS, t) => {
        if (Math.random() < deltaS * 3) stage.puff(x + (Math.random() - 0.5) * 0.3, top + 0.15, z, 0.08, 0.12); // prettier-ignore
        if (since < 0) return;
        since += deltaS;
        const lift = isOut ? Math.min(1, since / 0.6) : 0;
        // Over the rim, down onto the clay, and hanging there with the fire under it.
        const drop = Math.min(1, since / 0.35);
        raw.visible = !isOut && since < BAKES_S;
        raw.position.y = rawY + 0.35 * (1 - drop * drop);
        raw.rotation.x = -drop * LEAN;
        done.visible = since >= BAKES_S || isOut;
        done.position.set(homeX + lift * 0.62, rawY + Math.sin(lift * Math.PI) * 0.4 + (isOut ? -0.19 * lift : Math.sin(t * 9) * 0.004), raw.position.z); // prettier-ignore
        done.rotation.x = -LEAN * (1 - lift);
        if (isOut && since > 3) {
          [since, isOut] = [-1, false];
          done.visible = false;
        }
      },
      prompt: (at) => {
        if (!isNear(at, x, z - 0.8, 1.2)) return null;
        if (since < 0) return 'to slap on a naan';
        return since > BAKES_S && !isOut ? 'to hook it out' : null;
      },
      use: () => {
        if (since < 0) {
          since = 0;
          stage.play(slap(), 0.8, x, z);
          return;
        }
        if (since < BAKES_S || isOut) return;
        [since, isOut, count] = [0, true, count + 1];
        stage.play(clang(620 + (count % 4) * 90, 0.5), 0.4, x, z);
      },
    };
  },
};

/** Meat on top of the rice, where it can be counted. */
function balls3(hex: number): ReturnType<typeof slab>[] {
  return [[-0.05, 0.02], [0.04, -0.03], [0.03, 0.05]].map(([x = 0, z = 0]) => slab(x, z, 0.045, 0.035, 0.03, hex, { y: 0.055, yaw: x * 20 })); // prettier-ignore
}
