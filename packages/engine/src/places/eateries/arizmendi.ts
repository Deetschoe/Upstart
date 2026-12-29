/**
 * The bakery at the bottom of the street, which belongs to the people who bake in it.
 *
 * Everything is in one room, as it has to be when everybody is the boss: the shelves of bread,
 * the case, the pizza of the day, and behind them the bench and the oven. The street is to the
 * east of it, so that the morning comes in through the windows and lies on the floor.
 */

import type { CafePlan } from '../cafe-plan.js';
import { css, disc, fill, fontOf, HAND, pill, write, type ArtPainter } from '../cafe-art.js';
import { LATTE } from '../catalogue.js';
import type { Paint, PlaceBuilder } from '../place-builder.js';
import { WARM, type RoomKit } from '../room-kit.js';
import { baguette, batard, boule, cheeseRoll, flour, pizza, scone } from './food.js';

const WIDTH = 10;
const DEPTH = 10;
const HEIGHT = 3.7;
const CREAM = 0xf4ead2;
const GREEN = 0x2f6b4c;
const RED = 0xb5382a;
const PALE = 0xd7a869;

const COUNTER = Object.freeze({ x: 1.7, z: 5.2, w: 5.8 });
const SLICES = Object.freeze({ x: -2.5, z: 5.2, w: 2.2 });
const HIGH = 1.02;

/** Where a slice is asked for, and where it lies until then. See `valencia/indoors.ts`. */
export const PIZZA_SPOT = Object.freeze({ x: SLICES.x, z: 4.3, reachM: 1 });
export const BENCH = Object.freeze({ x: 0.6, y: 0.94, z: 7.3 });
export const OVEN = Object.freeze({ x: -2.5, y: 1.3, z: 9.2 });

/** Slats from side to side at `y`, with bread on them. Drawn facing local +z. */
function shelfOf(
  b: PlaceBuilder,
  y: number,
  w: number,
  put: (x: number, n: number) => void,
  n: number,
): void {
  // prettier-ignore
  for (const z of [-0.17, 0, 0.17]) b.box(0, y - 0.025, z, w, 0.025, 0.13, { hex: PALE });
  for (let k = 0; k < n; k += 1) put(((k + 0.5) / n - 0.5) * (w - 0.08), k);
}

/** One of the tall racks: rounds, long ones, small rounds, and sticks standing in the bottom. */
function rack(b: PlaceBuilder, w: number, seed: number): void {
  for (const side of [-1, 1]) {
    for (const z of [-0.22, 0.22]) b.box((side * w) / 2, 0, z, 0.05, 2.25, 0.05, { hex: 0xb07f45 });
  }
  b.box(0, 2.25, 0, w + 0.1, 0.05, 0.52, { hex: 0xb07f45 });
  const many = Math.max(2, Math.round(w / 0.32));
  shelfOf(b, 1.86, w, (x, k) => { boule(b, x, 1.86, 0.02, 0.125, k + seed); }, many); // prettier-ignore
  shelfOf(b, 1.46, w, (x, k) => { b.at(x, 1.46, 0, 1.25, () => { batard(b, 0, 0, 0, 0.36, k + seed); }); }, many); // prettier-ignore
  shelfOf(b, 1.08, w, (x, k) => { boule(b, x, 1.08, 0.02, 0.135, k * 3 + seed); }, many); // prettier-ignore
  shelfOf(b, 0.72, w, (x, k) => { b.at(x, 0.72, 0, 1.4, () => { batard(b, 0, 0, 0, 0.38, k + seed + 2); }); }, many); // prettier-ignore
  b.box(0, 0.06, 0, w - 0.06, 0.26, 0.4, { hex: 0x9a6c3a });
  for (let k = 0; k < many * 2; k += 1) {
    const x = ((k + 0.5) / (many * 2) - 0.5) * (w - 0.16);
    baguette(b, [x, 0.1, -0.08 + (k % 2) * 0.12], [x + 0.03, 0.62, (k % 2) * 0.14], k + seed);
  }
}

