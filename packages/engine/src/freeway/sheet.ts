/**
 * The one picture round the freeways: the green signs, the wire of the fences and what people have
 * painted on the walls. Everything that is cut from it goes into one draw (`./spans.ts`).
 */

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  MeshLambertMaterial,
  SRGBColorSpace,
} from 'three';

import { deviceProfile } from '../render/device-profile.js';
import { forgetPainting } from '../render/let-go.js';
import type { Point } from '../bridge/steel.js';

const CELL = Object.freeze({ wide: 512, high: 256 });
const COLS = 3;
const ROWS = 8;
const EDGE_PX = 2;

/** Of a guide sign with an exit number over it, the whole cell. */
export const TAB_PX = 54;
export const PANEL_PX = Object.freeze({ wide: CELL.wide, high: CELL.high - TAB_PX });
export const PX_A_METRE = 78;

const GREEN = '#0a6b46';
const WHITE = '#f5f6f1';
const YELLOW = '#f2b91d';
const BLACK = '#17181a';
const FONT = "'Helvetica Neue','Arial Nova',Arial,'Segoe UI',system-ui,sans-serif";

type Shield = { readonly road: string; readonly way: string; readonly isUs?: boolean };
interface GuideSign {
  readonly tab?: string;
  readonly shield?: Shield;
  readonly lines: readonly string[];
  /** Where the arrow points, or how many of them point down at the lanes. */
  readonly arrow?: 'right' | 'left' | 1 | 2;
  readonly isYellow?: boolean;
}

/** What the signs say, as they do there. */
export const GUIDES = Object.freeze({
  bridge: { shield: { road: '80', way: 'EAST' }, lines: ['Bay Bridge', 'Oakland'], arrow: 2 },
  golden: { shield: { road: '101', way: 'NORTH', isUs: true }, lines: ['Golden Gate', 'Bridge'], arrow: 'left' }, // prettier-ignore
  seventh: { tab: 'EXIT 1', lines: ['Seventh St'], arrow: 'right' },
  fourth: { tab: 'EXIT 2', lines: ['Fourth St', 'Embarcadero'], arrow: 'right' },
  fifth: { tab: 'EXIT 2A', lines: ['Fifth St'], arrow: 'right' },
  ninth: { tab: 'EXIT 1C', lines: ['Ninth St', 'Civic Center'], arrow: 'right' },
  sanJose: { shield: { road: '101', way: 'SOUTH', isUs: true }, lines: ['San Jose'], arrow: 2 },
  sixth: { tab: 'EXIT 57', lines: ['6th St'], arrow: 'left' },
  king: { shield: { road: '280', way: 'NORTH' }, lines: ['King Street'], arrow: 2 },
  duboce: { tab: 'EXIT 434A', lines: ['Duboce Ave', 'Mission St'], arrow: 'right' },
  octavia: { tab: 'EXIT 434B', lines: ['Octavia Blvd', 'Fell St'], arrow: 1 },
  daly: { shield: { road: '280', way: 'SOUTH' }, lines: ['Daly City'], arrow: 2 },
  island: { tab: 'EXIT 4', lines: ['Treasure Island', 'Yerba Buena Is'] },
  oaklandShut: { lines: ['OAKLAND', 'STILL DIGGING'], isYellow: true },
  vista: { lines: ['Vista Point'], arrow: 'right' },
  city: { shield: { road: '80', way: 'WEST' }, lines: ['San Francisco'], arrow: 2 },
  ends: { lines: ['FREEWAY ENDS', '1/4 MILE'], isYellow: true },
} satisfies Record<string, GuideSign>);
export type GuideName = keyof typeof GUIDES;

const GUIDE_NAMES = Object.keys(GUIDES) as GuideName[];
/** Cells after those of the guides. */
const WIRE = GUIDE_NAMES.length;
const SMALL = WIRE + 1;
const MURAL = SMALL + 1;
export const MURALS = 5;
/** Metres that a piece of the wire is across. The cell has one bay of a fence. */
const WIRE_PX = 14;

const ENTRANCES = ['80 EAST', '80 WEST', '101 SOUTH', '280 SOUTH'] as const;
export type Entrance = (typeof ENTRANCES)[number];

/** A piece of the picture: left, bottom, right and top. */
export type Cut = readonly [number, number, number, number];

