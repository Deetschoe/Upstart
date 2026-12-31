/** Besharam, Minnesota Street in Dogpatch: Gujarati, shamelessly pink, and served in a circle. */

import { STEEL, balls, cup, fold, glass, heap, plate, round, strewn, tile, tray, wedge, type Part } from '../dish.js'; // prettier-ignore
import { counterAt, framed, globe, hatch, jars, shelf } from '../fittings.js';
import { clang, pour } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { loose, pastime } from '../pastime.js';
import type { Restaurant } from '../restaurant.js';
import { banquette, longTable } from '../seating.js';

const [PINK, NIGHT, ORANGE, MINT] = [0xe0457b, 0x1c2a5c, 0xf08a2c, 0x7fd0b4];
/** Dal, potatoes, okra, yoghurt, pumpkin, sweet: all the way round a steel plate. */
const BOWLS = [0xe0a52c, 0xc96a2a, 0x4f7a34, 0xf4f1e6, 0xd8561f, 0xe9c0c8] as const;
const SPREAD = Object.freeze({ x: 2.4, y: 0.95, z: 8.3 });
const ringed = (r: number, ware: number): Part[] => BOWLS.flatMap((hex, i) => cup(Math.sin((i * Math.PI) / 3) * r, Math.cos((i * Math.PI) / 3) * r, hex, ware, 0.032)); // prettier-ignore

