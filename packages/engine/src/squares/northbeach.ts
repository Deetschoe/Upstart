/** Washington Square, Huntington Park, Portsmouth Square, and the empty pedestal by Coit Tower. */

import type { Paint, Point } from '../places/place-builder.js';
import { paint, round } from '../park/parts.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import type { Building } from '../sights/scene.js';
import {
  basin, BRONZE, bronze, CONCRETE, DARK_GRANITE, disc, flagPole, GRANITE, GREEN_BRONZE, jet, LINE, pillar, playground, plinth, POOL, STEEL, TIN_RED, under, WOOD, type Site,
} from './kit.js'; // prettier-ignore
import { COIT, HUNTINGTON, NORTH_RAD, PORTSMOUTH, WASHINGTON, type Spot2 } from './squares-plan.js';

const STARS = [0xb8323a, 0xf2efe6, 0xb8323a, 0xf2efe6, 0xb8323a].map(paint);
const BEAR = [0xf2efe6, 0xf2efe6, 0xf2efe6, 0xb8323a].map(paint);
const SOFT = paint(0x5b8f86);
const SAND = paint(0xc9b183);
const YELLOW = paint(0xe5b13a);
const BLUE = paint(0x2f6fa8);

export function* washingtonSquare(site: Site): Building<void> {
  const { b, ground } = site;
  // Whoever gave the statue wanted people to drink water: there is a tap on every side of it.
  {
    const at = WASHINGTON.statue;
    const y = plinth(site, at, NORTH_RAD, [[4.2, 0.2], [2.9, 0.25], [1.7, 0.5], [1.35, 2.1], [1.65, 0.2]], GRANITE); // prettier-ignore
    b.at(at[0], y - 2.3, at[1], NORTH_RAD, () => {
      for (const turn of [0, 1, 2, 3])
        b.at(0, 0, 0, (turn * Math.PI) / 2, () => {
          b.box(0, 0.55, 0.78, 0.5, 0.14, 0.32, DARK_GRANITE);
          b.box(0, 1, 0.7, 0.1, 0.1, 0.16, BRONZE);
        });
    });
    bronze(b, [at[0], y, at[1]], NORTH_RAD, 2.5, { left: [0.2, 0.5, 0.05], right: [-0.12, 0.58, 0.15], robed: false }); // prettier-ignore
  }
  yield;
  // Three firemen, one of them with a woman in his arms, and a hose.
  {
    const at = WASHINGTON.firemen;
    const yaw = NORTH_RAD - Math.PI / 2;
    const y = plinth(
      site,
      at,
      yaw,
      [
        [4.6, 0.25],
        [3.4, 1.15],
      ],
      GRANITE,
    );
    b.at(at[0], y, at[1], yaw, () => {
      const arms = { left: [0.24, 0.6, 0.18], right: [-0.2, 0.56, 0.2], robed: false } as const;
      bronze(b, [-0.95, 0, 0.1], 0.25, 2.3, arms);
      bronze(b, [0.95, 0, 0.35], -0.3, 2.3, { left: [0.1, 0.62, 0.24], right: [-0.18, 0.62, 0.2], robed: false }); // prettier-ignore
      bronze(b, [0.1, 0, -0.85], 0, 2.4, { left: [0.18, 1.04, 0.06], right: [-0.17, 0.5, 0.06], robed: false }); // prettier-ignore
      strut(b, [-1.6, 1.42, 0.62], [-0.5, 1.35, 0.72], 0.34, BRONZE);
      ball(b, -1.72, 1.5, 0.62, [0.14, 0.16, 0.14], BRONZE, 6, 4);
      strut(b, [-0.5, 1.35, 0.72], [-0.25, 0.75, 0.8], 0.24, BRONZE);
      for (const x of [-0.95, 0.95, 0.1])
        b.at(x, x === 0.1 ? 2.32 : 2.2, x === 0.1 ? -0.85 : x > 0 ? 0.35 : 0.1, 0, () => {
          lathe(b, 0, 0, 0, [[0.27, -0.02], [0.17, 0.05], [0.12, 0.16], [0, 0.2]], BRONZE, 8);
        });
      strut(b, [0.95, 1.4, 0.95], [1.5, 1.7, 1.6], 0.1, BRONZE, 3);
    }); // prettier-ignore
  }
  flagPole(site, WASHINGTON.flag, 16, STARS);
  yield;
  playground(site, WASHINGTON.playground, NORTH_RAD, [14, 17], SOFT, [BLUE, YELLOW]);
  yield;
  // The little pond in the corner over Columbus Avenue, with somebody kneeling to drink from it.
  {
    const [x, z] = WASHINGTON.pond;
    const y = under(ground, x, z, 4)[1];
    lathe(
      b,
      x,
      y,
      z,
      [
        [4.5, -1.2],
        [4.4, 0.22],
        [3.8, 0.26],
      ],
      CONCRETE,
      14,
    );
    disc(b, x, y + 0.2, z, 3.85, POOL, 14);
    round(11, 4, (dx, dz, _, i) => {
      ball(b, x + dx, y + 0.18, z + dz, [0.45 + (i % 3) * 0.12, 0.3, 0.42], i % 2 === 0 ? CONCRETE : DARK_GRANITE, 5, 3); // prettier-ignore
    });
    b.at(x + 2.6, y + 0.3, z - 1.6, -1, () => {
      ball(b, 0, 0, 0, [0.7, 0.35, 0.6], DARK_GRANITE, 6, 4);
      strut(b, [0.16, 0.35, -0.3], [0.16, 0.45, 0.25], 0.2, BRONZE);
      strut(b, [-0.16, 0.35, -0.3], [-0.16, 0.45, 0.25], 0.2, BRONZE);
      strut(b, [0, 0.45, -0.2], [0, 1, 0.3], 0.36, BRONZE);
      ball(b, 0, 1.12, 0.5, [0.14, 0.16, 0.16], BRONZE, 7, 5);
      for (const side of [-1, 1]) strut(b, [side * 0.2, 0.92, 0.25], [side * 0.08, 0.5, 0.65], 0.1, BRONZE); // prettier-ignore
    });
    pillar(site, WASHINGTON.pond, 4.4, 0.5);
    const top = plinth(
      site,
      WASHINGTON.bust,
      0.5,
      [
        [0.9, 0.2],
        [0.6, 1.4],
      ],
      GRANITE,
    );
    bust(site, WASHINGTON.bust, top);
  }
}