function cut(cell: number, x = 0, y = 0, wide: number = CELL.wide, high: number = CELL.high): Cut {
  const left = (cell % COLS) * CELL.wide + x;
  const top = Math.floor(cell / COLS) * CELL.high + y;
  const [w, h] = [COLS * CELL.wide, ROWS * CELL.high];
  const e = EDGE_PX;
  return [(left + e) / w, 1 - (top + high - e) / h, (left + wide - e) / w, 1 - (top + e) / h];
}

export const guideCut = (name: GuideName): Cut =>
  cut(GUIDE_NAMES.indexOf(name), 0, TAB_PX, PANEL_PX.wide, PANEL_PX.high);
export const TAB_WIDE_PX = 176;
export const tabCut = (name: GuideName): Cut =>
  cut(GUIDE_NAMES.indexOf(name), CELL.wide - TAB_WIDE_PX, 0, TAB_WIDE_PX, TAB_PX);
export const hasTab = (name: GuideName): boolean => 'tab' in GUIDES[name];
export const WIRE_CUT: Cut = cut(WIRE);
export const entranceCut = (name: Entrance): Cut => cut(SMALL, ENTRANCES.indexOf(name) * 128, 0, 128, 160); // prettier-ignore
export const PARK_CUT: Cut = cut(SMALL, 0, 160, 96, 96);
export const PRICE_CUT: Cut = cut(SMALL, 96, 160, 200, 96);
export const muralCut = (n: number): Cut => cut(MURAL + (n % MURALS));

type Ctx = CanvasRenderingContext2D;

