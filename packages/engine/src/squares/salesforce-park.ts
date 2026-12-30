/**
 * Salesforce Park, four blocks long on the roof of the bus terminal: a path all round it between
 * two rows of gardens, a lawn with steps to sit on, a playground, tables round the great dome, and
 * water that jumps along the side where the buses go. Up there goes a glass gondola from Mission
 * Street, or the escalator in the Grand Hall. It is drawn on the axes of `terminal-plan.ts`: `x`
 * from Second Street to Beale Street, and `z` towards Howard Street.
 */

import type { Paint, Point } from '../places/place-builder.js';
import { createLift, type Lift } from '../park/lift.js';
import { bench, lampPost, paint, round, WHITE } from '../park/parts.js';
import { DARK_LEAF, FRESH_LEAF, LEAF, palm, shrub } from '../park/plants.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, facingOut, lathe, layOut, outlined, strut } from '../sights/shapes.js';
import { TERMINAL, terminalEdge, terminalStops } from '../world/landmarks/terminal-plan.js';
import {
  cafeTable, GLASS, jet, LINE, picnic, pillar, playground, POOL, STEEL, TIN_RED, turned, WOOD, type Site,
} from './kit.js'; // prettier-ignore
import type { SquareLife, SquareTools } from './near-squares.js';
import type { Spot2 } from './squares-plan.js';

const YAW = Math.PI / 4;
const { half: HALF, pavilion: HOUSE, domes: DOMES } = TERMINAL;
/** How much of the width, from either side, lies before the path and behind it. */
const PATH = [0.17, 0.27] as const;
/** The parapet is part of the building. */
const PARAPET_M = 0.9;
const BARK = paint(0x6e5f50);
const PAVING = paint(0xcfc6b2);
const PALE_GREEN = paint(0x8fae5c);
const SAGE = paint(0x8a9c78);
const OLIVE = paint(0x6c8450);
const BLOOMS = [paint(0xd9793f), paint(0xb85a8e), paint(0xe6c34a), paint(0x7c6fc0)];

/** Where the gondola stands in Mission Square, and where it comes in over the edge. */
const DOCK = Object.freeze({ low: [99.8, -69.6] as Spot2, high: [91.6, -24.5] as Spot2 });
/** The doors of the Grand Hall towards Mission Street, and the way out of it by the dome. */
const HALL = Object.freeze({ low: [63, -18.6] as Spot2, high: [51.5, 0] as Spot2 });

const at = (x: number, z: number): Spot2 => turned([TERMINAL.x, TERMINAL.z], YAW, x, z);
const into = (wx: number, wz: number): Spot2 => {
  const [dx, dz] = [wx - TERMINAL.x, wz - TERMINAL.z];
  return [(dx - dz) * Math.SQRT1_2, (dx + dz) * Math.SQRT1_2];
};
const eyeOf = (x: number, y: number, z: number): Point => {
  const [wx, wz] = at(x, z);
  return [wx, y, wz];
};
/** From the side of Howard Street, 0, to that of Mission Street, 1. */
const across = (x: number, share: number): number => {
  const [north, south] = terminalEdge(x);
  return -(south + (north - south) * share);
};
const shareAt = (x: number, z: number): number => {
  const [north, south] = terminalEdge(x);
  return (-z - south) / (north - south);
};

/** The beds between the path and the edge are heaped up. */
function rise(x: number, z: number): number {
  const share = shareAt(x, z);
  const fromSide = Math.min(share, 1 - share) / PATH[0];
  if (fromSide <= 0 || fromSide >= 1) return 0;
  const end = Math.min(1, Math.max(0, (HALF - 12 - Math.abs(x)) / 10));
  return Math.sin(fromSide * Math.PI) ** 2 * (0.75 + 0.35 * Math.sin(x / 11)) * end;
}

