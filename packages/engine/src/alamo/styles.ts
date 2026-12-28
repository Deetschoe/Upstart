/**
 * What the houses round Alamo Square look like: three ways of building between 1870 and 1910, in
 * two dozen colours, on the plots the city really has.
 *
 * The seven that everybody knows and the mansion further north are built by hand: see `ladies.ts`
 * and `mansion.ts`.
 */

import { CHEEK_M, type Entry, planEntry } from './entry.js';
import type { Flat } from './kit.js';
import { Kit, paint } from './kit.js';
import {
  archBoard,
  bay,
  bayLine,
  cornice,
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
  stairs,
  WALL_W,
} from './parts.js';
import type { Plot } from './plots.js';

const scheme = (
  body: number,
  trim: number,
  accent: number,
  door_: number,
  foot: number,
  roof = 0x5c5854,
): Scheme => Object.freeze({ body, trim, accent, door: door_, foot, roof });

/** Painted for a sunny day and gone over by the fog since. */
const SCHEMES: readonly Scheme[] = Object.freeze([
  scheme(0xb9c7c9, 0xf1ede2, 0x5f7f8c, 0x7a2e2a, 0x8f989a),
  scheme(0xdcc48e, 0xf4eedd, 0xa05c3a, 0x3e5a4c, 0xa89878),
  scheme(0x8ba08a, 0xefe8d5, 0xb98a4a, 0x5a2f26, 0x7b8478),
  scheme(0xe7ddc8, 0xfaf6ec, 0x9a7f62, 0x2f4a5c, 0xb3a896),
  scheme(0x3f5269, 0xe9e4d8, 0xb08a4e, 0xa33b2c, 0x39434f),
  scheme(0xc98f7a, 0xf3e8d8, 0x7d3f3a, 0x33524a, 0x94796d),
  scheme(0xa99bb5, 0xf2ecdf, 0x6b5480, 0x4b3a5c, 0x857d8c),
  scheme(0xb8b38a, 0xf3eedc, 0x6b7a4c, 0x7d3428, 0x8d8a6e),
  scheme(0xd9d6cc, 0xffffff, 0x7f8b8f, 0x1f2a33, 0x9c9a92),
  scheme(0x7f9fb8, 0xf3efe3, 0xcfa85c, 0x8a3a32, 0x74828c),
  scheme(0xe3b98f, 0xf8efdf, 0x9c5a44, 0x4d6a63, 0xab8f78),
  scheme(0x6d7f6a, 0xe8dfc6, 0xc29a55, 0x3a2a26, 0x5e685c),
  scheme(0xc9b3a0, 0xf5eee2, 0x7b5a50, 0x2f5a5e, 0x97877a),
  scheme(0xefe3a8, 0xfbf7e8, 0x6f8fa5, 0x9a4632, 0xb5ab84),
  scheme(0x8c4a42, 0xe9dcc4, 0xc89a4e, 0x26382f, 0x6a4a44),
  scheme(0xa9c0b0, 0xf4f0e2, 0x4d7566, 0xb0603a, 0x84948a),
  scheme(0xd4c7d4, 0xf7f1ec, 0x8f6d92, 0x38405c, 0x9d929e),
  scheme(0x5e6e7c, 0xdedacf, 0x9fb4be, 0xc08a3a, 0x515a62),
  scheme(0xcdb77c, 0xf0e6c8, 0x5e6f57, 0x6e2c2c, 0x988a64),
  scheme(0xb7d0d6, 0xfcfaf3, 0xd08a78, 0x35566a, 0x8fa0a4),
  scheme(0x9a8468, 0xece0c8, 0x46604f, 0x7e3a26, 0x766a58),
  scheme(0xf0d9c6, 0xfffaf0, 0xb77a6a, 0x4a5f78, 0xb09c8c),
]);

export type Style = 'italianate' | 'stick' | 'queen-anne' | 'flats';

