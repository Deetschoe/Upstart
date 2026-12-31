/** The Long Noodle Room, Sacramento Street: one lump of dough, pulled in two eight times. */

import { balls, bowl, cup, plate, slab, soup, strands, strewn, type Part } from '../../places/eateries/dish.js'; // prettier-ignore
import { counterAt, framed, globe, hood, jars, pot, range } from '../../places/eateries/fittings.js'; // prettier-ignore
import { slap } from '../../places/eateries/kitchen-sounds.js';
import { ease, loose, pastime } from '../../places/eateries/pastime.js';
import type { Restaurant } from '../../places/eateries/restaurant.js';
import { bar, longTable } from '../../places/eateries/seating.js';
import type { PlaceBuilder } from '../../places/place-builder.js';
import { bubble } from '../tones.js';
import { INK, signOf, slips } from '../inside.js';

const [BLUE, FLOUR, DOUGH, BROTH, GREEN] = [0x2c5a8a, 0xf6f0e2, 0xf3e2b8, 0xa8622c, 0x5fa044];
/** The marble by the window, where he pulls them for the street to see. */
const TABLE = Object.freeze({ x: -1.35, y: 0.94, z: 2.1 });
const DOUBLINGS = 8;
/** Beyond this many threads nobody can count them, and they only get thinner. */
const MOST = 40;

const soupBowl = (...bits: Part[]): Part[] => [
  bowl(0.14, 0.085, 0xf6f1e6, BLUE),
  soup(0.122, BROTH, { y: 0.066 }, 1),
  strands(0, 0, 0.1, DOUGH, { y: 0.068, n: 3 }),
  ...bits,
];

/** The dough between two hands after `n` goes, hanging 1.3 m from end to end. */
function skein(b: PlaceBuilder, n: number): void {
  const threads = Math.min(MOST, 2 ** n);
  const thick = [0.1, 0.062, 0.04, 0.026, 0.018, 0.013, 0.009, 0.006, 0.004][n] ?? 0.004;
  const wide = Math.min(0.2, threads * thick * 1.25);
  const pieces = threads > 16 ? 5 : 8;
  for (let i = 0; i < threads; i += 1) {
    const across = threads === 1 ? 0 : (i / (threads - 1) - 0.5) * wide;
    // Never two of them hanging the same.
    const sag = 0.24 + (((i * 7) % 11) / 11) * 0.09;
    for (let k = 0; k < pieces; k += 1) {
      const at = (t: number): readonly [number, number, number] => [(t - 0.5) * 1.3, -4 * sag * t * (1 - t), across * (0.35 + 2.6 * t * (1 - t))]; // prettier-ignore
      const [p, q] = [at(k / pieces), at((k + 1) / pieces)];
      const [dy, dx] = [q[1] - p[1], q[0] - p[0]];
      const half = thick / 2;
      // A flat thread, seen from the front and from above, is two sides of one.
      b.quad([p[0], p[1] - half, p[2] + half], [q[0], q[1] - half, q[2] + half], [q[0], q[1] + half, q[2] + half], [p[0], p[1] + half, p[2] + half], { hex: DOUGH }, [0, 0, 1, 1]); // prettier-ignore
      b.quad([p[0], p[1] - half, p[2] - half], [p[0], p[1] + half, p[2] - half], [q[0], q[1] + half, q[2] - half], [q[0], q[1] - half, q[2] - half], { hex: 0xe6cf9c }, [0, 0, 1, 1]); // prettier-ignore
      if (threads <= 16) b.quad([p[0], p[1] + half, p[2] + half], [q[0], q[1] + half, q[2] + half], [q[0], q[1] + half, q[2] - half], [p[0], p[1] + half, p[2] - half], { hex: dx > Math.abs(dy) ? FLOUR : DOUGH }, [0, 0, 1, 1]); // prettier-ignore
    }
  }
  for (const side of [-1, 1]) b.box(side * 0.67, -0.06, 0, 0.09, 0.12, Math.max(0.1, wide * 0.5), { hex: DOUGH }); // prettier-ignore
}

