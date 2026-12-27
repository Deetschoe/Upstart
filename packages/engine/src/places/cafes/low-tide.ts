/** Low Tide: a tall white room with one machine in it, one pebble, and a gull that is not theirs. */

import { css, disc, fill, fontOf, pill, SANS, write, type ArtPainter } from '../cafe-art.js';
import type { CafePlan } from '../cafe-plan.js';
import { LATTE } from '../catalogue.js';
import type { Paint, PlaceBuilder } from '../place-builder.js';
import { WHITE, type RoomKit } from '../room-kit.js';

const WIDTH = 9.4;
const DEPTH = 12.4;
const HEIGHT = 4.6;

const PLASTER = 0xf3f2ec;
const ASH = 0xe3c89f;
const TIDE = 0x3b7d96;
const DEEP = 0x1d5560;
const COPPER = 0xc87c4c;
const INK = 0x24343b;
const BEANS = 0x4b2c1b;
const STEEL = 0xb9c2c4;
const BURLAP = 0xcaa877;

/** Low enough that the whole room is still there over the top of it. */
const COUNTER = Object.freeze({ x: 1.75, z: 6.3, w: 4, d: 0.8, h: 0.95 });
const ROASTER = Object.freeze({ x: -3.2, z: 5.7 });
/** The corner of the roasting floor that customers are roped off from. */
const ROPE = Object.freeze({ x: -1.4, z: 4.35, toZ: 7.35 });
const LONG_TABLE = Object.freeze({ x: -0.1, z: 10.1, w: 4.6 });
const PLACES = [-1.65, -0.55, 0.55, 1.65] as const;
/** As far up the wall as the sea has ever come, according to somebody. */
const TIDE_LINE_M = 1.62;