function pastryCase(b: PlaceBuilder): void {
  // Local to the counter, whose customers are at +z.
  const [w, back, front] = [2.7, -0.2, 0.3];
  const glass = { hex: 0xcfe2dd };
  b.box(0, HIGH, (back + front) / 2, w, 0.03, front - back, { hex: 0xf2eee2 });
  b.box(0, HIGH + 0.42, 0.02, w, 0.03, 0.44, { hex: 0xe8dcc0 });
  for (const x of [-w / 2, 0, w / 2]) {
    b.box(x, HIGH, front, 0.025, 0.44, 0.025, glass);
    b.box(x, HIGH, back, 0.025, 0.44, 0.025, glass);
  }
  b.box(0, HIGH + 0.4, front, w, 0.022, 0.025, glass);
  b.shining(() => {
    for (let k = 0; k < 14; k += 1) {
      cheeseRoll(b, -1.24 + (k % 7) * 0.17, HIGH + 0.03, 0.14 - Math.floor(k / 7) * 0.16, k);
      scone(b, 0.18 + (k % 7) * 0.17, HIGH + 0.03, 0.14 - Math.floor(k / 7) * 0.17, k * 0.9);
    }
  });
  // On top, what somebody just carried out.
  b.box(-0.7, HIGH + 0.45, 0, 0.75, 0.02, 0.36, { hex: 0x3a3d40 });
  for (let k = 0; k < 8; k += 1) {
    cheeseRoll(b, -0.97 + (k % 4) * 0.18, HIGH + 0.47, 0.09 - Math.floor(k / 4) * 0.17, k + 3);
  }
  boule(b, 0.5, HIGH + 0.45, 0, 0.15, 1);
  boule(b, 0.86, HIGH + 0.45, 0.02, 0.13, 2);
}

function pizzaStation(b: PlaceBuilder): void {
  // Two boards, one of them nearly sold, under a lamp.
  for (const [x, gone] of [[-0.55, 0], [0.4, 3]] as const) {
    b.box(x, HIGH, 0.02, 0.74, 0.03, 0.66, { hex: 0xc48f50 });
    b.shining(() => {
      pizza(b, x, HIGH + 0.03, 0.02, gone);
    });
  } // prettier-ignore
  b.box(0.92, HIGH, -0.05, 0.17, 0.09, 0.2, { hex: 0xf7f0de });
  b.box(0.92, HIGH + 0.09, -0.05, 0.16, 0.004, 0.19, { hex: 0xe6dcc4 });
}

