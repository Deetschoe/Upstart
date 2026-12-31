/**
 * Ocean Avenue: the rails of the K down its middle with their wires, the islands where one waits
 * for it, its streetcars, and the El Rey, a cinema of 1931 that is a church on weekends and a tower
 * all week.
 */

import { layTracks, streetOf } from '../missionbay/track.js';
import { dense } from '../missionbay/line.js';
import { textWide, write } from '../missionbay/letters.js';
import { createTrams } from '../missionbay/trams.js';
import { paint, railing, WHITE } from '../park/parts.js';
import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building, Spot } from '../sights/scene.js';
import { facingOut, outlined, strut } from '../sights/shapes.js';
import { pillar, STEEL, turned, type Site } from '../squares/kit.js';
import type { Square, SquareLife, SquareTools } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { byOcean, crossing, CROSSINGS, ISLANDS, K_PLATFORMS, K_STOPS, K_TURNS, K_WAY, OCEAN_LONG_M, oceanYaw, trackOf, TRACK_OFF_M, type Island } from './line-k.js'; // prettier-ignore
import { lively } from './life.js';

const CREAM = paint(0xeee6d2);
const SHADE = paint(0xd3c6a8);
const TEAL = paint(0x2f7f80);
const GOLD = paint(0xd9a441);
const RED = paint(0xb4262f);
const PANE = paint(0x9fc0c4);
const LIT = paint(0xffe6a8);
const DARK = paint(0x2b3134);
const POLE = paint(0x5d676b);
const WIRE = paint(0x30363a);
const PAVING = paint(0xaaa69b);
const YELLOW = paint(0xe8bd35);

const PIECES = 6;
const PIECE_M = OCEAN_LONG_M / PIECES;
const POLES_EVERY_M = 34;

/** A post on the kerb, the first place off the street, or none where another street comes in. */
function postAt({ host }: SquareTools, s: number, side: number): Spot2 | null {
  for (let off = 6.6; off < 11; off += 0.4) {
    const [spot, next] = [byOcean(s, side * off), byOcean(s, side * (off + 0.5))];
    if (host.isRoad(...spot) === false && host.isRoad(...next) === false) return next;
  }
  return null;
}

/** Where one waits: a line not to stand on, a rail towards the cars, and the name on a post. */
function* island(
  site: Site,
  groundY: (x: number, z: number) => number,
  { name, at, longM, off }: Island,
): Building<void> {
  const { b } = site;
  const out = Math.sign(off);
  const half = longM / 2 - 1;
  const spot = (s: number, more: number): Point => {
    const [x, z] = byOcean(at + s, off + out * more);
    return [x, groundY(x, z), z];
  };
  const steps = Math.ceil(longM / 6);
  const rail: Point[] = [];
  for (let i = 0; i <= steps; i += 1) rail.push(spot(-half + (i * 2 * half) / steps, 0.75));
  railing(b, rail, 1, STEEL, 2.4);
  yield;
  for (let i = 0; i < steps; i += 1) {
    const [from, to] = [-half + (i * 2 * half) / steps, -half + ((i + 1) * 2 * half) / steps];
    const [p, q, r, s] = [spot(from, -0.8), spot(to, -0.8), spot(to, -0.5), spot(from, -0.5)];
    const up = ([x, y, z]: Point): Point => [x, y + 0.04, z];
    // Seen from above on both sides of the avenue.
    if (out > 0) b.quad(up(s), up(r), up(q), up(p), YELLOW);
    else b.quad(up(p), up(q), up(r), up(s), YELLOW);
  }
  const yaw = oceanYaw(at);
  for (const end of [-half + 0.8, half - 0.8]) {
    const [x, y, z] = spot(end, 0.4);
    b.tin(x, y - 0.1, z, 0.05, 0.05, 3.2, STEEL, { sides: 5, top: null });
    pillar(site, [x, z], 0.09, 3);
    for (const turn of [yaw, yaw + Math.PI])
      b.at(x, y + 2.62, z, turn, () => {
        const wide = textWide(name, 0.2) + 0.85;
        b.panel(0, 0.12, 0.06, wide, 0.48, DARK);
        b.shining(() => {
          b.panel(-wide / 2 + 0.28, 0.19, 0.065, 0.34, 0.34, GOLD);
          b.at(-wide / 2 + 0.28, 0.26, 0.07, 0, () => write(b, 'K', 0.2, DARK, 0.035));
          b.at(0.24, 0.26, 0.07, 0, () => write(b, name, 0.2, WHITE, 0.03));
        });
      });
  }
}

