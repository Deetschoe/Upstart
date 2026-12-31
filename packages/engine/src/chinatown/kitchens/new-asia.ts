/** New Asia, Pacific Avenue: a ballroom full of round tables, and a cart that comes to you. */

import { balls, bowl, cup, fold, leaf, plate, roll, round, slab, strewn, type Part } from '../../places/eateries/dish.js'; // prettier-ignore
import { counterAt, framed, hatch } from '../../places/eateries/fittings.js';
import { clang, slap } from '../../places/eateries/kitchen-sounds.js';
import { ease, loose } from '../../places/eateries/pastime.js';
import type { Restaurant } from '../../places/eateries/restaurant.js';
import { css, fill, type ArtPainter } from '../../places/cafe-art.js';
import type { PlaceBuilder } from '../../places/place-builder.js';
import { pastRunway } from '../../places/short-money.js';
import { CREAM, GOLD, lantern, RED, roundTable, signOf, slips } from '../inside.js';

const [BAMBOO, PINK, JADE] = [0xc9a05a, 0xe7b4a4, 0x2f7a5e];
/** Under a lid of bamboo, whatever it is. */
const steamer = (...bits: Part[]): Part[] => [bowl(0.115, 0.06, BAMBOO, 0xf0dcae), ...bits];
const PRICE = 6;
/** The lane between the tables: half as wide, from the front and to the back. */
const LANE = Object.freeze({ x: 1.72, front: 2, back: 6.7 });
const ROLLS_MPS = 0.55;

/** What is under the three lids. It is never what you hoped for, and always good. */
const LIDS = [
  (b: PlaceBuilder): void => { for (let i = 0; i < 4; i += 1) balls(0, 0, 4, 0.03, 0xf6ece4, { ring: 0.05, y: 0.03, flat: 0.8, tip: 0xf0a48a }).build(b, i); }, // prettier-ignore
  (b: PlaceBuilder): void => { for (let i = 0; i < 4; i += 1) balls(0, 0, 4, 0.03, 0xf0c24a, { ring: 0.05, y: 0.03, tip: 0xe0602a }).build(b, i); }, // prettier-ignore
  (b: PlaceBuilder): void => { for (let i = 0; i < 3; i += 1) b.at(0, 0.02, 0, i * 2.1, () => { b.box(0, 0, 0.03, 0.02, 0.02, 0.07, { hex: 0xb0602a }); for (const side of [-1, 0, 1]) b.at(0, 0, 0.065, side * 0.6, () => { b.box(0, 0.004, 0.018, 0.011, 0.013, 0.04, { hex: 0x9a4a1c }); }); }); }, // prettier-ignore
] as const;
const FOUND = [
  'Shrimp dumplings. Eat them before they are photographed.',
  'Siu mai. The orange dot is a dot. Do not overthink it.',
  'Chicken feet. They were expecting you.',
];

/** A dragon and what he is after, in gold on red, as long as the wall. */
const dragon: ArtPainter = (c, w, h) => {
  fill(c, css(RED), 0, 0, w, h);
  c.strokeStyle = '#f0bd3c';
  c.lineWidth = 3;
  c.strokeRect(5, 5, w - 10, h - 10);
  c.lineCap = 'round';
  for (const [colour, wide] of [
    ['#f0bd3c', 19],
    ['#c8862a', 11],
    ['#f6d774', 5],
  ] as const) {
    c.strokeStyle = colour;
    c.lineWidth = wide;
    c.setLineDash(wide === 11 ? [2, 5] : []);
    c.beginPath();
    c.moveTo(22, 118);
    c.bezierCurveTo(50, 20, 74, 160, 108, 92);
    c.bezierCurveTo(130, 40, 156, 150, 184, 66);
    c.stroke();
  }
  c.setLineDash([]);
  c.fillStyle = '#f0bd3c';
  for (const [x, y] of [[50, 92], [92, 118], [132, 70], [160, 104]] as const) for (const turn of [0, 1, 2]) c.fillRect(x + turn * 5, y + 8, 3, 14 - turn); // prettier-ignore
  c.beginPath();
  c.ellipse(192, 52, 20, 14, -0.3, 0, 7);
  c.ellipse(210, 50, 11, 8, 0, 0, 7);
  c.fill();
  c.strokeStyle = '#f6d774';
  c.lineWidth = 2.5;
  c.beginPath();
  for (const by of [-1, 1]) {
    c.moveTo(186, 42);
    c.lineTo(174 + by * 5, 24);
    c.moveTo(216, 52);
    c.quadraticCurveTo(232, 60 + by * 9, 222, 74 + by * 8);
  }
  c.stroke();
  fill(c, '#241a16', 194, 44, 5, 5);
  // The pearl.
  c.fillStyle = '#fff6da';
  c.beginPath();
  c.arc(236, 34, 9, 0, 7);
  c.fill();
};

