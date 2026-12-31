/** What is painted, chalked and taped up at the Bike Kitchen. All of it by hand. */

import { css, dice, disc, fill, HAND, MONO, SANS, write, type ArtName, type ArtPainter, type Brush } from '../places/cafe-art.js'; // prettier-ignore

export const TEAL = 0x1d5c63;
export const CREAM = 0xf4ecd8;
export const ORANGE = 0xe2602e;
const INK = '#23262b';

function gear(c: Brush, x: number, y: number, r: number, colour: string, hole: string): void {
  c.fillStyle = colour;
  c.beginPath();
  for (let i = 0; i < 24; i += 1) {
    const turn = (i / 24) * Math.PI * 2;
    const at = i % 2 === 0 ? r : r * 0.84;
    c.lineTo(x + Math.cos(turn - 0.07) * at, y + Math.sin(turn - 0.07) * at);
    c.lineTo(x + Math.cos(turn + 0.07) * at, y + Math.sin(turn + 0.07) * at);
  }
  c.fill();
  disc(c, hole, x, y, r * 0.56);
  for (let i = 0; i < 5; i += 1) {
    const turn = (i / 5) * Math.PI * 2;
    c.strokeStyle = colour;
    c.lineWidth = r * 0.16;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(turn) * r * 0.7, y + Math.sin(turn) * r * 0.7);
    c.stroke();
  }
}

/** A bicycle in a few strokes, `size` from hub to hub. */
function sketch(c: Brush, x: number, y: number, size: number, colour: string, width = 2): void {
  c.strokeStyle = colour;
  c.lineWidth = width;
  const r = size * 0.36;
  for (const side of [-0.5, 0.5]) {
    c.beginPath();
    c.arc(x + side * size, y, r, 0, Math.PI * 2);
    c.stroke();
  }
  const at = (u: number, v: number): [number, number] => [x + u * size, y - v * size];
  c.beginPath();
  c.moveTo(...at(-0.5, 0));
  c.lineTo(...at(-0.02, 0));
  c.lineTo(...at(0.36, 0.42));
  c.lineTo(...at(-0.18, 0.42));
  c.lineTo(...at(-0.5, 0));
  c.moveTo(...at(-0.02, 0));
  c.lineTo(...at(-0.22, 0.55));
  c.moveTo(...at(-0.32, 0.56));
  c.lineTo(...at(-0.12, 0.56));
  c.moveTo(...at(0.5, 0));
  c.lineTo(...at(0.33, 0.6));
  c.lineTo(...at(0.48, 0.62));
  c.stroke();
}

const fascia: ArtPainter = (c, w, h, { plan }) => {
  const { ink, ground } = plan.front.sign;
  fill(c, ground, 0, 0, w, h);
  const roll = dice(5);
  // Rolled on, and one coat of it.
  for (let i = 0; i < 90; i += 1) {
    fill(c, 'rgba(255,255,255,0.03)', roll() * w, roll() * h, 40 + roll() * 60, 2);
  }
  gear(c, 44, h / 2, 29, css(ORANGE), ground);
  gear(c, w - 44, h / 2, 29, css(ORANGE), ground);
  write(c, 'BIKE KITCHEN', w / 2, h / 2 - 5, {
    font: `800 48px ${HAND}`,
    colour: ink,
    align: 'center',
    max: w - 180,
  });
  write(c, 'fix it yourself. we will watch.', w / 2, h - 13, {
    font: `600 15px ${HAND}`,
    colour: css(ORANGE),
    align: 'center',
    max: w - 180,
  });
};

