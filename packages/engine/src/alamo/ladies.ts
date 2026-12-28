/**
 * The row on Steiner Street that is on every postcard: seven houses of the 1890s that step down the
 * hill, each from the same plans and none like another, and the tall corner house above them.
 *
 * Built after photographs: where the stairs, the bays, the balcony and the garage are, what is in
 * the gable, and the colours each of them wears.
 */

import { CHEEK_M, type Entry, planEntry } from './entry.js';
import { type Flat, Kit, paint } from './kit.js';
import {
  archBoard,
  bay,
  bayLine,
  depthOf,
  door,
  forecourt,
  front,
  gable,
  garage,
  type House,
  picker,
  post,
  sash,
  type Scheme,
  shell,
  spike,
  stairs,
  WALL_W,
} from './parts.js';
import type { Plot } from './plots.js';

export interface Lady extends Scheme {
  /** The panels either side of the window in the gable. */
  readonly panel: number;
  /** What the gable is covered with. */
  readonly face: 'scales' | 'boards' | 'lattice';
  /** Whether the porch has a round arch, or posts and a frieze. */
  readonly arch: boolean;
  /** The band of carving under the balcony. */
  readonly band: 'frieze' | 'rings' | 'brackets';
}

export const LADIES: Readonly<Record<string, Lady>> = Object.freeze({
  'steiner-720': {
    body: 0xb9b27c,
    trim: 0xe9e2bd,
    accent: 0x7f7a48,
    door: 0x5b4a2c,
    roof: 0x4d4d4e,
    foot: 0xc8c39c,
    panel: 0x8f8a55,
    face: 'boards',
    arch: true,
    band: 'rings',
  },
  'steiner-718': {
    body: 0xc3c8ae,
    trim: 0xf0efdf,
    accent: 0x8a937a,
    door: 0x33261f,
    roof: 0x474a4b,
    foot: 0xd6d6c4,
    panel: 0xa3ab90,
    face: 'scales',
    arch: false,
    band: 'rings',
  },
  'steiner-716': {
    body: 0xeed996,
    trim: 0xfaf3d9,
    accent: 0xb5442f,
    door: 0xe4d29b,
    roof: 0x9b8068,
    foot: 0xa8332a,
    panel: 0xb5442f,
    face: 'boards',
    arch: true,
    band: 'brackets',
  },
  'steiner-714': {
    body: 0xd9bfa2,
    trim: 0xf6ead8,
    accent: 0x7a3b30,
    door: 0xcdb391,
    roof: 0x8a5644,
    foot: 0xd8cbb8,
    panel: 0xb98f74,
    face: 'scales',
    arch: false,
    band: 'rings',
  },
  'steiner-712': {
    body: 0xa9cdd8,
    trim: 0xf3f7f5,
    accent: 0x5d90a4,
    door: 0x7fb0bf,
    roof: 0x45494e,
    foot: 0xc9dde0,
    panel: 0x7fb1c2,
    face: 'scales',
    arch: true,
    band: 'frieze',
  },
  'steiner-710': {
    body: 0xe9dcbd,
    trim: 0xfbf6e6,
    accent: 0xc79a45,
    door: 0xd8ccae,
    roof: 0x55524e,
    foot: 0xd9cfb8,
    panel: 0xd8b45c,
    face: 'lattice',
    arch: false,
    band: 'brackets',
  },
});

/** The navy one at the bottom of the hill, which has a hipped roof and a turret instead. */
const CORNER: Scheme = Object.freeze({
  body: 0x3c4a60,
  trim: 0xe8e6de,
  accent: 0x8a94a4,
  door: 0x7a2c2a,
  roof: 0x7d6a58,
  foot: 0x4a5464,
});

/** The roof's own height, which all of them share. */
export const LADY_GABLE_M = 3.35;

function start(plot: Plot, leastM: number): Kit {
  const { x, z, headingRad, ground } = plot;
  return new Kit({ x, z, y: Math.max(...ground), headingRad }, leastM);
}