function rounded(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

function plate(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  paint: string,
  ink: string,
): void {
  // prettier-ignore
  c.fillStyle = paint;
  c.fillRect(x, y, w, h);
  c.strokeStyle = ink;
  c.lineWidth = 5;
  rounded(c, x + 7, y + 7, w - 14, h - 14, 16);
  c.stroke();
}

function shieldOn(c: Ctx, x: number, y: number, high: number, { road, isUs }: Shield): void {
  const wide = high * (road.length > 2 ? 1.22 : 1.02);
  c.save();
  c.translate(x, y);
  const outline = (inPx: number): void => {
    const [w, h] = [wide - inPx * 2, high - inPx * 2];
    c.beginPath();
    c.moveTo(inPx + w * 0.12, inPx);
    c.quadraticCurveTo(inPx + w * 0.5, inPx + h * 0.12, inPx + w * 0.88, inPx);
    c.bezierCurveTo(inPx + w * 1.06, inPx + h * 0.28, inPx + w * 1.06, inPx + h * 0.72, inPx + w * 0.5, inPx + h); // prettier-ignore
    c.bezierCurveTo(inPx - w * 0.06, inPx + h * 0.72, inPx - w * 0.06, inPx + h * 0.28, inPx + w * 0.12, inPx); // prettier-ignore
    c.closePath();
  };
  c.fillStyle = WHITE;
  outline(0);
  c.fill();
  c.save();
  outline(high * 0.035);
  c.clip();
  if (isUs === true) {
    c.fillStyle = WHITE;
    c.fillRect(0, 0, wide, high);
    c.strokeStyle = BLACK;
    c.lineWidth = high * 0.05;
    outline(high * 0.05);
    c.stroke();
  } else {
    c.fillStyle = '#2a4f9c';
    c.fillRect(0, 0, wide, high);
    c.fillStyle = '#b3282f';
    c.fillRect(0, 0, wide, high * 0.26);
    c.fillStyle = WHITE;
    c.fillRect(0, high * 0.26, wide, high * 0.035);
  }
  c.restore();
  c.fillStyle = isUs === true ? BLACK : WHITE;
  c.font = `700 ${high * (road.length > 2 ? 0.48 : 0.56)}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(road, wide / 2, high * (isUs === true ? 0.52 : 0.58));
  c.restore();
}

function arrowAt(c: Ctx, x: number, y: number, turnRad: number, px: number, ink: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(turnRad);
  c.fillStyle = ink;
  c.beginPath();
  for (const [ax, ay] of [[-0.13, 0.5], [-0.13, -0.05], [-0.4, 0.16], [-0.4, -0.1], [0, -0.5], [0.4, -0.1], [0.4, 0.16], [0.13, -0.05], [0.13, 0.5]] as const) c.lineTo(ax * px, ay * px); // prettier-ignore
  c.closePath();
  c.fill();
  c.restore();
}

function guide(c: Ctx, sign: GuideSign): void {
  const { tab, shield, lines, arrow, isYellow } = sign;
  const [paint, ink] = isYellow === true ? [YELLOW, BLACK] : [GREEN, WHITE];
  const { wide, high } = PANEL_PX;
  if (tab !== undefined) {
    plate(c, CELL.wide - TAB_WIDE_PX, 0, TAB_WIDE_PX, TAB_PX, paint, ink);
    c.fillStyle = ink;
    c.font = `700 32px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(tab, CELL.wide - TAB_WIDE_PX / 2, TAB_PX / 2 + 2);
  }
  c.save();
  c.translate(0, TAB_PX);
  plate(c, 0, 0, wide, high, paint, ink);
  let left = 26;
  const isDown = typeof arrow === 'number';
  const bottom = isDown ? high - 52 : high - 14;
  if (shield !== undefined) {
    const px = Math.min(112, bottom - 44);
    shieldOn(c, left, 18, px, shield);
    c.fillStyle = ink;
    c.font = `700 25px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const middle = left + (px * (shield.road.length > 2 ? 1.22 : 1.02)) / 2;
    c.fillText(shield.way, middle, 18 + px + 24);
    left += px * 1.22 + 22;
  }
  const right = arrow === 'right' ? wide - 104 : wide - 22;
  if (arrow === 'left') left += shield === undefined ? 82 : 0;
  let px = lines.length > 1 ? 58 : 68;
  const width = (): number => {
    c.font = `700 ${px}px ${FONT}`;
    return Math.max(...lines.map((line) => c.measureText(line).width));
  };
  while (width() > right - left && px > 20) px -= 2;
  c.fillStyle = ink;
  c.textAlign = shield === undefined ? 'center' : 'left';
  c.textBaseline = 'middle';
  const x = shield === undefined ? (left + right) / 2 : left;
  lines.forEach((line, n) =>
    c.fillText(line, x, 8 + (bottom / (lines.length + 0.12)) * (n + 0.58)),
  );
  if (arrow === 'right') arrowAt(c, wide - 62, high / 2, Math.PI / 4, 92, ink);
  if (arrow === 'left' && shield === undefined) arrowAt(c, 62, high / 2, -Math.PI / 4, 92, ink);
  if (arrow === 'left' && shield !== undefined) arrowAt(c, wide - 54, high - 46, -Math.PI / 4, 58, ink); // prettier-ignore
  if (typeof arrow === 'number') {
    for (let n = 0; n < arrow; n += 1) arrowAt(c, (wide * (n + 0.5)) / arrow, high - 34, Math.PI, 44, ink); // prettier-ignore
  }
  c.restore();
}

/** Diamonds of wire, drawn thicker than they are, or nothing of them would be left, and the rails. */
function wire(c: Ctx): void {
  c.strokeStyle = '#8b9193';
  c.lineWidth = 2.1;
  c.beginPath();
  for (let x = -CELL.high; x < CELL.wide + CELL.high; x += WIRE_PX) {
    c.moveTo(x, 0);
    c.lineTo(x + CELL.high, CELL.high);
    c.moveTo(x, 0);
    c.lineTo(x - CELL.high, CELL.high);
  }
  c.stroke();
  for (const [y, high] of [
    [0, 9],
    [CELL.high - 7, 7],
  ] as const) {
    c.fillStyle = '#80878a';
    c.fillRect(0, y, CELL.wide, high);
    c.fillStyle = '#a3a9ab';
    c.fillRect(0, y, CELL.wide, high * 0.35);
  }
}

function small(c: Ctx): void {
  ENTRANCES.forEach((name, n) => {
    const [road = '', way = ''] = name.split(' ');
    c.save();
    c.translate(n * 128, 0);
    c.fillStyle = GREEN;
    c.fillRect(0, 0, 128, 160);
    c.fillStyle = WHITE;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 21px ${FONT}`;
    c.fillText('FREEWAY', 64, 18);
    c.fillText('ENTRANCE', 64, 39);
    shieldOn(c, road.length > 2 ? 21 : 29, 54, 70, { road, way, isUs: road === '101' });
    c.fillStyle = WHITE;
    c.font = `700 21px ${FONT}`;
    c.fillText(way, 64, 144);
    c.restore();
  });
  c.save();
  c.translate(0, 160);
  c.fillStyle = '#2458a6';
  c.fillRect(0, 0, 96, 96);
  c.fillStyle = WHITE;
  c.font = `700 78px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('P', 48, 52);
  c.translate(96, 0);
  c.fillStyle = '#f4efe0';
  c.fillRect(0, 0, 200, 96);
  c.fillStyle = '#b3282f';
  c.fillRect(0, 0, 200, 34);
  c.fillStyle = WHITE;
  c.font = `700 24px ${FONT}`;
  c.fillText('ALL DAY', 100, 19);
  c.fillStyle = BLACK;
  c.font = `700 50px ${FONT}`;
  c.fillText('$38', 100, 67);
  c.restore();
}

/** What is on the walls. Large and flat, as one paints with a roller in a night. */
const murals: readonly ((c: Ctx, w: number, h: number) => void)[] = [
  // The hills with the sun going down behind them.
  (c, w, h) => {
    ['#1f3b63', '#33598a', '#e27d4e', '#f1a552', '#f6c667'].forEach((ink, n) => {
      c.fillStyle = ink;
      c.fillRect(0, (h * n) / 6, w, h);
    });
    c.fillStyle = '#fbe9b7';
    c.beginPath();
    c.arc(w * 0.62, h * 0.6, h * 0.24, 0, Math.PI * 2);
    c.fill();
    const hills: readonly (readonly [string, number, number, number])[] = [
      ['#7b4a78', 0.62, 0.13, 1.4],
      ['#4a3b6e', 0.74, 0.1, 2.7],
      ['#1d2a4d', 0.87, 0.07, 4.9],
    ];
    for (const [ink, y, high, f] of hills) {
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) c.lineTo(x, h * (y + high * Math.sin((x / w) * 6.3 * f + f)));
      c.lineTo(w, h);
      c.fill();
    }
  },
  // Poppies.
  (c, w, h) => {
    c.fillStyle = '#2f8f95';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2a7d86';
    for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 32, h);
    for (let n = 0; n < 9; n += 1) {
      const [x, y, r] = [w * (0.06 + n * 0.112), h * (0.34 + 0.2 * Math.sin(n * 2.4)), h * (0.15 + 0.05 * Math.cos(n * 1.7))]; // prettier-ignore
      c.strokeStyle = '#174f4c';
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 18 * Math.sin(n), h * 0.7, x + 6, h);
      c.stroke();
      for (let k = 0; k < 4; k += 1) {
        const turn = (k / 4) * Math.PI * 2 + n;
        c.fillStyle = k % 2 === 0 ? '#ef7d2d' : '#f59a34';
        c.beginPath();
        c.ellipse(x + Math.cos(turn) * r * 0.48, y + Math.sin(turn) * r * 0.48, r * 0.72, r * 0.5, turn, 0, Math.PI * 2); // prettier-ignore
        c.fill();
      }
      c.fillStyle = '#ffd35a';
      c.beginPath();
      c.arc(x, y, r * 0.22, 0, Math.PI * 2);
      c.fill();
    }
  },
  // Triangles.
  (c, w, h) => {
    const inks = ['#e4572e', '#f3a712', '#2e86ab', '#0f4c5c', '#f6f1e3', '#a23b72'];
    const step = h / 2;
    for (let row = 0; row < 2; row += 1) {
      for (let n = -1; n * step * 0.5 < w; n += 1) {
        c.fillStyle = inks[(n * 5 + row * 3 + 12) % inks.length] ?? '#fff';
        const isUp = (n + row) % 2 === 0;
        const [x, y] = [n * step * 0.5, row * step];
        c.beginPath();
        c.moveTo(x, isUp ? y + step : y);
        c.lineTo(x + step, isUp ? y + step : y);
        c.lineTo(x + step / 2, isUp ? y : y + step);
        c.fill();
      }
    }
  },
  // Waves, and who looks out of them.
  (c, w, h) => {
    c.fillStyle = '#f4d9a8';
    c.fillRect(0, 0, w, h);
    ['#9cc9c4', '#4f9ea6', '#22677f', '#143f5c'].forEach((ink, n) => {
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) c.lineTo(x, h * (0.3 + n * 0.17) - Math.abs(Math.sin((x / w) * Math.PI * (5 + n) + n)) * h * 0.13); // prettier-ignore
      c.lineTo(w, h);
      c.fill();
      if (n !== 1) return;
      for (const x of [w * 0.24, w * 0.71]) {
        c.fillStyle = '#5a4335';
        c.beginPath();
        c.ellipse(x, h * 0.42, h * 0.11, h * 0.19, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#14100d';
        for (const side of [-1, 1]) {
          c.beginPath();
          c.arc(x + side * h * 0.045, h * 0.34, h * 0.016, 0, Math.PI * 2);
          c.fill();
        }
        c.beginPath();
        c.ellipse(x, h * 0.385, h * 0.026, h * 0.018, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#e9ddc8';
        c.lineWidth = 2;
        for (const side of [-1, 1]) for (const dy of [0, 8]) {
          c.beginPath();
          c.moveTo(x + side * h * 0.03, h * 0.4 + dy * 0.4);
          c.lineTo(x + side * h * 0.13, h * 0.39 + dy);
          c.stroke();
        } // prettier-ignore
      }
    });
  },
  // Large letters, and all of their shadow.
  (c, w, h) => {
    c.fillStyle = '#23233b';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#e8505b';
    for (let n = 0; n < 12; n += 1) {
      c.beginPath();
      c.moveTo(w / 2, h * 1.3);
      c.arc(w / 2, h * 1.3, w, Math.PI + (n / 12) * Math.PI, Math.PI + ((n + 0.5) / 12) * Math.PI);
      c.fill();
    }
    c.font = `900 ${h * 0.78}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#14b1ab';
    for (let n = 12; n > 0; n -= 2) c.fillText('SOMA', w / 2 + n, h * 0.54 + n, w * 0.94);
    c.fillStyle = '#f9d56e';
    c.fillText('SOMA', w / 2, h * 0.54, w * 0.94);
  },
];

