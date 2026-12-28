/**
 * What tells one company's street door from the next without a word: its colour, and a plain
 * shape on the sign that hangs across the pavement. The shapes are nobody's logo. Everything
 * painted for a street door is in this one file, so that a new look is a change to this file.
 */

import { disc, fill, type Brush } from '../places/sheet.js';
import { INK, PAPER } from '../ui/paper.js';

/** Enamel is the paper of the street signs, as a number for what is not painted but built. */
export const ENAMEL_HEX = Number.parseInt(PAPER.slice(1), 16);

export const COMPANY_MARKS = Object.freeze([
  'ring',
  'halves',
  'bars',
  'peak',
  'waves',
  'chevrons',
  'petals',
  'steps',
  'sun',
  'hourglass',
  'diamond',
  'dots',
] as const);
/** `house` is the player's own, and no company has it. */
export type DoorMark = (typeof COMPANY_MARKS)[number] | 'house';

/** Always the same one for the same building. */
export function markOf(id: string): DoorMark {
  let sum = 7;
  for (let i = 0; i < id.length; i += 1) sum = (Math.imul(sum, 31) + id.charCodeAt(i)) >>> 0;
  return COMPANY_MARKS[sum % COMPANY_MARKS.length] ?? 'ring';
}

const DEEP = Object.freeze({ least: 0.42, most: 0.6, dark: 0.32, light: 0.42 });

/**
 * The colour of a company, for outdoors. In an office it is a quiet one and may be nearly grey;
 * on a street of painted houses that is a door nobody sees.
 */