/** A cylinder lying down, along x. */
function drum(
  b: PlaceBuilder,
  [x, y, z]: readonly [number, number, number],
  radius: number,
  long: number,
  paint: Paint,
  cap: Paint = paint,
): void {
  const sides = 16;
  const [x0, x1] = [x - long / 2, x + long / 2];
  const at = (i: number, end: number): readonly [number, number, number] => {
    const angle = (i / sides) * Math.PI * 2;
    return [end, y + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
  };
  for (let i = 0; i < sides; i += 1) {
    b.quad(at(i, x1), at(i, x0), at(i + 1, x0), at(i + 1, x1), paint);
    b.triangle([x1, y, z], at(i, x1), at(i + 1, x1), cap);
    b.triangle([x0, y, z], at(i + 1, x0), at(i, x0), paint);
  }
}

/** The machine. Beans go in at the top, round in the drum, and out into the tray at the front. */
function roaster(kit: RoomKit): void {
  const { b } = kit;
  const body = { hex: DEEP };
  const copper = { hex: COPPER };
  const steel = { hex: STEEL };
  b.at(ROASTER.x, 0, ROASTER.z, 0, () => {
    b.box(-0.1, 0.12, 0, 1.25, 0.78, 0.86, body);
    for (const x of [-0.6, 0.4]) {
      for (const z of [-0.34, 0.34]) b.box(x, 0, z, 0.12, 0.12, 0.12, { hex: INK });
    }
    drum(b, [-0.1, 1.36, 0], 0.58, 1.2, body);
    for (const x of [-0.55, -0.1, 0.35]) drum(b, [x, 1.36, 0], 0.6, 0.05, copper);
    // The face of it: a cream plate, a window with the fire behind it, and two dials.
    drum(b, [0.55, 1.36, 0], 0.66, 0.1, copper, { hex: 0xf4ead6 });
    drum(b, [0.62, 1.42, 0], 0.17, 0.06, { hex: INK });
    drum(b, [0.655, 1.42, 0], 0.12, 0.02, { hex: 0xffa348, glow: 1.2 });
    drum(b, [0.62, 1.78, -0.26], 0.09, 0.05, { hex: INK }, { hex: 0xffffff });
    b.box(0.65, 1.78, -0.26, 0.01, 0.07, 0.015, { hex: 0xc8452f });
    b.box(0.62, 1.32, 0.42, 0.06, 0.22, 0.05, { hex: INK });
    for (const y of [1.02, 1.12])
      b.box(0.62, y, -0.4, 0.04, 0.05, 0.05, { hex: 0x7fc06a, glow: 1 });
    b.box(0.68, 0.95, 0, 0.16, 0.16, 0.34, copper);
    // Hopper.
    b.tin(0.12, 1.9, 0, 0.12, 0.14, 0.2, copper, { sides: 12 });
    b.tin(0.12, 2.1, 0, 0.14, 0.42, 0.42, body, { sides: 14, top: { hex: BEANS } });
    b.tin(0.12, 2.5, 0, 0.43, 0.43, 0.04, copper, { sides: 14, top: { hex: BEANS } });
    // Cooling tray, with an arm going round in it.
    b.tin(1.24, 0, 0, 0.2, 0.16, 0.62, body, { sides: 12 });
    b.tin(1.24, 0.6, 0, 0.5, 0.58, 0.18, steel, { sides: 18, top: { hex: BEANS } });
    b.tin(1.24, 0.76, 0, 0.59, 0.59, 0.03, copper, { sides: 18, top: { hex: 0x5b3722 } });
    b.at(1.24, 0.79, 0, 0.7, () => {
      b.box(0, 0, 0, 1.04, 0.05, 0.05, steel);
      b.tin(0, 0, 0, 0.06, 0.05, 0.14, steel);
    });
    // The chaff goes up, round the cyclone, and out over the neighbours.
    b.tin(-0.95, 0.55, -0.1, 0.06, 0.28, 0.75, steel, { sides: 12, top: null });
    b.tin(-0.95, 1.3, -0.1, 0.28, 0.28, 0.7, steel, { sides: 12 });
    b.tin(-0.95, 2, -0.1, 0.11, 0.11, HEIGHT - 2, steel, { sides: 10, top: null });
    for (const y of [2.6, 3.5]) b.tin(-0.95, y, -0.1, 0.13, 0.13, 0.06, copper, { sides: 10 });
    b.box(-0.42, 1.78, -0.1, 0.9, 0.18, 0.18, steel);
    b.box(-0.95, 0, -0.1, 0.34, 0.55, 0.34, { hex: INK });
  });
  const { x, z } = ROASTER;
  kit.solid(x - 1.25, z - 0.5, x + 0.6, z + 0.5);
  kit.solid(x + 0.6, z - 0.58, x + 1.84, z + 0.58, 0.8);

  // Two ropes on thin posts. The floor inside them is a shade greyer, and has a line round it.
  const post = (px: number, pz: number): void => {
    b.box(px, 0, pz, 0.045, 0.92, 0.045, { hex: INK });
    b.tin(px, 0, pz, 0.13, 0.12, 0.02, { hex: INK });
  };
  const posts = [
    [-4.5, ROPE.z],
    [-2.95, ROPE.z],
    [ROPE.x, ROPE.z],
    [ROPE.x, (ROPE.z + ROPE.toZ) / 2],
    [ROPE.x, ROPE.toZ],
  ] as const;
  for (const [px, pz] of posts) post(px, pz);
  for (const y of [0.45, 0.84]) {
    b.box(-2.95, y, ROPE.z, 3.1, 0.03, 0.03, { hex: TIDE });
    b.box(ROPE.x, y, (ROPE.z + ROPE.toZ) / 2, 0.03, 0.03, ROPE.toZ - ROPE.z, { hex: TIDE });
  }
  kit.solid(-WIDTH / 2, ROPE.z - 0.05, ROPE.x + 0.05, ROPE.z + 0.05, 0.92);
  kit.solid(ROPE.x - 0.05, ROPE.z, ROPE.x + 0.05, ROPE.toZ, 0.92);
}

/** Green coffee, and the boots somebody walks the flats in before opening. */
function stores(kit: RoomKit): void {
  const { b } = kit;
  const sack = (x: number, y: number, z: number, yaw: number, band: number): void => {
    b.at(x, y, z, yaw, () => {
      b.box(0, 0, 0, 0.62, 0.2, 0.42, { hex: BURLAP });
      b.box(0, 0.2, 0, 0.5, 0.05, 0.32, { hex: 0xd8ba8c });
      b.box(0, 0.02, 0, 0.12, 0.235, 0.43, { hex: band });
      for (const side of [-1, 1]) b.box(side * 0.35, 0.05, 0, 0.1, 0.1, 0.2, { hex: 0xb8925f });
    });
  };
  b.box(-4.1, 0, 8.6, 1.05, 0.12, 1.6, { hex: ASH });
  sack(-4.1, 0.12, 8.1, 0.06, TIDE);
  sack(-4.1, 0.12, 8.62, -0.05, COPPER);
  sack(-4.12, 0.12, 9.12, 0.03, TIDE);
  sack(-4.08, 0.36, 8.34, -0.08, COPPER);
  sack(-4.12, 0.36, 8.88, 0.05, 0xe5c35a);
  sack(-4.1, 0.6, 8.6, 0.12, TIDE);
  kit.solid(-WIDTH / 2, 7.8, -3.55, 9.42, 1);
  for (const x of [-2.6, -2.38]) {
    b.box(x, 0, 7.05, 0.13, 0.4, 0.15, { hex: 0xe5c35a });
    b.box(x, 0, 6.94, 0.13, 0.11, 0.28, { hex: 0xe5c35a });
  }
}

function gull(b: PlaceBuilder): void {
  const white = { hex: 0xffffff };
  const legs = { hex: 0xe59a3a };
  for (const x of [-0.035, 0.035]) b.box(x, 0, 0, 0.015, 0.1, 0.015, legs);
  b.box(0, 0.1, 0, 0.15, 0.13, 0.28, white);
  for (const side of [-1, 1]) b.box(side * 0.085, 0.14, -0.05, 0.03, 0.09, 0.32, { hex: 0x8d9aa3 });
  b.box(0, 0.15, -0.2, 0.09, 0.05, 0.14, { hex: INK });
  b.box(0, 0.2, 0.12, 0.09, 0.17, 0.09, white);
  b.box(0, 0.3, 0.14, 0.1, 0.09, 0.12, white);
  b.box(0, 0.32, 0.24, 0.035, 0.035, 0.1, legs);
  for (const side of [-1, 1]) b.box(side * 0.051, 0.345, 0.17, 0.006, 0.02, 0.02, { hex: INK });
}

function counter(kit: RoomKit): void {
  const { b } = kit;
  const { x, z, w, d, h } = COUNTER;
  b.at(x, 0, z, Math.PI, () => {
    // One block, floating on a shadow, with a slab of pale ash let into the top.
    b.box(0, 0, 0, w - 0.3, 0.1, d - 0.3, { hex: INK });
    b.box(0, 0.1, 0, w, h - 0.1, d, { hex: 0xffffff });
    b.box(0, h, 0, w + 0.02, 0.035, d + 0.02, { hex: ASH });
    b.box(0, 0.42, d / 2, w, 0.012, 0.012, { hex: TIDE });
    const top = h + 0.035;
    // Five drippers on one rail. This is all of the equipment you are shown.
    b.at(1.05, top, 0.05, 0, () => {
      b.box(0, 0, 0, 1.5, 0.02, 0.24, { hex: STEEL });
      b.box(0, 0.27, -0.03, 1.5, 0.025, 0.14, { hex: ASH });
      for (const side of [-1, 1]) b.box(side * 0.73, 0, -0.03, 0.03, 0.27, 0.03, { hex: INK });
      for (let i = 0; i < 5; i += 1) {
        const at = -0.56 + i * 0.28;
        b.tin(at, 0.29, -0.03, 0.03, 0.09, 0.12, { hex: 0xffffff }, { top: { hex: BEANS } });
        b.tin(at, 0.02, -0.03, 0.07, 0.045, 0.16, { hex: i % 2 === 0 ? 0x8a5a38 : 0xdfe9ea });
      }
    });
    kit.till(-0.55, top, 0.02, 0);
    // The pastry. There is one. It has a plinth.
    b.at(-1.4, top, 0.1, 0, () => {
      b.tin(0, 0, 0, 0.16, 0.16, 0.1, { hex: 0xffffff }, { sides: 14 });
      b.tin(0, 0.1, 0, 0.13, 0.13, 0.012, { hex: STEEL }, { sides: 14 });
      for (const [px, pz, yaw, wide] of [
        [-0.07, 0.015, 0.5, 0.08],
        [0, -0.01, 0, 0.1],
        [0.07, 0.015, -0.5, 0.08],
      ] as const) {
        b.at(px, 0.112, pz, yaw, () => {
          b.box(0, 0, 0, wide, 0.055, 0.08, { hex: 0xd08c3f });
          b.box(0, 0.055, 0, wide * 0.7, 0.02, 0.05, { hex: 0xe2ab5c });
        });
      }
    });
    b.at(-1.82, top, 0, Math.PI / 2 + 0.25, () => gull(b));
  });
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1.05);
}