export interface Sheet {
  readonly material: MeshLambertMaterial;
  /** How much of the night there is, for what throws the headlights back. */
  night(share: number): void;
  dispose(): void;
}

const NIGHT_GLOW = 0.42;

export function* createSheet(): Generator<void, Sheet, void> {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, deviceProfile().paintPx / (ROWS * CELL.high));
  canvas.width = COLS * CELL.wide * scale;
  canvas.height = ROWS * CELL.high * scale;
  const c = canvas.getContext('2d');
  if (c !== null) {
    c.scale(scale, scale);
    const on = (cell: number, draw: () => void): void => {
      c.save();
      c.beginPath();
      c.rect((cell % COLS) * CELL.wide, Math.floor(cell / COLS) * CELL.high, CELL.wide, CELL.high);
      c.clip();
      c.translate((cell % COLS) * CELL.wide, Math.floor(cell / COLS) * CELL.high);
      draw();
      c.restore();
    };
    for (const [n, name] of GUIDE_NAMES.entries()) {
      on(n, () => guide(c, GUIDES[name]));
      if (n % 4 === 0) yield;
    }
    on(WIRE, () => wire(c));
    on(SMALL, () => small(c));
    for (const [n, paint] of murals.entries()) {
      on(MURAL + n, () => paint(c, CELL.wide, CELL.high));
      yield;
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  forgetPainting(texture);
  const material = new MeshLambertMaterial({
    map: texture,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 0,
    // Of the wire nothing is left far off, and the posts are.
    alphaTest: 0.35,
    side: DoubleSide,
  });
  material.name = 'freeway-sheet';
  return {
    material,
    night(share): void {
      material.emissiveIntensity = share * NIGHT_GLOW;
    },
    dispose(): void {
      texture.dispose();
      material.dispose();
    },
  };
}

/** Collects pieces of the picture for one stretch. */
export class Paper {
  private readonly at: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly origin: Point) {}

  /** Bottom left, bottom right, top right, top left, as one stands before it. */
  put(a: Point, b: Point, c: Point, d: Point, [u0, v0, u1, v1]: Cut): void {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [wx, wy, wz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx] as const;
    const long = Math.hypot(...n) || 1;
    const first = this.at.length / 3;
    for (const p of [a, b, c, d]) {
      this.at.push(p[0] - this.origin[0], p[1] - this.origin[1], p[2] - this.origin[2]);
      this.normals.push(n[0] / long, n[1] / long, n[2] / long);
    }
    this.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  build(): BufferGeometry | null {
    if (this.index.length === 0) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(this.at), 3));
    geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(this.normals), 3));
    geometry.setAttribute('uv', new BufferAttribute(Float32Array.from(this.uvs), 2));
    geometry.setIndex(this.index);
    return geometry;
  }
}
