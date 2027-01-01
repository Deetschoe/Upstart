#!/usr/bin/env node
/**
 * Draws the icon the game has on a home screen: houses that climb to a pyramid, at sunset.
 *
 *   node scripts/icon.mjs            writes public/icon.png
 *   node scripts/icon.mjs --check    fails if it is not what this draws
 *
 * One size for all of them, since a phone shrinks it by itself. All that matters is inside the
 * middle four fifths, because Android cuts the corners off as it likes.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const FILE = fileURLToPath(new URL('../public/icon.png', import.meta.url));
/** What a home screen shows at its largest; twice that would be twice the bytes. */
const SIZE = 256;
/** The drawing below is laid out on so many units. */
const UNITS = 512;
/** Points a pixel is asked at, along each side. */
const FINE = 4;

const PAPER = [252, 250, 245];
const INK = [23, 35, 58];
const SKY = [243, 196, 138];
const SUN = [214, 77, 48];
const HOUSES = [
  { from: 92, to: 176, top: 318, colour: PAPER },
  { from: 176, to: 260, top: 252, colour: [126, 178, 186] },
];
const INK_PX = 11;
const TIP = 108;

const within = (x, y, left, right, top) => x >= left && x < right && y >= top;

/** The pyramid, with its two shoulders. `grown` is how much of an outline is added to it. */
function isPyramid(x, y, grown) {
  const halfWidth = ((y - TIP) / (424 - TIP)) * 82 + grown * 1.05;
  return y > TIP - grown * 3 && Math.abs(x - 342) < halfWidth;
}

/** From the front to the back: the first that is hit is seen. */
function colourAt(x, y) {
  if (y > 424) return INK;
  if (isPyramid(x, y, 0)) return Math.floor((y - 100) / 30) % 2 === 1 && y > 190 ? SKY : PAPER;
  if (isPyramid(x, y, INK_PX)) return INK;
  for (const { from, to, top, colour } of HOUSES) {
    if (!within(x, y, from - INK_PX / 2, to + INK_PX / 2, top - INK_PX)) continue;
    if (!within(x, y, from + INK_PX / 2, to - INK_PX / 2, top)) return INK;
    const [alongPx, downPx] = [(x - from - 22) % 28, (y - top - 26) % 44];
    const isWindow =
      x > from + 22 && x < to - 18 && alongPx < 14 && y > top + 26 && downPx < 22 && y < 408;
    return isWindow ? INK : colour;
  }
  return Math.hypot(x - 196, y - 208) < 96 ? SUN : SKY;
}

const key = ([r, g, b]) => (r << 16) | (g << 8) | b;
const palette = new Map();
const rows = Buffer.alloc((SIZE + 1) * SIZE);
for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    const sum = [0, 0, 0];
    for (let n = 0; n < FINE * FINE; n += 1) {
      const [right, down] = [(n % FINE) + 0.5, Math.floor(n / FINE) + 0.5];
      const at = colourAt(...[x + right / FINE, y + down / FINE].map((v) => (v * UNITS) / SIZE));
      for (const part of [0, 1, 2]) sum[part] += at[part] / (FINE * FINE);
    }
    const colour = key(sum.map(Math.round));
    if (!palette.has(colour)) palette.set(colour, palette.size);
    rows[y * (SIZE + 1) + 1 + x] = palette.get(colour);
  }
}
if (palette.size > 256) throw new Error(`${palette.size} colours, and the file has room for 256.`);

function chunk(name, data) {
  const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
  const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  check.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, check]);
}

const head = Buffer.alloc(13);
head.writeUInt32BE(SIZE, 0);
head.writeUInt32BE(SIZE, 4);
// Eight bits a pixel, which say a colour of the list.
head.set([8, 3, 0, 0, 0], 8);
const colours = Buffer.from([...palette.keys()].flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255]));
const file = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', head),
  chunk('PLTE', colours),
  chunk('IDAT', deflateSync(rows, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

if (process.argv.includes('--check')) {
  const old = await readFile(FILE).catch(() => null);
  if (old === null || !old.equals(file)) {
    console.error('public/icon.png is out of date. Run: node scripts/icon.mjs');
    process.exit(1);
  }
} else {
  await writeFile(FILE, file);
  console.log(`public/icon.png ${(file.length / 1024).toFixed(1)} KB, ${palette.size} colours`);
}
