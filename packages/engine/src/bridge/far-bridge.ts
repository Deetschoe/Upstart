/**
 * The bridge from the rest of the city, and the lines of it from close by.
 *
 * Both are the strokes and lamps of `bay/far-shape.ts`: a line that is always turned to the eye and
 * never thinner than a pixel. That is what a rope a quarter of a kilometre long needs, and it is
 * the paint the far shore is painted with, so the bridge has the air and the fog of the hills
 * behind it. Seen from the city it is walls and strokes, some three thousand triangles in one
 * draw, and what one walks on takes the place of all of them (`./near-bridge.ts`).
 */

import { FAR, FarShape, type Point } from '../bay/far-shape.js';
import { ARCH, DECK, LAMPS, ROPES, SPAN, cableY, deckY, over } from './bridge-plan.js';

const ORANGE = 0xc4402c;
const DARK = 0x8f3325;
const CONCRETE = 0xb5ab99;
const BRICK = 0xa2553f;
const RED_LAMP = 0xff3a28;
const AMBER = 0xffb45e;
const GLOW = 0xd2542c;

/** A box along the bridge, with no floor to it: nobody is under there who sees this one. */
function box(
  shape: FarShape,
  [s0, s1]: readonly [number, number],
  [o0, o1]: readonly [number, number],
  [y0, y1]: readonly [number, number],
  hex: number,
  rises = 0,
): void {
  // A height of one says it stands well clear of the mist on the ground.
  const put = (s: number, off: number, y: number): number =>
    shape.corner(over(s, off, y), hex, FAR.land, 1);
  const face = (a: number, b: number, c: number, d: number): void => {
    shape.tri(a, b, c);
    shape.tri(a, c, d);
  };
  const ring = [[s0, o0], [s0, o1], [s1, o1], [s1, o0]] as const; // prettier-ignore
  const low = ring.map(([s, off]) => put(s, off, y0 + (s === s1 ? rises : 0)));
  const high = ring.map(([s, off]) => put(s, off, y1 + (s === s1 ? rises : 0)));
  for (let i = 0; i < 4; i += 1) {
    const next = (i + 1) % 4;
    face(low[i] ?? 0, low[next] ?? 0, high[next] ?? 0, high[i] ?? 0);
  }
  face(high[0] ?? 0, high[1] ?? 0, high[2] ?? 0, high[3] ?? 0);
}

function tower(shape: FarShape, s: number): void {
  for (const side of [-1, 1]) {
    for (const [y0, y1, along, across] of [
      [10, 66, 8, 4.9],
      [66, 114, 5.7, 3.3],
      [114, 152, 5.4, 3],
      [152, 187, 5, 2.75],
      [187, 227, 4.3, 2.4],
    ] as const) {
      const off = side * DECK.side;
      box(shape, [s - along, s + along], [off - across, off + across], [y0, y1], ORANGE);
    }
  }
  for (const [y0, y1] of [
    [13, 17],
    [38, 42],
    [108, 120],
    [147, 158],
    [182, 192],
    [212, 222],
  ] as const) {
    box(shape, [s - 3.4, s + 3.4], [-10.6, 10.6], [y0, y1], ORANGE);
  }
  for (const [y0, y1] of [
    [17, 38],
    [42, 60],
  ] as const) {
    shape.stroke(over(s, -9, y0), over(s, 9, y1), 2.2, ORANGE);
    shape.stroke(over(s, 9, y0), over(s, -9, y1), 2.2, ORANGE);
  }
  box(shape, [s - 10.5, s + 10.5], [-21, 21], [-2, 12], CONCRETE);
}

function cables(shape: FarShape, wideM: number, stepM: number): void {
  for (const side of [-1, 1]) {
    for (const [from, to] of [
      [SPAN.southEnd, SPAN.south],
      [SPAN.south, SPAN.north],
      [SPAN.north, SPAN.northEnd],
    ] as const) {
      const count = Math.round((to - from) / stepM);
      const at = (n: number): Point => {
        const s = from + ((to - from) * n) / count;
        return over(s, side * DECK.side, cableY(s) ?? 0);
      };
      shape.path(
        Array.from({ length: count + 1 }, (_, n) => at(n)),
        wideM,
        ORANGE,
      );
    }
  }
}

/** The red lamps on the towers, and small ones along the cables. */
function beacons(shape: FarShape): void {
  for (const s of [SPAN.south, SPAN.north]) {
    for (const side of [-1, 1]) {
      shape.lamp(over(s, side * DECK.side, 229), RED_LAMP, 2.6, 2.6);
      shape.lamp(over(s, side * DECK.side, 229), RED_LAMP, 1.2);
    }
  }
  for (let n = 1; n < 10; n += 1) {
    const s = (SPAN.north * n) / 10;
    shape.lamp(over(s, DECK.side, (cableY(s) ?? 0) + 1.5), RED_LAMP, 1.1);
  }
}

function lampLine(shape: FarShape, every: number, sizePx: number): void {
  LAMPS.forEach((s, i) => {
    if (i % every !== 0) return;
    for (const side of [-1, 1]) shape.lamp(over(s, side * 7.4, deckY(s) + 7.7), AMBER, sizePx);
  });
}