function bust({ b }: Site, [x, z]: Spot2, y: number): void {
  lathe(
    b,
    x,
    y,
    z,
    [
      [0.12, 0],
      [0.26, 0.2],
      [0.24, 0.34],
      [0.07, 0.44],
    ],
    BRONZE,
    8,
  );
  ball(b, x, y + 0.6, z, [0.14, 0.18, 0.16], BRONZE, 7, 5);
}

/** Four youths of bronze who help tortoises up into a bowl of marble. */
function tortoises(site: Site): void {
  const { b, ground } = site;
  const [x, z] = HUNTINGTON.tortoises;
  const y = under(ground, x, z, 3.4)[1];
  lathe(
    b,
    x,
    y,
    z,
    [
      [4, -0.8],
      [4, 0.12],
      [3.55, 0.12],
    ],
    CONCRETE,
    8,
  );
  basin(b, x, y + 0.12, z, 3.2, 0.62, GRANITE, 8);
  lathe(b, x, y + 0.5, z, [[0.75, 0], [0.62, 0.5], [0.85, 0.75], [0.4, 1], [0.32, 1.9], [0.5, 2.1], [1.45, 2.45], [1.5, 2.6]], GRANITE, 12); // prettier-ignore
  disc(b, x, y + 3.06, z, 1.42, POOL, 12);
  round(4, 1.05, (dx, dz, turn) => {
    b.at(x + dx, y + 0.95, z + dz, turn, () => {
      ball(b, 0, 0.12, 0.1, [0.32, 0.17, 0.5], GREEN_BRONZE, 6, 4);
      bronze(b, [0, 0.25, 0.05], 0.4, 1.35, { left: [0.16, 1.18, -0.05], right: [-0.24, 0.62, 0.14], robed: false }, GREEN_BRONZE); // prettier-ignore
    });
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    b.at(x + s * 1.38, y + 3.12, z + c * 1.38, turn + Math.PI, () => {
      ball(b, 0, 0.05, 0, [0.15, 0.1, 0.2], GREEN_BRONZE, 7, 4);
      ball(b, 0, 0.08, 0.23, [0.05, 0.05, 0.08], GREEN_BRONZE, 5, 3);
    });
    const at = turn + Math.PI / 4;
    const [js, jc] = [Math.sin(at), Math.cos(at)];
    jet(b, [x + js * 1.4, y + 2.95, z + jc * 1.4], [x + js * 2.3, y + 0.7, z + jc * 2.3], 0.25);
  });
  jet(b, [x, y + 3, z], [x + 0.1, y + 3, z], 0.7);
  pillar(site, HUNTINGTON.tortoises, 3.3, 3);
}