function bakery(kit: RoomKit): void {
  const { b } = kit;
  const { x, z } = BENCH;
  // The bench: butcher's block, flour, what is being shaped and what has been.
  b.box(x, 0.82, z, 3.2, 0.1, 1.05, { region: 'wood', hex: 0xf0c890 });
  for (const sx of [-1.45, 1.45]) for (const sz of [-0.4, 0.4]) b.box(x + sx, 0, z + sz, 0.09, 0.82, 0.09, { hex: 0x8d6233 }); // prettier-ignore
  b.box(x, 0.2, z, 2.9, 0.04, 0.8, { hex: 0x8d6233 });
  for (const sx of [-0.8, 0.1, 0.9]) {
    b.box(x + sx, 0.24, z, 0.62, 0.42, 0.42, { hex: 0xe9dfc9 });
  }
  flour(b, x - 0.2, 0.92, z - 0.12, 1.6, 0.7);
  for (let k = 0; k < 6; k += 1) {
    b.tin(x + 0.75 + (k % 3) * 0.26, 0.92, z - 0.2 + Math.floor(k / 3) * 0.34, 0.09, 0.05, 0.08, { hex: 0xf3e4c4 }, { sides: 8, top: { hex: 0xfaf0da } }); // prettier-ignore
  }
  kit.solid(x - 1.6, z - 0.55, x + 1.6, z + 0.55, 0.95);

  // The oven: three decks of brick and steel, one of them open and glowing.
  const o = OVEN;
  b.box(o.x, 0, 9.4, 2.7, 2.35, 1.2, { hex: 0x5a6065 });
  b.box(o.x, 2.35, 9.4, 2.9, 0.1, 1.3, { hex: 0x3b4044 });
  b.box(o.x, 2.45, 9.6, 0.5, HEIGHT - 2.45, 0.5, { hex: 0x8b9196 });
  for (const [k, y] of [0.5, 1.1, 1.7].entries()) {
    const isOpen = k === 1;
    b.box(o.x, y, 8.79, 2.3, 0.4, 0.04, { hex: 0x2a2623 });
    b.at(o.x, 0, 8.765, Math.PI, () => {
      const glow = isOpen ? 1.5 : 1.05;
      b.panel(0, y + 0.07, 0, 2.05, 0.25, { hex: isOpen ? 0xff9a3c : 0xc4581e, glow });
      if (isOpen) return;
      b.box(0, y + 0.35, 0.05, 1.9, 0.035, 0.05, { hex: 0xc9ced2 });
    });
    b.box(o.x + 1.22, y + 0.2, 8.77, 0.07, 0.07, 0.05, { hex: isOpen ? 0xff5a32 : 0x3fd07a });
  }
  for (let k = 0; k < 4; k += 1) boule(b, o.x - 0.72 + k * 0.48, 1.2, 8.86, 0.13, k + 2);
  kit.solid(-3.95, 8.7, -1.05, 10);

  // Sacks by the wall, and the peel that belongs in the oven.
  for (const [sx, sy, sz, turn] of [[3.5, 0, 9.3, 0.1], [4.35, 0, 9.35, -0.2], [3.9, 0.36, 9.3, 0.3]] as const) {
    b.at(sx, sy, sz, turn, () => {
      b.box(0, 0, 0, 0.72, 0.36, 0.5, { hex: 0xeadfc4 });
      b.panel(0, 0.09, 0.253, 0.34, 0.18, { hex: GREEN });
      b.at(0, 0, 0, Math.PI, () => { b.panel(0, 0.09, 0.253, 0.34, 0.18, { hex: GREEN }); });
    });
  } // prettier-ignore
  kit.solid(3, 8.95, 4.9, 9.8, 0.8);
  // Trays cooling on their trolley.
  const [tx, tz] = [-4.45, 7.4];
  for (const sx of [-0.3, 0.3]) for (const sz of [-0.32, 0.32]) b.box(tx + sx, 0.08, tz + sz, 0.03, 1.72, 0.03, { hex: 0xaab0b4 }); // prettier-ignore
  for (let k = 0; k < 6; k += 1) {
    b.box(tx, 0.3 + k * 0.27, tz, 0.58, 0.015, 0.62, { hex: 0x7d8387 });
    if (k < 2) continue;
    for (let n = 0; n < 6; n += 1) scone(b, tx - 0.18 + (n % 3) * 0.18, 0.315 + k * 0.27, tz - 0.14 + Math.floor(n / 3) * 0.26, n + k); // prettier-ignore
  }
  kit.solid(tx - 0.35, tz - 0.4, tx + 0.35, tz + 0.4);
}

