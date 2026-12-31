/** Thanh Long, 4101 Judah: roasted crab with garlic, a bib, and no dignity whatsoever. */

import { balls, bowl, fold, glass, heap, plate, roll, slab, strands, strewn, tray, wedge, type Part } from '../dish.js'; // prettier-ignore
import { counterAt, framed, hatch, jars, shelf } from '../fittings.js';
import { chop, clang } from '../kitchen-sounds.js';
import { cutouts, dot } from '../mural.js';
import { loose, pastime } from '../pastime.js';
import type { PlaceBuilder } from '../../place-builder.js';
import type { Restaurant } from '../restaurant.js';
import { booth, tableFor } from '../seating.js';

const [WOOD, JADE, GOLD, CRAB, LEG] = [0x4a2c20, 0x1f5a50, 0xd8ab4e, 0xd9502e, 0xb93c1e];
const CLOTH = 0xfaf6ea;
const BLOCK = Object.freeze({ x: 2.4, y: 0.935, z: 6.6 });
/** Eight legs, two arguments and a shell. */
const crab = (): Part[] => [
  ...[-1, 1].flatMap((side) => [
    roll(side * 0.11, 0.03, 0.09, 0.013, LEG, { yaw: side * 0.5, n: 1 }),
    roll(side * 0.12, -0.02, 0.09, 0.013, LEG, { yaw: 0, n: 1 }),
    balls(side * 0.09, 0.09, 1, 0.03, CRAB, { long: 1.3 }),
  ]),
  balls(0, 0, 1, 0.075, CRAB, { flat: 0.6, long: 1.1 }),
];

function whole(b: PlaceBuilder, x: number, y: number, z: number, k: number): void {
  b.tin(x, y, z, 0.13 * k, 0.09 * k, 0.07 * k, { hex: CRAB }, { sides: 11 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) b.at(x + side * 0.17 * k, y, z + (0.08 - i * 0.055) * k, side * (0.5 - i * 0.3), () => { b.box(0, 0, 0, 0.13 * k, 0.025 * k, 0.026 * k, { hex: LEG }); }); // prettier-ignore
    b.box(x + side * 0.1 * k, y, z - 0.15 * k, 0.06 * k, 0.045 * k, 0.09 * k, { hex: CRAB });
    b.box(x + side * 0.03 * k, y + 0.06 * k, z - 0.09 * k, 0.018 * k, 0.03 * k, 0.018 * k, { hex: 0x24140c }); // prettier-ignore
  }
}