export function ladyEntry(plot: Plot): Entry {
  const near = 0.3 + CHEEK_M;
  return planEntry(plot, { u0: near, u1: near + 1.45, riseM: 2.35, headW: -0.06 });
}

export function cornerEntry(plot: Plot): Entry {
  const near = plot.widthM - 1.95;
  return planEntry(plot, { u0: near, u1: near + 1.45, riseM: 1.7, headW: -0.06 });
}

export function buildLady(plot: Plot, look: Lady, leastM: number): Kit {
  const kit = start(plot, leastM);
  const { widthM: wide, top } = plot;
  const entry = ladyEntry(plot);
  const house: House = { kit, plot, scheme: look, entry, pick: picker(plot.index) };
  const trim = paint('paint', look.trim);
  const accent = paint('paint', look.accent);
  const eaveY = top - LADY_GABLE_M;
  const storeyM = (eaveY - 0.5 - entry.floorY) / 2;
  const second = entry.floorY + storeyM;
  const wall = paint('boards', look.body);

  shell(house, eaveY);
  front(house, eaveY, second - 0.55, wall);
  stairs(house);
  door(house, Math.min(2.55, storeyM - 0.8), 1.1);

  // The bay on the right, from the garage up to the gable.
  const from = entry.u1 + CHEEK_M + 0.3;
  const span: Flat = [from, wide - 0.22];
  const line = bayLine(span, 0.74);
  bay(house, {
    line,
    y0: plot.foot,
    y1: eaveY - 0.02,
    floors: [entry.floorY, second],
    storeyM: storeyM + 0.16,
    sash: { hood: 'flat' },
    between: look.band === 'frieze' ? 'frieze' : 'panels',
  });
  garage(house, [span[0] + 0.62, span[1] - 0.62], 0);

  // The porch on the left, which carries the balcony.
  const [a, b] = [entry.u0 - CHEEK_M / 2, entry.u1 + CHEEK_M / 2];
  const deckY = second - 0.05;
  const beam = second - 0.62;
  const w = -0.14;
  for (const u of [a, b]) post(kit, [u, w], entry.floorY + 0.62, beam, 0.09, trim, accent);
  const porch: Flat[] = [
    [0.02, WALL_W],
    [0.02, 0.02],
    [from + 0.02, 0.02],
    [from + 0.02, WALL_W],
  ];
  const bands = {
    frieze: paint('frieze', look.accent),
    rings: paint('rail', look.trim, 2),
    brackets: paint('rail', look.trim, 3),
  };
  kit.walls(porch, beam, deckY, bands[look.band]);
  kit.level(porch, beam, trim, true);
  kit.level(porch, deckY, paint('deck', 0x8b8378));
  kit.moulding(
    porch,
    deckY - 0.12,
    [
      [0, 0],
      [0.13, 0.05],
      [0.13, 0.14],
      [0, 0.18],
    ],
    trim,
  );
  if (look.arch) {
    archBoard(kit, [a + 0.08, b - 0.08], beam - 0.82, beam + 0.02, 0, paint('paint', look.trim));
  } else {
    archBoard(kit, [a + 0.08, b - 0.08], beam - 0.42, beam + 0.02, 0, paint('rail', look.trim, 1));
  }
  // The balcony, and the window that gives on to it.
  kit.wall([0.06, -0.02], [from, -0.02], deckY + 0.06, deckY + 0.86, paint('rail', look.trim));
  kit.box([0.02, from], [deckY + 0.84, deckY + 0.94], [-0.1, 0.05], trim, 'nothing under');
  kit.wall([from, -0.05], [0.06, -0.05], deckY + 0.06, deckY + 0.86, paint('rail', look.trim));
  kit.against([0, WALL_W], [wide, WALL_W], () => {
    sash(house, (a + b) / 2, 1.05, second + 0.42, storeyM - 0.95, { hood: 'flat' });
  });
  post(kit, [0.12, -0.08], deckY + 0.86, eaveY - 0.4, 0.075, trim, accent);

  // The front of the gable stands out over both, on a frieze with brackets and a row of dentils.
  const [l, r] = [0.03, wide - 0.03];
  const lip: Flat[] = [
    [l, WALL_W],
    [l, 0.05],
    [r, 0.05],
    [r, WALL_W],
  ];
  kit.walls(lip, eaveY - 0.42, eaveY + 0.12, paint('rail', look.trim, 3));
  kit.level(lip, eaveY - 0.42, trim, true);
  archBoard(kit, [0.2, from - 0.06], eaveY - 0.86, eaveY - 0.4, 0, paint('rail', look.trim, 1));
  kit.moulding(
    lip,
    eaveY + 0.02,
    [
      [0, 0],
      [0.24, 0.06],
      [0.24, 0.16],
      [0, 0.22],
    ],
    trim,
  );
  const surface =
    look.face === 'lattice' ? paint('rail', look.trim, 1) : paint(look.face, look.body);
  gable(house, {
    u0: 0.04,
    u1: wide - 0.04,
    eaveY,
    ridgeY: top,
    faceW: 0.06,
    backW: -Math.min(depthOf(plot), 15),
    face: surface,
    roof: paint('shingles', look.roof),
    overM: 0.42,
    finial: true,
  });
  kit.against([0, 0.06], [wide, 0.06], () => {
    const c = wide / 2;
    const sill = eaveY + 0.42;
    if (look.face === 'lattice') {
      // Two narrow windows with a gold fan over them.
      kit.box([c - 0.82, c + 0.82], [sill - 0.06, sill + 1.12], [0, 0.05], trim, 'front and sides');
      sash(house, c - 0.36, 0.64, sill, 1.02, { hood: 'none' });
      sash(house, c + 0.36, 0.64, sill, 1.02, { hood: 'none' });
      kit.piece(
        [
          [c - 0.7, sill + 1.12, 0.08],
          [c + 0.7, sill + 1.12, 0.08],
          [c + 0.42, sill + 1.62, 0.08],
          [c - 0.42, sill + 1.62, 0.08],
        ],
        paint('sunburst', look.panel),
      );
      return;
    }
    sash(house, c, 1.1, sill, 0.98, { hood: 'gable' });
    if (!kit.isFine) return;
    // A panel in each corner, framed.
    for (const side of [-1, 1]) {
      const [p, q] = [c + side * 2.45, c + side * 0.82];
      const at = (u: number, y: number): readonly [number, number, number] => [u, y, 0.035];
      const tip = sill + 1.02;
      const panel = [at(p, sill - 0.02), at(q, sill - 0.02), at(q, tip)] as const;
      kit.piece(side < 0 ? panel : [panel[1], panel[0], panel[2]], paint('paint', look.panel));
    }
  });
  forecourt(house, [entry.u1 + CHEEK_M + 0.08, span[0] + 0.5]);
  return kit;
}