function* gardens(site: Site): Building<void> {
  const { b, ground, roll } = site;
  const spot = (x: number, z: number, up = 0.03): Point => {
    const [wx, wz] = at(x, z);
    return [wx, ground(wx, wz) + up, wz];
  };
  const stops = terminalStops(6).filter((x) => Math.abs(x) <= HALF - 11);
  const greens = [LEAF, PALE_GREEN, OLIVE, SAGE];
  for (const [i, x] of stops.slice(0, -1).entries()) {
    const next = stops[i + 1]!;
    const wears = greens[Math.floor(i / 5) % greens.length]!;
    for (const side of [0, 1])
      for (let k = 0; k < 4; k += 1) {
        const share = (n: number): number => Math.abs(side - (0.006 + (PATH[0] - 0.006) * (n / 4)));
        const [low, high] = side === 0 ? [k, k + 1] : [k + 1, k];
        const corner = (px: number, n: number): Point => spot(px, across(px, share(n)));
        b.quad(corner(x, low), corner(next, low), corner(next, high), corner(x, high), wears);
      }
  }
  yield;
  // What grows in the beds: taller towards the edge, with a gap wherever one looks out.
  let count = 0;
  for (let x = -198; x < 200; x += 4.4) {
    for (const side of [0, 1]) {
      count += 1;
      const px = x + (roll() - 0.5) * 2;
      const z = across(px, Math.abs(side - (0.05 + roll() * 0.08)));
      const isDock = side === 1 && Math.abs(px - DOCK.high[0]) < 7;
      if (isDock) continue;
      const kind = count % 5;
      if (kind === 0 || kind === 2) tree(site, px, z, px);
      else {
        const [wx, wz] = at(px, z);
        shrub(b, wx, ground(wx, wz), wz, 0.9 + roll() * 0.7, 6, roll, kind === 1 ? SAGE : FRESH_LEAF); // prettier-ignore
      }
      const [fx, fz] = at(px + 2, across(px + 2, Math.abs(side - 0.145)));
      const bloom = BLOOMS[Math.floor(px / 26 + 20) % BLOOMS.length]!;
      ball(b, fx, ground(fx, fz) + 0.12, fz, [0.75, 0.42, 0.75], count % 2 === 0 ? bloom : LEAF, 6, 3); // prettier-ignore
    }
    if (count % 20 === 0) yield;
  }
}

/** Each part of the park has the trees of another part of the world. */
function tree(site: Site, x: number, z: number, land: number): void {
  const { b, ground, roll } = site;
  const [wx, wz] = at(x, z);
  const y = ground(wx, wz) - 0.1;
  pillar(site, [wx, wz], 0.28, 4);
  if (land > 100 && land < 142) {
    palm(b, wx, y, wz, 5 + roll() * 2.5, 9, 2.6, roll);
    return;
  }
  if (land > 160) {
    // Conifers of the south, one storey of branches over the other.
    const high = 6 + roll() * 4;
    strut(b, [wx, y, wz], [wx, y + high, wz], 0.3, BARK);
    for (let i = 0; i < 4; i += 1) {
      const up = 1.3 + ((high - 1.5) * i) / 4;
      const wide = 1.9 * (1 - i * 0.2);
      lathe(b, wx, y + up, wz, [[wide, 0], [0.12, high * 0.24]], i % 2 === 0 ? DARK_LEAF : LEAF, 7); // prettier-ignore
      lathe(
        b,
        wx,
        y + up,
        wz,
        [
          [wide, 0],
          [0.12, 0.3],
        ],
        DARK_LEAF,
        7,
        true,
      );
    }
    return;
  }
  const high = 2.4 + roll() * 1.3;
  const wears = land < -100 ? OLIVE : [LEAF, FRESH_LEAF, OLIVE][Math.floor(roll() * 3)]!;
  const fork: Point = [wx + roll() - 0.5, y + high, wz + roll() - 0.5];
  strut(b, [wx, y, wz], fork, 0.26, BARK);
  for (let i = 0; i < 3; i += 1) {
    const turn = i * 2.1 + roll();
    const wide = 1.35 + roll() * 0.6;
    ball(b, fork[0] + Math.sin(turn) * 1.1, fork[1] + 0.7 + roll() * 0.8, fork[2] + Math.cos(turn) * 1.1, [wide, wide * 0.8, wide], wears, 6, 4); // prettier-ignore
  }
}

