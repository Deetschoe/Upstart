/**
 * The murals of the Mission's alleys, own drawings in flat colour: every shape is a few triangles
 * a hair in front of the one before it, and whatever would run off the wall stops at its edge.
 */

import { paint } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { textWide, write } from '../missionbay/letters.js';

type Dot = readonly [x: number, y: number];
const LAYER_M = 0.006;

/** Draws on a wall `w` by `h` metres, its lower left corner at 0, 0. */
export interface Brush {
  readonly w: number;
  readonly h: number;
  /** A shape that bulges nowhere inwards, whichever way round its corners come. */
  shape(ring: readonly Dot[], hex: number): void;
  blob(x: number, y: number, rx: number, ry: number, hex: number, turn?: number, sides?: number): void; // prettier-ignore
  line(points: readonly Dot[], thick: number, hex: number): void;
  petals(x: number, y: number, r: number, count: number, hex: number, heart: number): void;
  words(text: string, x: number, y: number, high: number, hex: number): void;
}

export function brushOn(b: PlaceBuilder, w: number, h: number): Brush {
  let z = 0.02;
  const paints = new Map<number, Paint>();
  const of = (hex: number): Paint => {
    const known = paints.get(hex) ?? paint(hex);
    paints.set(hex, known);
    return known;
  };
  const on = (x: number, y: number): Point => [
    Math.min(w, Math.max(0, x)) - w / 2,
    Math.min(h, Math.max(0, y)),
    z,
  ];
  const fan = (ring: readonly Dot[], hex: number): void => {
    const wears = of(hex);
    const first = on(...ring[0]!);
    for (let i = 1; i + 1 < ring.length; i += 1) {
      const [p, q] = [on(...ring[i]!), on(...ring[i + 1]!)];
      const area = (p[0] - first[0]) * (q[1] - first[1]) - (q[0] - first[0]) * (p[1] - first[1]);
      if (area > 1e-5) b.triangle(first, p, q, wears);
      else if (area < -1e-5) b.triangle(first, q, p, wears);
    }
    z += LAYER_M;
  };
  const blob: Brush['blob'] = (x, y, rx, ry, hex, turn = 0, most = 14) => {
    // A small one needs no more corners than the eye can count from across the alley.
    const sides = Math.min(most, Math.ceil(5 + Math.max(rx, ry) * 9));
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const ring = Array.from({ length: sides }, (_, i): Dot => {
      const at = (i / sides) * Math.PI * 2;
      const [px, py] = [Math.cos(at) * rx, Math.sin(at) * ry];
      return [x + px * c - py * s, y + px * s + py * c];
    });
    fan(ring, hex);
  };
  return {
    w,
    h,
    shape(ring, hex) {
      fan(ring, hex);
    },
    blob,
    line(points, thick, hex) {
      const wears = of(hex);
      for (let i = 0; i + 1 < points.length; i += 1) {
        const [[ax, ay], [cx, cy]] = [points[i]!, points[i + 1]!];
        const long = Math.hypot(cx - ax, cy - ay) || 1;
        const [nx, ny] = [((ay - cy) / long) * (thick / 2), ((cx - ax) / long) * (thick / 2)];
        const [ex, ey] = [((cx - ax) / long) * thick * 0.3, ((cy - ay) / long) * thick * 0.3];
        b.quad(on(ax - nx - ex, ay - ny - ey), on(cx - nx + ex, cy - ny + ey), on(cx + nx + ex, cy + ny + ey), on(ax + nx - ex, ay + ny - ey), wears); // prettier-ignore
      }
      z += LAYER_M;
    },
    petals(x, y, r, count, hex, heart) {
      for (let i = 0; i < count; i += 1) {
        const at = (i / count) * Math.PI * 2 + 0.3;
        blob(x + Math.cos(at) * r * 0.62, y + Math.sin(at) * r * 0.62, r * 0.42, r * 0.3, hex, at, 6); // prettier-ignore
      }
      blob(x, y, r * 0.32, r * 0.32, heart, 0, 6);
    },
    words(text, x, y, most, hex) {
      const room = 2 * Math.min(x, w - x);
      const high = Math.min(most, room / textWide(text, 1));
      b.at(Math.min(w, Math.max(0, x)) - w / 2, y, z, 0, () => {
        write(b, text, high, of(hex), high * 0.2);
      });
      z += LAYER_M;
    },
  };
}