export function* huntingtonPark(site: Site): Building<void> {
  const { b, ground } = site;
  tortoises(site);
  yield;
  // Three children who dance on a little pool of their own.
  {
    const [x, z] = HUNTINGTON.sprites;
    const y = under(ground, x, z, 2)[1];
    basin(b, x, y, z, 1.9, 0.45, GRANITE, 12);
    b.tin(x, y + 0.2, z, 0.7, 0.55, 0.75, GREEN_BRONZE, { sides: 9 });
    round(3, 0.42, (dx, dz, turn) => {
      bronze(b, [x + dx, y + 0.95, z + dz], turn, 1.25, { left: [0.34, 0.92, -0.12], right: [-0.34, 0.92, -0.12], robed: false }, GREEN_BRONZE); // prettier-ignore
      const [s, c] = [Math.sin(turn + 1), Math.cos(turn + 1)];
      jet(b, [x + s * 0.7, y + 0.5, z + c * 0.7], [x + s * 1.4, y + 0.35, z + c * 1.4], 0.6);
    });
    pillar(site, HUNTINGTON.sprites, 1.9, 2);
  }
  flagPole(site, HUNTINGTON.flag, 11, STARS);
  yield;
  playground(site, HUNTINGTON.playground, NORTH_RAD, [28, 11], SAND, [TIN_RED, YELLOW]);
}

const JADE = paint(0x2e7d6b);
const LACQUER = paint(0xb3261e);

/** A roof of green tiles on red posts, whose corners look up. */
function pagoda(site: Site, at: Spot2, yaw: number, w: number, d: number): void {
  const { b, ground } = site;
  const [low, high] = under(ground, at[0], at[1], 5);
  b.at(at[0], low, at[1], yaw, () => {
    const floor = high - low + 0.18;
    b.box(0, -0.3, 0, w + 1, floor + 0.3, d + 1, CONCRETE);
    for (const x of [-w / 2, w / 2])
      for (const z of [-d / 2, -d / 6, d / 6, d / 2]) {
        b.tin(x, floor, z, 0.16, 0.16, 3, LACQUER, { sides: 7, top: null });
        b.box(x, floor, z, 0.5, 0.22, 0.5, GRANITE);
      }
    for (const x of [-w / 2, w / 2]) b.box(x, floor + 2.75, 0, 0.18, 0.3, d + 0.4, JADE);
    for (const z of [-d / 2, d / 2]) b.box(0, floor + 2.75, z, w + 0.4, 0.3, 0.18, JADE);
    const eave = (lift: number, out: number): readonly Point[] => {
      const [x, z] = [w / 2 + out, d / 2 + out];
      const corner = floor + 3.25 + lift;
      return [[-x, corner, z], [0, corner - 0.38, z], [x, corner, z], [x, corner - 0.38, 0], [x, corner, -z], [0, corner - 0.38, -z], [-x, corner, -z], [-x, corner - 0.38, 0]]; // prettier-ignore
    };
    const roof = (lift: number, out: number, ridge: number, half: number): void => {
      const rim = eave(lift, out);
      const top = floor + ridge;
      const over = ([, , z]: Point): Point => [0, top, Math.max(-half, Math.min(half, z))];
      rim.forEach((p, i) => {
        const q = rim[(i + 1) % rim.length]!;
        b.quad(p, q, over(q), over(p), JADE);
        b.quad(q, p, over(p), over(q), LACQUER);
        strut(b, p, q, 0.14, YELLOW, 3);
      });
      strut(b, [0, top, -half - 0.2], [0, top, half + 0.2], 0.24, YELLOW);
      for (const end of [-1, 1]) strut(b, [0, top, end * half], [0, top + 0.5, end * (half + 0.5)], 0.2, YELLOW, 3); // prettier-ignore
    };
    roof(0, 1.1, 4.9, d / 2 - 1.8);
    roof(1.55, -1.5, 5.9, d / 2 - 3);
    // Lanterns, which are lit at night.
    b.shining(() => {
      for (const z of [-d / 6, d / 6]) ball(b, 0, floor + 2.5, z, [0.26, 0.32, 0.26], paint(0xd9492f), 8, 5);
    });
  }); // prettier-ignore
  for (const x of [-w / 2, w / 2])
    for (const z of [-d / 2, -d / 6, d / 6, d / 2]) {
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      pillar(site, [at[0] + x * c + z * s, at[1] - x * s + z * c], 0.25, 3);
    }
}

/** A stone table with a board on it, and four stools. */
export function chessTable(site: Site, at: Spot2, yaw: number, top: Paint = CONCRETE): void {
  const { b, ground } = site;
  b.at(at[0], ground(at[0], at[1]), at[1], yaw, () => {
    b.tin(0, -0.1, 0, 0.2, 0.16, 0.8, CONCRETE, { sides: 6 });
    b.box(0, 0.7, 0, 1, 0.08, 1, top);
    b.box(0, 0.78, 0, 0.62, 0.012, 0.62, LINE);
    for (let i = 0; i < 4; i += 1)
      for (let k = i % 2; k < 4; k += 2) b.box(-0.225 + i * 0.15, 0.785, -0.225 + k * 0.15, 0.15, 0.012, 0.15, TIN_RED); // prettier-ignore
    round(4, 0.86, (dx, dz) => {
      b.tin(dx, -0.05, dz, 0.17, 0.2, 0.52, CONCRETE, { sides: 6 });
    });
  });
  pillar(site, at, 0.8, 0.8);
}