/** The whiteboard: how it works, in steps, and what became of the last few. */
const whiteboard: ArtPainter = (c, w, h) => {
  fill(c, '#f3f5f4', 0, 0, w, h);
  const roll = dice(9);
  for (let i = 0; i < 40; i += 1) {
    disc(c, 'rgba(40,80,160,0.025)', roll() * w, roll() * h, 8 + roll() * 18, 0.4);
  }
  write(c, 'HOW THIS WORKS', 12, 15, { font: `700 15px ${HAND}`, colour: '#b8322a', align: 'left', max: 150 }); // prettier-ignore
  const steps = ['Write your name', 'Take an apron', 'Take the bike apart', 'Ask what that was', 'Put it back', 'Count what is left']; // prettier-ignore
  steps.forEach((step, i) => {
    const y = 37 + i * 20;
    disc(c, '#2b5aa8', 18, y, 7);
    write(c, String(i + 1), 18, y + 0.5, { font: `700 10px ${SANS}`, colour: '#fff', align: 'center', max: 12 }); // prettier-ignore
    write(c, step, 30, y, { font: `600 12.5px ${HAND}`, colour: INK, align: 'left', max: 122 });
  });
  fill(c, 'rgba(35,38,43,0.35)', 160, 10, 1, h - 20);
  write(c, 'TODAY', 170, 15, { font: `700 13px ${HAND}`, colour: '#b8322a', align: 'left', max: 80 }); // prettier-ignore
  [
    ['Dot', 'flat'],
    ['Emil', 'flat'],
    ['Dot', 'flat'],
    ['Ruth', '?'],
    ['Dot', 'nail'],
  ].forEach(([who = '', what = ''], i) => {
    const y = 38 + i * 17;
    write(c, who, 170, y, { font: `600 12px ${HAND}`, colour: '#2b5aa8', align: 'left', max: 44 });
    write(c, what, 212, y, { font: `600 12px ${HAND}`, colour: INK, align: 'left', max: 40 });
  });
  sketch(c, 208, 140, 34, '#2b7a48');
};

/** Through the panes: lamps, wheels in rows, somebody bent over something. */
const workshop: ArtPainter = (c, w, h, { night }) => {
  const back = c.createLinearGradient(0, 0, 0, h);
  back.addColorStop(0, night ? '#8f866f' : '#6e6a5e');
  back.addColorStop(1, night ? '#5a5346' : '#3f3d38');
  c.fillStyle = back;
  c.fillRect(0, 0, w, h);
  fill(c, 'rgba(255,246,214,0.9)', 24, 14, 84, 5);
  fill(c, 'rgba(255,246,214,0.9)', 142, 14, 84, 5);
  const roll = dice(23);
  const colours = [css(ORANGE), '#3f8f96', '#d8b23c', '#c9d2d4', '#7c3f5a', '#4d7a4a'];
  for (let i = 0; i < 6; i += 1) {
    sketch(c, 26 + i * 41, 48 + roll() * 9, 24, colours[i % colours.length] ?? '#fff', 2.2);
  }
  for (let i = 0; i < 9; i += 1) {
    c.strokeStyle = '#23262b';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(14 + i * 29, 82, 11, 0, Math.PI * 2);
    c.stroke();
  }
  fill(c, '#7c5a38', 0, 116, w, 8);
  fill(c, '#2f2a26', 0, 124, w, h);
  sketch(c, 172, 106, 44, css(ORANGE), 3);
  // Two of them, and what they think of it.
  for (const [x, apron] of [
    [118, '#c65f3c'],
    [226, '#2f6b70'],
  ] as const) {
    disc(c, '#a8745a', x, 84, 9);
    fill(c, '#2c3038', x - 11, 93, 22, 40);
    fill(c, apron, x - 8, 99, 16, 36);
  }
  c.fillStyle = 'rgba(255,255,255,0.09)';
  c.beginPath();
  c.moveTo(30, 0);
  c.lineTo(90, 0);
  c.lineTo(20, h);
  c.lineTo(-40, h);
  c.fill();
};

const doorway: ArtPainter = (c, w, h, { night }) => {
  fill(c, night ? '#7d7563' : '#5d594f', 0, 0, w, h);
  fill(c, 'rgba(255,246,214,0.9)', 8, 10, 46, 4);
  sketch(c, 32, 38, 24, css(ORANGE), 2);
  fill(c, '#7c5a38', 0, 66, w, 5);
  fill(c, '#4a4640', 0, 82, w, h);
};

/** Over the ones outside. */
const free: ArtPainter = (c, w, h) => {
  fill(c, '#c99c62', 0, 0, w, h);
  const roll = dice(3);
  for (let i = 0; i < 24; i += 1) {
    fill(c, 'rgba(90,55,25,0.12)', 0, roll() * h, w, 1);
  }
  write(c, 'FREE', w / 2, 27, { font: `800 34px ${HAND}`, colour: INK, align: 'center', max: w - 8 }); // prettier-ignore
  sketch(c, w / 2, 63, 34, INK, 2.4);
  write(c, 'as in: nobody', w / 2, 88, { font: `600 11px ${HAND}`, colour: INK, align: 'center', max: w - 8 }); // prettier-ignore
  write(c, 'would pay', w / 2, 101, { font: `600 11px ${HAND}`, colour: INK, align: 'center', max: w - 8 }); // prettier-ignore
};