export type Mural = (brush: Brush, roll: () => number) => void;

const all = ({ w, h }: Brush): readonly Dot[] => [[0, 0], [w, 0], [w, h], [0, h]]; // prettier-ignore
const arc = (x: number, y: number, r: number, from: number, to: number, cuts = 8): readonly Dot[] =>
  Array.from({ length: cuts + 1 }, (_, i): Dot => {
    const at = from + ((to - from) * i) / cuts;
    return [x + Math.cos(at) * r, y + Math.sin(at) * r];
  });

/** Beams from a point, every other one of them painted. */
function beams(brush: Brush, x: number, y: number, count: number, hex: number): void {
  const far = brush.w + brush.h;
  for (let i = 0; i < count; i += 1) {
    const [a, c] = [(i / count) * Math.PI * 2, ((i + 0.5) / count) * Math.PI * 2];
    const to = (at: number): Dot => [x + Math.cos(at) * far, y + Math.sin(at) * far];
    // Cut into a few steps outwards, as what runs over the edge is pushed back on to it.
    const [p, q] = [to(a), to(c)];
    if (Math.max(p[0], q[0], x) < 0 || Math.min(p[0], q[0], x) > brush.w) continue;
    const cut = ([px, py]: Dot): Dot => {
      const [dx, dy] = [px - x, py - y];
      const share = Math.min(
        dx > 0 ? (brush.w - x) / dx : dx < 0 ? -x / dx : 1,
        dy > 0 ? (brush.h - y) / dy : dy < 0 ? -y / dy : 1,
      );
      return [x + dx * share, y + dy * share];
    };
    brush.shape([[x, y], cut(p), cut(q)], hex);
  }
}

const sunrise: Mural = (brush) => {
  const { w, h } = brush;
  brush.shape(all(brush), 0xf59b3a);
  beams(brush, w / 2, h * 0.42, 14, 0xfbc94c);
  const r = Math.min(w, h) * 0.27;
  brush.blob(w / 2, h * 0.5, r * 1.12, r * 1.12, 0xc93a2b, 0, 20);
  brush.blob(w / 2, h * 0.5, r, r, 0xffdf5a, 0, 20);
  for (const s of [-1, 1]) {
    brush.line(arc(w / 2 + s * r * 0.4, h * 0.53, r * 0.2, 0.2, Math.PI - 0.2, 5), r * 0.07, 0x7a2b18); // prettier-ignore
    brush.blob(w / 2 + s * r * 0.58, h * 0.44, r * 0.14, r * 0.1, 0xf08a4b, 0, 8);
  }
  brush.line(arc(w / 2, h * 0.47, r * 0.42, Math.PI + 0.5, Math.PI * 2 - 0.5, 6), r * 0.08, 0x7a2b18); // prettier-ignore
  brush.blob(w * 0.2, 0, w * 0.36, h * 0.3, 0x2f7d6a, 0, 18);
  brush.blob(w * 0.82, 0, w * 0.4, h * 0.36, 0x1f5f73, 0, 18);
  for (let i = 0; i < 4; i += 1)
    brush.line([[w * (0.08 + i * 0.25), 0], [w * (0.1 + i * 0.25), h * 0.17]], 0.07, 0xb9d65a); // prettier-ignore
};