/** A block of ash with a rail for a back: comfortable for exactly one coffee. */
function block(kit: RoomKit, x: number, z: number, headingRad: number): void {
  const { b } = kit;
  const ash = { hex: ASH } as const;
  kit.seat(x, z, headingRad);
  b.at(x, 0, z, headingRad, () => {
    b.box(0, 0.38, 0, 0.42, 0.06, 0.4, ash);
    for (const side of [-1, 1]) b.box(side * 0.185, 0, 0, 0.05, 0.38, 0.38, ash);
    b.box(0, 0.66, -0.2, 0.42, 0.11, 0.035, ash);
    for (const side of [-1, 1]) b.box(side * 0.185, 0.4, -0.2, 0.035, 0.28, 0.035, ash);
  });
}

/** A table on two slabs, with nothing under it to hit a knee on. */
function slabTable(kit: RoomKit, x: number, z: number, w: number, d: number): void {
  const { b } = kit;
  const ash = { hex: ASH } as const;
  b.box(x, 0.7, z, w, 0.055, d, ash);
  for (const side of [-1, 1]) {
    b.box(x + side * (w / 2 - 0.16), 0, z, 0.06, 0.7, d - 0.24, { hex: 0xffffff });
  }
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.76);
  kit.tableTop(x, 0.755, z, w, d);
}

