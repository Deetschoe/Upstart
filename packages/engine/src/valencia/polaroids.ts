/** Snapshots of dogs, pinned one over the other: the wall of the ice cream shop on the corner. */

import { choose, dice, disc, fill, pill, type Brush } from '../places/sheet.js';

const COATS = ['#c98f4e', '#3a2f2a', '#f0e6d4', '#8a5a34', '#d9b98a', '#6f6a66', '#e8a860'];
const BEHIND = ['#9ed0de', '#f6c9a0', '#b9d69a', '#f2a7ad', '#e9e1cf', '#c9b6e4', '#7fb39a'];

/** Looking straight at whoever holds the camera, in a square of 12. */
function dog(c: Brush, roll: () => number): void {
  const coat = choose(roll, COATS, '#c98f4e');
  const ear = choose(roll, COATS, '#8a5a34');
  const isUp = roll() < 0.45;
  fill(c, choose(roll, BEHIND, '#9ed0de'), -6, -6, 12, 12);
  disc(c, coat, 0, 7, 5.4, 0.8);
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 3.4, isUp ? -3.4 : -1);
    c.rotate(side * (isUp ? 0.3 : -0.25));
    pill(c, ear, -1.4, -2.6, 2.8, 5.2, 1.4);
    c.restore();
  }
  disc(c, coat, 0, 0, 4.1);
  if (roll() < 0.4) disc(c, '#fbf6ea', 1.6, -1, 1.7);
  disc(c, '#fbf0dc', 0, 1.8, 2.1, 0.8);
  for (const side of [-1, 1]) disc(c, '#17120f', side * 1.6, -0.9, 0.6);
  disc(c, '#17120f', 0, 1, 0.9, 0.7);
  if (roll() < 0.6) pill(c, '#f0788a', -0.7, 2.7, 1.4, 1.8, 0.7);
}

/** Fills the box from edge to edge, whatever its shape. */
export function drawPolaroids(c: Brush, w: number, h: number): void {
  const roll = dice(808);
  fill(c, '#f7d9d2', 0, 0, w, h);
  const rows = 4;
  const step = h / rows;
  const size = step / 17;
  const across = Math.round(w / (step * 0.83));
  for (let row = 0; row < rows; row += 1) {
    for (let n = 0; n < across; n += 1) {
      c.save();
      c.translate(((n + 0.5) / across) * w, (row + 0.5) * step);
      c.rotate((roll() - 0.5) * 0.24);
      c.scale(size, size);
      fill(c, 'rgba(60,20,20,0.28)', -6.7, -7.1, 14.4, 17.2);
      fill(c, '#fffdf6', -7.2, -7.6, 14.4, 17);
      c.beginPath();
      c.rect(-6, -6.4, 12, 12);
      c.clip();
      c.translate(0, -0.4);
      dog(c, roll);
      c.restore();
    }
  }
}