const dreamer: Mural = (brush, roll) => {
  const { w, h } = brush;
  brush.shape(all(brush), 0x2a9d97);
  beams(brush, w * 0.5, h * 0.55, 11, 0x35b3a6);
  const r = h * 0.3;
  const [x, y] = [w * 0.5, h * 0.44];
  brush.blob(x, y + r * 0.35, r * 1.35, r * 1.35, 0x231f33, 0, 18);
  brush.shape([[x - r * 0.35, 0], [x + r * 0.35, 0], [x + r * 0.3, y], [x - r * 0.3, y]], 0x8a5233); // prettier-ignore
  brush.blob(x, 0, r * 1.25, r * 0.5, 0xd8413a, 0, 14);
  brush.blob(x, y, r * 0.72, r * 0.92, 0xa9683f, 0, 18);
  for (const s of [-1, 1]) {
    brush.line(arc(x + s * r * 0.3, y + r * 0.16, r * 0.17, Math.PI + 0.25, Math.PI * 2 - 0.25, 5), r * 0.06, 0x231f33); // prettier-ignore
    brush.line(arc(x + s * r * 0.3, y + r * 0.24, r * 0.2, 0.5, Math.PI - 0.5, 4), r * 0.07, 0x231f33); // prettier-ignore
    brush.blob(x + s * r * 0.42, y - r * 0.18, r * 0.14, r * 0.1, 0xd0764f, 0, 8);
  }
  brush.line([[x, y + r * 0.1], [x - r * 0.07, y - r * 0.16], [x + r * 0.05, y - r * 0.18]], r * 0.05, 0x7a4426); // prettier-ignore
  brush.blob(x, y - r * 0.45, r * 0.2, r * 0.09, 0xc7343f, 0, 9);
  const flowers = [0xef5f8d, 0xf7c948, 0xf2f0e4, 0xe8613c, 0xb277d6];
  for (let i = 0; i < 9; i += 1) {
    const at = 0.25 + (i / 8) * (Math.PI - 0.5);
    brush.petals(x + Math.cos(at) * r * 1.18, y + r * 0.35 + Math.sin(at) * r * 1.12, r * (0.25 + roll() * 0.12), 6, flowers[i % 5]!, 0xf7a531); // prettier-ignore
  }
};

const calavera: Mural = (brush, roll) => {
  const { w, h } = brush;
  brush.shape(all(brush), 0x3a2560);
  for (let i = 0; i < 9; i += 1)
    brush.petals(roll() * w, roll() * h * 0.94, 0.16 + roll() * 0.14, 7, i % 2 === 0 ? 0xf59a22 : 0xf7c12f, 0xc9551d); // prettier-ignore
  const r = h * 0.3;
  const [x, y] = [w / 2, h * 0.55];
  brush.shape([[x - r * 0.52, y - r * 1.3], [x + r * 0.52, y - r * 1.3], [x + r * 0.66, y - r * 0.4], [x - r * 0.66, y - r * 0.4]], 0xf6f0de); // prettier-ignore
  brush.blob(x, y, r, r * 0.92, 0xf6f0de, 0, 20);
  for (const s of [-1, 1]) {
    brush.petals(x + s * r * 0.4, y - r * 0.02, r * 0.38, 8, s < 0 ? 0xe5457a : 0x2fa7b8, 0x241a38);
    brush.petals(x + s * r * 0.68, y - r * 0.55, r * 0.14, 5, 0x5bb04a, 0xf7c12f);
  }
  brush.petals(x, y + r * 0.6, r * 0.24, 6, 0xf59a22, 0xe5457a);
  brush.shape([[x - r * 0.12, y - r * 0.5], [x + r * 0.12, y - r * 0.5], [x, y - r * 0.26]], 0x241a38); // prettier-ignore
  brush.line(
    [
      [x - r * 0.5, y - r * 0.88],
      [x + r * 0.5, y - r * 0.88],
    ],
    r * 0.05,
    0x241a38,
  );
  for (let i = -3; i <= 3; i += 1)
    brush.line([[x + i * r * 0.14, y - r * 0.72], [x + i * r * 0.13, y - r * 1.05]], r * 0.04, 0x241a38); // prettier-ignore
};

