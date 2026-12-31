/** Z & Y, Jackson Street: red lacquer, more chilli than chicken, and a dish of dares by the wall. */

import { balls, bowl, glass, heap, plate, slab, soup, strands, strewn, type Part } from '../../places/eateries/dish.js'; // prettier-ignore
import { counterAt, framed, garland, hood, isNear, jars, pot, range, shelf } from '../../places/eateries/fittings.js'; // prettier-ignore
import { clang, pour, sizzle } from '../../places/eateries/kitchen-sounds.js';
import { loose } from '../../places/eateries/pastime.js';
import type { Restaurant } from '../../places/eateries/restaurant.js';
import { booth, tableFor } from '../../places/eateries/seating.js';
import { noise, sound } from '../../sights/sounds.js';
import { createHeat, type Heat } from '../heat.js';
import { banner, GOLD, INK, lantern, lattice, RED, signOf, slips } from '../inside.js';

const [LACQUER, CHILLI, OIL, GREEN] = [0x5a1612, 0xc4201a, 0xd8461f, 0x5fa044];
const plateOf = (): Part => plate(0.15, 0xf6f1e6, INK);

/** Five saucers on a shelf, from left to right, and nobody has asked for the last one twice. */
const DARES = Object.freeze([
  { hex: 0x6fae4c, much: 0.12, says: 'Green. A vegetable. Your grandmother could.' },
  { hex: 0xe6b03a, much: 0.3, says: 'Yellow. Warm. Like a compliment.' },
  { hex: 0xd8461f, much: 0.5, says: 'Red. You can hear your ears.' },
  { hex: 0x8a1410, much: 0.72, says: 'Dark red. The peppercorn has taken your tongue. It will be returned.' },
  { hex: 0x201412, much: 1, says: 'Black. The kitchen has come out to watch.' },
]); // prettier-ignore
const SHELF = Object.freeze({ x: 2.72, y: 1.02, z: 4.3 });
const zOf = (i: number): number => SHELF.z + (i - 2) * 0.24;
const EAR_Y = 1.62;

const whistle = (): Float32Array =>
  sound('ct-ears', 1.4, () => {
    const steam = noise(0.05);
    return (t) => (steam() * 0.5 + Math.sin(Math.PI * 2 * (1900 + 500 * Math.min(1, t * 2)) * t) * 0.35) * Math.min(1, t * 8) * Math.min(1, (1.4 - t) * 3); // prettier-ignore
  });