/** The first of the row from below: two fronts, a turret with a point, and a roof with four sides. */
export function buildCornerLady(plot: Plot, leastM: number): Kit {
  const kit = start(plot, leastM);
  const { widthM: wide, top } = plot;
  const entry = cornerEntry(plot);
  const house: House = { kit, plot, scheme: CORNER, entry, pick: picker(plot.index) };
  const trim = paint('paint', CORNER.trim);
  const roof = paint('shingles', CORNER.roof);
  const eaveY = top - 2.9;
  const storeyM = (eaveY - 0.5 - entry.floorY) / 2;
  const second = entry.floorY + storeyM;
  shell(house, eaveY);
  front(house, eaveY, second - 0.5, paint('boards', CORNER.body));
  stairs(house);
  door(house, 2.5, 1.1);

  const c: Flat = [2.05, -0.75];
  const r = 1.95;
  const line = Array.from({ length: 6 }, (_, i): Flat => {
    const turn = ((i - 2.5) / 5) * 3.5;
    return [c[0] + Math.sin(turn) * r, c[1] + Math.cos(turn) * r];
  });
  bay(house, {
    line,
    y0: plot.foot,
    y1: eaveY,
    floors: [entry.floorY, second],
    storeyM: storeyM + 0.14,
    between: 'panels',
  });
  kit.moulding(
    line,
    eaveY - 0.62,
    [
      [0.02, 0],
      [0.05, 0.4],
      [0.34, 0.5],
      [0.34, 0.62],
      [0, 0.66],
    ],
    trim,
  );
  kit.turned(
    c,
    [
      [r + 0.42, eaveY],
      [r * 0.5, eaveY + 2],
      [0, eaveY + 3.5],
    ],
    10,
    roof,
  );
  spike(kit, c, eaveY + 3.4, 0.9, trim);

  // The porch, with a little balcony on it.
  const [a, b] = [entry.u0 - CHEEK_M / 2, entry.u1 + CHEEK_M / 2];
  const beam = second - 0.55;
  for (const u of [a, b]) post(kit, [u, -0.14], entry.floorY + 0.62, beam, 0.09, trim);
  const porch: Flat[] = [
    [a - 0.12, WALL_W],
    [a - 0.12, 0],
    [wide - 0.03, 0],
    [wide - 0.03, WALL_W],
  ];
  kit.walls(porch, beam, second - 0.05, paint('rail', CORNER.trim, 3));
  kit.level(porch, beam, trim, true);
  kit.level(porch, second - 0.05, paint('deck', 0x6f6a66));
  kit.wall(
    [a - 0.1, -0.04],
    [wide - 0.04, -0.04],
    second,
    second + 0.8,
    paint('rail', CORNER.trim),
  );
  kit.wall(
    [wide - 0.04, -0.06],
    [a - 0.1, -0.06],
    second,
    second + 0.8,
    paint('rail', CORNER.trim),
  );
  kit.against([0, WALL_W], [wide, WALL_W], () => {
    sash(house, (a + b) / 2, 1.05, second + 0.45, storeyM - 1, {});
  });
  const flat: Flat[] = [
    [c[0] + r * 0.9, WALL_W],
    [wide, WALL_W],
  ];
  kit.moulding(
    flat,
    eaveY - 0.62,
    [
      [0.02, 0],
      [0.05, 0.4],
      [0.34, 0.5],
      [0.34, 0.62],
      [0, 0.66],
    ],
    trim,
  );

  hipped(
    kit,
    [-0.35, wide + 0.1],
    [-Math.min(depthOf(plot), 15), WALL_W + 0.4],
    eaveY,
    top + 0.3,
    roof,
  );
  forecourt(house, [0.4, 3.4]);
  return kit;
}