const hummingbird: Mural = (brush, roll) => {
  const { w, h } = brush;
  brush.shape(all(brush), 0xf3d9a4);
  brush.blob(w * 0.68, h * 0.62, h * 0.3, h * 0.3, 0xf08a5d, 0, 18);
  for (let i = 0; i < 6; i += 1) {
    const x = w * (0.06 + i * 0.17);
    const top = h * (0.22 + roll() * 0.34);
    brush.line(
      [
        [x, 0],
        [x + 0.08, top * 0.5],
        [x, top],
      ],
      0.07,
      0x2f7d46,
    );
    brush.blob(x + 0.2, top * 0.45, 0.22, 0.09, 0x3d9a55, 0.6, 7);
    brush.petals(x, top, 0.26, 6, [0xd6336c, 0x7b4fa3, 0xe8542f][i % 3]!, 0xf7c948);
  }
  const s = h * 0.16;
  const [x, y] = [w * 0.52, h * 0.64];
  brush.shape([[x - s * 2.1, y - s * 1.6], [x - s * 1.3, y - s * 1.7], [x - s * 0.4, y - s * 0.3], [x - s * 0.9, y]], 0x145c55); // prettier-ignore
  brush.blob(x, y, s * 1.25, s * 0.62, 0x1f8f7d, 0.7, 14);
  brush.blob(x + s * 0.35, y + s * 0.1, s * 0.62, s * 0.36, 0xf4efe0, 0.9, 10);
  brush.blob(x + s * 1.05, y + s * 0.95, s * 0.5, s * 0.46, 0x1f8f7d, 0, 12);
  brush.blob(x + s * 1.02, y + s * 0.6, s * 0.34, s * 0.26, 0xd2285a, 0.3, 9);
  brush.line(
    [
      [x + s * 1.45, y + s * 1.02],
      [x + s * 3.1, y + s * 1.3],
    ],
    s * 0.1,
    0x26303c,
  );
  brush.blob(x + s * 1.18, y + s * 1.06, s * 0.09, s * 0.09, 0x10161d, 0, 7);
  for (let i = 0; i < 4; i += 1)
    brush.shape([[x - s * 0.2, y + s * 0.2], [x + s * 0.4, y + s * 0.45], [x - s * (0.3 + i * 0.62), y + s * (2.6 - i * 0.4)]], [0x2fa7b8, 0x3f7fd0, 0x5a5fc4, 0x7b4fa3][i]!); // prettier-ignore
};

const whale: Mural = (brush) => {
  const { w, h } = brush;
  brush.shape(all(brush), 0x8ed1dc);
  brush.blob(w * 0.84, h * 0.8, h * 0.13, h * 0.13, 0xfbe27a, 0, 14);
  const wave = (y: number, hex: number, shift: number): void => {
    const cuts = Math.ceil(w / 0.9);
    for (let i = -1; i < cuts; i += 1) {
      const x = ((i + shift) / cuts) * w;
      brush.blob(x + w / cuts / 2, y, (w / cuts) * 0.66, h * 0.13, hex, 0, 10);
    }
    brush.shape([[0, 0], [w, 0], [w, y], [0, y]], hex);
  }; // prettier-ignore
  wave(h * 0.42, 0x4aa8c4, 0.3);
  const r = Math.min(h * 0.27, w * 0.2);
  const [x, y] = [w * 0.42, h * 0.42];
  brush.shape([[x + r * 1.5, y], [x + r * 2.1, y + r * 1.05], [x + r * 2.5, y + r * 0.8], [x + r * 1.75, y - r * 0.4]], 0x23415f); // prettier-ignore
  brush.shape([[x + r * 2.1, y + r * 0.9], [x + r * 2, y + r * 1.75], [x + r * 2.35, y + r * 1.15], [x + r * 3, y + r * 1.45], [x + r * 2.5, y + r * 0.75]], 0x23415f); // prettier-ignore
  brush.blob(x, y, r * 1.8, r * 0.95, 0x2d5276, 0, 18);
  brush.blob(x - r * 0.4, y - r * 0.4, r * 1.35, r * 0.5, 0xdce9e6, 0.08, 14);
  brush.blob(x - r * 1.05, y + r * 0.2, r * 0.09, r * 0.09, 0xffffff, 0, 7);
  for (const s of [-1, 0, 1])
    brush.line([[x - r * 0.3, y + r * 0.9], [x - r * 0.3 + s * r * 0.3, y + r * 1.5], [x - r * 0.3 + s * r * 0.75, y + r * 1.5]], r * 0.09, 0xf4fbfb); // prettier-ignore
  wave(h * 0.24, 0x2f86a8, 0);
  wave(h * 0.1, 0x1b5f86, 0.5);
};