/** Houses that people know by their colours. */
const KNOWN: Readonly<Record<string, { readonly style: Style; readonly scheme: Scheme }>> =
  Object.freeze({
    'golden-gate-1405': {
      style: 'italianate',
      scheme: scheme(0x7a5664, 0xc9a95f, 0x8f4a4c, 0x3a2326, 0x9a4b40, 0x8a5a4c),
    },
    'golden-gate-1421': {
      style: 'italianate',
      scheme: scheme(0x6b5a62, 0xb9a66a, 0x7d4a58, 0x3a2a30, 0x77706a, 0x8f5148),
    },
    'steiner-700': {
      style: 'flats',
      scheme: scheme(0xfdf1d2, 0xfaf4e2, 0xcdb981, 0x4b4238, 0xc9bd9c),
    },
  });

export function styleOf(plot: Plot): Style {
  const known = KNOWN[plot.id];
  if (known !== undefined) return known.style;
  const pick = picker(plot.index)(20);
  if (plot.widthM > 9.4) return 'flats';
  if (plot.widthM > 7.6) return pick < 0.45 ? 'flats' : pick < 0.75 ? 'italianate' : 'queen-anne';
  return pick < 0.36 ? 'italianate' : pick < 0.62 ? 'stick' : 'queen-anne';
}

export function schemeOf(plot: Plot): Scheme {
  const known = KNOWN[plot.id];
  if (known !== undefined) return known.scheme;
  // Houses that stand side by side are side by side in the plan, and this keeps them apart.
  return SCHEMES[(plot.index * 7) % SCHEMES.length] ?? (SCHEMES[0] as Scheme);
}

/** The height of a storey, give or take what the city's model leaves for them. */
const STOREY_M = 3.35;

interface Frame {
  /** Which side the door is on. */
  readonly left: boolean;
  readonly entryU: Flat;
  /** Where the big bay is, or the bays. */
  readonly bays: readonly Flat[];
}

function frameOf(plot: Plot, style: Style, pick: (nth: number) => number): Frame {
  const { widthM: wide, ground } = plot;
  const lean = ground[0] - ground[1];
  // The door is on the high side of a hill and the garage on the low one.
  const left = Math.abs(lean) > 0.2 ? lean > 0 : pick(21) < 0.5;
  const clear = wide < 5.4 ? 1.25 : 1.5;
  if (style === 'flats' && wide > 7) {
    const n = Math.max(2, Math.round(wide / 5));
    const middle = wide / 2;
    const entryU: Flat =
      n % 2 === 0 ? [middle - 0.8, middle + 0.8] : [0.3 + CHEEK_M, 0.3 + CHEEK_M + 1.6];
    const from = n % 2 === 0 ? 0 : 2.5;
    const each = (wide - from) / (n % 2 === 0 ? n : n - 1);
    const count = n % 2 === 0 ? n : n - 1;
    const room = Math.min(3, each - 1.3 - (n === 2 ? 0.3 : 0));
    const bays = Array.from({ length: count }, (_, i): Flat => {
      let c = from + each * (i + 0.5);
      if (n === 2) c += i === 0 ? -0.35 : 0.35;
      return [c - room / 2, c + room / 2];
    });
    return { left: true, entryU, bays };
  }
  const near = 0.22 + CHEEK_M;
  const entryU: Flat = left ? [near, near + clear] : [wide - near - clear, wide - near];
  const from = near + clear + CHEEK_M + 0.22;
  const big = Math.min(3.5, wide - from - 0.2);
  const at = from + (wide - from - big) * 0.6;
  return { left, entryU, bays: [left ? [at, at + big] : [wide - at - big, wide - at]] };
}