function globe(kit: RoomKit, x: number, y: number, z: number): void {
  const { b } = kit;
  kit.hung.push({ x, y, z });
  const paper = { hex: 0xfff6e2, glow: 1.12 };
  b.box(x, y + 0.5, z, 0.012, HEIGHT - y - 0.5, 0.012, { hex: INK });
  b.tin(x, y, z, 0.1, 0.24, 0.12, paper, { sides: 14, top: null, under: paper });
  b.tin(x, y + 0.12, z, 0.24, 0.29, 0.13, { hex: 0xfff2d8, glow: 1.1 }, { sides: 14, top: null });
  b.tin(x, y + 0.25, z, 0.29, 0.24, 0.13, { hex: 0xf8ead0, glow: 1.06 }, { sides: 14, top: null });
  b.tin(x, y + 0.38, z, 0.24, 0.1, 0.12, { hex: 0xefdfc4, glow: 1.02 }, { sides: 14 });
}

function furnish(kit: RoomKit): void {
  const { b } = kit;
  const white = { hex: PLASTER };
  // The line. It goes all the way round, and everybody asks.
  const line = (long: number): void => {
    b.box(0, TIDE_LINE_M, 0.006, long, 0.03, 0.012, { hex: TIDE });
  };
  kit.onWall('west', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1, white);
    line(DEPTH);
    // Finished bags, all with the same label, over the sacks they came out of.
    for (const y of [1.95, 2.5]) {
      b.box(2.4, y, 0.14, 2, 0.04, 0.28, { hex: ASH });
      for (let i = 0; i < 8; i += 1) {
        const at = 1.56 + i * 0.24;
        b.box(at, y + 0.04, 0.14, 0.17, 0.3, 0.11, { hex: 0xffffff });
        b.box(at, y + 0.14, 0.2, 0.13, 0.09, 0.006, { hex: i % 3 === 1 ? COPPER : TIDE });
      }
    }
  });
  kit.onWall('east', () => {
    b.tiledPanel(0, 0, 0, DEPTH, HEIGHT, 1, white);
    line(DEPTH);
    b.box(3, 1.86, 0.012, 1.02, 1.34, 0.024, { hex: 0xffffff });
    b.panel(3, 1.9, 0.026, 0.94, 1.26, { art: 'poster', glow: 1 });
  });
  kit.onWall('back', () => {
    b.tiledPanel(0, 0, 0, WIDTH, HEIGHT, 1, white);
    line(WIDTH);
    b.panel(1.75, TIDE_LINE_M + 0.2, 0.012, 4.2, 2.62, { art: 'mural', glow: 1 });
    // The menu, large, because it is a long way from the door and nobody may ask.
    b.box(-2.45, 2.02, 0.025, 3.5, 2.2, 0.05, { hex: 0xffffff });
    b.panel(-2.45, 2.02, 0.055, 3.5, 2.2, { art: 'menu', glow: 1.04 });
  });

  roaster(kit);
  stores(kit);
  counter(kit);

  slabTable(kit, LONG_TABLE.x, LONG_TABLE.z, LONG_TABLE.w, 0.9);
  for (const at of PLACES) {
    block(kit, LONG_TABLE.x + at, LONG_TABLE.z - 0.7, 0);
    block(kit, LONG_TABLE.x + at, LONG_TABLE.z + 0.7, Math.PI);
  }
  for (const at of [-1.5, 0, 1.5]) globe(kit, LONG_TABLE.x + at, 1.72, LONG_TABLE.z);
  kit.laptop(LONG_TABLE.x - 1.65, 0.755, LONG_TABLE.z + 0.2, Math.PI, 0xe6e9ea);
  kit.cup(LONG_TABLE.x - 1.3, 0.755, LONG_TABLE.z + 0.22, 0xffffff);
  // One branch, in one bottle.
  b.tin(LONG_TABLE.x + 0.1, 0.755, LONG_TABLE.z, 0.06, 0.03, 0.24, { hex: TIDE });
  b.at(LONG_TABLE.x + 0.1, 0.95, LONG_TABLE.z, 0.4, () => {
    b.box(0, 0, 0, 0.012, 0.5, 0.012, { hex: 0x7b5234 });
    for (const [px, y] of [
      [0.05, 0.2],
      [-0.05, 0.31],
      [0.05, 0.42],
      [0, 0.5],
    ] as const) {
      b.box(px, y, 0, 0.09, 0.035, 0.05, { hex: 0x8fb39a });
    }
  });

  // Down the light side: tables for two, a long way apart.
  for (const z of [1.95, 4.05]) {
    slabTable(kit, 3.55, z, 0.8, 0.72);
    block(kit, 3.55, z - 0.68, 0);
    block(kit, 3.55, z + 0.68, Math.PI);
  }
  kit.cup(3.4, 0.755, 1.78, 0xffffff);

  // The pebble. It was here first.
  b.box(-3.1, 0, 2.1, 0.5, 1.02, 0.5, { hex: 0xffffff });
  b.tin(-3.1, 1.02, 2.1, 0.09, 0.14, 0.05, { hex: 0x7b8a90 }, { sides: 9, top: null });
  b.tin(-3.1, 1.07, 2.1, 0.14, 0.07, 0.07, { hex: 0x8a999f }, { sides: 9 });
  b.at(-3.1, 0.62, 2.1, Math.PI, () => b.box(0, 0, 0.253, 0.2, 0.1, 0.006, { hex: TIDE }));
  b.box(-2.848, 0.62, 2.1, 0.006, 0.1, 0.2, { hex: TIDE });
  kit.solid(-3.35, 1.85, -2.85, 2.35, 1.15);

  // Daylight, or a very good copy of it.
  const sky = { hex: kit.night ? 0xaebfd4 : 0xf6fbff, glow: kit.night ? 0.8 : 1.15 };
  b.tiledFloor(0, HEIGHT - 0.03, 6.2, 2.6, 8.4, 1.4, sky, 'down');
  for (const z of [2, 4.1, 6.2, 8.3, 10.4]) {
    b.box(0, HEIGHT - 0.12, z, 2.6, 0.12, 0.05, { hex: 0xffffff });
  }
  for (const x of [-1.32, 1.32]) b.box(x, HEIGHT - 0.12, 6.2, 0.06, 0.12, 8.4, { hex: 0xffffff });

  kit.shopfront(white);
  kit.ceiling(0xf2f2ee);
  kit.floor(2, { hex: 0xccd0cd });
}