const nopal: Mural = (brush) => {
  const { w, h } = brush;
  brush.shape(all(brush), 0xc8356f);
  brush.blob(w * 0.74, h * 0.7, h * 0.2, h * 0.2, 0xfff1c2, 0, 16);
  brush.blob(w * 0.8, h * 0.74, h * 0.17, h * 0.17, 0xc8356f, 0, 16);
  brush.blob(w * 0.3, 0, w * 0.6, h * 0.2, 0x7a1f4c, 0, 16);
  const pads: readonly (readonly [number, number, number, number, number])[] = [
    [0.42, 0.24, 0.17, 0.12, 1.57],
    [0.33, 0.47, 0.14, 0.1, 2],
    [0.52, 0.5, 0.15, 0.1, 1.1],
    [0.25, 0.68, 0.11, 0.08, 2.1],
    [0.42, 0.72, 0.13, 0.09, 1.5],
    [0.62, 0.7, 0.1, 0.075, 0.9],
  ];
  const u = h;
  const at = (x: number): number => w / 2 + (x - 0.44) * u;
  for (const [x, y, rx, ry, turn] of pads) {
    brush.blob(at(x), y * h, rx * u * 1.07, ry * u * 1.1, 0x14523a, turn, 12);
    brush.blob(at(x), y * h, rx * u, ry * u, 0x3f9e5b, turn, 12);
    for (const [dx, dy] of [
      [-0.03, 0.03],
      [0.03, 0.01],
      [0, -0.05],
    ] as const)
      // prettier-ignore
      brush.blob(at(x + dx), (y + dy) * h, 0.03, 0.03, 0xf4e9a8, 0, 5);
  }
  for (const [x, y] of [
    [0.2, 0.79],
    [0.28, 0.8],
    [0.39, 0.86],
    [0.46, 0.86],
    [0.66, 0.79],
    [0.7, 0.73],
  ] as const)
    // prettier-ignore
    brush.blob(at(x), y * h, 0.045 * u, 0.03 * u, 0xf2b52c, 1.3, 8);
};

const fogFriend: Mural = (brush, roll) => {
  const { w, h } = brush;
  brush.shape(all(brush), 0x355c8a);
  const fronts = [0xf3b0a4, 0xf7d774, 0x9fd0b4, 0xc9a7dc, 0xf09a68, 0x9ec7e4];
  const wide = Math.min(1.15, w / 4);
  for (let i = 0; i * wide < w; i += 1) {
    const [x, y] = [i * wide, h * (0.36 + roll() * 0.1)];
    brush.shape(
      [
        [x, 0],
        [x + wide, 0],
        [x + wide, y],
        [x, y],
      ],
      fronts[i % fronts.length]!,
    );
    brush.shape(
      [
        [x, y],
        [x + wide, y],
        [x + wide / 2, y + h * 0.13],
      ],
      0x5a3440,
    );
    for (const s of [0.28, 0.72])
      brush.shape([[x + wide * (s - 0.13), y * 0.45], [x + wide * (s + 0.13), y * 0.45], [x + wide * (s + 0.13), y * 0.8], [x + wide * (s - 0.13), y * 0.8]], 0xfff3c0); // prettier-ignore
    brush.shape([[x + wide * 0.36, 0], [x + wide * 0.64, 0], [x + wide * 0.64, y * 0.33], [x + wide * 0.36, y * 0.33]], 0x3a2a3c); // prettier-ignore
  }
  // The fog itself, leaning on the roofs and rather pleased with them.
  const r = h * 0.2;
  for (const [x, y, s] of [
    [0.1, 0.72, 0.9],
    [0.27, 0.8, 1.1],
    [0.72, 0.8, 1.1],
    [0.92, 0.7, 0.9],
    [0.5, 0.77, 1.35],
  ] as const)
    // prettier-ignore
    brush.blob(w * x, h * y, r * s * 1.35, r * s, 0xe9eff0, 0, 14);
  const [x, y] = [w / 2, h * 0.76];
  for (const s of [-1, 1]) {
    brush.blob(x + s * r * 0.42, y + r * 0.12, r * 0.13, r * 0.2, 0x26303c, 0, 9);
    brush.blob(x + s * r * 0.85, y - r * 0.16, r * 0.17, r * 0.1, 0xf3b0a4, 0, 8);
    brush.blob(x + s * r * 1.75, y - r * 0.95, r * 0.34, r * 0.24, 0xe9eff0, s * 0.5, 9);
  }
  brush.line(arc(x, y - r * 0.12, r * 0.36, Math.PI + 0.35, Math.PI * 2 - 0.35, 6), r * 0.09, 0x26303c); // prettier-ignore
};

