/** What is printed on the things in the windows: books, records, posters, and two walls. */

import { choose, dice, disc, fill, HAND, pill, SANS, write, type Brush } from '../places/sheet.js'; // prettier-ignore

const INKS: readonly string[] = Object.freeze([
  '#c8432f', '#1f5f74', '#e9b63c', '#2f6b4a', '#6b3a6e', '#e8845a', '#24324f', '#efe6cf', '#8fb7ae', '#a32f4a',
]); // prettier-ignore

/** One book, face out. The titles are bars: from the pavement that is what they are. */
export function drawCover(c: Brush, w: number, h: number, n: number): void {
  const roll = dice(n * 97 + 11);
  const ground = INKS[n % INKS.length] ?? '#c8432f';
  const ink = INKS[(n * 3 + 7) % INKS.length] ?? '#efe6cf';
  fill(c, ground, 0, 0, w, h);
  const kind = n % 5;
  if (kind === 0) disc(c, ink, w * 0.5, h * 0.6, w * 0.3);
  if (kind === 1) for (let k = 0; k < 4; k += 1) fill(c, ink, w * 0.18, h * (0.42 + k * 0.13), w * (0.3 + roll() * 0.36), h * 0.06); // prettier-ignore
  if (kind === 2) {
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(w * 0.38, h * 0.45);
    c.lineTo(w * 0.62, h * 0.72);
    c.lineTo(w * 0.78, h * 0.56);
    c.lineTo(w, h);
    c.fill();
  }
  if (kind === 3) for (let k = 0; k < 9; k += 1) disc(c, ink, w * (0.2 + (k % 3) * 0.3), h * (0.48 + Math.floor(k / 3) * 0.17), w * 0.09); // prettier-ignore
  if (kind === 4) {
    c.save();
    c.translate(w * 0.5, h * 0.64);
    for (let k = 0; k < 6; k += 1) {
      c.rotate(Math.PI / 3);
      c.fillStyle = ink;
      c.beginPath();
      c.ellipse(0, -w * 0.18, w * 0.08, w * 0.17, 0, 0, 7);
      c.fill();
    }
    c.restore();
  }
  fill(c, '#f6efdc', w * 0.14, h * 0.12, w * 0.72, h * 0.09);
  fill(c, '#f6efdc', w * 0.24, h * 0.25, w * 0.52, h * 0.05);
  fill(c, 'rgba(0,0,0,0.22)', 0, 0, w * 0.06, h);
}

export function drawSpines(c: Brush, w: number, h: number): void {
  const roll = dice(41);
  fill(c, '#3a2c22', 0, 0, w, h);
  let x = 1;
  while (x < w - 3) {
    const wide = 3 + roll() * 6;
    const tall = h * (0.66 + roll() * 0.3);
    const ink = choose(roll, INKS, '#c8432f');
    fill(c, ink, x, h - tall, wide, tall);
    fill(c, 'rgba(255,248,225,0.8)', x + wide * 0.3, h - tall * 0.82, wide * 0.4, tall * 0.4);
    fill(c, 'rgba(0,0,0,0.25)', x + wide - 0.8, h - tall, 0.8, tall);
    x += wide + 0.3;
  }
}

export function drawRecord(c: Brush, side: number, n: number): void {
  const ground = INKS[(n * 3 + 1) % INKS.length] ?? '#1f5f74';
  const ink = INKS[(n * 7 + 2) % INKS.length] ?? '#efe6cf';
  const third = INKS[(n * 5 + 4) % INKS.length] ?? '#e9b63c';
  fill(c, ground, 0, 0, side, side);
  if (n % 4 === 0) for (const [k, r] of [0.42, 0.32, 0.22, 0.12].entries()) disc(c, k % 2 === 0 ? ink : ground, side / 2, side / 2, side * r); // prettier-ignore
  if (n % 4 === 1) for (let k = 0; k < 7; k += 1) fill(c, k % 2 === 0 ? ink : third, 0, side * (0.3 + k * 0.1), side, side * 0.06); // prettier-ignore
  if (n % 4 === 2) {
    disc(c, third, side * 0.5, side * 0.44, side * 0.24);
    fill(c, ink, 0, side * 0.6, side, side * 0.4);
    disc(c, ground, side * 0.32, side * 0.66, side * 0.1, 0.5);
  }
  if (n % 4 === 3) {
    c.save();
    c.translate(side / 2, side / 2);
    c.rotate(0.5);
    for (let k = 0; k < 5; k += 1) fill(c, k % 2 === 0 ? ink : third, -side, -side * 0.35 + k * side * 0.15, side * 2, side * 0.08); // prettier-ignore
    c.restore();
  }
  fill(c, 'rgba(255,255,255,0.75)', side * 0.08, side * 0.06, side * 0.5, side * 0.05);
}