export const RESTAURANT: Restaurant = {
  tagline: 'One noodle. It is very long.',
  hours: [10 * 60, 22 * 60],
  front: { body: BLUE, trim: FLOUR, door: BLUE, awning: [BLUE, FLOUR], posts: 0, planters: false, sign: { ink: '#fdf6e4', ground: '#2c5a8a' }, lettering: 'sans' }, // prettier-ignore
  room: {
    size: [5.8, 8.2, 3],
    walls: { hex: 0xf1ede2 },
    dado: { region: 'wood', hex: 0xc9a06a, h: 1 },
    back: { region: 'tile', hex: 0xdfe8ea },
    floor: { region: 'checker', hex: 0xd9dfe0, tile: 2 },
    ceiling: 0xf4f1e8,
    ambient: [0.68, 0.66, 0.6],
    shade: null,
    lamps: [[-1.35, 2.15, 2.1, 2.4, 0.8, [1, 0.88, 0.66]], [1.3, 2.15, 2.2, 2.6, 0.7, [1, 0.88, 0.66]], [1.3, 2.15, 4.2, 2.6, 0.7, [1, 0.88, 0.66]], [-0.8, 2.4, 7, 2.8, 0.7]], // prettier-ignore
  },
  counter: { x: -1.3, z: 4.75 },
  pass: { x: 0.2, z: 5.2 },
  waiter: { id: 'busDriver', says: ['Do not cut it. A long noodle is a long life. You bite, that is on you.', 'Slurp. It cools the soup and annoys your mother.', 'Birthdays get the long one. So does everybody. We do not check.'] }, // prettier-ignore
  staff: [
    { id: 'infraEngineer', x: -1.35, z: 6.6, headingRad: Math.PI, says: ['Doubles every time. Eight goes is two hundred and fifty-six. I used to do this with servers.', 'Flour, water, salt, and the feeling that it is going wrong.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'funemployed', x: 1.6 + 0.7, z: 4.65, headingRad: -Math.PI / 2, seated: true, says: ['I have been on this noodle since eleven. I think it is a loop.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Beef noodle soup', line: 'One noodle, one bowl. They did the folding for you.', price: 14, steams: true, sips: true, isSoup: true, parts: soupBowl(slab(0.03, 0.02, 0.09, 0.07, 0.02, 0x6a3420, { n: 1, y: 0.085, yaw: 0.4 }), strewn(0, 0, 0.09, GREEN, 0.1, 10)) }, // prettier-ignore
    { name: 'Knife-cut noodles', line: 'Shaved into the pot from a metre away. Mostly into the pot.', price: 13, steams: true, parts: [plate(0.15, 0xf6f1e6, BLUE), slab(0, 0, 0.19, 0.13, 0.02, DOUGH, { n: 4, yaw: 0.3 }), strewn(0, 0, 0.09, 0xc4201a, 0.045, 7), strewn(0, 0, 0.09, GREEN, 0.047, 9)] }, // prettier-ignore
    { name: 'Lamb & cumin noodles', line: 'Wide as a belt, and you will need to let yours out.', price: 15, steams: true, parts: [plate(0.15, 0xf6f1e6, BLUE), strands(0, 0, 0.11, 0xe0b878, { y: 0.03, n: 3 }), balls(0, 0, 1, 0.03, 0x6a3420, { y: 0.07, flat: 0.6 }), strewn(0, 0, 0.09, 0xc4201a, 0.06, 9)] }, // prettier-ignore
    { name: 'Cold sesame noodles', line: 'For days when the fog has the day off.', price: 11, parts: [bowl(0.13, 0.07, BLUE, 0xd9b45a), strands(0, 0, 0.1, 0xd9a85a, { y: 0.045, n: 4 }), strewn(0, 0, 0.09, 0xfaf0d6, 0.075, 12), strewn(0, 0, 0.08, GREEN, 0.077, 9)] }, // prettier-ignore
    { name: 'Soy milk', line: 'From this morning. The bean had plans.', price: 3, wide: 0.08, sips: true, steams: true, parts: [...cup(0, 0, 0xf6ecd2, 0xf6f1e6, 0.046)] }, // prettier-ignore
  ],
  art: {
    fascia: signOf('長長拉麵館'),
    strip: slips(['牛肉麵', '刀削麵', '孜然羊肉', '麻醬涼麵', '炸醬麵', '豆漿'], '#dfe8ea', '#2c5a8a'), // prettier-ignore
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.35,
        5.55,
        2.6,
        { front: { region: 'wood', hex: 0xc9a06a }, top: 0xe6d6b4, till: 0.8 },
        (y) => {
          // prettier-ignore
          for (let i = 0; i < 3; i += 1) b.tin(-0.9 + i * 0.34, y, 0, 0.12, 0.15, 0.07, { hex: 0xf6f1e6 }, { sides: 12, top: { hex: BLUE } }); // prettier-ignore
        },
      );
      range(kit, -1.3, 7.75, 2.4, Math.PI, (y) => {
        pot(b, -0.65, y, 0, 0.32, 0.44, 0xb4bcc0, 0xe9d9a8);
        pot(b, 0.3, y, 0, 0.3, 0.36, 0xb4bcc0, BROTH);
        // Four ladles with holes, each with somebody's dinner in it.
        for (let i = 0; i < 4; i += 1) b.box(-0.65 + (i - 1.5) * 0.13, y + 0.42, 0.26, 0.02, 0.02, 0.5, { region: 'wood', hex: 0xc9a06a }); // prettier-ignore
      });
      kit.onWall('back', () => {
        hood(b, 1.3, 2.5);
        for (const side of [-1.7, -0.7]) b.box(side, 1.5, 0.12, 0.92, 0.04, 0.24, { region: 'wood', hex: 0xc9a06a }); // prettier-ignore
        jars(b, -1.2, 1.5, 0.13, 1.8, 7, [0xc4201a, 0x3a1a10, 0xe6b03a, FLOUR], { r: 0.06, h: 0.2, neck: 0.08, lid: INK }); // prettier-ignore
      });
      // Flour, in sacks, as high as the health inspector allows.
      for (const [i, [fx, fz]] of ([[1.6, 7.7], [2.35, 7.6], [1.95, 7.1]] as const).entries()) for (let k = 0; k < 3 - (i % 2); k += 1) b.box(fx, k * 0.24, fz, 0.66, 0.225, 0.44, { hex: k % 2 === 0 ? FLOUR : 0xe6dcc4 }, { hex: k % 2 === 0 ? 0xe9dfc4 : FLOUR }); // prettier-ignore
      kit.solid(1.25, 6.85, 2.75, 8.1, 0.8);
    },
    (kit) => {
      const { b } = kit;
      const { x, y, z } = TABLE;
      b.box(x, 0, z, 1.7, y - 0.06, 0.62, { region: 'wood', hex: 0xb98452 });
      b.box(x, y - 0.06, z, 1.8, 0.06, 0.72, { hex: 0xefece4 });
      b.tin(x, y, z, 0.3, 0.42, 0.004, { hex: 0xffffff }, { sides: 14 });
      for (const [i, dx] of [-0.72, -0.6, 0.7].entries()) b.tin(x + dx, y, z - 0.18 + (i % 2) * 0.2, 0.08, 0.06, 0.09, { hex: DOUGH }, { sides: 9, top: { hex: FLOUR } }); // prettier-ignore
      kit.solid(x - 0.9, z - 0.36, x + 0.9, z + 0.36, 1);
      longTable(kit, 1.6, 3.3, 3.6, { top: 0xd9b88a, bench: BLUE, each: 0.9 });
      bar(kit, { x: -2.55, z: 4.5, long: 1.4, along: 'z', side: 1, front: { hex: BLUE }, top: { hex: 0xd9b88a }, stool: FLOUR, seats: 1, deep: 0.5 }); // prettier-ignore
      for (const [gx, gz] of [[x, z], [1.6, 2.2], [1.6, 4.3]] as const) globe(kit, gx, 2.2, gz, 0.19, 0xfff2d2, BLUE); // prettier-ignore
      kit.onWall('west', () => {
        framed(kit, 0.2, 1.5, 'strip', 2.2, 0.7, BLUE);
      });
      kit.onWall('east', () => {
        framed(kit, -1.7, 1.4, 'menu', 1.6, 1, BLUE);
        framed(kit, -0.1, 1.4, 'poster', 0.78, 1.03, BLUE);
        framed(kit, 0.95, 1.4, 'posterTwo', 0.78, 1.03, BLUE);
      });
    },
  ],
  // Fold, pull, slap it on the marble. It is arithmetic, and then it is dinner.
  show: (stage) => {
    const { x, y, z } = TABLE;
    const all = Array.from({ length: DOUBLINGS + 1 }, (_, n) => loose(stage, `skein${String(n)}`, [x, y + 0.42, z + 0.05], (b) => { skein(b, n); })); // prettier-ignore
    const turns = Array.from({ length: DOUBLINGS }, (_, n) => ({ prompt: n === 0 ? 'to pull the dough' : `to pull it again, ${String(2 ** n)} so far`, sound: slap, gain: 0.7, lastsS: 0.42 })); // prettier-ignore
    return pastime(stage, {
      x,
      z: z + 0.85,
      turns: [
        ...turns,
        { prompt: 'to throw it in the pot', sound: bubble, gain: 0.7, lastsS: 3.4 },
      ],
      took: (done) => {
        if (done === DOUBLINGS) stage.host.note('256. Laid end to end, that is lunch.');
        if (done === DOUBLINGS + 1)
          stage.host.note('Forty seconds. Somebody else gets the washing up.');
      },
      pose: (done, sinceS) => {
        const n = Math.min(done, DOUBLINGS);
        const flies = done > DOUBLINGS ? ease(sinceS / 0.7) : 0;
        // Folded together, then out to the arms' length, then down on the table once.
        const out = done === 0 ? 0.45 : 0.45 + 0.55 * ease(sinceS / 0.26);
        const bounce = done === 0 ? 0 : Math.exp(-sinceS * 5) * Math.sin(sinceS * 24) * 0.09;
        all.forEach((one, i) => {
          one.see(i === n && flies < 1);
          one.mesh.scale.set(out * (1 - flies * 0.6), done === 0 ? 0.3 : 1, 1);
          one.to(flies * 0.1, (done === 0 ? -0.34 : bounce) + Math.sin(flies * Math.PI) * 1.1 + flies * 0.3, flies * 5.4); // prettier-ignore
        });
        if (done > DOUBLINGS && sinceS > 0.7 && Math.random() < 0.3) stage.puff(-0.65, 1.5, 7.6, 0.25, 0.3); // prettier-ignore
        else if (done > 0 && sinceS < 0.12) stage.puff(x + (Math.random() - 0.5) * 0.9, y + 0.05, z, 0.14, 0.2); // prettier-ignore
      },
    });
  },
};