const pigeonKing: Mural = (brush) => {
  const { w, h } = brush;
  brush.shape(all(brush), 0xf7c531);
  const cell = h / 6;
  for (let i = 0; i * cell < w; i += 1)
    for (const row of [0, 1])
      if ((i + row) % 2 === 0)
        brush.shape([[i * cell, row * cell], [(i + 1) * cell, row * cell], [(i + 1) * cell, (row + 1) * cell], [i * cell, (row + 1) * cell]], 0x26303c); // prettier-ignore
  const r = h * 0.2;
  const [x, y] = [w * 0.48, h * 0.46];
  brush.shape([[x - r * 2.3, y - r * 0.9], [x - r * 1.9, y - r * 1.2], [x - r * 0.3, y - r * 0.6], [x - r * 0.9, y + r * 0.4]], 0x4b5a6b); // prettier-ignore
  brush.blob(x, y, r * 1.45, r * 0.95, 0x7f90a3, 0.35, 16);
  brush.blob(x - r * 0.35, y, r * 0.95, r * 0.5, 0x5d6d80, 0.25, 12);
  brush.shape([[x + r * 0.35, y + r * 0.2], [x + r * 1.35, y + r * 0.3], [x + r * 1.3, y + r * 1.6], [x + r * 0.75, y + r * 1.6]], 0x3f9a78); // prettier-ignore
  brush.blob(x + r * 1.05, y + r * 1.62, r * 0.52, r * 0.46, 0x7f90a3, 0, 14);
  brush.shape([[x + r * 1.5, y + r * 1.78], [x + r * 1.5, y + r * 1.45], [x + r * 2.05, y + r * 1.5]], 0x3a3540); // prettier-ignore
  brush.blob(x + r * 1.2, y + r * 1.72, r * 0.13, r * 0.13, 0xf08a2c, 0, 9);
  brush.blob(x + r * 1.2, y + r * 1.72, r * 0.06, r * 0.06, 0x151515, 0, 7);
  const [cx, cy] = [x + r, y + r * 2.02];
  for (const [dx, up] of [[-0.45, 0.62], [0, 0.8], [0.45, 0.62]] as const) // prettier-ignore
    brush.shape([[cx + (dx - 0.24) * r, cy], [cx + (dx + 0.24) * r, cy], [cx + dx * r * 1.15, cy + up * r]], 0xd83a3a); // prettier-ignore
  brush.shape([[cx - r * 0.66, cy - r * 0.12], [cx + r * 0.66, cy - r * 0.12], [cx + r * 0.66, cy + r * 0.12], [cx - r * 0.66, cy + r * 0.12]], 0xd83a3a); // prettier-ignore
  for (const s of [-0.3, 0.3]) {
    const lx = x + s * r;
    brush.line(
      [
        [lx, y - r * 0.8],
        [lx, y - r * 1.4],
        [lx + r * 0.4, y - r * 1.4],
      ],
      r * 0.11,
      0xe2562c,
    );
  }
};

const heartHands: Mural = (brush, roll) => {
  const { w, h } = brush;
  brush.shape(all(brush), 0x1f3f63);
  beams(brush, w / 2, h * 0.62, 13, 0x2a527d);
  const skins = [0x6e4229, 0xc98d5f, 0x8f5a38, 0xe3b48a, 0x4e2f22];
  const count = Math.max(3, Math.round(w / 1.1));
  for (let i = 0; i < count; i += 1) {
    const x = (w * (i + 0.5)) / count;
    const y = h * (0.3 + roll() * 0.12);
    const lean = ((w / 2 - x) / w) * 0.5;
    const hex = skins[i % skins.length]!;
    const u = h * 0.085;
    brush.line(
      [
        [x, 0],
        [x + lean * 0.4, y],
      ],
      u * 1.05,
      hex,
    );
    brush.blob(x + lean * 0.4, y + u * 0.4, u * 0.85, u, hex, -lean, 10);
    for (let f = -1.5; f <= 1.5; f += 1) {
      const root: Dot = [x + lean * 0.4 + f * u * 0.42, y + u];
      brush.line([root, [root[0] + f * u * 0.16 + lean * u, y + u * (2.5 - Math.abs(f) * 0.25)]], u * 0.36, hex); // prettier-ignore
    }
    brush.line([[x + lean * 0.4 + u * 0.6, y + u * 0.1], [x + lean * 0.4 + u * 1.45, y + u * 0.95]], u * 0.36, hex); // prettier-ignore
  }
  const r = h * 0.11;
  const [x, y] = [w / 2, h * 0.76];
  for (const s of [-1, 1]) brush.blob(x + s * r * 0.55, y + r * 0.3, r * 0.68, r * 0.68, 0xe0333f, 0, 12); // prettier-ignore
  brush.shape([[x - r * 1.13, y], [x, y - r * 1.25], [x + r * 1.13, y], [x, y + r * 0.5]], 0xe0333f); // prettier-ignore
};