/** The rooms of the garden inside of the path, from Second Street to Beale Street. */
function* rooms(site: Site): Building<void> {
  const { b, ground, roll } = site;
  const flat = ground(...at(0, 0));
  const floor = (x0: number, x1: number, wears: Paint, up: number, inner = 0): void => {
    const point = (x: number, share: number): Point => {
      const [wx, wz] = at(x, across(x, share));
      return [wx, flat + up, wz];
    };
    const [low, high] = [PATH[1] + inner, 1 - PATH[1] - inner];
    b.quad(point(x0, low), point(x1, low), point(x1, high), point(x0, high), wears);
  };
  // Ways across it, and paving round the domes.
  for (const [x, wide] of [
    [-173, 3],
    [-114, 2.5],
    [-102, 2.5],
    [-66, 2.5],
    [-54, 2.5],
    [-24, 2],
    [3, 2],
    [84, 2],
    [100, 2],
    [144, 2.5],
    [156, 2.5],
    [203, 4],
  ] as const)
    // prettier-ignore
    floor(x - wide, x + wide, PAVING, 0.03);
  floor(46, 78, PAVING, 0.03);
  floor(-205, -176, PAVING, 0.03);
  floor(-22, 1, paint(0xc98a4b), 0.04, 0.06);

  // The steps of the lawn, in bows round the stage by the restaurant.
  const stage = at(-168, 0);
  b.at(stage[0], flat, stage[1], YAW, () => {
    lathe(b, 0, 0, 0, [[4.4, 0], [4.4, 0.35], [0, 0.35]], WOOD, 12, false, 0.5, 1); // prettier-ignore
  });
  for (let row = 0; row < 4; row += 1) {
    const reach = 15 + row * 5.5;
    const wide = Math.min(0.62, 9 / reach);
    const pieces = 7;
    for (let i = 0; i < pieces; i += 1) {
      const turn = ((i + 0.5) / pieces - 0.5) * 2 * wide;
      const [wx, wz] = at(-168 + Math.cos(turn) * reach, Math.sin(turn) * reach);
      b.at(wx, flat, wz, YAW - turn, () => {
        b.box(0, 0, 0, 0.5, 0.42, (reach * 2 * wide) / pieces + 0.04, WHITE);
        b.box(0, 0.42, 0, 0.56, 0.05, (reach * 2 * wide) / pieces + 0.04, WOOD);
      });
    }
  }
  yield;

  // The garden of the deserts.
  for (let i = 0; i < 22; i += 1) {
    const [wx, wz] = at(-97 + roll() * 26, (roll() - 0.5) * 17);
    const y = flat;
    if (i % 3 === 0) {
      const high = 1.4 + roll() * 1.8;
      b.tin(wx, y, wz, 0.2, 0.17, high, DARK_LEAF, { sides: 7 });
      strut(b, [wx, y + high * 0.45, wz], [wx + 0.6, y + high * 0.55, wz], 0.22, DARK_LEAF);
      strut(b, [wx + 0.55, y + high * 0.5, wz], [wx + 0.55, y + high * 0.9, wz], 0.22, DARK_LEAF);
      pillar(site, [wx, wz], 0.3, high);
    } else if (i % 3 === 1) shrub(b, wx, y, wz, 1, 8, roll, SAGE);
    else ball(b, wx, y + 0.25, wz, [0.42, 0.42, 0.42], OLIVE, 8, 5);
  }
  // A pond with reeds, for the water of the roof.
  const pond = at(-39, 0);
  b.at(pond[0], flat + 0.05, pond[1], YAW, () => {
    const rim = (turn: number, by: number): Point => [
      Math.sin(turn) * (9.5 + Math.sin(turn * 3) * 1.2) * by,
      0,
      Math.cos(turn) * (5.6 + Math.cos(turn * 2) * 0.9) * by,
    ];
    for (let i = 0; i < 20; i += 1) {
      const [p, q] = [(i / 20) * Math.PI * 2, ((i + 1) / 20) * Math.PI * 2];
      b.triangle([0, 0.02, 0], rim(p, 0.93), rim(q, 0.93), POOL);
      b.quad(rim(p, 1), rim(q, 1), rim(q, 0.92), rim(p, 0.92), PAVING);
      if (i % 2 === 0) shrub(b, ...rim(p + 0.1, 1.04), 1.5, 5, roll, PALE_GREEN);
    }
  });
  site.solids.push(outlined(facingOut(Array.from({ length: 12 }, (_, i) => at(-39 + Math.sin((i / 6) * Math.PI) * 9.4, Math.cos((i / 6) * Math.PI) * 5.6))), flat + 0.5)); // prettier-ignore
  yield;

  playground(site, at(-10.5, 0), YAW, 17, [TIN_RED, paint(0x2f78b0)]);
  // A net to climb on.
  const net = at(-9, -5.5);
  b.at(net[0], flat, net[1], YAW, () => {
    strut(b, [0, 0, 0], [0, 4.2, 0], 0.14, STEEL);
    round(8, 2.6, (x, z, turn) => {
      strut(b, [x, 0.05, z], [0, 4.1, 0], 0.05, TIN_RED, 3);
      const next = turn + Math.PI / 4;
      for (const up of [0.25, 0.5, 0.75]) {
        const r = 2.6 * (1 - up);
        strut(b, [Math.sin(turn) * r, 4.1 * up, Math.cos(turn) * r], [Math.sin(next) * r, 4.1 * up, Math.cos(next) * r], 0.045, TIN_RED, 3); // prettier-ignore
      }
    });
  });
  pillar(site, net, 1.7, 4);
  yield;

  // Tables of the beer garden under strings of lamps, and those round the dome with its carts of books.
  for (const [x, z] of [[14, -5], [14, 4], [21, -5], [21, 4], [28, -5], [28, 4]] as const) picnic(site, at(x, z), YAW + Math.PI / 2); // prettier-ignore
  const masts = [[10, -8], [32, -8], [10, 8], [32, 8]].map(([x = 0, z = 0]) => at(x, z)); // prettier-ignore
  for (const mast of masts) {
    strut(b, [mast[0], flat, mast[1]], [mast[0], flat + 4.2, mast[1]], 0.1, STEEL);
    pillar(site, mast, 0.15, 4);
  }
  for (const [from, to] of [
    [0, 1],
    [2, 3],
    [0, 3],
    [1, 2],
  ] as const) {
    const [p, q] = [masts[from]!, masts[to]!];
    const hang = (t: number): Point => [
      p[0] + (q[0] - p[0]) * t,
      flat + 4.1 - Math.sin(t * Math.PI) * 0.8,
      p[1] + (q[1] - p[1]) * t,
    ];
    for (let i = 0; i < 8; i += 1) strut(b, hang(i / 8), hang((i + 1) / 8), 0.03, STEEL, 3);
    b.shining(() => {
      for (let i = 1; i < 8; i += 1)
        ball(b, ...hang(i / 8), [0.1, 0.12, 0.1], paint(0xffe2a6), 4, 3);
    });
  }
  const shades = [paint(0xf2efe6), paint(0x2f78b0), paint(0xe0a83a)];
  round(9, 11, (x, z, turn, i) => {
    if (Math.abs(z) < 9.6) cafeTable(site, at(62 + x * 1.15, z), YAW + turn, shades[i % 3]!);
  });
  for (const [z, wears] of [[-5, TIN_RED], [5, paint(0x2f78b0)]] as const) {
    const [wx, wz] = at(80.4, z);
    b.at(wx, flat, wz, YAW + Math.PI / 2, () => {
      b.box(0, 0.35, 0, 2.2, 1.35, 0.7, wears);
      for (const up of [0.65, 1.15]) b.box(0, up, 0.36, 2, 0.32, 0.05, LINE);
      for (const side of [-0.8, 0.8]) b.tin(side, 0, 0, 0.17, 0.17, 0.34, STEEL, { sides: 8 });
      b.box(0, 1.7, 0, 2.6, 0.08, 1.2, WHITE);
    });
    pillar(site, [wx, wz], 0.9, 1.7);
  } // prettier-ignore
  yield;

  // Groves: palms, and the conifers of the far south.
  for (const [from, to] of [[106, 138], [164, 197]] as const)
    for (let i = 0; i < 9; i += 1) tree(site, from + ((to - from) * (i + roll() * 0.6)) / 9, (roll() - 0.5) * 15, from + 1); // prettier-ignore
  for (const x of [-128, -122, 37, 41]) for (const z of [-8, 7]) tree(site, x + roll() * 2, z, x);
  // Water that jumps out of the bed along Mission Street, where a bus goes by underneath.
  for (let x = -44; x < 40; x += 3.5) {
    const [fx, fz] = at(x, across(x, 0.84));
    const [tx, tz] = at(x + 1.4, across(x + 1.4, 0.88));
    jet(b, [fx, flat, fz], [tx, ground(tx, tz), tz], 0.9 + 0.7 * Math.sin(x / 7) ** 2);
  }
  yield;
  for (let x = -188; x < 196; x += 15.5) {
    for (const side of [0, 1]) {
      const [wx, wz] = at(x, across(x, Math.abs(side - PATH[0]) + (side === 0 ? 0.012 : -0.012)));
      bench(b, wx, flat, wz, YAW + (side === 0 ? Math.PI : 0));
      site.solids.push(outlined(facingOut([[-1, -0.3], [1, -0.3], [1, 0.3], [-1, 0.3]].map(([dx = 0, dz = 0]) => turned([wx, wz], YAW, dx, dz))), flat + 0.6)); // prettier-ignore
      const [lx, lz] = at(
        x + 7.5,
        across(x + 7.5, Math.abs(side - PATH[1]) + (side === 0 ? 0.01 : -0.01)),
      );
      lampPost(b, lx, flat, lz, 3.4);
      pillar(site, [lx, lz], 0.12, 3.4);
    }
  }
}