/** The row across from the cinema. The city has put up the houses; what they sell is written here. */
const ROW: readonly (readonly [from: Spot2, to: Spot2, sign: string, wears: Paint])[] = [
  [[-3868, 5943.4], [-3854.5, 5950.1], 'SLOW NOODLES', RED],
  [[-3854.5, 5950.1], [-3848.3, 5953.2], 'WIGS', TEAL],
  [[-3848.3, 5953.2], [-3833.9, 5959.7], 'BOOKS & ONE CAT', DARK],
  [[-3833.7, 5959.6], [-3821.6, 5965.4], 'VACUUM REPAIR', TEAL],
]; // prettier-ignore

function row({ b, ground }: Site): void {
  for (const [[ax, az], [bx, bz], sign, wears] of ROW) {
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    const yaw = Math.atan2(bz - az, ax - bx);
    const wide = Math.hypot(bx - ax, bz - az) - 1;
    const [fx, fz] = turned([x, z], yaw, 0, 1.5);
    b.at(x, ground(fx, fz), z, yaw, () => {
      b.box(0, 4.1, 0.12, wide, 0.95, 0.3, wears);
      b.box(0, 5.05, 0.12, wide + 0.2, 0.1, 0.4, GOLD);
      const high = Math.min(0.6, (wide - 0.6) / textWide(sign, 1));
      b.at(0, 4.58 - high / 2, 0.28, 0, () => b.shining(() => write(b, sign, high, CREAM, 0.1)));
    });
  }
}

/** A stretch of the avenue: two tracks, the ways over, the wires, and the posts that hold them. */
const rails = (n: number): Square => {
  const [from, to] = [n * PIECE_M, (n + 1) * PIECE_M];
  const [x, z] = byOcean((from + to) / 2, 0);
  const isHere = (s: number): boolean => s >= from && s < to;
  function* build(site: Site, tools: SquareTools): Building<void> {
    const { b } = site;
    const groundY = streetOf(tools.host);
    const lines = [TRACK_OFF_M, -TRACK_OFF_M].map((off) => dense(trackOf(from, to, off), 4));
    if (isHere(CROSSINGS[0][0])) lines.push(dense(crossing(CROSSINGS[0], TRACK_OFF_M), 1.5));
    if (isHere(CROSSINGS[1][0])) lines.push(dense(crossing(CROSSINGS[1], -TRACK_OFF_M), 1.5));
    yield* layTracks(b, groundY, lines, { x: 0, z: 0 });
    for (let s = Math.ceil(from / POLES_EVERY_M) * POLES_EVERY_M; s < to; s += POLES_EVERY_M) {
      const [mx, mz] = byOcean(s, 0);
      const wireY = groundY(mx, mz) + 5.32;
      const feet = [1, -1].map((side) => postAt(tools, s, side));
      const over = [1, -1].map((side): Point => {
        const [px, pz] = byOcean(s, side * TRACK_OFF_M);
        return [px, wireY, pz];
      });
      const held = feet.map((foot, i): Point => {
        if (foot === null) return over[i]!;
        const y = groundY(...foot);
        b.tin(foot[0], y - 0.3, foot[1], 0.13, 0.08, 7, POLE, { sides: 6, top: null });
        pillar(site, foot, 0.14, 6);
        return [foot[0], Math.max(y + 5.8, wireY + 0.3), foot[1]];
      });
      feet.forEach((foot, i) => {
        if (foot !== null) strut(b, held[i]!, over[i]!, 0.035, WIRE, 3);
      });
      strut(b, over[0]!, over[1]!, 0.035, WIRE, 3);
      yield;
    }
    if (isHere(620)) row(site);
    for (const one of ISLANDS) if (isHere(one.at)) yield* island(site, groundY, one);
  }
  return { name: `k-rails-${n}`, note: 'the rails and wires of the K', x, z, seenM: 330, landY: 1, isOnRoad: true, isUnderLamps: true, build }; // prettier-ignore
};