/** The whole Pacific in four lines. */
const swell: ArtPainter = (c, w, h) => {
  fill(c, css(PLASTER), 0, 0, w, h);
  disc(c, css(COPPER), w * 0.72, h * 0.3, 19);
  c.strokeStyle = css(TIDE);
  c.lineCap = 'round';
  [0.56, 0.68, 0.8, 0.92].forEach((level, i) => {
    c.lineWidth = 1.5 + i * 0.9;
    c.beginPath();
    for (let x = 14; x <= w - 14; x += 4) {
      const y = h * level + Math.sin(x * 0.045 + i * 1.3) * (2 + i * 1.2);
      if (x === 14) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  });
  // A bird, a long way off.
  c.strokeStyle = css(INK);
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(w * 0.27, h * 0.27, 6, Math.PI * 1.1, Math.PI * 1.9);
  c.arc(w * 0.27 + 11, h * 0.27, 6, Math.PI * 1.1, Math.PI * 1.9);
  c.stroke();
};

const tides: ArtPainter = (c, w, h) => {
  fill(c, '#fbfaf6', 0, 0, w, h);
  write(c, 'TIDES', w / 2, 13, { font: `700 12px ${SANS}`, colour: css(INK), align: 'center' });
  c.fillStyle = css(TIDE);
  c.beginPath();
  c.moveTo(0, h * 0.6);
  for (let x = 0; x <= w; x += 3) c.lineTo(x, h * 0.46 + Math.sin(x * 0.15) * 15);
  c.lineTo(w, h * 0.78);
  c.lineTo(0, h * 0.78);
  c.fill();
  disc(c, css(COPPER), w * 0.38, h * 0.6, 4);
  write(c, 'you are here', w / 2, h * 0.87, {
    font: `600 9px ${SANS}`,
    colour: css(COPPER),
    align: 'center',
  });
};

const menu: ArtPainter = (c, w, h, { plan }) => {
  fill(c, '#fdfcf8', 0, 0, w, h);
  write(c, 'low tide', 18, 24, { font: `700 21px ${SANS}`, colour: css(TIDE) });
  fill(c, css(TIDE), 18, 40, w - 36, 1.5);
  plan.menu.forEach(({ name, price }, i) => {
    const y = 58 + i * 22;
    write(c, name.toLowerCase(), 18, y, { font: `600 16px ${SANS}`, colour: css(INK), max: 170 });
    write(c, String(price), w - 18, y, {
      font: `600 16px ${SANS}`,
      colour: css(INK),
      align: 'right',
    });
  });
};

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  write(c, 'low tide', 42, h / 2, { font: `600 46px ${fontOf(plan)}`, colour: ink });
  // The line runs on from the last letter, and dips once.
  c.strokeStyle = css(TIDE);
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(236, h / 2 + 13);
  for (let x = 236; x <= w - 42; x += 6) {
    c.lineTo(x, h / 2 + 13 - Math.max(0, Math.sin((x - 260) * 0.045)) * 15);
  }
  c.stroke();
  write(c, 'coffee roasters', w - 42, h - 15, {
    font: `600 13px ${SANS}`,
    colour: ink,
    align: 'right',
  });
};