export const RESTAURANT: Restaurant = {
  tagline: 'Seats four hundred. Hears none of them.',
  hours: [8 * 60, 21 * 60],
  front: { body: JADE, trim: GOLD, door: RED, awning: null, posts: 2, planters: true, sign: { ink: '#f6d774', ground: '#1f5a44' }, lettering: 'serif' }, // prettier-ignore
  room: {
    size: [10.2, 11, 4],
    walls: { hex: 0xf2dcb8 },
    dado: { region: 'wood', hex: 0x8a3a24, h: 1 },
    back: { hex: 0xc9402c },
    floor: { hex: 0xa8362c, tile: 1.3 },
    ceiling: 0xf6e8c8,
    ambient: [0.68, 0.62, 0.52],
    shade: null,
    lamps: [[-3.2, 3, 2.4, 3.4, 0.6], [3.2, 3, 2.4, 3.4, 0.6], [-3.2, 3, 5.6, 3.4, 0.6], [3.2, 3, 5.6, 3.4, 0.6], [0, 3, 4.2, 3.4, 0.55], [0, 3, 9, 4, 0.7, [1, 0.72, 0.5]]], // prettier-ignore
  },
  counter: { x: -2.6, z: 7.7 },
  pass: { x: 2.4, z: 7.7 },
  waiter: { id: 'nimby', says: ['How many? One. A table for ten, then.', 'The cart drives itself now. It bought the route from my aunt.', 'Tea is empty? Lid off. Then we know. Shouting is for tourists.'] }, // prettier-ignore
  staff: [
    { id: 'ticketAgent', x: -2.6, z: 9.7, headingRad: Math.PI, says: ['A stamp on the card for every basket. The card is the truth.', 'We close at three. Not today. Today we close when you do.'] }, // prettier-ignore
  ],
  guests: [
    { id: 'optimist', x: 3.75 - 0.86, z: 5.6, headingRad: Math.PI / 2, seated: true, says: ['I have said yes to the cart eleven times. I do not know how to stop.'] }, // prettier-ignore
    { id: 'office8', x: 3.75 + 0.86, z: 5.6, headingRad: -Math.PI / 2, seated: true, says: ['Whoever reaches the bill first wins. She is quick for seventy.'] }, // prettier-ignore
  ],
  dishes: [
    { name: 'Shrimp dumplings', line: 'Pleats: ten. Fewer, and somebody hears about it.', price: 7, steams: true, parts: steamer(balls(0, 0, 4, 0.032, 0xf6ece4, { ring: 0.052, y: 0.06, flat: 0.82, tip: 0xf0a48a })) }, // prettier-ignore
    { name: 'Siu mai', line: 'Open at the top. Nothing to hide.', price: 7, steams: true, parts: steamer(balls(0, 0, 4, 0.031, 0xf0c24a, { ring: 0.05, y: 0.06, tip: 0xe0602a })) }, // prettier-ignore
    { name: 'Barbecue pork buns', line: 'Clouds with an agenda.', price: 7, steams: true, parts: steamer(balls(0, 0, 3, 0.043, 0xfdfaf2, { ring: 0.052, y: 0.06, flat: 0.85, tip: 0xb8322a })) }, // prettier-ignore
    { name: 'Rice noodle rolls', line: 'Slippery. Like the last piece of any plate here.', price: 8, steams: true, parts: [plate(0.15, 0xf6f1e6, JADE), ...[-0.05, 0, 0.05].map((z) => roll(0, z, 0.2, 0.021, 0xf6f0ea, { n: z === 0 ? 2 : 1, end: PINK, flat: 0.8 })), strewn(0, 0, 0.08, 0x5fa044, 0.05, 8)] }, // prettier-ignore
    { name: 'Turnip cake', line: 'Neither turnip nor cake. Twice honest, then.', price: 7, steams: true, parts: [plate(0.15, 0xf6f1e6, JADE), slab(0, 0, 0.2, 0.09, 0.03, 0xf1e6cc, { n: 4, top: 0xc98a3a }), strewn(0, 0, 0.08, 0xb8322a, 0.045, 7)] }, // prettier-ignore
    { name: 'Lotus leaf rice', line: 'A present. The paper is a pond.', price: 9, steams: true, parts: [leaf(0.28, 0.22), fold(0.08, 0.03, 0.09, 0x4f7a3c, { tall: 0.03, yaw: 0.4 }), round(-0.02, 0, 0.075, 0xc99a58, { n: 3, t: 0.045, dots: 0x7a3d20 }), ...cup(-0.12, -0.09, 0xb5702c, 0xf6f1e6, 0.024)] }, // prettier-ignore
  ],
  art: {
    fascia: signOf('新亞洲大酒樓'),
    mural: dragon,
    strip: slips(['蝦餃', '燒賣', '叉燒包', '腸粉', '鳳爪', '糯米雞', '蛋撻']),
  },
  furnish: [
    (kit) => {
      const { b } = kit;
      counterAt(
        kit,
        -2.6,
        8.6,
        2.6,
        { front: { region: 'wood', hex: 0x8a3a24 }, top: 0xd9b45a },
        (y) => {
          // prettier-ignore
          // A cat that waves, a bowl of sweets, a tower of baskets.
          b.tin(-0.9, y, 0, 0.08, 0.06, 0.13, { hex: 0xf6c945 }, { sides: 8 });
          b.tin(-0.9, y + 0.13, 0, 0.065, 0.05, 0.09, { hex: 0xf6c945 }, { sides: 8 });
          b.box(-0.82, y + 0.12, 0.02, 0.03, 0.14, 0.03, { hex: 0xf6c945 });
          for (let i = 0; i < 5; i += 1) b.tin(0.85, y + i * 0.075, 0, 0.14, 0.14, 0.07, { hex: i % 2 === 0 ? BAMBOO : 0xb98a44 }, { sides: 12 }); // prettier-ignore
        },
      );
      hatch(kit, 2.4, 1.8, GOLD);
      kit.onWall('back', () => {
        // The dragon over the stage, where the weddings are.
        framed(kit, 0, 2.1, 'mural', 2.8, 1.72, GOLD);
      });
      for (const x of [-4.4, 4.4]) {
        b.tin(x, 0, 8, 0.24, 0.22, 4, { hex: RED }, { sides: 12, top: null });
        b.tin(x, 0, 8, 0.32, 0.28, 0.3, { hex: GOLD }, { sides: 12 });
        for (let i = 0; i < 9; i += 1) b.at(x, 0.7 + i * 0.32, 8, i * 0.9, () => { b.box(0, 0, 0.23, 0.2, 0.09, 0.04, { hex: GOLD }); }); // prettier-ignore
        kit.solid(x - 0.3, 7.7, x + 0.3, 8.3);
      }
    },
    (kit) => {
      const { b } = kit;
      // Far enough from the lane that whoever walks it is asked about the cart, not about a chair.
      for (const [x, z] of [[-3.75, 2.4], [3.75, 2.4]] as const) roundTable(kit, x, z, { cloth: CREAM, chair: RED }); // prettier-ignore
      roundTable(kit, 0, 4.35, { cloth: 0xe04a34, chair: GOLD, n: 4, turn: Math.PI / 4 });
      kit.onWall('east', () => { framed(kit, 1.6, 1.6, 'strip', 3.4, 1.04, RED); framed(kit, -3, 1.5, 'poster', 0.9, 1.18, GOLD); }); // prettier-ignore
      kit.onWall('west', () => { framed(kit, 3, 1.5, 'posterTwo', 0.9, 1.18, GOLD); framed(kit, -1, 1.5, 'menu', 2, 1.24, GOLD); }); // prettier-ignore
      kit.plant(-4.6, 0.6, 1.6, JADE);
      kit.plant(4.6, 0.6, 1.6, JADE);
      for (const z of [0.9, 7.9]) b.box(0, 3.6, z, 10, 0.12, 0.16, { hex: GOLD });
    },
    (kit) => {
      roundTable(kit, -3.75, 5.6, { cloth: CREAM, chair: RED });
      roundTable(kit, 3.75, 5.6, { cloth: CREAM, chair: RED, n: 4, turn: Math.PI / 2 });
      for (const [x, z] of [[-3.75, 2.4], [3.75, 2.4], [-3.75, 5.6], [3.75, 5.6]] as const) lantern(kit, x, 3, z, 0.27); // prettier-ignore
      lantern(kit, 0, 3.05, 4.35, 0.36);
    },
  ],
  // The cart. It has no driver, a sensor on its roof, and right of way.
  show: (stage) => {
    const { host } = stage;
    const at = [LANE.x, 0, LANE.front] as const;
    const cart = loose(stage, 'cart', at, (b) => {
      for (const y of [0.16, 0.74]) b.box(0, y, 0, 0.5, 0.03, 0.82, { hex: 0xc9d0d3 });
      for (const [x, z] of [[-0.23, -0.39], [0.23, -0.39], [-0.23, 0.39], [0.23, 0.39]] as const) { b.box(x, 0.08, z, 0.025, 0.72, 0.025, { hex: 0x8d9698 }); b.tin(x, 0, z, 0.045, 0.045, 0.08, { hex: 0x2c2a2b }, { sides: 7 }); } // prettier-ignore
      b.box(0, 0.95, -0.42, 0.5, 0.03, 0.03, { hex: 0x8d9698 });
      for (const [x, z, n] of [[-0.12, -0.26, 3], [0.12, -0.26, 2], [-0.12, 0.27, 2], [0.12, 0.27, 3]] as const) for (let i = 0; i < n; i += 1) b.tin(x, 0.77 + i * 0.07, z, 0.105, 0.105, 0.065, { hex: i % 2 === 0 ? BAMBOO : 0xb98a44 }, { sides: 10 }); // prettier-ignore
      b.tin(0, 0.77, 0, 0.13, 0.13, 0.07, { hex: BAMBOO }, { sides: 14, top: { hex: 0xf0dcae } });
      // What it sees with.
      b.box(0, 0.93, 0.4, 0.03, 0.42, 0.03, { hex: 0x2c2a2b });
      b.tin(0, 1.35, 0.4, 0.075, 0.06, 0.1, { hex: 0xf6f1e6 }, { sides: 10 });
      b.tin(0, 1.375, 0.4, 0.078, 0.074, 0.03, { hex: 0x2fd0e0, glow: 1.2 }, { sides: 10, top: null }); // prettier-ignore
    });
    const [lid, ...inside] = [
      loose(stage, 'lid', at, (b) => { b.tin(0, 0, 0, 0.135, 0.11, 0.03, { hex: BAMBOO }, { sides: 14 }); b.tin(0, 0.03, 0, 0.02, 0.025, 0.03, { hex: 0x8a5a30 }, { sides: 6 }); }), // prettier-ignore
      ...LIDS.map((build, i) => loose(stage, `basket${String(i)}`, at, build)),
    ];
    const all = 4 * LANE.x + 2 * (LANE.back - LANE.front);
    const long = LANE.back - LANE.front;
    /** Round the middle table, and which way that is just now. */
    const spot = (m: number): readonly [x: number, z: number, yaw: number] => {
      if (m < long) return [LANE.x, LANE.front + m, 0];
      if (m < long + 2 * LANE.x) return [LANE.x - (m - long), LANE.back, -Math.PI / 2];
      if (m < 2 * long + 2 * LANE.x) return [-LANE.x, LANE.back - (m - long - 2 * LANE.x), Math.PI];
      return [-LANE.x + (m - 2 * long - 2 * LANE.x), LANE.front, Math.PI / 2];
    };
    let m = 1;
    let yaw = 0;
    let which = 0;
    let speed = 0;
    let state: 'shut' | 'open' | 'taken' = 'shut';
    let sinceS = 9;
    let [cx, cz]: [number, number] = [LANE.x, LANE.front + m];
    return {
      step(deltaS, _t, player): void {
        sinceS += deltaS;
        if (state === 'taken' && sinceS > 1.6) [state, which, sinceS] = ['shut', (which + 1) % 3, 0]; // prettier-ignore
        const near = Math.hypot(player.x - cx, player.z - cz);
        const goes = near > 1.25 && state === 'shut' ? ROLLS_MPS : 0;
        speed += (goes - speed) * Math.min(1, deltaS * 4);
        m = (m + speed * deltaS) % all;
        const [x, z, to] = spot(m);
        [cx, cz] = [x, z];
        yaw += Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * Math.min(1, deltaS * 3.5);
        const up = state === 'shut' ? 1 - ease(sinceS / 0.3) : ease(sinceS / 0.35);
        cart.to(x - at[0], 0, z - at[2]);
        cart.mesh.rotation.y = yaw;
        const isUp = state === 'shut' ? (sinceS < 0.3 ? up : 0) : state === 'open' ? up : 1;
        lid?.to(x - at[0] + Math.cos(yaw) * isUp * 0.16, 0.845 + isUp * 0.16, z - at[2] - Math.sin(yaw) * isUp * 0.16); // prettier-ignore
        if (lid !== undefined) lid.mesh.rotation.z = -isUp * 0.9;
        inside.forEach((one, i) => {
          one.see(state === 'open' && i === which);
          one.to(x - at[0], 0.825, z - at[2]);
          one.mesh.rotation.y = yaw;
        });
        if (state === 'open' && Math.random() < deltaS * 9) stage.puff(x, 0.95, z, 0.13, 0.26);
      },
      prompt: (player) => {
        if (sinceS < 0.4 || Math.hypot(player.x - cx, player.z - cz) > 1.2) return null;
        if (state === 'shut') return 'to lift the lid';
        return state === 'open' ? `to eat them, $${String(PRICE)}` : null;
      },
      use: () => {
        if (state === 'shut') {
          [state, sinceS] = ['open', 0];
          stage.play(clang(1460, 0.12), 0.2, cx, cz);
          host.note(FOUND[which] ?? '');
          return;
        }
        if (state !== 'open') return;
        if (!host.wallet.spend(PRICE)) {
          host.mixer.cue('refused');
          host.note(pastRunway(PRICE, host.wallet.dollars));
          return;
        }
        [state, sinceS] = ['taken', 0];
        stage.play(slap(), 0.35, cx, cz);
        host.haptics.play('eat');
        host.eat?.({ item: 'food', name: 'Dim sum', dollars: PRICE });
      },
    };
  },
};