/** The front of the cinema: the middle of it at the pavement, and the way it looks. */
const EL_REY: { readonly at: Spot2; readonly yaw: number; readonly wide: number } = {
  at: [-3955.5, 5868.3],
  yaw: -0.4524,
  wide: 55.8,
};
const ROOF = 15.8;
const BOOTH: Spot2 = turned(EL_REY.at, EL_REY.yaw, 0, 2.6);

/** A pier of the front that ends in three steps, as everything did in 1931. */
function pier(b: PlaceBuilder, x: number, wide: number, high: number, wears: Paint): void {
  b.box(x, -2.5, 0.42, wide, high + 2.5, 0.42, wears);
  b.box(x, high, 0.36, wide * 0.6, 0.5, 0.3, wears);
  b.box(x, high + 0.5, 0.32, wide * 0.28, 0.45, 0.2, GOLD);
}

/** One of the shops in its foot: a window, a door, an awning and what it is. */
function shop(b: PlaceBuilder, x: number, wide: number, sign: string, wears: Paint): void {
  b.at(x, 0, 0, 0, () => {
    b.box(0, -2.5, 0.35, wide, 3, 0.3, SHADE);
    b.shining(() => {
      b.box(-0.8, 0.5, 0.35, wide - 2.6, 2.5, 0.16, PANE);
      b.box(wide / 2 - 1, 0.05, 0.35, 1.1, 2.75, 0.16, LIT);
    });
    b.box(wide / 2 - 1, 0.05, 0.45, 0.1, 2.75, 0.1, DARK);
    for (let i = 0; i < 3; i += 1) b.box(-wide / 2 + 1.3 + i * 1.5, 0.5, 0.46, 0.55, 0.5 + ((i * 5) % 3) * 0.4, 0.1, i % 2 ? GOLD : wears); // prettier-ignore
    const [l, r] = [-wide / 2 + 0.2, wide / 2 - 0.2];
    b.quad([l, 3.05, 1.75], [r, 3.05, 1.75], [r, 3.85, 0.5], [l, 3.85, 0.5], wears);
    b.quad([r, 3.05, 1.75], [l, 3.05, 1.75], [l, 3.85, 0.5], [r, 3.85, 0.5], wears);
    b.quad([l, 2.8, 1.76], [r, 2.8, 1.76], [r, 3.05, 1.76], [l, 3.05, 1.76], WHITE);
    b.at(0, 4.15, 0.6, 0, () => {
      b.shining(() => write(b, sign, Math.min(0.62, (wide - 1) / textWide(sign, 1)), wears, 0.09));
    });
  });
}

const SHOPS: readonly (readonly [x: number, sign: string, wears: Paint])[] = [
  [-24.2, 'DONUTS', RED],
  [-17.4, 'KEYS & WIGS', TEAL],
  [-10.6, 'TAX', DARK],
  [10.6, 'BOBA', TEAL],
  [17.4, 'MORE BOBA', RED],
  [24.2, 'DENTIST', DARK],
];