const POSTERS = Object.freeze([
  ['LATE', 'TROLLEY', '#f2c14b', '#1d3557'], ['MOON', 'DANCE', '#1f1a3a', '#f6e3a1'], ['FOG', 'CHOIR', '#dfe7e6', '#a8322d'],
  ['SWAP', 'MEET', '#e06a3a', '#fff2d2'], ['OPEN', 'MIC', '#2f6b4a', '#f4e8c4'], ['SLOW', 'JAZZ', '#7b2f52', '#f5b84a'],
] as const); // prettier-ignore

export function drawPoster(c: Brush, w: number, h: number, n: number): void {
  const [first, second, ground, ink] = POSTERS[n % POSTERS.length] ?? POSTERS[0];
  fill(c, ground, 0, 0, w, h);
  if (n % 3 === 0) for (let k = 0; k < 8; k += 1) { c.save(); c.translate(w / 2, h * 0.7); c.rotate((k * Math.PI) / 4); fill(c, ink, -1.4, 4, 2.8, h * 0.17); c.restore(); } // prettier-ignore
  if (n % 3 === 1) disc(c, ink, w * 0.5, h * 0.66, w * 0.26);
  if (n % 3 === 2) for (let k = 0; k < 4; k += 1) fill(c, ink, w * 0.12, h * (0.5 + k * 0.1), w * (0.76 - k * 0.14), h * 0.05); // prettier-ignore
  const how = { font: `900 ${String(h * 0.17)}px ${SANS}`, colour: ink, align: 'center', max: w * 0.86 } as const; // prettier-ignore
  write(c, first, w / 2, h * 0.15, how);
  write(c, second, w / 2, h * 0.32, how);
}

const BOARDS = Object.freeze([
  ['today', 'soup', 'tortas', 'agua fresca'],
  ['hello', 'warm rolls', 'cold brew', 'come in'],
] as const);
/** A chalk board. */
export function drawBoard(c: Brush, w: number, h: number, n: number): void {
  fill(c, '#7a5636', 0, 0, w, h);
  fill(c, '#23282a', 2.5, 2.5, w - 5, h - 5);
  (BOARDS[n % BOARDS.length] ?? BOARDS[0]).forEach((word, k) => {
    write(c, word, w / 2, h * (0.2 + k * 0.2), {
      font: `${String(k === 0 ? 10 : 7.5)}px ${HAND}`,
      colour: k === 0 ? '#ffd98a' : '#f1eee2',
      align: 'center',
      max: w * 0.8,
    });
  });
}

/**
 * Over the pirate shop: people, birds and a whale trying to tell each other something, in ink on
 * plaster. Ours, and not the drawing that is on the real wall.
 */
export function drawMural(c: Brush, w: number, h: number): void {
  fill(c, '#f1ebdc', 0, 0, w, h);
  const ink = '#26262a';
  c.lineCap = c.lineJoin = 'round';
  const curve = (wide: number, ...p: readonly number[]): void => {
    c.strokeStyle = ink;
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(p[0] ?? 0, p[1] ?? 0);
    for (let k = 2; k + 3 < p.length; k += 4) c.quadraticCurveTo(p[k] ?? 0, p[k + 1] ?? 0, p[k + 2] ?? 0, p[k + 3] ?? 0); // prettier-ignore
    c.stroke();
  };
  // Waves along the foot, and the whale under them.
  for (let row = 0; row < 3; row += 1) {
    for (let x = -8 + row * 6; x < w; x += 18) curve(1, x, 98 + row * 7, x + 9, 91 + row * 7, x + 18, 98 + row * 7); // prettier-ignore
  }
  c.fillStyle = ink;
  c.beginPath();
  c.moveTo(150, 92);
  c.bezierCurveTo(156, 60, 214, 56, 222, 84);
  c.quadraticCurveTo(234, 84, 240, 70);
  c.quadraticCurveTo(246, 86, 232, 95);
  c.closePath();
  c.fill();
  disc(c, '#f1ebdc', 168, 80, 1.8);
  for (const side of [-1, 1]) curve(1.4, 180, 58, 180 + side * 4, 44, 180 + side * 14, 46);
  // A boat full of heads, each with a balloon of nothing but lines.
  c.fillStyle = ink;
  c.beginPath();
  c.moveTo(26, 78);
  c.lineTo(112, 78);
  c.lineTo(100, 96);
  c.lineTo(40, 96);
  c.closePath();
  c.fill();
  for (const [n, x] of [42, 58, 75, 92].entries()) {
    disc(c, ink, x, 66 - (n % 2) * 3, 7);
    fill(c, ink, x - 5, 70, 10, 9);
    fill(c, '#f1ebdc', x + 1, 63 - (n % 2) * 3, 4, 1.2);
    c.strokeStyle = ink;
    c.lineWidth = 1;
    const y = n % 2 === 0 ? 30 : 8;
    c.beginPath();
    c.roundRect(x - 12, y, 26, 14, 5);
    c.stroke();
    curve(1, x + 2, y + 14, x + 4, y + 26, x + 2, 54);
    for (let k = 0; k < 3; k += 1) fill(c, ink, x - 8, y + 3 + k * 3.4, 18 - k * 5, 1);
  }
  // Birds carrying letters.
  for (const [x, y, s] of [
    [136, 26, 1],
    [170, 16, 0.8],
    [206, 30, 1.1],
    [236, 18, 0.7],
  ] as const) {
    // prettier-ignore
    curve(1.8 * s, x - 11 * s, y - 6 * s, x - 3 * s, y - 9 * s, x, y, x + 3 * s, y - 9 * s, x + 11 * s, y - 6 * s); // prettier-ignore
    c.lineWidth = 0.8;
    c.strokeRect(x - 4 * s, y + 5 * s, 9 * s, 6 * s);
    curve(0.8, x - 4 * s, y + 5 * s, x, y + 9 * s, x + 5 * s, y + 5 * s);
  }
}