/** A parallelogram of the sun for every pane, and the shadow of the bars between them. */
function morning(kit: RoomKit): void {
  if (kit.night) return;
  const { b } = kit;
  const slant = 0.9;
  for (const x of [-3.9, -2.65, -1.4, 1.35, 2.6, 3.85]) {
    b.quad([x - 0.5, 0.012, 0.85], [x + 0.5, 0.012, 0.85], [x + 0.5 + slant, 0.012, 3.1], [x - 0.5 + slant, 0.012, 3.1], { hex: 0xf6dca4, glow: 1.12 }); // prettier-ignore
    b.quad([x + 0.5, 0.012, 0.85], [x - 0.5, 0.012, 0.85], [x - 0.5 + slant, 0.012, 3.1], [x + 0.5 + slant, 0.012, 3.1], { hex: 0xf6dca4, glow: 1.12 }); // prettier-ignore
  }
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  const plaster: Paint = { hex: CREAM };
  const tile: Paint = { region: 'tile', hex: 0xf3f4ec };
  for (const side of ['west', 'east'] as const) {
    kit.onWall(side, () => {
      b.tiledPanel(0, 1.15, 0, DEPTH, HEIGHT - 1.15, 1, plaster);
      b.tiledPanel(0, 0, 0, DEPTH, 1.1, 0.8, { hex: GREEN });
      b.box(0, 1.1, 0.03, DEPTH, 0.07, 0.06, { hex: 0xf6f0de });
      for (let k = 0; k < 14; k += 1) {
        b.box(-DEPTH / 2 + 0.36 + k * 0.71, 0.1, 0.012, 0.03, 0.96, 0.024, { hex: 0x265a40 });
      }
    });
  }
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, tile);
  });
  kit.onWall('east', () => {
    b.panel(-1.9, 1.35, 0.02, 1.9, 1.19, { art: 'mural' });
    b.box(-1.9, 1.3, 0.03, 2, 0.05, 0.07, { hex: 0x8d6233 });
  });
  kit.onWall('west', () => {
    kit.poster(1.8, 1.3, 'posterMeetup', 0.6);
    kit.poster(2.6, 1.4, 'posterFog', 0.5);
  });
}

const counters = (kit: RoomKit): void => {
  const { b } = kit;
  for (const [at, isCase] of [[COUNTER, true], [SLICES, false]] as const) {
    b.at(at.x, 0, at.z, Math.PI, () => {
      kit.counter(at.w, 0.7, HIGH, { region: 'tile', hex: 0xf0e6cc }, 0xc89a5c);
      b.box(0, 0, 0.36, at.w, 0.1, 0.03, { hex: RED });
      b.box(0, HIGH - 0.1, 0.36, at.w, 0.05, 0.03, { hex: RED });
      if (isCase) {
        b.at(1.1, 0, 0, 0, () => { pastryCase(b); });
        kit.till(-1.05, HIGH + 0.01, 0, 0);
        for (let k = 0; k < 4; k += 1) kit.cup(-1.75 - (k % 2) * 0.1, HIGH, 0.1 - Math.floor(k / 2) * 0.12);
        b.at(-2.4, HIGH, 0, 0.3, () => { batard(b, 0, 0, 0, 0.36, 1); });
        b.box(-2.4, HIGH, 0, 0.6, 0.012, 0.36, { hex: 0xb07f45 });
      } else pizzaStation(b);
    });
    kit.solid(at.x - at.w / 2, at.z - 0.36, at.x + at.w / 2, at.z + 0.36);
  } // prettier-ignore
};

/** The shelves you see first: across the gap beside the slices, and behind the till. */
const RACKS: readonly ((kit: RoomKit) => void)[] = Object.freeze([
  (kit: RoomKit): void => {
    kit.b.at(-4.3, 0, 5.2, Math.PI, () => {
      rack(kit.b, 1.3, 0);
    });
    kit.solid(-5, 4.9, -3.6, 5.5);
    kit.solid(4.35, 5.6, 5, 8.7);
  },
  ...[6.4, 7.9].map((z, k) => (kit: RoomKit): void => {
    kit.b.at(4.68, 0, z, -Math.PI / 2, () => {
      rack(kit.b, 1.36, 4 + k * 3);
    });
  }),
]);

