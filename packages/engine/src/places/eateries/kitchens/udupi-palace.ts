/** Udupi Palace, 1007 Valencia: South Indian and vegetarian, and dosas longer than the table. */

import { round as disc, balls, cup, glass, heap, leaf, plate, roll, STEEL, strewn, tray } from '../dish.js'; // prettier-ignore
import { condiments, counterAt, framed, garland, hatch, hood, isNear, jars, pot, shelf } from '../fittings.js'; // prettier-ignore
import { sizzle } from '../kitchen-sounds.js';
import type { Restaurant } from '../restaurant.js';
import { banquette, tableFor } from '../seating.js';

const [MARIGOLD, GREEN, PLUM, CRISP] = [0xf0a024, 0x2c6b3b, 0x7a2531, 0xd9913f];
const [COCONUT, SAMBAR] = [0xf3efdf, 0xc8641f];
/** The griddle, and the bit of it that is his to play with. */
const STONE = Object.freeze({ x: 0.7, y: 0.985, z: 8.15 });
const SPREAD_S = 2.2;
const CRISP_S = 5;

export const RESTAURANT: Restaurant = {
  tagline: 'No meat since the beginning. Nobody has asked.',
  hours: [9 * 60, 21 * 60],
  front: { body: 0xec9a2a, trim: PLUM, door: GREEN, awning: null, posts: 1, planters: false, bare: true, sign: { ink: '#ffefc2', ground: '#2c6b3b' }, lettering: 'hand' }, // prettier-ignore
  room: {
    size: [6.6, 9.6, 3],
    walls: { hex: 0xf3b83f },
    dado: { hex: GREEN, h: 0.95 },
    back: { region: 'tile', hex: 0xfaf3df },
    floor: { region: 'checker', hex: 0xf6e7cb, tile: 1.4 },
    ceiling: 0xfdf3dc,
    ambient: [0.6, 0.54, 0.45],
    shade: 0xc99a3c,
    lamps: [[-2.2, 2, 2.2, 2.6, 0.6], [-2.2, 2, 4.8, 2.6, 0.6], [1.9, 2, 2.6, 2.6, 0.55], [0.7, 2.1, 7.2, 3, 0.7]], // prettier-ignore
  },
  counter: { x: -1.9, z: 6.3 },
  pass: { x: 2.2, z: 6.5 },
  waiter: { id: 'optimist', says: ['Sit, sit. The dosa needs more room than you do.', 'Tear it, dip it, repeat.', 'The coffee is poured from a height. It is not a show. It is a bit of a show.'] }, // prettier-ignore
  staff: [{ id: 'grocer', x: -1.9, z: 8, headingRad: Math.PI, says: ['Udupi is a town. The Palace is this.', 'You can spread one yourself. The stone is hot and does not care who you are.'] }], // prettier-ignore
  guests: [
    { id: 'infraEngineer', x: 1.95 + 0.67, z: 2.4, headingRad: -Math.PI / 2, seated: true, says: ['Third sambar. It is refilled without a word. Best API in the city.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Paper masala dosa', line: 'Two feet long. You start at one end and hope.', price: 13, wide: 0.27, steams: true, parts: [tray(0.5, 0.28, STEEL), cup(-0.1, -0.09, COCONUT), cup(0, -0.09, SAMBAR), cup(0.1, -0.09, 0xb8352a), heap(0.17, 0.02, 0.045, 0xe8c04a, { n: 1, fleck: GREEN }), roll(0, 0.05, 0.56, 0.045, CRISP, { n: 5, end: 0xf1cf8a, flat: 0.8 })] }, // prettier-ignore
    { name: 'Idli and sambar', line: 'Three clouds and a small lake.', price: 9, steams: true, parts: [leaf(0.3, 0.22), cup(-0.09, -0.05, SAMBAR), cup(0.09, -0.05, COCONUT), balls(0, 0.035, 3, 0.042, 0xfbf8ee, { flat: 0.55, ring: 0.05 })] }, // prettier-ignore
    { name: 'Medu vada', line: 'A doughnut that went to university.', price: 8, parts: [plate(0.13, STEEL), cup(0, -0.06, COCONUT), disc(-0.05, 0.04, 0.042, 0xa9632a, { t: 0.03, n: 1, dots: 0x5c3214 }), disc(0.05, 0.04, 0.042, 0xa9632a, { t: 0.03, n: 1, dots: 0x5c3214 })] }, // prettier-ignore
    { name: 'Uttapam', line: 'The dosa that stayed in bed. Onion, tomato, chilli.', price: 12, steams: true, parts: [plate(0.15, STEEL), disc(0, 0, 0.115, 0xeccf94, { n: 4, dots: 0xc53a2a }), strewn(0, 0, 0.09, 0x3f8a3c, 0.03, 9)] }, // prettier-ignore
    { name: 'Curd rice on a leaf', line: 'What everybody\'s grandmother prescribes.', price: 9, parts: [leaf(0.32, 0.24), heap(0, 0.01, 0.08, 0xfaf6ea, { n: 3, fleck: 0x2f6b34 }), balls(0.1, 0.05, 1, 0.018, 0xb8352a)] }, // prettier-ignore
    { name: 'Filter coffee', line: 'Steel tumbler, steel saucer, no size names.', price: 4, wide: 0.075, sips: true, steams: true, parts: [plate(0.055, STEEL), ...glass(0, 0, 0.032, 0.075, 0x8a5a34, { ware: STEEL, foam: 0xe9d3ac, n: 3 })] }, // prettier-ignore
  ],
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(kit, -1.9, 7.25, 2.4, { front: { hex: PLUM }, top: 0xe8c47a, till: 0.5 }, (y) => {
        for (const x of [-0.75, -0.6, -0.45]) b.tin(x, y, 0.1, 0.05, 0.06, 0.09, { hex: STEEL }, { sides: 9 }); // prettier-ignore
        b.tin(-0.1, y, 0.12, 0.1, 0.13, 0.05, { hex: 0xb8862f }, { sides: 10, top: { hex: MARIGOLD } }); // prettier-ignore
      });
      // The stone, long enough for two at once, in front of everybody.
      b.box(1.2, 0, 8.15, 3, 0.9, 0.8, { region: 'tile', hex: 0xe9ded0 });
      b.box(1.2, 0.9, 8.15, 2.9, 0.07, 0.76, { hex: 0x33373a });
      kit.solid(-0.3, 7.75, 2.7, 8.55, 1);
      pot(b, 2.35, 0.97, 8.2, 0.14, 0.16, STEEL, 0xf6efd9);
      b.tin(1.62, 0.97, 8.15, 0.22, 0.22, 0.008, { hex: 0xefcf8e }, { sides: 16, top: { hex: 0xe2b566 } }); // prettier-ignore
      hatch(kit, -1.9, 1.3, PLUM, 1.15);
      kit.onWall('back', () => {
        hood(b, -1.2, 2.9, 2.1, 0.9);
      });
    },
    (kit) => {
      const { b } = kit;
      banquette(kit, 'west', [1.7, 3.1, 4.5], { bench: GREEN, chair: PLUM, top: 0xd9a566 });
      for (const z of [2.4, 4.6]) tableFor(kit, 1.95, z, 'we', { w: 0.9, d: 0.7, chair: PLUM, top: 0xd9a566 }); // prettier-ignore
      for (const [x, z] of [[-2.35, 1.42], [-2.35, 2.82], [-2.35, 4.22], [1.95, 2.12], [1.95, 4.32]] as const) condiments(b, x, z, [0xf3efdf, 0xb8352a]); // prettier-ignore
      kit.onWall('west', () => {
        for (const x of [-0.2, 1.7, 3.1]) framed(kit, x, 1.35, x > 2 ? 'poster' : 'posterTwo', 0.62, 0.83, 0xb8862f); // prettier-ignore
      });
      kit.onWall('east', () => {
        framed(kit, 1.6, 1.3, 'menu', 1.9, 1.19, PLUM);
        shelf(b, -1.6, 1.5, 2, 0x8a5a34);
        jars(b, -1.6, 1.5, 0.13, 1.8, 9, [0xc9441f, 0xe0a52c, 0x6f4a2a, 0x7d8f3a], { h: 0.2 });
        shelf(b, -1.6, 1.95, 2, 0x8a5a34);
        for (let i = 0; i < 6; i += 1) pot(b, -2.4 + i * 0.32, 1.95, 0.13, 0.09, 0.13, [0xc08a3a, STEEL][i % 2] ?? STEEL); // prettier-ignore
      });
      const flowers = [MARIGOLD, 0xf6c945, MARIGOLD, 0xf4ecd4, 0xd8521f];
      for (const z of [1.2, 4.1, 6.9]) garland(b, [-3.2, 2.85, z], [3.2, 2.85, z], 0.32, 30, flowers); // prettier-ignore
      kit.plant(2.75, 6.1, 1.3, 0xb8862f);
    },
  ],
  // The stone is his if he wants it: a ladle, a spiral, and then the waiting.
  show: (stage) => {
    const { x, y, z } = STONE;
    const batter = stage.piece('batter', (b) => { b.tin(0, 0, 0, 0.3, 0.3, 0.006, { hex: 0xf3e2b4 }, { sides: 22, top: { hex: 0xf7e9c4 } }); }, x, y, z); // prettier-ignore
    const crisp = stage.piece('crisp', (b) => { for (const r of [0.3, 0.2, 0.1]) b.tin(0, (0.3 - r) * 0.02, 0, r, r, 0.007, { hex: CRISP }, { sides: 22, top: { hex: r === 0.2 ? 0xc67a2c : 0xe3a654 } }); }, x, y, z); // prettier-ignore
    const folded = stage.piece('folded', (b) => { roll(0, 0, 0.58, 0.055, CRISP, { n: 4, end: 0xf1cf8a, flat: 0.7 }).build(b, 0); }, x, y, z); // prettier-ignore
    const ladle = stage.piece('ladle', (b) => { b.tin(0, 0, 0, 0.03, 0.05, 0.045, { hex: STEEL }, { sides: 8 }); b.box(0.12, 0.05, 0, 0.26, 0.012, 0.02, { hex: STEEL }); }, x, y, z); // prettier-ignore
    let since = -1;
    let isFolded = false;
    const pose = (): void => {
      const spread = Math.min(1, since / SPREAD_S);
      batter.visible = since >= 0 && since < CRISP_S && !isFolded;
      batter.scale.set(Math.max(0.12, spread), 1, Math.max(0.12, spread));
      crisp.visible = since >= CRISP_S && !isFolded;
      folded.visible = isFolded;
      const isSpreading = since >= 0 && spread < 1 && !isFolded;
      const [turn, out] = isSpreading ? [spread * 22, spread * 0.26] : [0, 0.42];
      ladle.position.set(batter.position.x + Math.cos(turn) * out, batter.position.y + 0.012, batter.position.z + Math.sin(turn) * out); // prettier-ignore
    };
    pose();
    return {
      step: (deltaS) => {
        if (since < 0) return;
        const was = since;
        since += deltaS;
        if (Math.floor(was * 5) !== Math.floor(since * 5) && !isFolded) stage.puff(x + (Math.random() - 0.5) * 0.4, y, z, 0.07, 0.2); // prettier-ignore
        // Somebody else gets it if he does not come back for it.
        if (isFolded && since > 6) [since, isFolded] = [-1, false];
        pose();
      },
      prompt: (at) => {
        if (!isNear(at, x, z - 0.8, 1.1)) return null;
        if (since < 0) return 'to spread a dosa';
        return since > CRISP_S && !isFolded ? 'to roll it up' : null;
      },
      use: () => {
        if (since > CRISP_S) [since, isFolded] = [0, true];
        else if (since < 0) since = 0;
        stage.play(sizzle(), 0.5, x, z);
        pose();
      },
    };
  },
};