/** What fills the window of a place that shows films nobody else does. */
export function drawArtwork(c: Brush, w: number, h: number): void {
  fill(c, '#101216', 0, 0, w, h);
  const hues = ['#ff5a4d', '#ffb13b', '#ffe66d', '#4fd1b5', '#4a7dff', '#b46cff'];
  for (let n = 0; n < 11; n += 1) {
    c.strokeStyle = hues[n % hues.length] ?? '#ff5a4d';
    c.lineWidth = 3.4;
    c.beginPath();
    c.ellipse(w * 0.5 + Math.sin(n) * 6, h * 0.52, 58 - n * 5.2, 42 - n * 3.8, n * 0.2, 0, 7);
    c.stroke();
  }
  disc(c, '#fff8e4', w * 0.5, h * 0.52, 6);
  disc(c, '#101216', w * 0.5, h * 0.52, 2.8);
  pill(c, 'rgba(255,255,255,0.12)', 6, 5, w - 12, 5, 2);
}

/** Round patches with a thick sewn rim: a ringed planet, a comet, an eye on the sky; and stars. */
export function drawPatch(c: Brush, side: number, n: number): void {
  const m = side / 2;
  const disc = (x: number, y: number, r: number, hex: string): void => {
    c.fillStyle = hex;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  const orange = '#e0702a';
  c.fillStyle = orange;
  c.fillRect(0, 0, side, side);
  if (n === 3) {
    // Three stars where others have their name.
    c.fillStyle = '#1f2f4c';
    c.fillRect(2, 2, side - 4, m - 4);
    for (const x of [0.22, 0.5, 0.78]) {
      c.fillStyle = '#f2c14a';
      c.beginPath();
      for (let k = 0; k < 10; k += 1) {
        const r = k % 2 === 0 ? 8 : 3.4;
        const turn = (k / 10) * Math.PI * 2 - Math.PI / 2;
        c.lineTo(side * x + Math.cos(turn) * r, m / 2 + Math.sin(turn) * r);
      }
      c.closePath();
      c.fill();
    }
    return;
  }
  disc(m, m, m - 1, '#f3ead2');
  disc(m, m, m - 4, ['#22355a', '#2c6e6b', '#5a2f4a'][n] ?? '#22355a');
  for (const [x, y] of [[0.3, 0.28], [0.72, 0.3], [0.26, 0.66], [0.62, 0.76]] as const) disc(side * x, side * y, 1.3, '#f3ead2'); // prettier-ignore
  if (n === 0) {
    disc(m, m, 12, '#e9b45a');
    c.strokeStyle = '#f7dfae';
    c.lineWidth = 3.4;
    c.beginPath();
    c.ellipse(m, m, 22, 7, -0.35, 0, Math.PI * 2);
    c.stroke();
    // The near half of the ring goes over the planet and the far half behind it.
    c.fillStyle = '#e9b45a';
    c.beginPath();
    c.arc(m, m, 12, Math.PI - 0.35, Math.PI * 2 - 0.35);
    c.fill();
  } else if (n === 1) {
    c.fillStyle = '#f3ead2';
    c.beginPath();
    c.moveTo(12, 16);
    c.lineTo(46, 36);
    c.lineTo(36, 46);
    c.closePath();
    c.fill();
    disc(42, 42, 8, '#f2c14a');
  } else {
    c.save();
    c.translate(m, m);
    c.rotate(-0.7);
    c.fillStyle = '#f3ead2';
    c.fillRect(-16, -5, 26, 10);
    c.fillStyle = '#f2c14a';
    c.fillRect(10, -7, 7, 14);
    c.restore();
    c.fillStyle = '#f3ead2';
    c.fillRect(m - 1.5, m + 4, 3, 16);
  }
}