/** A roof with four sides over a rectangle, and a ridge along the longer of its two ways. */
export function hipped(
  kit: Kit,
  [u0, u1]: Flat,
  [w0, w1]: Flat,
  eaveY: number,
  topY: number,
  look: ReturnType<typeof paint>,
): void {
  const [cu, cw] = [(u0 + u1) / 2, (w0 + w1) / 2];
  const half = Math.min(u1 - u0, w1 - w0) / 2;
  const [ru, rw] = [(u1 - u0) / 2 - half, (w1 - w0) / 2 - half];
  const [a, b]: [readonly [number, number, number], readonly [number, number, number]] =
    ru > rw
      ? [
          [cu - ru, topY, cw],
          [cu + ru, topY, cw],
        ]
      : [
          [cu, topY, cw + rw],
          [cu, topY, cw - rw],
        ];
  const [fl, fr] = [[u0, eaveY, w1] as const, [u1, eaveY, w1] as const];
  const [bl, br] = [[u0, eaveY, w0] as const, [u1, eaveY, w0] as const];
  if (ru > rw) {
    kit.piece([fl, fr, b, a], look);
    kit.piece([br, bl, a, b], look);
    kit.piece([fr, br, b], look);
    kit.piece([bl, fl, a], look);
  } else {
    kit.piece([fl, fr, a], look);
    kit.piece([br, bl, b], look);
    kit.piece([fr, br, b, a], look);
    kit.piece([bl, fl, a, b], look);
  }
  kit.level(
    [
      [u0, w1],
      [u1, w1],
      [u1, w0],
      [u0, w0],
    ],
    eaveY,
    look,
    true,
  );
}

export const CORNER_LADY = CORNER;