/**
 * The lights again, upside down in the water: they stand under it, the sea is painted behind
 * everything, and only where there is nothing but sea does one see them. Each is drawn out.
 */
function mirrored(shape: FarShape): void {
  for (const s of [SPAN.south, SPAN.north]) {
    for (const side of [-1, 1]) {
      for (let y = 14; y < 190; y += 7) {
        shape.glint(over(s, side * DECK.side, -y), GLOW, 4.4 - y / 70, 2.4 - y / 130);
      }
    }
  }
  LAMPS.forEach((s, i) => {
    if (s < SPAN.southEnd || i % 2 === 0) return;
    for (const long of [0.7, 0.8, 0.9, 1, 1.12, 1.26, 1.44]) {
      const size = 2.7 - Math.abs(long - 1) * 2.8;
      shape.glint(over(s, 7.4, -(deckY(s) + 7.7) * long), AMBER, size, 2.6);
    }
  });
}

/** What the rest of the city sees. */
export function farBridge(): FarShape {
  const shape = new FarShape();
  const stops = [-640, -480, SPAN.southEnd, 0, 214, 428, 642, 856, 1070, 1284, 1455, SPAN.northEnd, 1700]; // prettier-ignore
  stops.forEach((s, i) => {
    const next = stops[i + 1];
    if (next === undefined) return;
    const [y, rises] = [deckY(s), deckY(next) - deckY(s)];
    box(shape, [s, next], [-14, 14], [y - 1.6, y + 0.9], ORANGE, rises);
    for (const side of [-1, 1]) {
      const off = side * DECK.side;
      shape.stroke(over(s, off, y - 7.2), over(next, off, y + rises - 7.2), 1, DARK);
      const panels = Math.round((next - s) / 15.24);
      for (let n = 0; n < panels; n += 1) {
        const at = (k: number, up: number): Point =>
          over(s + ((next - s) * k) / panels, off, y + (rises * k) / panels + up);
        shape.stroke(at(n, -7.2), at(n + 0.5, -1.4), 0.6, DARK);
        shape.stroke(at(n + 0.5, -1.4), at(n + 1, -7.2), 0.6, DARK);
      }
    }
  });
  tower(shape, SPAN.south);
  tower(shape, SPAN.north);
  cables(shape, 1, 36);
  ROPES.forEach((s, i) => {
    if (i % 2 === 1) return;
    for (const side of [-1, 1]) {
      const off = side * DECK.side;
      shape.stroke(over(s, off, deckY(s)), over(s, off, cableY(s) ?? 0), 0.12, ORANGE);
    }
  });
  // The arch between its pylons, with the fort under it.
  for (const side of [-1, 1]) {
    const off = side * DECK.side;
    const at = (n: number): Point => {
      const t = n / 5 - 1;
      return over((ARCH.from + ARCH.to) / 2 + t * 47, off, 17 + 34 * (1 - t * t));
    };
    for (let n = 0; n < 10; n += 1) {
      shape.stroke(at(n), at(n + 1), 2.6, ORANGE);
      const [x, y, z] = at(n);
      if (n > 0) shape.stroke([x, y, z], [x, 59, z], 0.8, ORANGE);
    }
    for (const s of [ARCH.to + 5, ARCH.from - 6.5, SPAN.northEnd + 5]) {
      const [o0, o1] = side > 0 ? [14.1, 19.6] : [-19.6, -14.1];
      box(shape, [s - 5.1, s + 5.1], [o0, o1], [0, deckY(s) + 11], CONCRETE);
    }
  }
  box(shape, [-561, -461], [-21.8, 17.6], [0, 33], CONCRETE);
  box(shape, [-443, -368], [-34, 36], [0, 18.6], BRICK);
  for (const s of [-500, -540, -580, -612]) {
    for (const side of [-1, 1]) {
      shape.stroke(over(s, side * 12.7, 25), over(s, side * 12.7, deckY(s) - 7), 1.3, ORANGE);
    }
  }
  beacons(shape);
  lampLine(shape, 1, 2.4);
  mirrored(shape);
  return shape;
}

/** The ropes, the hand lines over the cables and the lamps, for whoever is on it. */
export function nearLines(): FarShape {
  const shape = new FarShape();
  for (const s of ROPES) {
    for (const side of [-1, 1]) {
      const off = side * (DECK.side + 0.05);
      const top = cableY(s) ?? 0;
      for (const by of [-0.24, 0.24]) {
        shape.stroke(over(s + by, off, deckY(s) - 1), over(s + by, off, top), 0.075, 0xb23a28);
      }
    }
  }
  for (const side of [-1, 1]) {
    for (const by of [-0.42, 0.42]) {
      for (const [from, to] of [
        [SPAN.southEnd, SPAN.south - 5],
        [SPAN.south + 5, SPAN.north - 5],
        [SPAN.north + 5, SPAN.northEnd],
      ] as const) {
        const count = Math.round((to - from) / 30);
        shape.path(
          Array.from({ length: count + 1 }, (_, n) => {
            const s = from + ((to - from) * n) / count;
            return over(s, side * DECK.side + by, (cableY(s) ?? 0) + 1.6);
          }),
          0.05,
          ORANGE,
        );
      }
    }
  }
  beacons(shape);
  lampLine(shape, 1, 3.3);
  mirrored(shape);
  return shape;
}