export const RESTAURANT: Restaurant = {
  tagline: 'Find the chicken. It is in there somewhere.',
  hours: [11 * 60, 22 * 60],
  front: { body: LACQUER, trim: GOLD, door: RED, awning: null, posts: 2, planters: false, sign: { ink: '#ffd75e', ground: '#5a1612' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [6.4, 8.4, 3],
    walls: { hex: 0xd9a878 },
    dado: { region: 'wood', hex: LACQUER, h: 1 },
    back: { hex: 0x8a201a },
    floor: { region: 'wood', hex: 0x6a3a28, tile: 1.2 },
    ceiling: 0x4a1a16,
    ambient: [0.5, 0.42, 0.36],
    shade: null,
    lamps: [[-1.9, 2.3, 1.7, 2.6, 0.9, [1, 0.56, 0.32]], [-1.9, 2.3, 4, 2.6, 0.9, [1, 0.56, 0.32]], [1.4, 2.3, 2, 2.6, 0.9, [1, 0.56, 0.32]], [2.3, 2.2, 4.3, 1.9, 0.8, [1, 0.84, 0.6]], [-1.2, 2.2, 7.2, 3, 1, [1, 0.66, 0.36]]], // prettier-ignore
  },
  counter: { x: -1.1, z: 5.2 },
  pass: { x: 0.9, z: 5.5 },
  waiter: { id: 'newcomer', says: ['Mild? We have mild. It is called water.', 'If you see the pepper, eat around it. If you see only pepper, that is the dish.', 'Milk is on the shelf, by the wall. Nobody has ever been ashamed of it. Twice.'] }, // prettier-ignore
  staff: [
    { id: 'robotaxiHater', x: -1.4, z: 7, headingRad: Math.PI, hands: 'none', says: ['The machine will not cook this. The machine has no tongue to lose.', 'Extra spicy? Sign here. That is a joke. Sign anyway.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'growthHacker', x: -2.2 - 0.29, z: 1.7 - 0.67, headingRad: 0, seated: true, says: ['I cannot feel my face. Engagement is up.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Chicken with explosive chilli', line: 'Twelve pieces of chicken. Four hundred of the other.', price: 18, steams: true, parts: [plateOf(), heap(0, 0, 0.115, CHILLI, { n: 3, h: 0.07, fleck: 0x8a1410 }), strewn(0, 0, 0.1, 0xb9692c, 0.075, 9), strewn(0, 0, 0.1, GREEN, 0.08, 6)] }, // prettier-ignore
    { name: 'Mapo tofu', line: 'Soft, and out to get you.', price: 13, steams: true, parts: [bowl(0.13, 0.07, 0xf6f1e6, OIL), soup(0.115, OIL, { y: 0.054 }, 2), balls(0, 0, 3, 0.022, 0xfaf0dc, { ring: 0.055, y: 0.065, flat: 0.9 }), strewn(0, 0, 0.09, 0x4a1a10, 0.07, 14), strewn(0, 0, 0.08, GREEN, 0.074, 8)] }, // prettier-ignore
    { name: 'Couple’s sliced beef', line: 'Cold, red, and together a long time.', price: 13, parts: [plateOf(), slab(0, 0, 0.2, 0.13, 0.026, 0x8a4a34, { n: 4, top: 0xc4623c }), strewn(0, 0, 0.09, 0xfaf0d6, 0.05, 9), strewn(0, 0, 0.09, GREEN, 0.052, 7)] }, // prettier-ignore
    { name: 'Dan dan noodles', line: 'Named after the pole it was carried on. Ask for the pole.', price: 9, steams: true, parts: [bowl(0.13, 0.08, INK, OIL), strands(0, 0, 0.1, 0xf0d49a, { y: 0.055, n: 3 }), heap(0, 0, 0.045, 0x5a2a18, { n: 1, h: 0.03, y: 0.075 }), strewn(0, 0, 0.09, 0xb9692c, 0.085, 8)] }, // prettier-ignore
    { name: 'Smashed cucumber', line: 'Cool. It had a hard morning.', price: 7, parts: [plateOf(), balls(0, 0, 4, 0.033, 0x6fae4c, { ring: 0.06, long: 1.5, flat: 0.6 }), strewn(0, 0, 0.09, 0xfaf0d6, 0.055, 10), strewn(0, 0, 0.08, CHILLI, 0.058, 5)] }, // prettier-ignore
    { name: 'Sour plum juice', line: 'Not a fire engine, but red, and quick.', price: 4, wide: 0.08, sips: true, parts: [...glass(0, 0, 0.034, 0.13, 0x7a1f2c, { straw: GOLD })] }, // prettier-ignore
  ],
  art: {
    fascia: signOf('川味小館'),
    mural: banner('麻辣鮮香', 0x5a1612, '#f0bd3c'),
    strip: slips(['辣子雞', '麻婆豆腐', '夫妻肺片', '擔擔麵', '水煮魚', '拍黃瓜', '酸梅湯']),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.5,
        6.05,
        2.9,
        { front: { region: 'wood', hex: LACQUER }, top: 0xb98452, till: 1 },
        (y) => {
          // prettier-ignore
          jars(b, -0.9, y, 0, 0.8, 4, [CHILLI, 0x8a1410, 0xe6b03a], { r: 0.075, h: 0.2, neck: 0.11, lid: INK }); // prettier-ignore
        },
      );
      range(kit, -1.4, 7.95, 2.9, Math.PI, (y) => {
        for (const [i, x] of [-0.9, 0, 0.9].entries()) {
          b.tin(x, y, 0, 0.3, 0.12, 0.16, { hex: 0x2e3336 }, { sides: 12, top: { hex: i === 1 ? CHILLI : 0x5a2a18 } }); // prettier-ignore
          for (let k = 0; k < 7; k += 1) { const a = k * 0.9; b.tin(x + Math.cos(a) * 0.27, y, Math.sin(a) * 0.27, 0.01, 0.045, 0.16 + (k % 3) * 0.07, { hex: k % 2 === 0 ? 0xff7a1e : 0xffc04a, glow: 1.4 }, { sides: 5 }); } // prettier-ignore
        }
      });
      kit.onWall('back', () => {
        hood(b, 1.4, 3, 2.1);
        framed(kit, -1.8, 1.35, 'mural', 2.1, 1.3, GOLD);
      });
      pot(b, 1.7, 0, 7.9, 0.3, 0.5, 0x6a3a28, OIL);
      pot(b, 2.45, 0, 7.8, 0.34, 0.62, 0x4a2a20, CHILLI);
      kit.solid(1.35, 7.45, 2.85, 8.4, 0.7);
    },
    (kit) => {
      const { b } = kit;
      for (const z of [1.7, 4]) {
        booth(kit, -2.2, z, { bench: RED, top: 0x3a2018, tall: 1.2 });
        lantern(kit, -2.1, 1.95, z, 0.2);
      }
      tableFor(kit, 1.5, 2, 'nsew', { chair: LACQUER, top: 0x3a2018 });
      lantern(kit, 1.5, 2.05, 2, 0.24);
      // Dried chillies, as other places have flowers.
      for (const [i, z] of [0.7, 2.9, 5.1].entries()) garland(b, [-3.1, 2.8, z], [3.1, 2.8, z], 0.34 + i * 0.04, 26, [CHILLI, 0x9a1a14, 0xd8461f], { r: 0.042 }); // prettier-ignore
      kit.onWall('west', () => { framed(kit, -2.7, 1.35, 'menu', 1.5, 0.94, GOLD); lattice(b, 0.4, 1.35, 0.03, 0.9, 1.15, GOLD); framed(kit, 3.1, 1.3, 'poster', 0.8, 1.05, GOLD); }); // prettier-ignore
      kit.onWall('east', () => {
        framed(kit, -2, 1.45, 'strip', 2.4, 0.78, GOLD);
        // The dares, on their shelf, and a bottle of milk at the end of it for afterwards.
        shelf(b, SHELF.z - 4.2, SHELF.y, 1.9, LACQUER, 0.42);
        b.box(SHELF.z - 4.2, SHELF.y + 0.62, 0.02, 1.7, 0.09, 0.03, { hex: GOLD });
        DARES.forEach(({ hex }, i) => {
          b.panel(zOf(i) - 4.2, SHELF.y + 0.36, 0.02, 0.17, 0.2, { hex });
          for (let k = 0; k <= i; k += 1) b.box(zOf(i) - 4.2 + (k - i / 2) * 0.03, SHELF.y + 0.38, 0.03, 0.016, 0.07 + (k % 2) * 0.03, 0.01, { hex: 0xffe08a, glow: 0.8 }); // prettier-ignore
        });
      });
      kit.solid(2.75, 3.35, 3.2, 5.25, 1.1);
    },
  ],
  // One pepper after another, and the next one is always there. The steam is his own.
  show: (stage) => {
    const { host } = stage;
    const { x, y } = SHELF;
    const saucers = DARES.map(({ hex }, i) =>
      loose(stage, `dare${String(i)}`, [x + 0.2, y, zOf(i)], (b) => {
        // prettier-ignore
        b.tin(0, 0, 0, 0.05, 0.085, 0.025, { hex: 0xf6f1e6 }, { sides: 10 });
        for (let k = 0; k < 3; k += 1) b.at(0, 0.028, 0, k * 2.1, () => { b.box(0, 0, 0.026, 0.024, 0.02, 0.05, { hex }); b.box(0, 0.006, 0.058, 0.01, 0.01, 0.022, { hex: 0x3f7a2c }); }); // prettier-ignore
      }),
    );
    const milk = loose(stage, 'milk', [x + 0.2, y, SHELF.z + 0.78], (b) => { b.tin(0, 0, 0, 0.045, 0.045, 0.16, { hex: 0xfdfdf8 }, { sides: 9, top: null }); b.tin(0, 0.16, 0, 0.045, 0.02, 0.05, { hex: 0xfdfdf8 }, { sides: 9 }); b.tin(0, 0.21, 0, 0.024, 0.024, 0.02, { hex: 0x3f6fa8 }, { sides: 8 }); }); // prettier-ignore
    let heat: Heat | null = null;
    let eaten = 0;
    let sinceS = 9;
    let much = 0;
    let coolS = 0;
    let shown = 0;
    return {
      step(deltaS, t, at): void {
        sinceS += deltaS;
        coolS = Math.max(0, coolS - deltaS);
        much = Math.max(0, much - deltaS * (eaten === DARES.length ? 0.03 : 0.05));
        // All gone and the fire out: somebody fills the saucers again.
        if (much === 0 && sinceS > 6) eaten = 0;
        saucers.forEach((one, i) => {
          one.see(i >= eaten);
        });
        milk.see(coolS === 0);
        shown += (much - shown) * Math.min(1, deltaS * 3);
        const beats = host.lessMotion?.() === true ? 1 : 0.82 + 0.18 * Math.sin(t * (4 + much * 7));
        heat ??= createHeat(host.container);
        heat.show(coolS > 0 ? Math.min(1, coolS / 1.5) * 0.7 : shown * beats, coolS > 0);
        if (much < 0.25 || Math.random() > deltaS * 60 * much) return;
        // Out of both ears. In a room this size nobody can tell whose they were.
        const side = Math.random() < 0.5 ? -1 : 1;
        stage.puff(at.x + side * (0.16 + Math.random() * 0.1 * much), EAR_Y + Math.random() * 0.05, at.z, 0.07 + much * 0.1, 0.35); // prettier-ignore
      },
      prompt: (at) => {
        if (sinceS < 0.8 || !isNear(at, 2.2, SHELF.z + 0.1, 1.05)) return null;
        if (eaten === DARES.length) return much > 0.05 ? 'to drink the milk, quickly' : null;
        return ['to try the green one', 'to try the yellow one', 'to try the red one', 'to try the dark one', 'to try the black one'][eaten] ?? null; // prettier-ignore
      },
      use: () => {
        const dare = DARES[eaten];
        sinceS = 0;
        if (dare === undefined) {
          [much, coolS] = [0, 2.6];
          stage.play(pour(), 0.7, x, SHELF.z);
          host.note('Milk. The kitchen claps. One of them has lost a bet.');
          return;
        }
        eaten += 1;
        much = dare.much;
        stage.play(eaten > 2 ? whistle() : eaten === 1 ? clang(1320, 0.3) : sizzle(), 0.3 + much * 0.3, x, SHELF.z); // prettier-ignore
        host.haptics.play(eaten > 3 ? 'hurt' : 'eat');
        host.note(dare.says);
      },
      dispose: () => heat?.dispose(),
    };
  },
};