export function* portsmouthSquare(site: Site): Building<void> {
  const { b, ground } = site;
  pagoda(site, PORTSMOUTH.pavilion, -0.14, 7, 11);
  yield;
  PORTSMOUTH.tables.forEach((at, i) => {
    chessTable(site, at, -0.14 + (i % 3) * 0.1);
  });
  yield;
  // Democracy, whom students once made of plaster, in bronze.
  {
    const at = PORTSMOUTH.goddess;
    const y = plinth(
      site,
      at,
      1.4,
      [
        [1.7, 0.3],
        [1.1, 0.9],
      ],
      DARK_GRANITE,
    );
    bronze(b, [at[0], y, at[1]], 1.4, 2.9, { left: [0.06, 1.06, 0.12], right: [-0.02, 1.02, 0.12], robed: true }); // prettier-ignore
    b.at(at[0], y, at[1], 1.4, () => {
      lathe(
        b,
        0.05,
        3,
        0.36,
        [
          [0.05, 0],
          [0.16, 0.24],
        ],
        BRONZE,
        6,
      );
      b.shining(() => {
        ball(b, 0.05, 3.4, 0.36, [0.13, 0.24, 0.13], YELLOW, 6, 5);
      });
    });
  }
  // The galleon of a writer of sea stories sails on a stone.
  {
    const at = PORTSMOUTH.ship;
    const y = plinth(
      site,
      at,
      -0.14,
      [
        [2, 0.3],
        [1.1, 0.35],
        [0.85, 1.9],
      ],
      GRANITE,
    );
    b.at(at[0], y, at[1], -0.14, () => {
      lathe(b, 0, 0, 0, [[0.16, 0], [0.4, 0.28], [0.44, 0.42]], BRONZE, 8);
      b.box(-0.42, 0.3, 0, 0.3, 0.32, 0.3, BRONZE);
      for (const [x, high] of [[-0.3, 0.8], [0, 1.1], [0.3, 0.85]] as const) {
        strut(b, [x, 0.3, 0], [x, 0.4 + high, 0], 0.04, BRONZE, 3);
        const [s, t]: [Point, Point] = [[x, 0.5, 0.3], [x, 0.36 + high, 0.2]]; // prettier-ignore
        const [s2, t2]: [Point, Point] = [[x, 0.5, -0.3], [x, 0.36 + high, -0.2]]; // prettier-ignore
        const belly: Point = [x + 0.2, 0.42 + high / 2, 0];
        for (const [p, q] of [[s, t], [t, t2], [t2, s2], [s2, s]] as const) {
          b.triangle(p, q, belly, YELLOW);
          b.triangle(q, p, belly, YELLOW);
        }
      }
    }); // prettier-ignore
  }
  yield;
  playground(site, PORTSMOUTH.playground, -0.14, [16, 13], SAND, [LACQUER, JADE]);
  // The animals of the year to ride on, on springs.
  round(5, 5, (dx, dz, turn, i) => {
    const [x, z] = [PORTSMOUTH.playground[0] + dx * 0.9, PORTSMOUTH.playground[1] + dz];
    const y = ground(x, z);
    b.at(x, y, z, turn + 1.2, () => {
      const wears = [YELLOW, LACQUER, BLUE, JADE, LINE][i] ?? YELLOW;
      b.tin(0, 0, 0, 0.12, 0.12, 0.35, STEEL, { sides: 6 });
      ball(b, 0, 0.6, 0, [0.22, 0.27, 0.5], wears, 7, 5);
      ball(b, 0, 0.95, 0.42, [0.16, 0.18, 0.22], wears, 6, 4);
      for (const side of [-1, 1]) strut(b, [side * 0.08, 1.05, 0.4], [side * 0.12, 1.25, 0.34], 0.07, wears, 3); // prettier-ignore
      strut(b, [-0.3, 0.85, 0.15], [0.3, 0.85, 0.15], 0.05, WOOD, 3);
    });
  });
  flagPole(site, [1229, -1779], 12, BEAR);
}

/** The stone by the tower's car park is still there, and nobody is on it. */
export function* coitPedestal(site: Site): Building<void> {
  yield;
  const y = plinth(site, COIT.pedestal, 0.4, [[3.6, 0.3], [2.9, 0.3], [2, 1.5], [2.2, 0.2]], GRANITE); // prettier-ignore
  const [x, z] = COIT.pedestal;
  site.b.tin(x, y, z, 0.55, 0.55, 0.05, CONCRETE, { sides: 10 });
}
