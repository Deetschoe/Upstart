/**
 * What is on the walls and the screens of an office, drawn with flat pieces of colour: no picture
 * file, no second mesh. The same drawing does for a monitor and for a poster three metres wide.
 *
 * Coordinates are fractions of the picture: 0, 0 is its bottom left corner and 1, 1 its top right.
 */

import type { PlaceBuilder, Paint } from '../places/place-builder.js';

/** From one piece to the one on top of it: enough to tell them apart across thirty metres. */
const LAYER_M = 0.0012;

export interface ArtColours {
  readonly accent: number;
  readonly second: number;
  readonly random: () => number;
}

export interface Pen extends ArtColours {
  rect(x0: number, y0: number, x1: number, y1: number, hex: number): void;
  /** Round on the wall, whatever the shape of the picture. `r` is a fraction of its height. */
  disc(x: number, y: number, r: number, hex: number, sides?: number): void;
  line(x0: number, y0: number, x1: number, y1: number, thick: number, hex: number): void;
  tri(a: Dot, b: Dot, c: Dot, hex: number): void;
}
type Dot = readonly [number, number];

/** On whatever the builder is placed at: x along the picture, its bottom edge at y 0, facing +z. */
export function createPen(
  b: PlaceBuilder,
  w: number,
  h: number,
  colours: ArtColours,
  glow?: number,
): Pen {
  let z = 0;
  const paint = (hex: number): Paint => (glow === undefined ? { hex } : { hex, glow });
  const at = (x: number, y: number): readonly [number, number, number] => [(x - 0.5) * w, y * h, z];
  const { accent, second, random } = colours;
  return {
    accent,
    second,
    random,
    rect(x0, y0, x1, y1, hex): void {
      z += LAYER_M;
      b.quad(at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1), paint(hex));
    },
    disc(x, y, r, hex, sides = 10): void {
      z += LAYER_M;
      const rim = (i: number): readonly [number, number, number] => {
        const turn = (i / sides) * Math.PI * 2;
        return at(x + (Math.cos(turn) * r * h) / w, y + Math.sin(turn) * r);
      };
      for (let i = 1; i < sides - 1; i += 1) b.triangle(rim(0), rim(i), rim(i + 1), paint(hex));
    },
    line(x0, y0, x1, y1, thick, hex): void {
      z += LAYER_M;
      const [dx, dy] = [(x1 - x0) * w, (y1 - y0) * h];
      const long = Math.hypot(dx, dy) || 1;
      const [nx, ny] = [(-dy / long) * thick * 0.5 * (h / w), (dx / long) * thick * 0.5];
      b.quad(
        at(x0 - nx, y0 - ny),
        at(x1 - nx, y1 - ny),
        at(x1 + nx, y1 + ny),
        at(x0 + nx, y0 + ny),
        paint(hex),
      );
    },
    tri(one, two, three, hex): void {
      z += LAYER_M;
      b.triangle(at(...one), at(...two), at(...three), paint(hex));
    },
  };
}

const NIGHT = 0x1b2030;
const INK = 0x232a3a;
const PAPER = 0xf4f1e8;
const GREEN = 0x58c27a;
const RED = 0xe2584e;
const GOLD = 0xf0b83c;
const SKY = 0x9fd0e6;
const pick = (list: readonly number[], random: () => number): number =>
  list[Math.floor(random() * list.length)] ?? PAPER;
/** Off, but not black: most of what is on a wall is not on. */
const back = (pen: Pen, hex: number): void => {
  pen.rect(0, 0, 1, 1, hex);
};

