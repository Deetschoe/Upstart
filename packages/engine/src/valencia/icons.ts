/** The little signs over the pavement: a picture of what is sold there, and no word. */

import { disc, fill, pill, type Brush } from '../places/sheet.js';

import type { Goods } from './shops.js';

type Draw = (c: Brush, ink: string, ground: string) => void;

function line(
  c: Brush,
  ink: string,
  wide: number,
  ...points: readonly (readonly [number, number])[]
): void {
  c.strokeStyle = ink;
  c.lineWidth = wide;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  points.forEach(([x, y], n) => { if (n === 0) c.moveTo(x, y); else c.lineTo(x, y); }); // prettier-ignore
  c.stroke();
}
function shape(c: Brush, ink: string, ...points: readonly (readonly [number, number])[]): void {
  c.fillStyle = ink;
  c.beginPath();
  points.forEach(([x, y], n) => { if (n === 0) c.moveTo(x, y); else c.lineTo(x, y); }); // prettier-ignore
  c.closePath();
  c.fill();
}
function ring(
  c: Brush,
  ink: string,
  x: number,
  y: number,
  r: number,
  wide: number,
  from = 0,
  to = 7,
): void {
  c.strokeStyle = ink;
  c.lineWidth = wide;
  c.beginPath();
  c.arc(x, y, r, from, Math.min(to, from + Math.PI * 2));
  c.stroke();
}
const cup: Draw = (c, ink, ground) => {
  pill(c, ink, 28, 44, 36, 28, 8);
  ring(c, ink, 65, 55, 8, 5);
  pill(c, ink, 22, 76, 50, 5, 2);
  for (const x of [38, 47, 56]) line(c, ink, 4, [x, 38], [x - 3, 32], [x + 3, 26], [x, 20]);
  fill(c, ground, 33, 49, 26, 3);
};
const loaf: Draw = (c, ink, ground) => {
  c.save();
  c.translate(50, 52);
  c.rotate(-0.3);
  c.fillStyle = ink;
  c.beginPath();
  c.ellipse(0, 0, 32, 17, 0, 0, 7);
  c.fill();
  for (const x of [-16, -4, 8, 20]) line(c, ground, 4, [x - 4, -8], [x + 4, 7]);
  c.restore();
};
const cone: Draw = (c, ink, ground) => {
  shape(c, ink, [34, 50], [66, 50], [50, 86]);
  disc(c, ink, 41, 40, 13);
  disc(c, ink, 59, 40, 13);
  disc(c, ink, 50, 27, 13);
  line(c, ground, 2.5, [41, 53], [55, 72]);
  line(c, ground, 2.5, [59, 53], [45, 72]);
  line(c, ground, 2.5, [34, 50], [66, 50]);
};
/** Two scoops on one cone, and one of them on its way down. */
const tower: Draw = (c, ink, ground) => {
  shape(c, ink, [35, 53], [65, 53], [50, 91]);
  disc(c, ink, 50, 42, 17);
  disc(c, ink, 50, 21, 13);
  pill(c, ink, 59, 42, 7, 19, 3.5);
  line(c, ground, 2.5, [34, 53], [66, 53]);
  line(c, ground, 2.5, [42, 55], [55, 76]);
  line(c, ground, 2.5, [58, 55], [45, 76]);
  line(c, ground, 2.5, [39, 31], [50, 34], [61, 31]);
};
const leaf: Draw = (c, ink) => {
  for (const [turn, long] of [
    [-0.9, 26],
    [-0.35, 34],
    [0.35, 34],
    [0.9, 26],
  ] as const) {
    // prettier-ignore
    c.save();
    c.translate(50, 60);
    c.rotate(turn);
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(0, -long / 2 - 4, 7, long / 2, 0, 0, 7);
    c.fill();
    c.restore();
  }
  shape(c, ink, [34, 62], [66, 62], [61, 84], [39, 84]);
};
const shirt: Draw = (c, ink) => {
  shape(c, ink, [38, 24], [62, 24], [82, 38], [73, 52], [66, 47], [66, 80], [34, 80], [34, 47], [27, 52], [18, 38]); // prettier-ignore
};
const book: Draw = (c, ink, ground) => {
  shape(c, ink, [18, 32], [48, 38], [48, 76], [18, 68]);
  shape(c, ink, [82, 32], [52, 38], [52, 76], [82, 68]);
  for (const y of [46, 54, 62]) {
    line(c, ground, 2.5, [24, y - 5], [42, y - 1]);
    line(c, ground, 2.5, [76, y - 5], [58, y - 1]);
  }
};
const wheel: Draw = (c, ink) => {
  ring(c, ink, 30, 62, 15, 5);
  ring(c, ink, 71, 62, 15, 5);
  line(c, ink, 5, [30, 62], [42, 38], [64, 38], [50, 62], [30, 62]);
  line(c, ink, 5, [50, 62], [40, 33], [34, 33]);
  line(c, ink, 5, [71, 62], [61, 30], [70, 28]);
};
const taco: Draw = (c, ink, ground) => {
  for (const [x, y] of [[32, 44], [42, 35], [54, 33], [66, 38], [73, 48]] as const) disc(c, ink, x, y, 8); // prettier-ignore
  c.fillStyle = ink;
  c.beginPath();
  c.arc(50, 68, 32, Math.PI, 0);
  c.fill();
  ring(c, ground, 50, 68, 26, 3, Math.PI, Math.PI * 2);
};
const glass: Draw = (c, ink, ground) => {
  shape(c, ink, [26, 26], [74, 26], [53, 54], [53, 78], [66, 84], [34, 84], [47, 78], [47, 54]);
  shape(c, ground, [35, 32], [65, 32], [60, 38], [40, 38]);
};
const DRAWN: Readonly<Record<Goods, Draw>> = Object.freeze({
  bags: (c, ink) => {
    shape(c, ink, [28, 42], [72, 42], [78, 84], [22, 84]);
    ring(c, ink, 50, 42, 13, 5, Math.PI, Math.PI * 2);
  },
  bar: glass,
  bikes: wheel,
  biryani: (c, ink, ground) => {
    // The pot upside down on its plate, and the rice it leaves standing.
    pill(c, ink, 14, 76, 72, 7, 3);
    c.fillStyle = ink;
    c.beginPath();
    c.arc(50, 73, 30, Math.PI, 0);
    c.fill();
    for (const [x, y] of [[36, 64], [47, 54], [58, 63], [66, 68], [45, 69]] as const) line(c, ground, 3.5, [x - 3, y + 2], [x + 3, y - 2]); // prettier-ignore
    shape(c, ink, [50, 41], [40, 34], [42, 22], [52, 30]);
    shape(c, ink, [51, 41], [54, 26], [66, 22], [63, 35]);
  },
  books: book,
  bread: loaf,
  burritos: (c, ink, ground) => {
    c.save();
    c.translate(50, 52);
    c.rotate(-0.55);
    pill(c, ink, -33, -13, 66, 27, 12);
    fill(c, ground, 0, -13, 3, 27);
    for (const x of [8, 15, 22]) line(c, ground, 2.5, [x, -8], [x + 4, 9]);
    c.restore();
  },
  cards: (c, ink, ground) => {
    fill(c, ink, 22, 34, 56, 40);
    line(c, ground, 4, [24, 37], [50, 58], [76, 37]);
    disc(c, ground, 50, 60, 7);
  },
  cats: (c, ink, ground) => {
    disc(c, ink, 50, 54, 24, 0.88);
    shape(c, ink, [28, 50], [30, 22], [48, 36]);
    shape(c, ink, [72, 50], [70, 22], [52, 36]);
    disc(c, ground, 41, 51, 4);
    disc(c, ground, 59, 51, 4);
    shape(c, ground, [46, 60], [54, 60], [50, 65]);
  },
  chocolate: (c, ink, ground) => {
    fill(c, ink, 28, 22, 44, 60);
    for (const y of [28, 42, 56]) for (const x of [33, 52]) { c.strokeStyle = ground; c.lineWidth = 3; c.strokeRect(x, y, 15, 10); } // prettier-ignore
  },
  clothes: shirt,
  coffee: cup,
  curios: (c, ink) => {
    // A luna moth, wings out.
    for (const side of [-1, 1]) {
      const at = (x: number, y: number): readonly [number, number] => [50 + side * x, y];
      shape(c, ink, at(3, 38), at(34, 24), at(30, 48), at(6, 54));
      shape(c, ink, at(4, 54), at(22, 54), at(19, 68), at(24, 86), at(10, 70));
      line(c, ink, 3, at(2, 32), at(10, 20));
    }
    pill(c, ink, 46, 30, 8, 36, 4);
  },
  curry: (c, ink, ground) => {
    // A pot with two ears, and what is in it steaming.
    shape(c, ink, [22, 48], [78, 48], [72, 72], [62, 82], [38, 82], [28, 72]);
    pill(c, ink, 18, 42, 64, 9, 4);
    ring(c, ink, 16, 56, 7, 5);
    ring(c, ink, 84, 56, 7, 5);
    fill(c, ground, 27, 55, 46, 3);
    for (const x of [38, 50, 62]) line(c, ink, 4.5, [x, 35], [x - 4, 29], [x + 4, 22], [x, 15]);
  },
  dosa: (c, ink, ground) => {
    // Rolled, longer than its plate, with three bowls before it.
    disc(c, ink, 50, 50, 31);
    disc(c, ground, 50, 50, 27);
    c.save();
    c.translate(50, 42);
    c.rotate(-0.16);
    pill(c, ground, -46, -13, 92, 26, 13);
    pill(c, ink, -43, -10, 86, 20, 10);
    disc(c, ground, 34, 0, 5.5);
    for (const x of [-26, -8, 10]) line(c, ground, 2.5, [x, -7], [x + 7, 7]);
    c.restore();
    for (const x of [35, 50, 65]) disc(c, ink, x, 64, 5.6);
  },
  dumplings: (c, ink, ground) => {
    pill(c, ink, 20, 50, 60, 16, 4);
    pill(c, ink, 20, 69, 60, 16, 4);
    fill(c, ground, 24, 57, 52, 2.5);
    fill(c, ground, 24, 76, 52, 2.5);
    for (const x of [33, 50, 67]) disc(c, ink, x, 46, 9);
    for (const x of [38, 50, 62]) line(c, ink, 3.5, [x, 31], [x - 3, 25], [x + 3, 19], [x, 13]);
  },
  eyewear: (c, ink) => {
    ring(c, ink, 32, 52, 15, 6);
    ring(c, ink, 68, 52, 15, 6);
    line(c, ink, 6, [46, 49], [54, 49]);
  },
  film: (c, ink, ground) => {
    fill(c, ink, 20, 34, 60, 40);
    shape(c, ground, [43, 43], [43, 65], [62, 54]);
    line(c, ink, 4, [38, 20], [50, 34], [64, 18]);
  },
  hardware: (c, ink) => {
    line(c, ink, 9, [32, 78], [62, 42]);
    ring(c, ink, 68, 34, 12, 8, 0.2, 4.9);
  },
  homeware: (c, ink) => {
    shape(c, ink, [36, 22], [64, 22], [76, 50], [24, 50]);
    line(c, ink, 6, [50, 50], [50, 78]);
    pill(c, ink, 34, 76, 32, 7, 3);
  },
  icecream: cone,
  scoops: tower,
  knives: (c, ink) => {
    c.save();
    c.translate(50, 50);
    c.rotate(-0.7);
    shape(c, ink, [-36, -9], [8, -9], [8, 10], [-20, 10]);
    pill(c, ink, 11, -8, 27, 13, 5);
    c.restore();
  },
  market: (c, ink, ground) => {
    disc(c, ink, 50, 56, 25, 0.95);
    line(c, ink, 5, [50, 34], [53, 20]);
    shape(c, ink, [54, 27], [74, 18], [68, 32]);
    disc(c, ground, 42, 48, 5);
  },
  music: (c, ink) => {
    disc(c, ink, 36, 72, 11, 0.8);
    disc(c, ink, 68, 66, 11, 0.8);
    line(c, ink, 5, [45, 71], [45, 28], [77, 22], [77, 64]);
    line(c, ink, 7, [45, 33], [77, 27]);
  },
  pirate: (c, ink, ground) => {
    // A spyglass across a mop: nobody's flag but ours.
    line(c, ink, 7, [24, 24], [72, 78]);
    for (const n of [0, 1, 2, 3]) line(c, ink, 4, [72, 78], [66 + n * 6, 90 - n * 4]);
    line(c, ink, 11, [76, 24], [52, 50]);
    line(c, ink, 7, [52, 50], [28, 78]);
    line(c, ground, 2.5, [62, 34], [68, 40]);
  },
  pizza: (c, ink, ground) => {
    shape(c, ink, [22, 34], [78, 34], [50, 88]);
    pill(c, ink, 18, 24, 64, 13, 6);
    for (const [x, y] of [[40, 46], [59, 48], [50, 63]] as const) disc(c, ground, x, y, 5); // prettier-ignore
  },
  plants: leaf,
  records: (c, ink, ground) => {
    disc(c, ink, 50, 52, 31);
    ring(c, ground, 50, 52, 24, 1.6);
    ring(c, ground, 50, 52, 18, 1.6);
    disc(c, ground, 50, 52, 10);
    disc(c, ink, 50, 52, 2.6);
  },
  sandwiches: (c, ink, ground) => {
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(50, 46, 33, 21, 0, Math.PI, 0);
    c.fill();
    pill(c, ink, 17, 51, 66, 7, 3);
    pill(c, ink, 17, 63, 66, 14, 6);
    for (const x of [38, 50, 62]) disc(c, ground, x, 36, 2.4);
  },
  scent: (c, ink, ground) => {
    pill(c, ink, 30, 44, 40, 40, 8);
    fill(c, ink, 43, 32, 14, 12);
    disc(c, ink, 50, 25, 9);
    fill(c, ground, 36, 58, 28, 14);
  },
  shoes: (c, ink, ground) => {
    shape(c, ink, [22, 36], [42, 36], [54, 50], [78, 56], [80, 68], [20, 68]);
    pill(c, ink, 18, 71, 64, 8, 4);
    line(c, ground, 3, [44, 45], [52, 40]);
    line(c, ground, 3, [51, 52], [59, 46]);
  },
  stage: (c, ink, ground) => {
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(24, 26);
    c.quadraticCurveTo(50, 36, 76, 26);
    c.quadraticCurveTo(78, 72, 50, 86);
    c.quadraticCurveTo(22, 72, 24, 26);
    c.fill();
    disc(c, ground, 39, 47, 5, 0.6);
    disc(c, ground, 61, 47, 5, 0.6);
    ring(c, ground, 50, 58, 12, 4, 0.3, 2.84);
  },
  tacos: taco,
  tea: (c, ink) => {
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(48, 58, 23, 19, 0, 0, 7);
    c.fill();
    disc(c, ink, 48, 36, 5);
    ring(c, ink, 73, 56, 11, 5, -1.6, 1.6);
    line(c, ink, 7, [28, 56], [18, 44]);
    pill(c, ink, 34, 78, 28, 5, 2);
  },
  zines: (c, ink) => {
    c.save();
    c.translate(50, 50);
    c.rotate(0.75);
    shape(c, ink, [-7, -34], [7, -34], [7, 18], [0, 34], [-7, 18]);
    c.restore();
    line(c, ink, 3.5, [24, 24], [74, 78]);
    ring(c, ink, 21, 21, 4, 3);
  },
}) satisfies Readonly<Record<Goods, Draw>>;

/** Drawn on a hundred units, whatever the side of the box. */
export function drawIcon(c: Brush, goods: Goods, ink: string, ground: string, side: number): void {
  c.fillStyle = ground;
  c.fillRect(0, 0, side, side);
  c.save();
  c.scale(side / 100, side / 100);
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.strokeRect(6, 6, 88, 88);
  c.translate(50, 50);
  c.scale(0.86, 0.86);
  c.translate(-50, -52);
  DRAWN[goods](c, ink, ground);
  c.restore();
}