/** A small porch: two turned posts on the walls of the stairs, and what they carry. */
function porch(house: House, topY: number, kind: Style): void {
  const { kit, entry, scheme: colours, pick } = house;
  const { u0, u1, floorY } = entry;
  const trim = paint('paint', colours.trim);
  const accent = paint('paint', colours.accent);
  const w = -0.16;
  const on = floorY + 0.62;
  const [a, b] = [u0 - CHEEK_M / 2, u1 + CHEEK_M / 2];
  const beam = topY - 0.42;
  for (const u of [a, b]) {
    post(kit, [u, w], on, beam, kind === 'italianate' ? 0.11 : 0.085, trim, accent);
    if (kit.isFine)
      kit.box([u - 0.09, u + 0.09], [on, beam], [WALL_W, WALL_W + 0.1], trim, 'front and sides');
  }
  const line: Flat[] = [
    [a - 0.12, WALL_W],
    [a - 0.12, w + 0.14],
    [b + 0.12, w + 0.14],
    [b + 0.12, WALL_W],
  ];
  const look = kind === 'stick' ? paint('rail', colours.trim, 2) : paint('paint', colours.trim);
  kit.walls(line, beam, topY - 0.1, look);
  kit.level(line, beam, trim, true);
  kit.level(line, topY, paint('shingles', colours.roof));
  kit.moulding(
    line,
    topY - 0.14,
    [
      [0, 0],
      [0.16, 0.04],
      [0.16, 0.12],
      [0, 0.18],
    ],
    trim,
  );
  if (kind === 'queen-anne') {
    archBoard(
      kit,
      [a + 0.06, b - 0.06],
      beam - 0.62,
      beam + 0.02,
      w + 0.1,
      paint(pick(23) > 0.5 ? 'rail' : 'sunburst', colours.trim, 1),
    );
    const middle = (a + b) / 2;
    const half = (b - a) / 2 + 0.2;
    const peak = topY + half * 0.85;
    kit.piece(
      [
        [a - 0.2, topY, w + 0.2],
        [b + 0.2, topY, w + 0.2],
        [middle, peak, w + 0.2],
      ],
      paint('sunburst', colours.accent),
    );
    const roof = paint('shingles', colours.roof);
    kit.piece(
      [
        [a - 0.3, topY - 0.06, WALL_W],
        [a - 0.3, topY - 0.06, w + 0.28],
        [middle, peak + 0.06, w + 0.28],
        [middle, peak + 0.06, WALL_W],
      ],
      roof,
    );
    kit.piece(
      [
        [b + 0.3, topY - 0.06, w + 0.28],
        [b + 0.3, topY - 0.06, WALL_W],
        [middle, peak + 0.06, WALL_W],
        [middle, peak + 0.06, w + 0.28],
      ],
      roof,
    );
    kit.piece(
      [
        [a - 0.3, topY - 0.06, w + 0.29],
        [a - 0.02, topY - 0.02, w + 0.29],
        [middle, peak - 0.16, w + 0.29],
        [middle, peak + 0.06, w + 0.29],
      ],
      trim,
    );
    kit.piece(
      [
        [b + 0.02, topY - 0.02, w + 0.29],
        [b + 0.3, topY - 0.06, w + 0.29],
        [middle, peak + 0.06, w + 0.29],
        [middle, peak - 0.16, w + 0.29],
      ],
      trim,
    );
  } else if (kind === 'italianate') {
    archBoard(kit, [a + 0.08, b - 0.08], beam - 0.34, beam + 0.02, w + 0.1, trim);
  }
}

/** The long wall on the other street, if there is one: a corner house has two fronts. */
export function flankOf(plot: Plot): readonly [Flat, Flat] | null {
  if (plot.corner === 0) return null;
  let best: readonly [Flat, Flat] | null = null;
  let most = 6;
  plot.ring.forEach((a, i) => {
    const b = plot.ring[(i + 1) % plot.ring.length] ?? a;
    const along = (b[1] - a[1]) * -plot.corner;
    if (along > most && along > 3 * Math.abs(b[0] - a[0])) {
      most = along;
      best = [a, b];
    }
  });
  return best;
}