const lettering =
  (lines: readonly string[]): Mural =>
  (brush, roll) => {
    const { w, h } = brush;
    brush.shape(all(brush), 0x14203a);
    for (let i = 0; i < 12; i += 1)
      brush.blob(roll() * w, roll() * h, 0.2 + roll() * 0.5, 0.2 + roll() * 0.5, [0x2fa7b8, 0x7b4fa3, 0xd6336c, 0x2f7d6a][i % 4]!, 0, 10); // prettier-ignore
    const high = Math.min((h * 0.7) / lines.length, (w * 0.86) / Math.max(...lines.map((line) => textWide(line, 1)))); // prettier-ignore
    lines.forEach((line, i) => {
      const y = h / 2 + (lines.length / 2 - i - 1) * high * 1.2 + high * 0.1;
      brush.words(line, w / 2 + high * 0.09, y - high * 0.09, high, 0x0a0d18);
      brush.words(line, w / 2, y, high, i % 2 === 0 ? 0xffd23f : 0xff7a4a);
    });
  };

export const MURALS: readonly Mural[] = Object.freeze([
  sunrise, calavera, whale, dreamer, pigeonKing, hummingbird, nopal, fogFriend, heartHands,
  lettering(['LA MISSION']), lettering(['ART', 'IS RENT']), lettering(['STILL', 'HERE']),
]); // prettier-ignore

/** What the player sprays on the free wall, one after another, in no order anybody planned. */
export const TAGS: readonly Mural[] = Object.freeze([
  (it) => { it.words('HELLO', it.w * 0.3, it.h * 0.55, it.h * 0.24, 0xe0333f); },
  (it) => { it.petals(it.w * 0.75, it.h * 0.64, it.h * 0.2, 7, 0xd76aa6, 0xf7c948); },
  (it) => { it.line(arc(it.w * 0.55, it.h * 0.3, it.h * 0.17, 0, Math.PI * 2, 14), 0.08, 0x2f6fc0); it.line(arc(it.w * 0.55, it.h * 0.3, it.h * 0.09, Math.PI, Math.PI * 2, 6), 0.06, 0x2f6fc0); for (const s of [-1, 1]) it.blob(it.w * 0.55 + s * it.h * 0.06, it.h * 0.35, 0.05, 0.07, 0x2f6fc0, 0, 7); },
  (it) => { it.words('SHIP IT', it.w * 0.24, it.h * 0.17, it.h * 0.17, 0x1f8f7d); },
  (it) => { const [x, y, r] = [it.w * 0.12, it.h * 0.42, it.h * 0.1]; for (const s of [-1, 1]) it.blob(x + s * r * 0.55, y, r * 0.65, r * 0.65, 0xf0862f, 0, 10); it.shape([[x - r * 1.1, y - r * 0.2], [x, y - r * 1.4], [x + r * 1.1, y - r * 0.2]], 0xf0862f); },
  (it) => { it.line([[it.w * 0.08, it.h * 0.84], [it.w * 0.2, it.h * 0.92], [it.w * 0.32, it.h * 0.83], [it.w * 0.44, it.h * 0.92], [it.w * 0.56, it.h * 0.83]], 0.09, 0x7b4fa3); },
  (it) => { it.words('NO FUNDING', it.w * 0.72, it.h * 0.08, it.h * 0.13, 0x26303c); it.line([[it.w * 0.52, it.h * 0.15], [it.w * 0.93, it.h * 0.13]], 0.06, 0xe0333f); },
  (it) => { const [x, y] = [it.w * 0.9, it.h * 0.36]; for (const s of [-1, 0, 1]) it.shape([[x + (s - 0.45) * 0.2, y], [x + (s + 0.45) * 0.2, y], [x + s * 0.24, y + 0.32]], 0xf7c531); it.line([[x - 0.32, y], [x + 0.32, y]], 0.1, 0xf7c531); },
]); // prettier-ignore