export const RESTAURANT: Restaurant = {
  tagline: 'The name means shameless. So does the refill policy.',
  hours: [17 * 60, 21 * 60 + 30],
  front: {
    body: PINK,
    trim: 0xfbe9d0,
    door: NIGHT,
    awning: null,
    posts: 0,
    planters: true,
    sign: { ink: '#fbe9d0', ground: '#e0457b' },
    lettering: 'hand', // prettier-ignore
    // Tassels, as on a lorry that has been loved.
    trimmings: (b) => {
      for (let i = 0; i < 15; i += 1) {
        const x = (i - 7) * 0.42;
        b.tin(x, 2.62, 0.2, 0.05, 0.015, 0.16, { hex: [ORANGE, MINT, 0xf6c945, NIGHT][i % 4] ?? ORANGE }, { sides: 6 }); // prettier-ignore
      }
    },
  },
  room: {
    size: [8.6, 10, 3.9],
    walls: { hex: 0xf6ead8 },
    back: { hex: PINK },
    floor: { region: 'tile', hex: 0xb9b4ad, tile: 2.2 },
    ceiling: 0x4a4642,
    ambient: [0.6, 0.56, 0.54],
    shade: null,
    lamps: [[-0.9, 2.5, 2.6, 3, 0.75], [-0.9, 2.5, 4.6, 3, 0.75], [-0.9, 2.5, 6.2, 2.8, 0.6], [3.2, 2.4, 3.4, 2.8, 0.6], [2.4, 2.3, 7.9, 2.6, 0.7]], // prettier-ignore
  },
  counter: { x: -2.2, z: 7.6 },
  pass: { x: 0.4, z: 7.6 },
  waiter: { id: 'office7', says: ['You finish the dal, I bring more dal. That is the whole game.', 'Start with the sweet. This is Gujarat. Rules are elsewhere.', 'Sit next to a stranger. They have pickle.'] }, // prettier-ignore
  staff: [{ id: 'office2', x: -2.2, z: 9.2, headingRad: Math.PI, says: ['The painting is loud so the food does not have to be.', 'Build your own thali. Clockwise, or people talk.'] }], // prettier-ignore
  guests: [
    { id: 'optimist', x: -0.9 - 0.7, z: 3.2, headingRad: Math.PI / 2, seated: true, says: ['Seven bowls and no meetings about it.'] }, // prettier-ignore
    { id: 'ventureScout', x: -0.9 + 0.7, z: 4.8, headingRad: -Math.PI / 2, seated: true, says: ['Free refills are a terrible business. I would like to lead the round.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'The thali', line: 'Everything, in a circle, until you say stop.', price: 28, wide: 0.2, steams: true, parts: [plate(0.195, STEEL), heap(0, 0, 0.05, 0xfaf4e4, { n: 1, fleck: 0xf0c040 }), ...ringed(0.13, STEEL), round(0.04, 0.03, 0.05, 0xe2bd82, { n: 2, dots: 0x9a6230, y: 0.03 })] }, // prettier-ignore
    { name: 'Dabeli', line: 'A slider from Kutch, with pomegranate in its teeth.', price: 14, parts: [tray(0.3, 0.2, 0x8a5a34, { wood: true }), ...[-0.06, 0.06].map((x): Part[] => [round(x, 0, 0.042, 0xd98f42, { t: 0.022, n: 1 }), round(x, 0, 0.045, 0x9a3b1c, { t: 0.02, y: 0.034, n: 1 }), strewn(x, 0, 0.04, 0xc21f4a, 0.054, 7), round(x, 0, 0.042, 0xe09a4c, { t: 0.026, y: 0.056, n: 1 })]).flat()] }, // prettier-ignore
    { name: 'Khandvi', line: 'Yellow, rolled, gone before the photo.', price: 13, parts: [plate(0.14, NIGHT), ...[-0.06, 0, 0.06].map((x) => balls(x, 0.01, 1, 0.034, 0xf2c83a, { long: 1.2 })), strewn(0, 0, 0.09, 0xfaf6ea, 0.075, 9), strewn(0, 0.01, 0.09, 0x3f8a3c, 0.078, 6)] }, // prettier-ignore
    { name: 'Dhokla', line: 'Sponge. Not that sponge. Better sponge.', price: 11, parts: [plate(0.14, 0xf6f1e6, PINK), ...[[-0.045, -0.035], [0.045, -0.035], [-0.045, 0.045], [0.045, 0.045]].map(([x = 0, z = 0]) => balls(x, z, 1, 0.04, 0xf4d04c, { flat: 0.75 })), strewn(0, 0, 0.09, 0x2f6b34, 0.065, 8)] }, // prettier-ignore
    { name: 'Papdi chaat', line: 'Crunch, sour, sweet, cold. All at once, sorry.', price: 13, parts: [plate(0.14, MINT), ...[0, 1, 2, 3].map((i) => fold(Math.sin(i * 1.6) * 0.06, Math.cos(i * 1.6) * 0.05, 0.08, 0xd9a04a, { yaw: i, tall: 0.03 })), heap(0, 0, 0.06, 0xfaf6ea, { n: 1, y: 0.03 }), strewn(0, 0, 0.09, 0x7a2a1a, 0.06, 7), strewn(0, 0, 0.08, 0xc21f4a, 0.07, 6)] }, // prettier-ignore
    { name: 'Salted lime soda', line: 'The face you make is included.', price: 6, wide: 0.1, sips: true, parts: [...glass(0, 0, 0.038, 0.13, 0xdfeec0, { foam: 0xf6fbe8, straw: PINK }), wedge(0.06, 0.03, 0x9ccc3c)] }, // prettier-ignore
  ],
  art: {
    // A lady with a phone, a tiger, and the moon. Nobody will say what happened next.
    mural: cutouts('#1c2a5c', [
      ['#f6c945', dot(196, 44, 30)],
      ['#e0457b', `M0 160V96Q40 74 80 98T160 100T256 88V160z`],
      ['#f08a2c', 'M128 150Q124 104 156 98H226Q246 102 244 150H230V126H168V150z'],
      [
        '#f08a2c',
        `${dot(146, 92, 24)}${dot(128, 72, 8)}${dot(164, 72, 8)}M240 118q22-6 10-40l7-2q14 48-16 50z`,
      ],
      ['#24140c', 'M176 98l5 18 5-18zM196 98l5 18 5-18zM216 98l5 18 5-18zM138 70l8 10 8-10z'],
      ['#ffffff', `${dot(138, 90, 6)}${dot(155, 90, 6)}M138 104h17l-3 8-5-5-5 5z`],
      ['#24140c', `${dot(139, 91, 3)}${dot(154, 91, 3)}`],
      ['#7fd0b4', 'M28 160Q26 104 60 96Q98 104 94 160z'],
      ['#a8643c', `${dot(61, 74, 22)}M54 92h14v12H54z`],
      ['#24140c', 'M38 82Q30 44 62 44Q94 46 86 88Q104 120 88 132Q92 70 60 58Q42 62 38 82z'],
      ['#ffffff', `${dot(53, 76, 4.5)}${dot(70, 76, 4.5)}`],
      ['#24140c', `${dot(54, 77, 2.4)}${dot(71, 77, 2.4)}`],
      ['#e0457b', `${dot(61, 65, 3)}M54 86q8 7 15 0-7 2-15 0z`],
      ['#f6c945', `${dot(40, 92, 4)}${dot(84, 92, 4)}M96 112h12v20H96z`],
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(kit, -2.2, 8.5, 2.6, { front: { hex: NIGHT }, top: 0xf6ead8, till: 0.6 }, (y) => {
        jars(b, -0.6, y, 0, 1, 4, [ORANGE, 0xc21f4a, 0x9ccc3c, 0xf6c945], { r: 0.075, h: 0.2, lid: 0xb4bcc0 }); // prettier-ignore
      });
      // Where the bowls stand to be filled from, sunk into a long tiled block.
      const { x, y, z } = SPREAD;
      b.box(x, 0, z + 0.1, 2.9, y - 0.05, 1, tile(ORANGE));
      b.box(x, y - 0.05, z + 0.1, 3, 0.05, 1.06, { hex: 0xf6ead8 });
      BOWLS.forEach((hex, i) => b.tin(x - 1.15 + i * 0.46, y, z + 0.32, 0.17, 0.2, 0.13, { hex: 0xc8963a }, { sides: 12, top: { hex } })); // prettier-ignore
      kit.solid(x - 1.45, z - 0.4, x + 1.45, z + 0.6, 1);
      hatch(kit, -2.2, 1.6, ORANGE, 1.15);
      kit.onWall('back', () => {
        for (const y2 of [1.7, 2.15]) shelf(b, -2.4, y2, 2.8, 0xf6ead8);
        jars(b, -2.4, 1.7, 0.13, 2.6, 9, [0xc8963a, STEEL], { r: 0.1, h: 0.2 });
        jars(b, -2.4, 2.15, 0.13, 2.6, 11, [ORANGE, MINT, NIGHT, 0xf6c945], { r: 0.08, h: 0.24, neck: 0.08 }); // prettier-ignore
      });
    },
    (kit) => {
      const { b } = kit;
      // One table. That is the idea.
      longTable(kit, -0.9, 4, 4.8, { top: 0xe9b98a, bench: PINK, each: 0.8 });
      for (const z of [2.4, 4, 5.6]) {
        b.tin(-0.9, 0.757, z, 0.06, 0.045, 0.16, { hex: MINT }, { sides: 9 });
        kit.leaves(-0.9, 0.9, z, 0.3, 6);
      }
      banquette(kit, 'east', [2.2, 3.6, 5], { bench: NIGHT, chair: ORANGE, top: 0xfbe9d0 });
      kit.onWall('west', () => {
        framed(kit, 0.6, 0.75, 'mural', 4.6, 2.88, PINK);
      });
      kit.onWall('east', () => {
        framed(kit, -2.2, 1.5, 'poster', 0.8, 1.07, ORANGE);
        framed(kit, -0.9, 1.5, 'menu', 1.6, 1, NIGHT);
        framed(kit, 0.4, 1.5, 'posterTwo', 0.8, 1.07, PINK);
      });
      // Lamps like sweets, hung wherever there was a hook.
      [[-0.9, 2.55, 2.4, PINK], [-1.4, 2.8, 3.3, ORANGE], [-0.5, 2.45, 4.2, 0xf6c945], [-1.2, 2.75, 5.1, MINT], [-0.8, 2.5, 6, PINK], [3.2, 2.5, 3.4, ORANGE]].forEach(([x = 0, y = 0, z = 0, hex = 0]) => { globe(kit, x, y, z, 0.17, hex); }); // prettier-ignore
      kit.plant(3.8, 6.6, 1.7, PINK);
    },
  ],
  // An empty plate and six bowls. Clockwise.
  show: (stage) => {
    const { x, y, z } = SPREAD;
    const at = (i: number): readonly [number, number] => [Math.sin((i * Math.PI) / 3) * 0.15, Math.cos((i * Math.PI) / 3) * 0.12]; // prettier-ignore
    stage.piece('thali', (b) => { plate(0.24, STEEL, STEEL, 0.2).build(b, 0); for (let i = 0; i < 6; i += 1) { const [dx, dz] = at(i); b.tin(dx, 0.012, dz, 0.035, 0.045, 0.03, { hex: 0xaeb8bd }, { sides: 9, top: { hex: 0x7a8388 } }); } }, x, y, z - 0.12); // prettier-ignore
    const fills = BOWLS.map((hex, i) => { const [dx, dz] = at(i); return loose(stage, `fill${String(i)}`, [x + dx, y + 0.04, z - 0.12 + dz], (b) => { b.tin(0, 0, 0, 0.041, 0.025, 0.012, { hex }, { sides: 9, top: { hex } }); }); }); // prettier-ignore
    const names = [
      'the dal',
      'the potatoes',
      'the okra',
      'the yoghurt',
      'the pumpkin',
      'the sweet',
    ];
    return pastime(stage, {
      x,
      z: z - 0.95,
      reachM: 1.2,
      turns: names.map((name, i) => ({ prompt: `to add ${name}`, sound: i === 5 ? () => clang(1320, 1.2) : pour, gain: i === 5 ? 0.4 : 0.6, lastsS: i === 5 ? 5 : 0.4 })), // prettier-ignore
      pose: (done, sinceS) => {
        fills.forEach((fill, i) => {
          const falls = i === done - 1 ? Math.max(0, 1 - sinceS / 0.25) : 0;
          fill.see(i < done);
          fill.to(0, falls * falls * 0.25, falls * 0.2);
        });
      },
      took: () => {
        stage.puff(x, y + 0.06, z - 0.1, 0.07, 0.2);
      },
    });
  },
};
