/**
 * The names of the streets on a map: along their streets, never upside down, never on one another.
 *
 * Nothing is kept from one picture to the next. Each name has places of its own on its street,
 * which are the same in every picture of that zoom, so the map can be dragged about without a name
 * jumping, and going closer puts more of them between the ones that were there.
 */

import { FONT } from '../ui/map-look.js';
import { mapScreenX, mapScreenY, type MapView } from '../ui/map-view.js';
import { BRIDGE, INK, INK_SOFT } from '../ui/paper.js';

import { paintShield } from './shields.js';
import type { Street, StreetBook, StreetLine, StreetSize } from './street-book.js';

/** Part of the canvas, in its own pixels. */
export interface MapBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** How many metres a CSS pixel may be for a street of a size to have its name on the map. */
const SHOWN_TO_M: Readonly<Record<StreetSize, number>> = Object.freeze({
  1: 60,
  2: 8.5,
  3: 6.5,
  4: 5.2,
  5: 2.3,
  6: 0.8,
});
const LETTERS_PX: Readonly<Record<StreetSize, number>> = Object.freeze({
  1: 13,
  2: 13,
  3: 12.5,
  4: 12.5,
  5: 11,
  6: 10,
});
/** Closer than this there is room to write larger. */
const CLOSE_M = 0.6;
const CLOSER = 1.18;
/** Between two of the same name, and at least between the two sides of a divided street. */
const APART_PX = 460;
const LEAST_APART_PX = 210;
const SHIELD_PX = 23;
/** Around the picture, so that what comes into it has settled who gives way to whom. */
const MARGIN_PX = 160;
/** How far a straight name may leave its bent street. */
const BEND_PX = 4;
/** Beside its place, in parts of the way to the next one, where that is taken. */
const ASIDE: readonly number[] = Object.freeze([0, 0.22, -0.22]);
const MOST_NAMES = 150;
/** Of the grid that remembers what is taken, in CSS pixels. */
const CELL_PX = 7;
/**
 * Leaning less than this off the upright, a name reads downwards whichever way its street leans,
 * as those of the city's grid do, which leans a little further. Side by side they have to agree.
 */
const UPRIGHT = 0.04;

/**
 * The browser draws every letter anew for every angle it is asked for, and the streets have
 * hundreds, some of which change with the zoom. This far apart nobody sees that they are steps,
 * and the first zoom of a map no longer drops one frame in ten.
 */
const ANGLE_STEP = Math.PI / 90;

/** The way a name lies on a line that runs so: never upside down. */
export function readingAngle(dx: number, dy: number): number {
  const long = Math.hypot(dx, dy) || 1;
  const isBack = Math.abs(dx / long) < UPRIGHT ? dy < 0 : dx < 0;
  const angle = isBack ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx);
  return Math.round(angle / ANGLE_STEP) * ANGLE_STEP;
}