function* elRey(site: Site): Building<void> {
  const { b, ground } = site;
  const [cx, cz] = EL_REY.at;
  const [fx, fz] = turned(EL_REY.at, EL_REY.yaw, 0, 2);
  const foot = ground(fx, fz);
  yield;
  // Paving up to its foot. Whatever is nearer to the house has the height of its roof.
  for (let x = -EL_REY.wide / 2; x < EL_REY.wide / 2; x += 3.1) {
    const [near, far] = [x, x + 3.1].map((along) => {
      const out = turned(EL_REY.at, EL_REY.yaw, along, 2.4);
      const y = ground(...out) + 0.05;
      const wall = turned(EL_REY.at, EL_REY.yaw, along, 0.3);
      return [
        [out[0], y, out[1]],
        [wall[0], y, wall[1]],
      ] as const;
    });
    b.quad(near![0], far![0], far![1], near![1], PAVING);
  }
  b.at(cx, foot, cz, EL_REY.yaw, () => {
    // A plain skin over whatever the city has put there, and a parapet over its edge.
    b.box(0, -2.5, -0.1, EL_REY.wide + 0.4, ROOF + 3.3, 0.8, CREAM);
    b.box(0, 4.95, 0.35, EL_REY.wide + 0.5, 0.28, 0.24, SHADE);
    b.box(0, 13.9, 0.35, EL_REY.wide + 0.5, 0.3, 0.2, TEAL);
    b.box(0, 14.5, 0.35, EL_REY.wide + 0.5, 0.18, 0.2, GOLD);
    for (const [x, sign, wears] of SHOPS) shop(b, x, 6.6, sign, wears);
    for (const s of [-1, 1]) for (const x of [7.2, 14, 20.8, 27.6]) pier(b, s * x, 1, 17, SHADE);
    // Tall windows between them, each with a sunrise over it.
    for (const s of [-1, 1])
      for (const x of [10.6, 17.4, 24.2]) {
        b.shining(() => {
          for (const dx of [-1.5, 0, 1.5]) b.box(s * x + dx, 6.2, 0.33, 0.95, 4.9, 0.12, PANE);
        });
        for (let i = -2; i <= 2; i += 1) {
          const [l, r] = [(i - 0.36) * 0.42, (i + 0.36) * 0.42];
          const [y0, y1] = [11.5, 13.4];
          b.quad([s * x + Math.sin(l) * 0.5, y0, 0.34], [s * x + Math.sin(r) * 0.5, y0, 0.34], [s * x + Math.sin(r) * 2.1, y0 + Math.cos(r) * (y1 - y0), 0.34], [s * x + Math.sin(l) * 2.1, y0 + Math.cos(l) * (y1 - y0), 0.34], i % 2 ? TEAL : GOLD); // prettier-ignore
        }
      }
  });
  yield;
  b.at(cx, foot, cz, EL_REY.yaw, () => {
    // The tower: a flat front between fins, then eight sides, thinner with every step.
    b.box(0, 4.9, 0.2, 12.6, 14.6, 1.6, CREAM);
    b.box(0, 14, -3, 9.4, 8.2, 7.4, CREAM);
    for (const x of [-5.6, -3.9, -2.2, 2.2, 3.9, 5.6]) {
      const high = 20.4 - Math.abs(x) * 0.42;
      b.box(x, 5.6, 1.1, 0.62, high - 5.6, 0.7, SHADE);
      b.box(x, high, 1.1, 0.34, 0.7, 0.4, GOLD);
    }
    let y = 22.2;
    for (const [r, high] of [
      [3.7, 3],
      [2.9, 2.8],
      [2.1, 2.6],
      [1.35, 2.2],
    ] as const) {
      b.tin(0, y, -3, r, r * 0.95, high, CREAM, { sides: 8, top: SHADE });
      b.tin(0, y + high - 0.35, -3, r + 0.14, r + 0.14, 0.3, r > 2.5 ? TEAL : GOLD, { sides: 8 });
      b.shining(() => {
        for (let i = 0; i < 8; i += 2)
          b.at(0, y + 0.5, -3, (i * Math.PI) / 4 + Math.PI / 8, () => {
            b.box(0, 0, r * Math.cos(Math.PI / 8) - 0.02, r * 0.3, high - 1.2, 0.1, LIT);
          });
      });
      y += high;
    }
    b.shining(() => {
      b.tin(0, y, -3, 0.8, 0.55, 1.5, LIT, { sides: 8, top: LIT });
    });
    b.tin(0, y + 1.5, -3, 0.5, 0.04, 4, GOLD, { sides: 6, top: null });
  });
  yield;
  b.at(cx, foot, cz, EL_REY.yaw, () => {
    // The name, to be read from both ends of the avenue.
    b.box(0, 8.4, 2.25, 0.5, 11.2, 1.9, TEAL);
    b.box(0, 19.6, 2.1, 0.5, 0.6, 1.2, GOLD);
    for (const s of [-1, 1])
      [...'ELREY'].forEach((letter, i) => {
        b.at(s * 0.27, 17.6 - i * 2.05 - (i > 1 ? 0.3 : 0), 2.25, (s * Math.PI) / 2, () => {
          b.shining(() => write(b, letter, 1.55, LIT, 0.22));
        });
      });
    // The roof over the way in, with what is on.
    b.box(0, 4.1, 2.1, 11.4, 1.5, 3.4, RED);
    b.box(0, 5.6, 2.1, 11.7, 0.2, 3.7, GOLD);
    b.box(0, 3.98, 2.1, 11.7, 0.12, 3.7, GOLD);
    b.shining(() => {
      b.panel(0, 4.22, 3.82, 10.8, 1.26, paint(0xfff4d2));
      for (let i = 0; i < 9; i += 1) b.box(-4.8 + i * 1.2, 3.9, 2.6, 0.18, 0.1, 0.18, LIT);
      // The doors, four of them, and the booth where nobody has sold anything since.
      for (const x of [-4.2, -2.6, 2.6, 4.2]) b.box(x, 0.05, 0.55, 1.3, 2.7, 0.12, LIT);
      b.box(0, 1.05, 1.5, 1.5, 1.35, 1.1, PANE);
    });
    for (const x of [-4.2, -2.6, 2.6, 4.2]) b.box(x, 0.05, 0.63, 0.08, 2.7, 0.08, RED);
    b.box(0, -1, 1.5, 1.7, 2.05, 1.3, TEAL);
    b.box(0, 2.4, 1.5, 1.8, 0.25, 1.4, GOLD);
    b.at(0, 4.9, 3.84, 0, () => write(b, 'TONIGHT NOTHING', 0.42, DARK, 0.07));
    b.at(0, 4.38, 3.84, 0, () => write(b, 'HELD OVER SINCE 1977', 0.3, RED, 0.05));
  });
  for (const [along, out, wide, deep, high] of [
    [0, 0, EL_REY.wide, 1.4, ROOF],
    [0, 1.5, 1.8, 1.4, 3],
  ] as const) {
    const ring = [[-wide / 2, -deep / 2], [wide / 2, -deep / 2], [wide / 2, deep / 2], [-wide / 2, deep / 2]].map(([u = 0, v = 0]) => turned(EL_REY.at, EL_REY.yaw, along + u, out + v)); // prettier-ignore
    site.solids.push(outlined(facingOut(ring), foot + high));
  }
}