export function streetColour(colour: string): number {
  const hex = Number.parseInt(colour.replace('#', ''), 16);
  const [r, g, b] = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((part) => part / 255);
  const [red, green, blue] = [r ?? 0, g ?? 0, b ?? 0];
  const most = Math.max(red, green, blue);
  const least = Math.min(red, green, blue);
  const spread = most - least;
  const middle = (most + least) / 2;
  let hue = 0;
  if (spread > 0) {
    if (most === red) hue = ((green - blue) / spread + 6) % 6;
    else if (most === green) hue = (blue - red) / spread + 2;
    else hue = (red - green) / spread + 4;
  }
  const full = spread === 0 ? 0 : spread / (1 - Math.abs(2 * middle - 1));
  const depth = Math.min(DEEP.most, Math.max(DEEP.least, full * 1.7));
  const light = Math.min(DEEP.light, Math.max(DEEP.dark, middle));
  const reach = depth * Math.min(light, 1 - light);
  const part = (n: number): number => {
    const k = (n + hue * 2) % 12;
    return Math.round(255 * (light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return (part(0) << 16) | (part(8) << 8) | part(4);
}

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/** A closed shape from corners, in a square from -50 to 50. */
function shape(c: Brush, points: readonly (readonly [number, number])[]): void {
  c.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  });
  c.closePath();
  c.fill();
}

function half(c: Brush, x: number, y: number, r: number, from: number): void {
  c.beginPath();
  c.arc(x, y, r, from, from + Math.PI);
  c.closePath();
  c.fill();
}

/** Every shape is one or a few big pieces: it has to be told from the next at sixty metres. */
const DRAW: Readonly<Record<DoorMark, (c: Brush, behind: string) => void>> = Object.freeze({
  ring: (c, behind) => {
    disc(c, PAPER, 0, 0, 46);
    disc(c, behind, 0, 0, 21);
  },
  halves: (c) => {
    half(c, 0, -4, 42, Math.PI);
    half(c, 0, 4, 42, 0);
  },
  bars: (c) => {
    [38, 62, 90].forEach((tall, i) => {
      c.fillRect(-45 + i * 33, 45 - tall, 24, tall);
    });
  },
  peak: (c, behind) => {
    shape(c, [
      [0, -46],
      [50, 42],
      [-50, 42],
    ]);
    disc(c, behind, 0, 14, 15);
  },
  waves: (c) => {
    c.lineWidth = 17;
    c.strokeStyle = PAPER;
    for (const y of [-28, 2, 32]) {
      c.beginPath();
      c.moveTo(-48, y);
      c.bezierCurveTo(-24, y - 28, -24, y - 28, 0, y);
      c.bezierCurveTo(24, y + 28, 24, y + 28, 48, y);
      c.stroke();
    }
  },
  chevrons: (c) => {
    for (const x of [-44, 2]) {
      shape(c, [
        [x, -44],
        [x + 20, -44],
        [x + 46, 0],
        [x + 20, 44],
        [x, 44],
        [x + 24, 0],
      ]);
    }
  },
  petals: (c) => {
    for (const [x, y] of [
      [-23, -23],
      [23, -23],
      [-23, 23],
      [23, 23],
    ] as const) {
      disc(c, PAPER, x, y, 21.5);
    }
  },
  steps: (c) => {
    shape(c, [
      [-46, 44],
      [-46, 14],
      [-16, 14],
      [-16, -15],
      [15, -15],
      [15, -44],
      [46, -44],
      [46, 44],
    ]);
  },
  sun: (c) => {
    half(c, 0, 26, 34, Math.PI);
    c.fillRect(-48, 34, 96, 12);
    for (let i = 0; i < 5; i += 1) {
      c.save();
      c.translate(0, 26);
      c.rotate(((i - 2) * Math.PI) / 5);
      c.fillRect(-5.5, -68, 11, 23);
      c.restore();
    }
  },
  hourglass: (c) => {
    shape(c, [
      [-42, -46],
      [42, -46],
      [0, 4],
    ]);
    shape(c, [
      [0, -4],
      [42, 46],
      [-42, 46],
    ]);
  },
  diamond: (c, behind) => {
    shape(c, [
      [0, -50],
      [50, 0],
      [0, 50],
      [-50, 0],
    ]);
    c.fillStyle = behind;
    c.fillRect(-14, -14, 28, 28);
  },
  dots: (c) => {
    for (const x of [-31, 0, 31]) {
      for (const y of [-31, 0, 31]) disc(c, PAPER, x, y, 12.5);
    }
  },
  house: (c, behind) => {
    shape(c, [
      [0, -50],
      [52, -4],
      [36, -4],
      [36, 46],
      [-36, 46],
      [-36, -4],
      [-52, -4],
    ]);
    c.fillStyle = behind;
    c.fillRect(-11, 10, 22, 36);
  },
});

/** The plate across the pavement: the company's colour, and its shape as big as it goes. */
export function paintMark(c: Brush, w: number, h: number, mark: DoorMark, hex: number): void {
  const colour = css(hex);
  fill(c, PAPER, 0, 0, w, h);
  fill(c, colour, 9, 9, w - 18, h - 18);
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(w / 146, w / 146);
  c.fillStyle = PAPER;
  DRAW[mark](c, colour);
  c.restore();
}

/** Along the edge of the roof. After dark a bright plate would swallow the letters on it. */
export const NAME_PAINT = Object.freeze({
  day: Object.freeze({ plate: PAPER, letters: INK }),
  night: Object.freeze({ plate: INK, letters: PAPER }),
});

/** What there is to see through the glass: a lit room, with a way on at the back of it. */
export function paintInside(c: Brush, w: number, h: number): void {
  const floorY = h * 0.72;
  const wall = c.createRadialGradient(w / 2, h * 0.3, 8, w / 2, h * 0.3, w * 0.62);
  wall.addColorStop(0, '#fff0c4');
  wall.addColorStop(0.55, '#ffd48a');
  wall.addColorStop(1, '#e79c4e');
  c.fillStyle = wall;
  c.fillRect(0, 0, w, h);
  const floor = c.createLinearGradient(0, floorY, 0, h);
  floor.addColorStop(0, '#c98a4c');
  floor.addColorStop(1, '#f0c07a');
  c.fillStyle = floor;
  c.fillRect(0, floorY, w, h - floorY);
  // The elevator, straight ahead and so in the glass of the door.
  fill(c, '#8b5a34', w / 2 - 25, h * 0.3, 50, floorY - h * 0.3);
  fill(c, '#f3dcae', w / 2 - 21, h * 0.33, 20, floorY - h * 0.33);
  fill(c, '#f3dcae', w / 2 + 1, h * 0.33, 20, floorY - h * 0.33);
  // A desk on one side with somebody behind it, and a plant on the other.
  const desk = w * 0.17;
  disc(c, '#7a4a33', desk, h * 0.45, 10);
  fill(c, '#2f6f74', desk - 14, h * 0.5, 28, 34);
  fill(c, '#8b5a34', desk - 36, h * 0.6, 72, floorY - h * 0.6 + 8);
  fill(c, PAPER, desk - 38, h * 0.58, 76, 6);
  const plant = w * 0.84;
  for (const [x, y, r] of [
    [-13, 0, 15],
    [12, -4, 16],
    [0, -22, 17],
  ] as const) {
    disc(c, '#3c7a4a', plant + x, h * 0.55 + y, r);
  }
  fill(c, '#b4532f', plant - 12, h * 0.62, 24, floorY - h * 0.62 + 8);
  for (const x of [0.17, 0.5, 0.84]) {
    fill(c, '#8b5a34', w * x - 1, 0, 2, h * 0.1);
    disc(c, '#fffaf0', w * x, h * 0.15, 13);
  }
}