interface Drawn {
  readonly street: Street;
  readonly line: StreetLine;
  readonly lengthM: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The widest first and the longest first, so the same ones win everywhere. */
function drawnOf(book: StreetBook): readonly Drawn[] {
  const lengths = new Map<Street, number>();
  const all = book.streets.flatMap((street) =>
    street.lines.map((line): Drawn => {
      const { points } = line;
      let [lengthM, minX, maxX, minZ, maxZ] = [0, Infinity, -Infinity, Infinity, -Infinity];
      for (let i = 0; i < points.length; i += 2) {
        const [x, z] = [points[i] ?? 0, points[i + 1] ?? 0];
        if (i > 0) lengthM += Math.hypot(x - (points[i - 2] ?? 0), z - (points[i - 1] ?? 0));
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
      lengths.set(street, (lengths.get(street) ?? 0) + lengthM);
      return { street, line, lengthM, minX, maxX, minZ, maxZ };
    }),
  );
  return all.sort(
    (a, b) =>
      a.street.size - b.street.size ||
      (lengths.get(b.street) ?? 0) - (lengths.get(a.street) ?? 0) ||
      a.street.name.localeCompare(b.street.name) ||
      b.lengthM - a.lengthM,
  );
}

const orders = new WeakMap<StreetBook, readonly Drawn[]>();

function pointOn({ points }: StreetLine, alongM: number, out: { x: number; z: number }): void {
  let left = alongM;
  for (let i = 2; i < points.length; i += 2) {
    const [ax, az] = [points[i - 2] ?? 0, points[i - 1] ?? 0];
    const [bx, bz] = [points[i] ?? 0, points[i + 1] ?? 0];
    const long = Math.hypot(bx - ax, bz - az);
    if (left <= long || i + 2 >= points.length) {
      const t = long === 0 ? 0 : Math.min(1, left / long);
      out.x = ax + (bx - ax) * t;
      out.z = az + (bz - az) * t;
      return;
    }
    left -= long;
  }
}

/** Which parts of the picture are written on. */
function createTaken(width: number, height: number, cell: number, margin: number) {
  const cols = Math.ceil((width + margin * 2) / cell);
  const rows = Math.ceil((height + margin * 2) / cell);
  const cells = new Uint8Array(cols * rows);
  const at = (x: number, y: number): number => {
    const col = Math.floor((x + margin) / cell);
    const row = Math.floor((y + margin) / cell);
    return col < 0 || row < 0 || col >= cols || row >= rows ? -1 : row * cols + col;
  };
  /** The cells under a strip that lies at an angle. */
  function* under(x: number, y: number, angle: number, wide: number, high: number) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const across = Math.max(1, Math.ceil(wide / (cell * 0.8)));
    const down = Math.max(1, Math.ceil(high / (cell * 0.8)));
    for (let i = 0; i <= across; i += 1) {
      const u = (i / across - 0.5) * wide;
      for (let j = 0; j <= down; j += 1) {
        const v = (j / down - 0.5) * high;
        yield at(x + u * cos - v * sin, y + u * sin + v * cos);
      }
    }
  }
  return {
    isFree(x: number, y: number, angle: number, wide: number, high: number): boolean {
      for (const i of under(x, y, angle, wide, high)) if (cells[i] === 1) return false;
      return true;
    },
    take(x: number, y: number, angle: number, wide: number, high: number): void {
      for (const i of under(x, y, angle, wide, high)) if (i >= 0) cells[i] = 1;
    },
  };
}

const widths = new Map<string, number>();
/** Of a name written ten pixels high. */
function widthOf(ctx: CanvasRenderingContext2D, name: string): number {
  let width = widths.get(name);
  if (width === undefined) {
    ctx.font = `650 10px ${FONT}`;
    width = ctx.measureText(name).width;
    widths.set(name, width);
  }
  return width;
}

/** The street somebody is on, under all the names. */
export function paintCurrentStreet(
  ctx: CanvasRenderingContext2D,
  view: MapView,
  ratio: number,
  book: StreetBook,
  current: string | null,
): void {
  const street = book.streets.find(({ name }) => name === current);
  if (street === undefined) return;
  ctx.save();
  ctx.beginPath();
  for (const { points } of street.lines) {
    for (let i = 0; i < points.length; i += 2) {
      const [x, y] = [mapScreenX(view, points[i] ?? 0), mapScreenY(view, points[i + 1] ?? 0)];
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = BRIDGE;
  ctx.lineWidth = Math.max(3.5 * ratio, 9 * view.scale);
  ctx.stroke();
  ctx.restore();
}

/** @param taken What is on the map already or will be drawn over it: names of places, and pins. */
export function paintStreetNames(
  ctx: CanvasRenderingContext2D,
  view: MapView,
  ratio: number,
  book: StreetBook,
  current: string | null,
  taken: readonly MapBox[],
): number {
  const { width, height } = ctx.canvas;
  /** Canvas pixels to a metre, and metres to a CSS pixel. */
  const { scale } = view;
  const perPx = ratio / scale;
  if (perPx > SHOWN_TO_M[1]) return 0;
  const margin = MARGIN_PX * ratio;
  const room = createTaken(width, height, CELL_PX * ratio, margin);
  for (const { left, right, top, bottom } of taken) {
    room.take((left + right) / 2, (top + bottom) / 2, 0, right - left, bottom - top);
  }
  let order = orders.get(book);
  if (order === undefined) orders.set(book, (order = drawnOf(book)));
  if (current !== null) {
    order = [
      ...order.filter(({ street }) => street.name === current),
      ...order.filter(({ street }) => street.name !== current),
    ];
  }
  // Doubled and halved, so that the places of one zoom are places of the next one too.
  const apartM = 2 ** Math.round(Math.log2(APART_PX * perPx));
  const larger = perPx < CLOSE_M ? CLOSER : 1;
  const written = new Map<string, { x: number; y: number }[]>();
  const [mid, from, to, quarter] = [
    { x: 0, z: 0 },
    { x: 0, z: 0 },
    { x: 0, z: 0 },
    { x: 0, z: 0 },
  ];
  let count = 0;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  /** True once it is written, or does not have to be. */
  function write({ street, line, lengthM }: Drawn, alongM: number): boolean {
    pointOn(line, alongM, mid);
    const [x, y] = [mapScreenX(view, mid.x), mapScreenY(view, mid.z)];
    if (x < -margin || y < -margin || x > width + margin || y > height + margin) return true;
    const same = written.get(street.name) ?? [];
    const apart = LEAST_APART_PX * ratio;
    if (same.some((other) => Math.hypot(other.x - x, other.y - y) < apart)) return true;
    const isSeen = x > -margin / 2 && y > -margin / 2 && x < width + margin / 2;
    if (street.isFreeway) {
      const size = SHIELD_PX * ratio;
      if (!room.isFree(x, y, 0, size * 1.2, size * 1.2)) return false;
      room.take(x, y, 0, size * 1.2, size * 1.2);
      if (isSeen) paintShield(ctx, street.name, x, y, size);
    } else {
      const isHere = street.name === current;
      const letters = (LETTERS_PX[line.size] * larger + (isHere ? 1 : 0)) * ratio;
      const wide = (widthOf(ctx, street.name) * letters) / 10;
      const half = (wide / 2 + 3 * ratio) / scale;
      if (alongM < half || alongM > lengthM - half) return false;
      pointOn(line, alongM - half, from);
      pointOn(line, alongM + half, to);
      const [dx, dz] = [to.x - from.x, to.z - from.z];
      const long = Math.hypot(dx, dz) || 1;
      const off = (at: { x: number; z: number }): number =>
        Math.abs(((at.x - from.x) * dz - (at.z - from.z) * dx) / long) * scale;
      const bend = BEND_PX * ratio;
      if (off(mid) > bend) return false;
      for (const part of [-0.5, 0.5]) {
        pointOn(line, alongM + half * part, quarter);
        if (off(quarter) > bend) return false;
      }
      const angle = readingAngle(dx, dz);
      const high = letters * (isHere ? 1.5 : 1.15);
      if (!room.isFree(x, y, angle, wide + 6 * ratio, high)) return false;
      room.take(x, y, angle, wide + 6 * ratio, high);
      if (isSeen) {
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        ctx.setTransform(cos, sin, -sin, cos, x, y);
        ctx.font = `${line.size < 5 || isHere ? '700' : '600'} ${letters.toFixed(1)}px ${FONT}`;
        if (isHere) {
          ctx.beginPath();
          ctx.roundRect(-wide / 2 - 6 * ratio, -high / 2, wide + 12 * ratio, high, 3.5 * ratio);
          ctx.fillStyle = '#fffdf8';
          ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.4 * ratio;
          ctx.stroke();
        } else {
          ctx.lineWidth = 3 * ratio;
          ctx.strokeStyle = 'rgba(255,252,244,.92)';
          ctx.strokeText(street.name, 0, 0);
        }
        ctx.fillStyle = isHere || line.size < 5 ? INK : INK_SOFT;
        ctx.fillText(street.name, 0, 0.5 * ratio);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    same.push({ x, y });
    written.set(street.name, same);
    count += 1;
    return true;
  }

  const [left, top] = [view.originX - margin / scale, view.originZ - margin / scale];
  const [right, bottom] = [
    left + (width + margin * 2) / scale,
    top + (height + margin * 2) / scale,
  ];
  for (const each of order) {
    if (count >= MOST_NAMES) break;
    if (each.minX > right || each.maxX < left || each.minZ > bottom || each.maxZ < top) continue;
    const isHere = each.street.name === current;
    if (perPx > SHOWN_TO_M[isHere ? 2 : each.line.size]) continue;
    // From the middle of the street outwards, both ways.
    const most = Math.floor(each.lengthM / 2 / apartM);
    for (let k = -most; k <= most; k += 1) {
      const alongM = each.lengthM / 2 + k * apartM;
      ASIDE.some((aside) => {
        const at = alongM + aside * apartM;
        return at > 0 && at < each.lengthM && write(each, at);
      });
    }
  }
  ctx.restore();
  return count;
}