/** From the pavement: white, and a green machine. */
const windowArt: ArtPainter = (c, w, h) => {
  const wall = c.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#ffffff');
  wall.addColorStop(1, '#dfe1dc');
  c.fillStyle = wall;
  c.fillRect(0, 0, w, h);
  fill(c, css(TIDE), 0, 66, w, 2);
  for (const x of [150, 184, 218]) {
    fill(c, css(INK), x, 0, 1, 24);
    disc(c, '#fff0cf', x, 32, 10);
  }
  // Roaster.
  fill(c, css(STEEL), 34, 0, 8, 70);
  pill(c, css(DEEP), 30, 56, 66, 42, 12);
  fill(c, css(DEEP), 40, 94, 46, 24);
  for (const x of [44, 62, 80]) fill(c, css(COPPER), x, 56, 3, 42);
  disc(c, css(COPPER), 97, 77, 21);
  disc(c, '#f4ead6', 99, 77, 17);
  disc(c, '#ffa348', 100, 76, 6);
  c.fillStyle = css(DEEP);
  c.beginPath();
  c.moveTo(48, 34);
  c.lineTo(82, 34);
  c.lineTo(69, 56);
  c.lineTo(61, 56);
  c.fill();
  // The long table, and two people being quiet at it.
  for (const [x, coat, hair] of [
    [166, '#7c93a0', '#3a2a22'],
    [214, '#c9b08d', '#241d1c'],
  ] as const) {
    pill(c, coat, x - 13, 84, 26, 34, 10);
    disc(c, '#d9a27c', x, 76, 8);
    disc(c, hair, x, 71, 8, 0.7);
  }
  fill(c, css(ASH), 132, 106, 116, 6);
  fill(c, '#ffffff', 142, 112, 5, 28);
  fill(c, '#ffffff', 234, 112, 5, 28);
  fill(c, '#c4c8c5', 0, 140, w, h - 140);
};