function flankBays(house: House, floors: readonly number[], topY: number, storeyM: number): void {
  const flank = flankOf(house.plot);
  const upper = floors.slice(1);
  if (flank === null || upper.length === 0) return;
  house.kit.against(flank[0], flank[1], (long) => {
    const count = Math.max(1, Math.floor(long / 8.5));
    for (let i = 0; i < count; i += 1) {
      const middle = (long * (i + 0.5)) / count;
      const line = bayLine([middle - 1.5, middle + 1.5], 0.7, 0, 0.85);
      bay(house, {
        line,
        y0: (upper[0] ?? 0) - 0.05,
        y1: topY,
        floors: upper,
        storeyM,
        hangs: true,
      });
      house.kit.level(line, topY, paint('deck', 0x6f6a66));
    }
  });
}

export function houseEntry(plot: Plot): Entry {
  const style = styleOf(plot);
  const [u0, u1] = frameOf(plot, style, picker(plot.index)).entryU;
  const room = plot.top - Math.max(plot.ground[0], plot.ground[1]);
  const riseM = Math.min(style === 'flats' ? 1.1 : 1.9, Math.max(0.3, room - 6.2));
  return planEntry(plot, { u0, u1, riseM, headW: -0.06 });
}

/** One of the many. */
export function buildHouse(plot: Plot, leastM: number): Kit {
  const kit = new Kit(
    { x: plot.x, z: plot.z, y: Math.max(...plot.ground), headingRad: plot.headingRad },
    leastM,
  );
  const pick = picker(plot.index);
  const style = styleOf(plot);
  const colours = schemeOf(plot);
  const { widthM: wide, top } = plot;
  const frame = frameOf(plot, style, pick);
  const room = top - Math.max(plot.ground[0], plot.ground[1]);
  const entry = houseEntry(plot);
  const house: House = { kit, plot, scheme: colours, entry, pick };
  const isGabled = style === 'queen-anne';
  const roofRise = isGabled ? Math.min(wide * 0.52, 3.9, room * 0.32) : 0;
  const capM = isGabled ? 0.35 : style === 'flats' ? 0.75 : 1.05;
  const crownY = top - roofRise;
  const count = Math.max(
    1,
    Math.min(8, Math.round((crownY - capM * 0.6 - entry.floorY) / STOREY_M)),
  );
  const storeyM = (crownY - capM - entry.floorY) / count + 0.02;
  const floors = Array.from({ length: count }, (_, i) => entry.floorY + i * storeyM);
  const porchTop = entry.floorY + Math.min(3.05, storeyM - 0.12);
  const wall = paint('boards', colours.body, pick(3) * 255);

  shell(house, isGabled ? crownY : crownY - 0.55);
  front(house, crownY, porchTop - 0.25, wall);
  porch(house, porchTop, style);
  door(house, Math.min(2.65, porchTop - entry.floorY - 0.4), style === 'flats' ? 1.4 : 1.1);
  stairs(house);

  // Bays, from the pavement on or from the second floor on.
  const isSquare = style === 'stick' || (style === 'flats' && pick(24) < 0.4);
  const hood = style === 'stick' ? 'gable' : style === 'flats' ? 'none' : 'flat';
  const arched = style === 'italianate' && pick(25) < 0.45;
  const between = style === 'queen-anne' ? 'scales' : style === 'stick' ? 'panels' : 'boards';
  const hung = style === 'flats' && count > 1 && pick(26) < 0.7;
  const lines = frame.bays.map((span) =>
    bayLine(span, isSquare ? 0.02 : Math.min(0.72, (span[1] - span[0]) * 0.26)),
  );
  const wider: Flat[] = [];
  lines.forEach((line, i) => {
    const span = frame.bays[i] ?? [0, 0];
    wider.push(span);
    bay(house, {
      line,
      y0: hung ? (floors[1] ?? 0) - 0.05 : plot.foot,
      y1: crownY,
      floors: hung ? floors.slice(1) : floors,
      storeyM,
      sash: { arched, hood },
      between,
      hangs: hung,
    });
    if (hung) {
      kit.against([span[0], WALL_W], [span[1], WALL_W], (long) => {
        sash(
          house,
          long / 2,
          Math.min(2, long - 0.4),
          entry.floorY + 0.75,
          Math.min(1.9, storeyM - 1.3),
          { hood: 'flat' },
        );
      });
    }
    garage(house, span, hung ? WALL_W : 0);
  });

  // Over the door: a window to each floor, or a second bay on a broad house.
  const middle = (entry.u0 + entry.u1) / 2;
  const isBroad = wide > 7.5 && style !== 'flats';
  const upper = floors.slice(1);
  let line: Flat[] = [[0, WALL_W]];
  const spans = [...lines];
  if (isBroad && upper.length > 0) {
    const half = 1.25;
    const over = bayLine(
      [Math.max(0.1, middle - half), Math.min(wide - 0.1, middle + half)],
      isSquare ? 0.02 : 0.6,
    );
    bay(house, {
      line: over,
      y0: porchTop + 0.25,
      y1: crownY,
      floors: upper,
      storeyM,
      sash: { arched, hood },
      between,
      hangs: true,
    });
    spans.push(over);
  } else {
    for (const floor of upper) {
      kit.against([0, WALL_W], [wide, WALL_W], () => {
        sash(house, middle, 1.02, floor + 0.72, Math.min(2.05, storeyM - 1.25), { arched, hood });
      });
    }
  }
  spans.sort((a, b) => (a[0]?.[0] ?? 0) - (b[0]?.[0] ?? 0));
  for (const span of spans) line.push(...span);
  line.push([wide, WALL_W]);
  line = line.filter(
    (p, i) =>
      i === 0 || Math.hypot(p[0] - (line[i - 1]?.[0] ?? 0), p[1] - (line[i - 1]?.[1] ?? 0)) > 0.02,
  );

  if (isGabled) {
    const backW = -Math.min(depthOf(plot), 13);
    kit.level(
      [
        [0, 0.02],
        [wide, 0.02],
        [wide, WALL_W],
        [0, WALL_W],
      ],
      crownY,
      paint('paint', colours.trim),
      true,
    );
    kit.wall([0, 0.02], [wide, 0.02], crownY - 0.36, crownY + 0.02, paint('rail', colours.trim, 3));
    kit.wall(
      [wide, 0.02],
      [wide, WALL_W],
      crownY - 0.36,
      crownY + 0.02,
      paint('paint', colours.trim),
    );
    kit.wall([0, WALL_W], [0, 0.02], crownY - 0.36, crownY + 0.02, paint('paint', colours.trim));
    kit.wall([wide, -0.02], [0, -0.02], crownY - 0.36, crownY, paint('paint', colours.trim));
    gable(house, {
      u0: 0.06,
      u1: wide - 0.06,
      eaveY: crownY,
      ridgeY: top,
      faceW: 0.02,
      backW,
      face: paint(pick(27) < 0.7 ? 'scales' : 'boards', colours.body),
      roof: paint('shingles', colours.roof, 0),
      finial: pick(28) < 0.6,
    });
    kit.against([0, 0.02], [wide, 0.02], (long) => {
      const high = Math.min(1.25, roofRise * 0.42);
      if (high > 0.7)
        sash(house, long / 2, Math.min(1.5, wide * 0.22), crownY + 0.32, high, {
          hood: 'gable',
          arched: pick(29) < 0.3,
        });
    });
  } else {
    cornice(house, line, crownY, capM * 0.86, style === 'flats' ? 0.42 : 0.36);
    for (const span of spans) kit.level(span, crownY + 0.02, paint('deck', 0x6f6a66));
    // The false front from behind: it hides the roof from the street and nothing from the hill.
    const back = WALL_W - 0.22;
    kit.level(
      [
        [0, WALL_W],
        [wide, WALL_W],
        [wide, back],
        [0, back],
      ],
      crownY + 0.02,
      paint('paint', colours.trim),
    );
    kit.wall([wide, back], [0, back], crownY - 0.6, crownY + 0.02, paint('boards', colours.body));
    if (style === 'stick') {
      const span = frame.bays[0] ?? [0, 0];
      const c = (span[0] + span[1]) / 2;
      gable(house, {
        u0: c - 1,
        u1: c + 1,
        eaveY: crownY - 0.1,
        ridgeY: crownY + 1.1,
        faceW: 0.12,
        backW: -1.6,
        face: paint('sunburst', colours.accent),
        roof: paint('shingles', colours.roof),
        overM: 0.2,
        finial: true,
      });
    }
  }
  if (style === 'stick' && kit.isFine) {
    // The sticks it is named after, up its corners.
    for (const [u, w] of (lines[0] ?? []).slice(1, 3)) {
      kit.box(
        [u - 0.08, u + 0.08],
        [entry.floorY, crownY - capM],
        [w - 0.02, w + 0.06],
        paint('paint', colours.trim),
        'front and sides',
      );
    }
  }
  flankBays(house, floors, isGabled ? crownY - 0.4 : crownY - 0.6, storeyM);
  const span = frame.bays[0] ?? [0, 0];
  const free: Flat = frame.left
    ? [entry.u1 + CHEEK_M + 0.1, span[0] + 0.1]
    : [span[1] - 0.1, entry.u0 - CHEEK_M - 0.1];
  forecourt(house, style === 'flats' ? [0, 0] : free);
  return kit;
}