export const ART = Object.freeze({
  code(p): void {
    back(p, NIGHT);
    p.rect(0, 0, 0.05, 1, INK);
    const hues = [p.accent, 0xdfe6f0, GREEN, p.second, 0x8fa3c4];
    for (let i = 0; i < 6; i += 1) {
      const from = 0.1 + (i % 3) * 0.07;
      const y = 0.83 - i * 0.14;
      p.rect(from, y, from + 0.18 + p.random() * 0.42, y + 0.06, hues[i % 5] ?? PAPER);
    }
  },
  terminal(p): void {
    back(p, 0x0f1418);
    for (let i = 0; i < 5; i += 1) {
      const y = 0.82 - i * 0.16;
      p.rect(0.06, y, 0.1, y + 0.06, GREEN);
      p.rect(0.13, y, 0.2 + p.random() * 0.6, y + 0.06, i === 3 ? RED : 0x7f9a8c);
    }
  },
  chart(p): void {
    back(p, INK);
    let before = 0.2 + p.random() * 0.2;
    for (let i = 0; i < 6; i += 1) {
      const high = 0.2 + i * 0.07 + p.random() * 0.2;
      p.rect(0.08 + i * 0.145, 0.1, 0.18 + i * 0.145, high, i % 2 === 0 ? p.accent : p.second);
      if (i > 0)
        p.line(0.13 + (i - 1) * 0.145, before, 0.13 + i * 0.145, high + 0.18, 0.03, PAPER);
      before = high + 0.18;
    }
  },
  pie(p): void {
    back(p, INK);
    p.disc(0.3, 0.52, 0.34, p.accent, 16);
    p.tri([0.3, 0.52], [0.3 + 0.18, 0.7], [0.3, 0.86], p.second);
    p.disc(0.3, 0.52, 0.16, INK, 12);
    for (let i = 0; i < 4; i += 1) {
      const y = 0.72 - i * 0.17;
      p.rect(0.62, y, 0.67, y + 0.08, i % 2 === 0 ? p.accent : p.second);
      p.rect(0.7, y + 0.01, 0.8 + p.random() * 0.14, y + 0.06, PAPER);
    }
  },
  map(p): void {
    back(p, 0xbcd8dc);
    p.rect(0, 0, 0.36, 0.7, 0xe7e2cf);
    p.rect(0.44, 0.25, 1, 1, 0xe7e2cf);
    p.rect(0.58, 0.55, 0.78, 0.82, 0xa9c98f);
    for (const y of [0.4, 0.88]) p.rect(0.44, y, 1, y + 0.03, PAPER);
    p.line(0.12, 0.12, 0.3, 0.52, 0.045, p.accent);
    p.line(0.3, 0.52, 0.86, 0.62, 0.045, p.accent);
    p.disc(0.12, 0.12, 0.06, p.second);
    p.disc(0.86, 0.66, 0.08, RED);
    p.disc(0.86, 0.66, 0.03, PAPER, 6);
  },
  chat(p): void {
    back(p, INK);
    p.rect(0, 0, 0.2, 1, NIGHT);
    for (let i = 0; i < 4; i += 1) {
      const y = 0.78 - i * 0.22;
      p.disc(0.1, y + 0.06, 0.06, i % 2 === 0 ? p.accent : p.second, 8);
      const isMine = i % 2 === 1;
      const long = 0.25 + p.random() * 0.3;
      const from = isMine ? 0.94 - long : 0.26;
      p.rect(from, y, from + long, y + 0.13, isMine ? p.accent : 0x46506a);
    }
  },
  /** Somebody is on their fourth life. */
  game(p): void {
    back(p, 0x2c2250);
    p.disc(0.8, 0.8, 0.09, GOLD, 8);
    p.rect(0, 0, 1, 0.14, 0x3f8f5c);
    p.rect(0.12, 0.34, 0.36, 0.41, p.accent);
    p.rect(0.5, 0.5, 0.74, 0.57, p.second);
    const hero = 0.18 + p.random() * 0.1;
    p.rect(hero, 0.41, hero + 0.05, 0.55, 0xf2d0b0);
    p.rect(hero, 0.49, hero + 0.05, 0.57, RED);
    for (const x of [0.54, 0.62, 0.7]) p.disc(x, 0.64, 0.028, GOLD, 6);
    p.rect(0.8, 0.14, 0.88, 0.28, 0x8a5fd0);
    for (const x of [0.05, 0.1, 0.15]) p.rect(x, 0.9, x + 0.03, 0.95, RED);
  },
  /** A crosshair and somebody who has not noticed it. */
  aim(p): void {
    back(p, 0x6fa7b8);
    p.rect(0, 0, 1, 0.42, 0x8a7a58);
    p.rect(0.1, 0.36, 0.3, 0.74, 0x6a5a48);
    p.rect(0.62, 0.36, 0.68, 0.56, p.accent);
    p.disc(0.65, 0.6, 0.045, 0xf2d0b0, 8);
    p.rect(0.48, 0.505, 0.52, 0.52, PAPER);
    p.rect(0.495, 0.46, 0.505, 0.56, PAPER);
    p.rect(0.72, 0, 0.84, 0.22, 0x33363d);
    p.rect(0.04, 0.06, 0.28, 0.1, GREEN);
  },
  picture(p): void {
    back(p, SKY);
    p.disc(0.74, 0.72, 0.13, GOLD, 12);
    p.tri([-0, 0.2], [0.62, 0.2], [0.28, 0.78], p.second);
    p.tri([0.34, 0.2], [1, 0.2], [0.7, 0.6], p.accent);
    p.rect(0, 0, 1, 0.22, 0x7fae6c);
  },
  /** Other people's kitchens. */
  pins(p): void {
    back(p, 0xefe6da);
    const hues = [p.accent, 0xd9a066, 0x7fa3a0, 0xf0c9b8, 0x93a86a, p.second, 0xb7a3c9, 0xe2d28a];
    for (let column = 0; column < 7; column += 1) {
      let y = 0.03;
      const x = 0.02 + column * 0.139;
      while (y < 0.86) {
        const high = Math.min(0.97 - y, 0.13 + p.random() * 0.17);
        const hex = pick(hues, p.random);
        p.rect(x, y, x + 0.125, y + high, hex);
        if (p.random() > 0.45) {
          p.rect(x + 0.02, y + 0.02, x + 0.105, y + high * 0.45, pick(hues, p.random));
        }
        p.disc(x + 0.0625, y + high - 0.012, 0.012, RED, 5);
        y += high + 0.018;
      }
    }
  },
  /** Who branched off from whom, and who came back. */
  branches(p): void {
    back(p, NIGHT);
    const lanes = [p.accent, GREEN, p.second];
    lanes.forEach((hex, lane) => {
      const y = 0.25 + lane * 0.25;
      p.rect(lane * 0.14 + 0.05, y - 0.012, 0.95 - lane * 0.1, y + 0.012, hex);
      if (lane > 0) {
        p.line(lane * 0.14 - 0.05, y - 0.25, lane * 0.14 + 0.06, y, 0.025, hex);
        p.line(0.95 - lane * 0.1, y, 1 - lane * 0.04, y - 0.25, 0.025, hex);
      }
      for (let i = 0; i < 5 - lane; i += 1) {
        p.disc(lane * 0.14 + 0.12 + i * 0.17, y, 0.045, hex, 8);
      }
    });
  },
  nodes(p): void {
    back(p, NIGHT);
    const layers = [3, 4, 4, 2];
    const place = (layer: number, i: number): Dot => [
      0.14 + layer * 0.24,
      0.5 + (i - ((layers[layer] ?? 1) - 1) / 2) * 0.22,
    ];
    layers.slice(1).forEach((count, layer) => {
      for (let i = 0; i < count; i += 1) {
        for (let j = 0; j < (layers[layer] ?? 0); j += 1) {
          if (p.random() > 0.6) continue;
          p.line(...place(layer, j), ...place(layer + 1, i), 0.012, 0x56648a);
        }
      }
    });
    layers.forEach((count, layer) => {
      for (let i = 0; i < count; i += 1)
        p.disc(...place(layer, i), 0.055, layer % 2 === 0 ? p.accent : p.second, 8);
    });
  },
  ticker(p): void {
    back(p, 0x14181c);
    for (let row = 0; row < 5; row += 1) {
      const y = 0.8 - row * 0.18;
      const isUp = p.random() > 0.4;
      p.rect(0.05, y, 0.17, y + 0.09, PAPER);
      p.rect(0.24, y + 0.02, 0.44 + p.random() * 0.2, y + 0.07, 0x6b7684);
      const hex = isUp ? GREEN : RED;
      if (isUp) p.tri([0.72, y], [0.8, y], [0.76, y + 0.1], hex);
      else p.tri([0.8, y + 0.1], [0.72, y + 0.1], [0.76, y], hex);
      p.rect(0.84, y + 0.01, 0.95, y + 0.08, hex);
    }
  },
  /** To do, doing, and the empty one. */
  cards(p): void {
    back(p, PAPER);
    const hues = [p.accent, p.second, GOLD, SKY];
    [4, 3, 1].forEach((count, column) => {
      const x = 0.04 + column * 0.32;
      p.rect(x, 0.04, x + 0.28, 0.96, 0xdfdacb);
      p.rect(x, 0.88, x + 0.28, 0.96, INK);
      for (let i = 0; i < count; i += 1) {
        const y = 0.7 - i * 0.2;
        p.rect(x + 0.03, y, x + 0.25, y + 0.15, pick(hues, p.random));
      }
    });
  },
  page(p): void {
    back(p, 0xdcd8cd);
    p.rect(0.2, 0, 0.8, 0.94, 0xfdfcf8);
    p.rect(0.27, 0.76, 0.6, 0.84, INK);
    for (let i = 0; i < 5; i += 1) {
      const y = 0.64 - i * 0.11;
      p.rect(0.27, y, 0.5 + p.random() * 0.23, y + 0.03, i === 2 ? p.accent : 0x9a9a94);
    }
  },
  plan(p): void {
    back(p, 0x2f5f94);
    const line = 0xdce9f5;
    for (const [x0, y0, x1, y1] of [
      [0.1, 0.14, 0.9, 0.14],
      [0.1, 0.86, 0.9, 0.86],
      [0.1, 0.14, 0.1, 0.86],
      [0.9, 0.14, 0.9, 0.86],
      [0.48, 0.14, 0.48, 0.56],
      [0.1, 0.56, 0.36, 0.56],
      [0.62, 0.56, 0.9, 0.56],
    ] as const) {
      p.line(x0, y0, x1, y1, 0.022, line);
    }
    p.line(0.36, 0.56, 0.42, 0.72, 0.012, line);
    p.disc(0.7, 0.34, 0.09, p.accent, 10);
    p.rect(0.18, 0.64, 0.34, 0.76, p.second);
  },
  stars(p): void {
    back(p, 0x10142a);
    for (let i = 0; i < 12; i += 1) p.disc(p.random(), p.random(), 0.012, PAPER, 5);
    p.disc(0.62, 0.42, 0.3, p.accent, 18);
    p.disc(0.55, 0.5, 0.09, p.second, 10);
    p.line(0.36, 0.3, 0.88, 0.56, 0.04, GOLD);
    p.disc(0.2, 0.76, 0.05, 0xc9ccd6, 8);
  },
  pulse(p): void {
    back(p, 0x16262a);
    const ys = [0.5, 0.5, 0.62, 0.5, 0.2, 0.88, 0.5, 0.5, 0.6, 0.5];
    ys.slice(1).forEach((y, i) => {
      p.line(0.05 + i * 0.1, ys[i] ?? 0.5, 0.15 + i * 0.1, y, 0.03, p.accent);
    });
    p.rect(0.72, 0.8, 0.94, 0.9, p.second);
  },
  shirt(p): void {
    back(p, 0xece4d6);
    p.rect(0.36, 0.12, 0.64, 0.8, p.accent);
    p.tri([0.36, 0.8], [0.18, 0.52], [0.36, 0.5], p.accent);
    p.tri([0.64, 0.8], [0.64, 0.5], [0.82, 0.52], p.accent);
    p.disc(0.5, 0.82, 0.08, 0xece4d6, 10);
    p.line(0.5, 0.12, 0.5, 0.74, 0.012, p.second);
    for (const y of [0.3, 0.45, 0.6]) p.disc(0.53, y, 0.016, PAPER, 6);
  },
  dish(p): void {
    back(p, p.second);
    p.disc(0.5, 0.5, 0.4, 0xfaf8f2, 18);
    p.disc(0.5, 0.5, 0.29, 0xe9e4d8, 16);
    p.disc(0.42, 0.54, 0.13, p.accent, 10);
    p.disc(0.56, 0.42, 0.1, 0x7fae5c, 8);
    p.disc(0.58, 0.6, 0.07, GOLD, 8);
    p.rect(0.05, 0.2, 0.07, 0.8, 0xd9dde0);
    p.rect(0.93, 0.2, 0.95, 0.8, 0xd9dde0);
  },
  shield(p): void {
    back(p, NIGHT);
    p.rect(0.32, 0.46, 0.68, 0.88, p.accent);
    p.tri([0.32, 0.46], [0.5, 0.1], [0.68, 0.46], p.accent);
    p.disc(0.5, 0.6, 0.09, PAPER, 10);
    p.rect(0.48, 0.36, 0.52, 0.58, PAPER);
  },
  gears(p): void {
    back(p, 0xe3e0d6);
    for (const [x, y, r, hex] of [
      [0.36, 0.45, 0.3, p.accent],
      [0.7, 0.66, 0.2, p.second],
    ] as const) {
      for (const turn of [0, 0.785, 1.571, 2.356]) {
        const [c, s] = [Math.cos(turn) * r * 1.2 * 0.7, Math.sin(turn) * r * 1.2];
        p.line(x - c, y - s, x + c, y + s, r * 0.34, hex);
      }
      p.disc(x, y, r, hex, 14);
      p.disc(x, y, r * 0.4, 0xe3e0d6, 10);
    }
  },
  bolt(p): void {
    back(p, p.second);
    p.disc(0.5, 0.5, 0.42, p.accent, 16);
    p.tri([0.4, 0.44], [0.56, 0.5], [0.58, 0.86], PAPER);
    p.tri([0.44, 0.14], [0.6, 0.56], [0.42, 0.48], PAPER);
  },
  home(p): void {
    back(p, SKY);
    p.rect(0, 0, 1, 0.2, 0x8bb573);
    p.rect(0.28, 0.2, 0.72, 0.56, PAPER);
    p.tri([0.2, 0.56], [0.8, 0.56], [0.5, 0.88], p.accent);
    p.rect(0.45, 0.2, 0.56, 0.44, p.second);
    p.rect(0.34, 0.34, 0.42, 0.46, INK);
    p.rect(0.6, 0.34, 0.68, 0.46, INK);
  },
  flights(p): void {
    back(p, 0x27506b);
    p.disc(0.5, 0.5, 0.42, 0x3f7f98, 18);
    p.tri([0.28, 0.4], [0.5, 0.34], [0.44, 0.72], 0x8bb573);
    p.tri([0.54, 0.24], [0.7, 0.44], [0.56, 0.52], 0x8bb573);
    p.line(0.08, 0.3, 0.5, 0.84, 0.018, PAPER);
    p.line(0.5, 0.84, 0.92, 0.42, 0.018, PAPER);
    p.disc(0.08, 0.3, 0.04, p.accent, 8);
    p.disc(0.92, 0.42, 0.04, p.accent, 8);
  },
  /** First, second, and everybody who says it is about taking part. */
  podium(p): void {
    back(p, INK);
    [
      [0.38, 0.55, GOLD],
      [0.14, 0.4, 0xc9ccd6],
      [0.62, 0.3, 0xc98a56],
    ].forEach(([x = 0, y = 0, hex = 0]) => {
      p.rect(x, 0.08, x + 0.22, y, hex);
      p.disc(x + 0.11, y + 0.1, 0.075, p.accent, 10);
    });
    p.tri([0.43, 0.76], [0.55, 0.76], [0.49, 0.9], GOLD);
  },
  faces(p): void {
    back(p, 0xe6e2d6);
    const skins = [0xf0c6a4, 0xa86f47, 0xd9a06f, 0x6e4630];
    for (let i = 0; i < 8; i += 1) {
      const [x, y] = [0.14 + (i % 4) * 0.24, i < 4 ? 0.7 : 0.26];
      p.disc(x, y, 0.17, i % 3 === 0 ? p.accent : p.second, 10);
      p.disc(x, y - 0.01, 0.1, pick(skins, p.random), 10);
      p.rect(x - 0.05, y + 0.05, x + 0.05, y + 0.1, pick([INK, 0x6a4630, GOLD], p.random));
    }
  },
  cells(p): void {
    back(p, 0xe9f0ea);
    for (const [x, y, r] of [
      [0.24, 0.62, 0.24],
      [0.56, 0.36, 0.28],
      [0.78, 0.72, 0.18],
      [0.86, 0.24, 0.12],
    ] as const) {
      p.disc(x, y, r, p.accent, 12);
      p.disc(x, y, r * 0.8, 0xf6faf4, 12);
      p.disc(x + 0.02, y - 0.02, r * 0.34, p.second, 8);
    }
  },
  waves(p): void {
    back(p, p.second);
    for (const [x, y] of [
      [0.24, 0.3],
      [0.7, 0.6],
    ] as const) {
      for (let i = 0; i < 4; i += 1) {
        p.disc(x, y, 0.36 - i * 0.09, i % 2 === 0 ? p.accent : p.second, 16);
      }
    }
  },
  /** Four people move the same button. */
  cursors(p): void {
    back(p, 0xf2f0ec);
    p.rect(0.08, 0.5, 0.36, 0.88, p.accent);
    p.disc(0.56, 0.7, 0.2, p.second, 14);
    p.tri([0.72, 0.5], [0.94, 0.5], [0.83, 0.9], 0x4fb87a);
    p.rect(0.1, 0.14, 0.52, 0.34, 0x5a8ff0);
    p.disc(0.74, 0.24, 0.14, 0xf0b83c, 12);
    for (const [x, y, hex] of [
      [0.3, 0.52, 0x5a8ff0],
      [0.48, 0.24, 0xe2584e],
      [0.8, 0.62, INK],
      [0.66, 0.4, 0x8a5fd0],
    ] as const) {
      p.tri([x, y], [x + 0.05, y - 0.07], [x + 0.005, y - 0.13], hex);
      p.rect(x + 0.05, y - 0.17, x + 0.16, y - 0.1, hex);
    }
  },
  /** The two things a school teaches first. */
  lesson(p): void {
    back(p, 0x2f5a48);
    const chalk = 0xe8efe6;
    p.line(0.08, 0.3, 0.18, 0.76, 0.03, chalk);
    p.line(0.18, 0.76, 0.28, 0.3, 0.03, chalk);
    p.line(0.12, 0.48, 0.24, 0.48, 0.03, chalk);
    p.disc(0.52, 0.5, 0.18, p.accent, 12);
    p.line(0.52, 0.66, 0.56, 0.8, 0.03, 0x9fc48a);
    for (const x of [0.76, 0.86]) p.line(x, 0.34, x, 0.7, 0.03, chalk);
    p.rect(0, 0, 1, 0.05, 0x9a6a42);
  },
} satisfies Readonly<Record<string, (pen: Pen) => void>>);
export type ArtName = keyof typeof ART;

/** A drawing of `w` by `h` metres, in a frame, on whatever wall or stand the builder is at. */
export function hangArt(
  b: PlaceBuilder,
  art: ArtName,
  at: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  colours: ArtColours,
  how: { readonly frame: number; readonly glow?: number },
): void {
  const { x, y, w, h } = at;
  b.box(x, y - 0.04, 0.025, w + 0.08, h + 0.08, 0.05, { hex: how.frame });
  b.at(x, y, 0.052, 0, () => {
    ART[art](createPen(b, w, h, colours, how.glow));
  });
}