/** A glass cabin with white ribs, as it hangs on its two cables. */
function cabin(site: Site, x: number, y: number, z: number): void {
  const { b } = site;
  const [wx, wz] = at(x, z);
  b.at(wx, y, wz, YAW, () => {
    b.box(0, 0, 0, 2.2, 0.16, 3.4, WHITE);
    b.box(0, 2.4, 0, 2.2, 0.16, 3.4, WHITE);
    for (const [px, pz] of [[-1.02, -1.62], [1.02, -1.62], [-1.02, 1.62], [1.02, 1.62], [-1.02, 0], [1.02, 0]] as const) b.box(px, 0.16, pz, 0.12, 2.24, 0.12, WHITE); // prettier-ignore
    for (const px of [-1.04, 1.04]) b.box(px, 0.16, 0, 0.04, 0.95, 3.2, GLASS);
    b.box(0, 0.5, 0, 1.6, 0.06, 0.45, WOOD);
    strut(b, [0, 2.5, 0], [0, 4.1, 0], 0.2, STEEL);
    for (const px of [-0.7, 0.7]) strut(b, [0, 4.1, 0], [px, 4.1, 0], 0.16, STEEL);
  });
}

function gondola(site: Site, base: number, top: number): void {
  const { b } = site;
  const [low, high] = [DOCK.low, DOCK.high];
  const [lowUp, highUp] = [base + 5.2, top + 5];
  for (const px of [-0.7, 0.7]) {
    const [a, c] = [at(low[0] + px, low[1] - 3), at(high[0] + px, high[1] + 4)];
    strut(b, [a[0], lowUp, a[1]], [c[0], highUp, c[1]], 0.07, STEEL);
  }
  for (const [[x, z], y, up] of [
    [[low[0], low[1] - 3], base, lowUp],
    [[high[0], high[1] + 4], top, highUp],
  ] as const)
    // prettier-ignore
    for (const side of [-2, 2]) {
      const [foot, head] = [at(x + side, z), at(x + side * 0.25, z)];
      strut(b, [foot[0], y - 0.4, foot[1]], [head[0], up + 0.4, head[1]], 0.42, WHITE);
      pillar(site, foot, 0.35, 4);
    }
  // A floor of its own, a step over the square, and a ring of light over whoever waits.
  const [px, pz] = at(low[0], low[1] + 3.4);
  b.at(px, base, pz, YAW, () => {
    b.box(0, -0.3, 0, 5.4, 0.36, 3, PAVING);
    for (const side of [-2.6, 2.6]) {
      b.box(side, 0.06, 0, 0.12, 2.9, 0.12, WHITE);
      b.box(side, 0.4, 0, 0.05, 0.7, 2.8, GLASS);
    }
    b.box(0, 2.9, 0, 5.6, 0.18, 1.6, WHITE);
    b.shining(() => {
      b.box(0, 2.82, 0, 4.8, 0.06, 0.2, paint(0xffe2a6));
    });
  });
}