export const RESTAURANT: Restaurant = {
  tagline: 'The kitchen is locked and nobody will say why. It is garlic.',
  hours: [17 * 60, 22 * 60],
  front: { body: 0x35211a, trim: GOLD, door: JADE, awning: [JADE, JADE], posts: 1, planters: true, sign: { ink: '#e9c069', ground: '#241610' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [8, 9.6, 3.1],
    walls: { hex: 0xb9704a },
    dado: { region: 'wood', hex: WOOD, h: 1.1 },
    back: { hex: JADE },
    floor: { region: 'wood', hex: 0x5a3626, tile: 1.4 },
    ceiling: 0x2a1a14,
    ambient: [0.36, 0.31, 0.28],
    shade: GOLD,
    lamps: [[-3, 1.8, 2, 2.6, 0.8, [1, 0.75, 0.45]], [-3, 1.8, 4.2, 2.6, 0.8, [1, 0.75, 0.45]], [0, 1.8, 3.2, 2.6, 0.75, [1, 0.75, 0.45]], [3.3, 1.1, 3.4, 2.4, 0.7, [0.45, 0.85, 1]], [2.4, 1.9, 6.4, 2.6, 0.85]], // prettier-ignore
  },
  counter: { x: -1.6, z: 6.5 },
  pass: { x: 0.35, z: 6.5 },
  waiter: { id: 'robotaxiHater', says: ['Tie the bib. That is not advice, that is dry-cleaning.', 'Use the hands. The fork is for show.', 'The noodles have a secret. I have a mortgage. We both keep quiet.'] }, // prettier-ignore
  staff: [{ id: 'office12', x: -1.6, z: 8.3, headingRad: Math.PI, says: ['Family kitchen. Nobody else goes in. Cousins knock.', 'Hit the crab, not the board. The board has done nothing.'] }], // prettier-ignore
  guests: [
    { id: 'growthHacker', x: -3 - 0.29, z: 2 - 0.67, headingRad: 0, seated: true, says: ['I have garlic on my elbows. That is what I call reach.'] }, // prettier-ignore
    { id: 'ventureScout', x: 0, z: 3.2 + 0.67, headingRad: Math.PI, seated: true, says: ['Nobody can check a phone in here. It is a whole new asset class.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Roasted garlic crab', line: 'It is you or it. Bib on.', price: 68, wide: 0.2, steams: true, parts: [plate(0.19, CLOTH, GOLD), strewn(0, 0, 0.14, 0xf0e0b0, 0.03, 12), ...crab(), strewn(0, 0, 0.09, 0x4f8a3c, 0.08, 7)] }, // prettier-ignore
    { name: 'Garlic noodles', line: 'Nobody knows. Everybody has a theory.', price: 14, wide: 0.15, steams: true, parts: [bowl(0.125, 0.045, CLOTH, 0xe6e0d0), strands(0, 0, 0.1, 0xe9c069, { y: 0.03, n: 4 }), strewn(0, 0, 0.08, 0xfdf6e0, 0.07, 8)] }, // prettier-ignore
    { name: 'Shaken beef', line: 'By the pan. Nobody threatened it.', price: 32, steams: true, parts: [plate(0.16, CLOTH, JADE), strewn(0, 0, 0.13, 0x6f9a44, 0.024, 12), ...[[-0.05, -0.03], [0.04, -0.045], [0, 0.03], [0.07, 0.03], [-0.06, 0.05]].map(([x = 0, z = 0]) => slab(x, z, 0.04, 0.04, 0.034, 0x5a2a1a, { yaw: x * 20, y: 0.02 })), strewn(0, 0, 0.1, 0xe6dcea, 0.06, 6)] }, // prettier-ignore
    { name: 'Soft shell crab', line: 'It left its armour at home. Bad day for it.', price: 24, parts: [tray(0.32, 0.22, WOOD, { wood: true }), ...[-0.07, 0.07].map((x) => fold(x, 0, 0.12, 0xd98f42, { yaw: x * 5, tall: 0.05 })), wedge(0, 0.08, 0xf0d23c)] }, // prettier-ignore
    { name: 'Banana fritters', line: 'You smell of garlic already. Finish strong.', price: 12, steams: true, parts: [plate(0.14, CLOTH, GOLD), ...[-0.04, 0.04].map((z) => roll(-0.02, z, 0.14, 0.026, 0xc9822c, { n: 2, yaw: 0.15 })), balls(0.08, 0, 1, 0.034, 0xfdf6e4)] }, // prettier-ignore
    { name: 'Wine, white, cold', line: 'It helps the crab. It is not for you.', price: 13, wide: 0.1, sips: true, parts: [...glass(0, 0, 0.038, 0.12, 0xf0e2a0), heap(0.08, 0.02, 0.02, CLOTH, { n: 1 })] }, // prettier-ignore
  ],
  art: {
    // The green dragon the name is about, over the ocean at the end of the tram line.
    mural: cutouts('#e8c07a', [
      ['#d9502e', dot(198, 46, 26)],
      ['#1f5a50', 'M0 128Q24 112 48 128T96 128T144 128T192 128T240 128T288 128V160H0z'],
      ['#2f8a6a', 'M14 118C10 60 60 40 88 74C108 100 130 104 140 76C146 50 176 44 190 66L214 60 226 72 212 84 192 88C184 78 166 72 160 90C148 130 98 128 74 96C56 74 34 84 38 118z'], // prettier-ignore
      ['#d8ab4e', 'M34 70l-8-16 16 8zM62 58l0-18 12 15zM96 82l12-14 4 18zM130 94l12-8 0 16zM150 58l0-18 12 13zM182 56l4-18 8 17z'], // prettier-ignore
      ['#d8ab4e', 'M206 84q14 10 30 2-10 16-32 6zM210 62q14-14 28-6-14 0-24 10z'],
      ['#ffffff', dot(200, 68, 5)],
      ['#24140c', dot(201, 69, 2.6)],
      ['#e8c07a', 'M0 144Q24 134 48 144T96 144T144 144T192 144T240 144T288 144V148Q264 138 240 148T192 148T144 148T96 148T48 148T0 148z'], // prettier-ignore
    ]),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -1.6,
        7.45,
        3,
        { front: { region: 'wood', hex: WOOD }, top: GOLD, till: 1.1 },
        (y) => {
          // prettier-ignore
          for (let i = 0; i < 5; i += 1) b.tin(-1.1 + i * 0.16, y, 0.05, 0.035, 0.05, 0.13, { hex: 0xe6f0f2 }, { sides: 8 }); // prettier-ignore
          b.box(0.1, y, 0, 0.5, 0.16, 0.34, { hex: CLOTH });
          for (const dx of [-0.1, 0.12])
            b.box(0.1 + dx, y + 0.04, 0.173, 0.12, 0.09, 0.006, { hex: CRAB });
        },
      );
      // The kitchen, locked, with a window for the plates and a bolt for the curious.
      hatch(kit, -1.7, 1.5, GOLD, 1.15);
      kit.onWall('back', () => {
        b.box(-1.9, 0, 0.03, 1, 2.1, 0.06, { region: 'wood', hex: 0x6b3a26 });
        b.box(-1.9, 0.95, 0.08, 0.95, 0.09, 0.05, { hex: 0x8d9698 });
        b.box(-1.55, 0.84, 0.13, 0.16, 0.2, 0.07, { hex: GOLD });
        b.box(-1.9, 1.5, 0.065, 0.55, 0.26, 0.012, { hex: 0xb5342a });
        b.box(-1.9, 1.59, 0.075, 0.38, 0.07, 0.01, { hex: CLOTH });
        shelf(b, 0.2, 1.7, 1.2, GOLD);
        jars(b, 0.2, 1.7, 0.13, 1.1, 5, [0x3a1a10, 0xb5342a, JADE], { h: 0.22, neck: 0.12 });
      });
      const { x, y, z } = BLOCK;
      b.box(x, 0, z + 0.1, 1.7, y - 0.05, 0.9, { region: 'wood', hex: WOOD });
      b.box(x, y - 0.05, z + 0.1, 1.76, 0.05, 0.96, { hex: 0xd9cfbd });
      b.box(x, y, z, 0.62, 0.035, 0.44, { region: 'wood', hex: 0xb98a5a });
      for (const dx of [-0.6, 0.6]) whole(b, x + dx, y, z + 0.28, 0.85);
      kit.solid(x - 0.88, z - 0.38, x + 0.88, z + 0.58, 1);
    },
    (kit) => {
      const { b } = kit;
      for (const z of [2, 4.2])
        booth(kit, -3, z, { bench: 0x7a2a22, top: CLOTH, w: 1.5, tall: 1.3 });
      for (const z of [1.7, 3.2, 4.7]) if (z !== 1.7) tableFor(kit, 0, z, 'ns', { w: 0.84, d: 0.7, chair: WOOD, cloth: CLOTH, top: CLOTH }); // prettier-ignore
      tableFor(kit, 2.1, 1.8, 'nw', { w: 0.8, d: 0.8, chair: WOOD, cloth: CLOTH, top: CLOTH });
      // The tank, lit from below, and those in it who know what kind of place this is.
      b.box(3.45, 0, 3.4, 0.9, 0.62, 2, { region: 'wood', hex: WOOD });
      b.box(3.45, 0.62, 3.4, 0.86, 0.03, 1.94, { hex: 0xe6d29a });
      b.box(3.86, 0.65, 3.4, 0.03, 0.95, 1.94, { hex: 0x4fc0d8, glow: 0.95 });
      for (const z of [2.45, 4.35]) for (const x of [3.05, 3.85]) b.box(x, 0.62, z, 0.05, 1, 0.05, { hex: GOLD }); // prettier-ignore
      for (const y of [0.62, 1.6]) for (const x of [3.05, 3.85]) b.box(x, y, 3.4, 0.05, 0.05, 1.95, { hex: GOLD }); // prettier-ignore
      b.box(3.45, 1.63, 3.4, 0.9, 0.05, 2, { region: 'wood', hex: WOOD });
      for (const [i, z] of [2.7, 3.15, 3.65, 4.1].entries()) whole(b, 3.35 + (i % 2) * 0.2, 0.65 + (i === 2 ? 0.12 : 0), z, 0.9); // prettier-ignore
      b.tin(3.55, 0.65, 3.65, 0.2, 0.12, 0.12, { hex: 0x8d8a84 }, { sides: 7 });
      kit.solid(3, 2.4, 3.95, 4.4, 1.7);
      kit.onWall('west', () => { framed(kit, 0.3, 1.35, 'mural', 1.9, 1.19, GOLD); framed(kit, 2.8, 1.4, 'menu', 1.5, 0.94, GOLD); }); // prettier-ignore
      kit.onWall('east', () => { framed(kit, 0.9, 1.4, 'poster', 0.8, 1.07, GOLD); framed(kit, -3.6, 1.4, 'posterTwo', 0.8, 1.07, GOLD); }); // prettier-ignore
    },
  ],
  // The mallet. Three times, and it is lunch.
  show: (stage) => {
    const { x, y, z } = BLOCK;
    const at = [x, y + 0.035, z - 0.03] as const;
    const shell = loose(stage, 'crab', [...at], (b) => {
      whole(b, 0, 0, 0, 1.05);
    });
    const bits = loose(stage, 'bits', [...at], (b) => { for (let i = 0; i < 14; i += 1) b.at(Math.sin(i * 2.4) * 0.045 * Math.sqrt(i), 0, Math.cos(i * 2.4) * 0.035 * Math.sqrt(i), i, () => { b.box(0, 0, 0, 0.06, 0.022, 0.035, { hex: i % 3 === 0 ? 0xfdf0e4 : i % 2 === 0 ? CRAB : LEG }); }); b.tin(0, 0, 0, 0.09, 0.05, 0.04, { hex: 0xfdf0e4 }, { sides: 9 }); }); // prettier-ignore
    const mallet = loose(stage, 'mallet', [...at], (b) => { b.box(0, 0.06, 0, 0.075, 0.09, 0.14, { region: 'wood', hex: 0xd9a566 }); b.box(0.2, 0.09, 0, 0.36, 0.024, 0.024, { region: 'wood', hex: 0xb98a5a }); }); // prettier-ignore
    const hit = (hz: number, lastsS: number, prompt: string) => ({ prompt, sound: () => { const [one, two] = [chop(), clang(hz, 0.12)]; return one.map((s, i) => s + (two[i] ?? 0) * 0.4); }, gain: 0.9, lastsS }); // prettier-ignore
    return pastime(stage, {
      x,
      z: z - 0.95,
      turns: [hit(240, 0.55, 'to hit it'), hit(300, 0.55, 'to hit it again'), hit(200, 4, 'to finish it')], // prettier-ignore
      pose: (done, sinceS) => {
        // Down at once, and slowly back up to where it hurts from.
        const raised = done === 0 ? 1 : Math.min(1, sinceS / 0.45);
        mallet.see(true);
        mallet.to(0.02, raised * 0.26, 0);
        mallet.mesh.rotation.z = -raised * 0.55;
        const jolt =
          done > 0 && sinceS < 0.25 ? Math.sin(sinceS * 60) * 0.02 * (1 - sinceS / 0.25) : 0;
        shell.see(done < 3, 1 + done * 0.04, 1 - done * 0.22);
        shell.to(jolt, Math.abs(jolt), 0);
        shell.mesh.rotation.y = done * 0.12;
        bits.see(done === 3, 0.7 + Math.min(1, sinceS / 0.12) * 0.4);
      },
      took: (done) => {
        if (done === 3) stage.puff(x, y + 0.1, z, 0.14, 0.3);
      },
    });
  },
};