const risk: ArtPainter = (c, w, h) => {
  fill(c, '#e9c33a', 0, 0, w, h);
  fill(c, INK, 5, 5, w - 10, 3);
  fill(c, INK, 5, h - 8, w - 10, 3);
  const lines = ['LEAVE BIKES', 'AT YOUR', 'OWN RISK', '', 'LOVE IT?', 'TAG IT.'];
  lines.forEach((line, i) => {
    write(c, line, w / 2, 21 + i * 14, { font: `800 ${i < 3 ? '12' : '13'}px ${SANS}`, colour: i < 3 ? INK : '#b8322a', align: 'center', max: w - 10 }); // prettier-ignore
  });
};

const anatomy: ArtPainter = (c, w, h) => {
  fill(c, css(CREAM), 0, 0, w, h);
  write(c, 'PARTS OF A BIKE', w / 2, 12, { font: `700 9px ${MONO}`, colour: INK, align: 'center', max: w - 6 }); // prettier-ignore
  sketch(c, w / 2, 58, 38, css(TEAL), 2.4);
  const names = [
    ['seat', 12, 26],
    ['bell (gone)', 56, 24],
    ['wheel', 12, 88],
    ['also wheel', 58, 88],
    ['rust', 42, 101],
  ] as const;
  for (const [name, x, y] of names) {
    write(c, name, x, y, { font: `600 8px ${HAND}`, colour: '#b8322a', align: name === 'rust' ? 'center' : 'left', max: 44 }); // prettier-ignore
  }
};

/** Drawers, each with one of whatever is in it glued to the front. */
const bins =
  (seed: number): ArtPainter =>
  (c, w, h) => {
    fill(c, '#3a3d42', 0, 0, w, h);
    const roll = dice(seed);
    const colours = ['#b8483a', '#2f6fa3', '#d0a43a', '#4d8a5a', '#8c9096'];
    const [across, down] = [10, 3];
    const [cw, ch] = [w / across, h / down];
    for (let i = 0; i < across * down; i += 1) {
      const [x, y] = [(i % across) * cw, Math.floor(i / across) * ch];
      fill(c, colours[Math.floor(roll() * colours.length)] ?? '#888', x + 1, y + 1, cw - 2, ch - 2);
      fill(c, 'rgba(0,0,0,0.35)', x + 2, y + 2, cw - 4, 6);
      disc(c, '#d9dcde', x + cw / 2, y + ch * 0.62, 2 + roll() * 2.4);
      fill(c, '#f2ead6', x + 4, y + ch - 5, cw - 8, 3);
    }
  };

/** The wall at the end, painted on a Sunday by everybody who was there. */
const mural: ArtPainter = (c, w, h) => {
  fill(c, css(TEAL), 0, 0, w, h);
  disc(c, css(ORANGE), w * 0.5, h * 0.98, 74);
  disc(c, '#f0b544', w * 0.5, h * 0.98, 50);
  c.strokeStyle = 'rgba(244,236,216,0.5)';
  c.lineWidth = 3;
  for (let i = 0; i < 13; i += 1) {
    const turn = Math.PI + (i / 12) * Math.PI;
    c.beginPath();
    c.moveTo(w * 0.5 + Math.cos(turn) * 80, h * 0.98 + Math.sin(turn) * 80);
    c.lineTo(w * 0.5 + Math.cos(turn) * 170, h * 0.98 + Math.sin(turn) * 170);
    c.stroke();
  }
  // The hills, and everybody walking up them beside theirs.
  c.fillStyle = '#143f45';
  c.beginPath();
  c.moveTo(0, h);
  c.lineTo(0, h * 0.72);
  c.quadraticCurveTo(w * 0.2, h * 0.5, w * 0.42, h * 0.86);
  c.quadraticCurveTo(w * 0.7, h * 0.52, w, h * 0.8);
  c.lineTo(w, h);
  c.fill();
  sketch(c, w * 0.5, h * 0.47, 62, css(CREAM), 5);
  write(c, 'EVERYBODY GETS A BIKE', w / 2, 17, { font: `800 17px ${HAND}`, colour: css(CREAM), align: 'center', max: w - 16 }); // prettier-ignore
};

export const KITCHEN_ART: Partial<Readonly<Record<ArtName, ArtPainter>>> = Object.freeze({
  fascia,
  menu: whiteboard,
  window: workshop,
  mural,
  doorway,
  board: free,
  poster: risk,
  posterTwo: anatomy,
  strip: bins(4),
  stripTwo: bins(17),
});