export const SALESFORCE_PARK: Spot2 = at(0, 0);

export function* salesforcePark(street: Site, { host, moveTo }: SquareTools): Building<SquareLife> {
  // Over the hall, where the building has its roof in the height grid.
  const roof = host.groundAt(...at(-60, 0));
  const above: Site['solids'] = [];
  const ground = (x: number, z: number): number => roof + rise(...into(x, z));
  const site: Site = { ...street, ground, solids: above };
  const { b } = site;
  yield* gardens(site);
  yield* rooms(site);

  const laid = layOut({ x: TERMINAL.x, y: roof, z: TERMINAL.z }, YAW);
  const stops = terminalStops(9);
  for (const share of [0.004, 0.996])
    for (const [i, x] of stops.slice(0, -1).entries()) {
      const next = stops[i + 1]!;
      const isDock = share > 0.5 && x < DOCK.high[0] + 2.4 && next > DOCK.high[0] - 2.4;
      const [z, zz] = [across(x, share), across(next, share)];
      above.push(laid.fence(x, z, next, zz, 3, 0.7));
      if (isDock) continue;
      // Glass over the parapet, with a rail on it.
      const [p, q] = [at(x, z), at(next, zz)];
      const [up, down] = [roof + 1.75, roof + PARAPET_M];
      b.quad([p[0], down, p[1]], [q[0], down, q[1]], [q[0], up, q[1]], [p[0], up, p[1]], GLASS);
      b.quad([q[0], down, q[1]], [p[0], down, p[1]], [p[0], up, p[1]], [q[0], up, q[1]], GLASS);
      strut(b, [p[0], up, p[1]], [q[0], up, q[1]], 0.08, STEEL, 3);
    }
  for (const x of [-HALF + 0.4, HALF - 0.4])
    above.push(laid.fence(x, across(x, 0), x, across(x, 1), 3, 0.7));
  const { along, halfAlong, halfAcross } = HOUSE;
  // White posts before the glass of the restaurant, all round.
  b.at(...eyeOf(along, roof, 0), YAW, () => {
    for (let x = -halfAlong; x <= halfAlong + 0.1; x += halfAlong / 5)
      for (const z of [-halfAcross - 0.1, halfAcross + 0.1]) b.box(x, 0, z, 0.14, HOUSE.high - 0.5, 0.2, WHITE);
    for (let z = -halfAcross; z <= halfAcross + 0.1; z += halfAcross / 3)
      for (const x of [-halfAlong - 0.1, halfAlong + 0.1]) b.box(x, 0, z, 0.2, HOUSE.high - 0.5, 0.14, WHITE);
    for (const z of [-halfAcross - 0.1, halfAcross + 0.1]) b.box(0, 3.4, z, halfAlong * 2, 0.35, 0.24, WHITE);
    for (const x of [-halfAlong - 0.1, halfAlong + 0.1]) b.box(x, 3.4, 0, 0.24, 0.35, halfAcross * 2, WHITE);
  }); // prettier-ignore
  above.push(laid.solid(along - halfAlong, -halfAcross, along + halfAlong, halfAcross, 7));
  for (const [x, radius] of DOMES) pillar(site, at(x, 0), radius * 1.12, 3);

  const [lowX, lowZ] = at(...DOCK.low);
  const base = host.groundAt(lowX, lowZ);
  gondola(site, base, roof);
  cabin(site, DOCK.low[0], base + 0.5, DOCK.low[1]);
  cabin(site, DOCK.high[0] - 3.2, roof + 0.3, DOCK.high[1] + 6);
  // What of it stands in the square is in the way down there, and not of who is up.
  for (const side of [-2, 2]) pillar(street, at(DOCK.low[0] + side, DOCK.low[1] - 3), 0.35, 4);
  pillar(street, [lowX, lowZ], 1.6, 3);
  yield;

  const rides: readonly Ride[] = [
    {
      lift: createLift(host, {
        low: eyeOf(DOCK.low[0] - 0.4, base + 2.2, DOCK.low[1] + 2.6),
        high: eyeOf(DOCK.high[0], roof + 3.4, DOCK.high[1] - 1),
        aimLow: eyeOf(90, roof - 5, -20),
        aimHigh: eyeOf(70, roof, 6),
      }),
      from: at(DOCK.low[0], DOCK.low[1] + 3.6),
      to: at(DOCK.high[0] + 4.6, DOCK.high[1] + 8.4),
      up: 'to ride the gondola up to Salesforce Park',
      down: 'to ride the gondola down to Mission Street',
    },
    {
      lift: createLift(host, {
        low: eyeOf(63, base + 3.4, -32),
        high: eyeOf(63, roof + 6, -25),
        aimLow: eyeOf(63, base + 5, -18),
        aimHigh: eyeOf(60, roof, 0),
      }),
      from: at(HALL.low[0], HALL.low[1]),
      to: at(...HALL.high),
      up: 'to ride the escalators up to Salesforce Park',
      down: 'to ride the escalators down to the street',
    },
  ];
  const isUp = (y: number): boolean => y > roof - 2.5;
  return {
    above: { solids: above, fromY: roof - 2.5 },
    get inSeat() {
      return rides.some(({ lift }) => lift.isOn);
    },
    landAt(x, z, who): number | null {
      if (!isUp(who.y)) return null;
      // The streets below keep their own ground, for everybody who is not up here.
      if (Math.hypot(x - who.x, z - who.z) > OWN_GROUND_M) return null;
      const [px, pz] = into(x, z);
      const share = Math.abs(px) > HALF ? -1 : shareAt(px, pz);
      return share < 0 || share > 1 ? null : ground(x, z);
    },
    step(now): void {
      for (const { lift } of rides) lift.step(now);
    },
    offer(now): Spot | null {
      if (!now.onFoot || rides.some(({ lift }) => lift.isOn)) return null;
      const goesDown = isUp(now.y);
      for (const { lift, from, to, up, down } of rides) {
        const [x, z] = goesDown ? to : from;
        if (Math.hypot(now.x - x, now.z - z) > 2.6) continue;
        const [there, facing] = goesDown ? [from, YAW + Math.PI] : [to, YAW];
        return {
          prompt: goesDown ? down : up,
          run: () => {
            lift.go(!goesDown, () => {
              moveTo(there[0], there[1], facing, goesDown ? host.groundAt(...there) : roof);
            });
          },
        };
      }
      return null;
    },
    leave(): void {
      for (const { lift } of rides) lift.stop();
    },
  };
}

/** Within this far of the player the roof is ground. */
const OWN_GROUND_M = 5;

interface Ride {
  readonly lift: Lift;
  readonly from: Spot2;
  readonly to: Spot2;
  readonly up: string;
  readonly down: string;
}