function* avenue(site: Site, tools: SquareTools): Building<SquareLife> {
  yield* elRey(site);
  const { host } = tools;
  const trams = yield* createTrams(host, tools.moveTo, {
    id: 'k-ingleside',
    letter: 'K',
    sign: 'K INGLESIDE',
    way: K_WAY,
    stops: K_STOPS,
    turns: K_TURNS,
    platforms: K_PLATFORMS,
    cars: 1,
    trains: 3,
  });
  tools.bring(trams.mesh, 'the streetcars of the K');
  const { solids } = site;
  const fixed = solids.length;
  const ticket: Spot = {
    prompt: 'to buy a ticket',
    run(): void {
      host.mixer.cue('refused', { strength: 0.5 });
      host.note('Nobody has sat here since 1977. The popcorn has');
    },
  };
  return lively({
    get inSeat() {
      return trams.inSeat;
    },
    leave: () => trams.leave(),
    step(now): void {
      trams.step(now);
      // They are walls too, but somewhere else with every frame.
      solids.length = fixed;
      trams.collectBlockers(now.x, now.z, 40, solids);
    },
    offer: (now) =>
      trams.offer(now) ??
      (now.onFoot && Math.hypot(now.x - BOOTH[0], now.z - BOOTH[1]) < 1.7 ? ticket : null),
    collectMovers: (x, z, radiusM, out) => trams.collectMovers(x, z, radiusM, out),
  });
}

export const OCEAN_SQUARES: readonly Square[] = [
  { name: 'ocean-avenue', note: 'the El Rey on Ocean Avenue', x: EL_REY.at[0], z: EL_REY.at[1], seenM: 760, landY: 1, build: avenue },
  ...Array.from({ length: PIECES }, (_, n) => rails(n)),
]; // prettier-ignore