function tables(kit: RoomKit): void {
  const { b } = kit;
  // The big board, hung over the counter so that it is read from the door.
  b.at(1.6, 0, 5.9, Math.PI, () => {
    b.box(0, 2.42, -0.04, 1.94, 1.24, 0.05, { hex: 0x8d6233 });
    b.panel(0, 2.46, 0, 1.86, 1.16, { art: 'menu', glow: 1 });
  });

  for (const z of [1.7, 3.35]) {
    kit.table(-4.15, z, { w: 0.72, d: 0.62 });
    kit.chair(-3.5, z, -Math.PI / 2, RED);
    kit.cup(-4.3, 0.755, z - 0.12);
  }
  b.at(-4.05, 0.757, 3.42, 0.6, () => {
    b.tin(0, 0, 0, 0.1, 0.012, 0.11, { hex: 0xf4f1e8 }, { sides: 10, top: { hex: 0xfbf8ef } });
    scone(b, 0, 0.012, 0, 0.4);
  });
  kit.table(4.15, 2.1, { w: 0.72, d: 0.62 });
  kit.chair(3.5, 2.1, Math.PI / 2, GREEN);
  kit.plant(4.5, 0.75, 1.5, RED);
  for (const [x, z] of [
    [-2.5, 4.9],
    [0.2, 4.9],
    [2.4, 4.9],
  ] as const) {
    kit.pendant(x, z, 2.35, GREEN);
  }

  morning(kit);
}

function around(kit: RoomKit): void {
  kit.shopfront({ hex: CREAM });
  kit.ceiling(0xf3ecda);
  kit.floor(1.2, { region: 'tile', hex: 0xd3a184 });
}

/** The pizza of the day in chalk, which is most of what anybody comes in to find out. */
const menu: ArtPainter = (c, w, h, { plan }) => {
  fill(c, '#263029', 0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,0.05)';
  for (let k = 0; k < 9; k += 1) c.fillRect((k * 47) % w, (k * 31) % h, 70, 3);
  write(c, 'Pizza of the day', 12, 22, { font: `700 21px ${HAND}`, colour: '#ffe9a8', max: 150 });
  const chalk = (text: string, y: number): void => {
    write(c, text, 12, y, { font: `600 14px ${HAND}`, colour: '#f4f0e4', max: 140 });
  };
  chalk('roast corn', 48);
  chalk('poblano, cotija', 66);
  chalk('cilantro + lime', 84);
  // A round of it, one slice pulled out.
  const [x, y, r] = [204, 58, 44];
  for (const [colour, size] of [['#c98544', r], ['#f2d88e', r - 7]] as const) {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(x, y);
    c.arc(x, y, size, 0.25, Math.PI * 2 - 0.45);
    c.fill();
  } // prettier-ignore
  for (let k = 0; k < 16; k += 1) {
    const turn = 0.5 + k * 0.33;
    const out = 10 + ((k * 13) % 22);
    disc(c, k % 3 === 0 ? '#3f7d3a' : '#e8b93c', x + Math.cos(turn) * out, y + Math.sin(turn) * out, 2.6); // prettier-ignore
  }
  fill(c, 'rgba(244,240,228,0.5)', 12, 106, w - 24, 1.5);
  write(c, 'Everybody here owns the place', w / 2, 126, {
    font: `600 15px ${HAND}`,
    colour: '#9ed3a8',
    align: 'center',
    max: w - 24,
  });
  write(c, plan.name, w / 2, 147, {
    font: `700 13px ${fontOf(plan)}`,
    colour: '#f4f0e4',
    align: 'center',
  });
};