/** The same house from the other side of the park: its shape and colours and nothing else. */
export function buildFar(plot: Plot, colours: Scheme, gableM: number): Kit {
  const kit = new Kit(
    { x: plot.x, z: plot.z, y: Math.max(...plot.ground), headingRad: plot.headingRad },
    9,
  );
  const pick = picker(plot.index);
  const { widthM: wide, foot, top } = plot;
  const look = paint('storeys', colours.body, pick(1) * 255);
  const house: House = {
    kit,
    plot,
    scheme: colours,
    pick,
    entry: { u0: 0, u1: 0, floorY: 0, doorW: 0, headW: 0, footW: 0, steps: 0 },
  };
  const roofY = top - gableM;
  shell(house, roofY);
  const from = wide * (wide > 9 ? 0.12 : 0.42);
  const line: Flat[] = [
    [0, WALL_W],
    [from, WALL_W],
    [from + 0.4, 0],
    [wide - 0.6, 0],
    [wide - 0.2, WALL_W],
    [wide, WALL_W],
  ];
  kit.walls(line, foot, roofY, look);
  kit.level(line.slice(1, 5), roofY, paint('deck', 0x6f6a66));
  if (gableM > 0) {
    const middle = wide / 2;
    const back = -Math.min(depthOf(plot), 13);
    const roof = paint('shingles', colours.roof);
    const w = 0.3;
    kit.piece(
      [
        [0, roofY, 0],
        [wide, roofY, 0],
        [middle, top, 0],
      ],
      paint('boards', colours.body),
    );
    kit.piece(
      [
        [wide, roofY, back],
        [0, roofY, back],
        [middle, top, back],
      ],
      paint('boards', colours.body),
    );
    kit.piece(
      [
        [-0.2, roofY - 0.2, back],
        [-0.2, roofY - 0.2, w],
        [middle, top, w],
        [middle, top, back],
      ],
      roof,
    );
    kit.piece(
      [
        [wide + 0.2, roofY - 0.2, w],
        [wide + 0.2, roofY - 0.2, back],
        [middle, top, back],
        [middle, top, w],
      ],
      roof,
    );
  } else {
    kit.wall(
      [0, WALL_W + 0.3],
      [wide, WALL_W + 0.3],
      roofY - 0.5,
      roofY + 0.02,
      paint('paint', colours.trim),
    );
  }
  return kit;
}

/** How much of a house's height is its gable, so that both copies agree. */
export function gableOf(plot: Plot): number {
  if (styleOf(plot) !== 'queen-anne') return 0;
  const room = plot.top - Math.max(plot.ground[0], plot.ground[1]);
  return Math.min(plot.widthM * 0.52, 3.9, room * 0.32);
}