const doorway: ArtPainter = (c, w, h) => {
  fill(c, '#f6f5f0', 0, 0, w, h);
  fill(c, '#ffffff', w * 0.3, 0, w * 0.4, h * 0.2);
  fill(c, css(TIDE), 0, h * 0.4, w, 1.5);
  c.fillStyle = '#c9cdca';
  c.beginPath();
  c.moveTo(0, h);
  c.lineTo(w, h);
  c.lineTo(w * 0.8, h * 0.62);
  c.lineTo(w * 0.2, h * 0.62);
  c.fill();
  fill(c, '#ffffff', w * 0.12, h * 0.52, w * 0.5, h * 0.14);
  fill(c, css(ASH), w * 0.1, h * 0.5, w * 0.54, h * 0.025);
  pill(c, css(DEEP), w * 0.7, h * 0.44, w * 0.26, h * 0.16, 5);
};

export const CAFE_PLAN: CafePlan = Object.freeze({
  id: 'low-tide',
  name: 'Low Tide',
  size: Object.freeze({ width: WIDTH, depth: DEPTH, height: HEIGHT }),
  ambient: [0.72, 0.74, 0.75] as const,
  lamps: Object.freeze([
    ...[2.6, 5.4, 8.2].map((z) => ({ x: 0, y: 4.4, z, reachM: 3.2, power: 0.5, tint: WHITE })),
    { x: LONG_TABLE.x, y: 1.8, z: LONG_TABLE.z, reachM: 2, power: 0.3, tint: WHITE },
    { x: -1.9, y: 2.6, z: 4.6, reachM: 1.8, power: 0.3, tint: WHITE },
  ]),
  counter: Object.freeze({ x: 1.95, z: COUNTER.z - 0.95, reachM: 1.6 }),
  counterPrompt: 'to order, quietly',
  staff: Object.freeze([
    {
      id: 'biohacker',
      x: 2.05,
      z: COUNTER.z + 0.8,
      headingRad: Math.PI,
      says: Object.freeze([
        'Low Tide. We roast one bean at a time. Not one kind. One bean.',
        'A latte is six dollars. The silence is included.',
        'The gull is not ours. Please do not name him.',
      ]),
    },
    {
      id: 'skater',
      x: -2.1,
      z: 6.95,
      headingRad: Math.PI * 0.8,
      says: Object.freeze([
        'Listen. Hear that? First crack. Second crack is my wrist.',
        'She is a 1961. We do not turn her off, we ask.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    {
      id: 'ventureScout',
      x: LONG_TABLE.x - 1.65,
      z: LONG_TABLE.z + 0.7,
      headingRad: Math.PI,
      seated: true,
    },
    { id: 'optimist', x: -2.35, z: 1.45, headingRad: -0.85 },
    { id: 'doomer', x: 3.55, z: 1.27, headingRad: 0, seated: true },
  ] as const),
  tagline: 'Roasted here. Slowly. Please do not clap.',
  menu: Object.freeze([
    LATTE,
    { item: 'coffee', name: 'Black', line: 'It is just called black.', price: 5 },
    { item: 'coffee', name: 'Slack water', line: 'Between a filter and a long nap.', price: 8 },
    {
      item: 'food',
      art: 'bun',
      name: 'The croissant',
      line: 'There is one. He is looking at it.',
      price: 9,
    },
  ] as const),
  front: Object.freeze({
    width: 6.4,
    body: 0xf4f3ee,
    trim: 0xd9dcd8,
    door: TIDE,
    awning: null,
    posts: 0,
    planters: false,
    sign: { ink: '#24343b', ground: '#fbfaf6' },
    lettering: 'sans',
  } as const),
  art: Object.freeze({ mural: swell, poster: tides, menu, fascia, window: windowArt, doorway }),
  furnish,
});