/** Painted on the wall by whoever had the ladder: hands, a loaf, and the sun behind it. */
const mural: ArtPainter = (c, w, h) => {
  fill(c, '#f0c65a', 0, 0, w, h);
  c.fillStyle = '#e9a63c';
  for (let k = 0; k < 16; k += 1) {
    const turn = Math.PI + (k / 16) * Math.PI;
    c.beginPath();
    c.moveTo(w / 2, h * 0.74);
    c.lineTo(w / 2 + Math.cos(turn) * 240, h * 0.74 + Math.sin(turn) * 240);
    c.lineTo(w / 2 + Math.cos(turn + 0.1) * 240, h * 0.74 + Math.sin(turn + 0.1) * 240);
    c.fill();
  }
  disc(c, '#fff0c0', w / 2, h * 0.62, 50);
  pill(c, '#a85a28', w / 2 - 58, h * 0.4, 116, 54, 27);
  pill(c, '#c9803f', w / 2 - 52, h * 0.41, 104, 34, 17);
  for (const x of [-30, 0, 30]) {
    c.save();
    c.translate(w / 2 + x, h * 0.52);
    c.rotate(0.6);
    pill(c, '#f4dcae', -3, -15, 7, 30, 3);
    c.restore();
  }
  for (const [n, colour] of ['#6e3f28', '#c98a5e', '#8d5636', '#e3b088'].entries()) {
    const x = 28 + n * 58;
    const lean = n < 2 ? 1 : -1;
    c.strokeStyle = colour;
    c.lineWidth = 17;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, h + 10);
    c.quadraticCurveTo(x, h * 0.86, x + lean * 26, h * 0.76);
    c.stroke();
    disc(c, colour, x + lean * 28, h * 0.745, 11);
  }
  fill(c, css(GREEN), 0, h - 8, w, 8);
};

export const ARIZMENDI: CafePlan = Object.freeze({
  id: 'arizmendi',
  name: 'Arizmendi',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.62, 0.58, 0.52] as const,
  lamps: Object.freeze([
    { x: SLICES.x, y: 2.1, z: 4.9, reachM: 1.9, power: 0.4, tint: WARM },
    { x: 0.2, y: 2.1, z: 4.9, reachM: 1.9, power: 0.36, tint: WARM },
    { x: 2.4, y: 2.1, z: 4.9, reachM: 1.9, power: 0.36, tint: WARM },
    { x: 3.9, y: 2.4, z: 7.2, reachM: 2.2, power: 0.36, tint: WARM },
    { x: OVEN.x, y: 1.25, z: 8.3, reachM: 1.8, power: 0.7, tint: [1, 0.66, 0.36] as const },
    { x: BENCH.x, y: 2.4, z: BENCH.z, reachM: 2.4, power: 0.4, tint: WARM },
    { x: 0, y: 2.4, z: 1.6, reachM: 3.6, power: 0.4, tint: [1, 0.93, 0.78] as const },
  ]),
  counter: Object.freeze({ x: 1.6, z: 4.3, reachM: 1.7 }),
  counterPrompt: 'to order at the counter',
  staff: Object.freeze([
    {
      id: 'plantDealer',
      x: 2.6,
      z: 6.1,
      headingRad: Math.PI,
      says: Object.freeze([
        'The cheese rolls are six minutes old. I counted.',
        'Who is in charge? All of us. It takes a while to order a mop.',
        'Slice of the day is over there. It is always the right one.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    { id: 'optimist', x: -3.5, z: 1.7, headingRad: -Math.PI / 2, seated: true },
  ] as const),
  tagline: 'The bakers own the bakery.',
  menu: Object.freeze([
    LATTE,
    { item: 'food', art: 'roll', name: 'Cheese roll', line: 'Still warm in the middle.', price: 3 },
    { item: 'food', art: 'scone', name: 'Scone', line: 'Corners you can hold it by.', price: 3 },
    { item: 'food', art: 'loaf', name: 'Sourdough', line: 'Heavier than it looks.', price: 8 },
  ] as const),
  hours: Object.freeze([7 * 60, 19 * 60] as const),
  front: Object.freeze({
    width: 9,
    body: GREEN,
    trim: 0xf6f0de,
    door: RED,
    awning: null,
    posts: 2,
    planters: false,
    bare: true,
    sign: { ink: '#f8f2de', ground: '#2f6b4c' },
    lettering: 'serif',
  } as const),
  art: Object.freeze({ menu, mural }),
  furnish,
  furnishMore: Object.freeze([counters, ...RACKS, bakery, tables, around]),
});
