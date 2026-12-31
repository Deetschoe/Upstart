/**
 * Clarion Alley and Balmy Alley: murals from end to end of both, on the walls that the city has
 * there, and in each of them one wall for whoever has something to add.
 */

import { paint, parkBuilder } from '../park/parts.js';
import type { Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { layOut } from '../sights/shapes.js';
import { under as groundUnder, type Site } from '../squares/kit.js';
import type { Square, SquareLife, SquareTools } from '../squares/near-squares.js';
import { brushOn, MURALS, TAGS } from './murals.js';
import { ALLEYS, type Alley } from './south-plan.js';

const MOST_M = 7.6;
const FENCE_M = 2.5;
const OUT_M = 0.09;
/** So thick that no sill and no shutter of the wall comes out of a picture. */
const BOARD_M = 0.34;
const EDGE = paint(0x2c2a30);
const ASPHALT = [0x66635f, 0x6b6863, 0x615e5b].map(paint);
const GUTTER = paint(0x8b8780);
const LANE_LIFT_M = 0.12;
const HALF_M = 3;
const PRIMER = 0xd9d5c8;
const CANS = [0xe0333f, 0x2f6fc0, 0xf7c531, 0x1f8f7d, 0xd76aa6].map(paint);
const CRATE = paint(0x8a6a44);
const CAP = paint(0xf3f1ea);
const BOARDS = paint(0x7d6a55);

/** A straight piece of wall with room for a picture, seen from the alley. */
export interface Panel {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly wide: number;
  readonly high: number;
  readonly footY: number;
  /** How far along the alley its middle is. */
  readonly along: number;
  /** Nothing stands there but the fence that the alley brings with it. */
  readonly fence: boolean;
}

/** An alley's line: its way, and the ground on it, `rangeM` to either side of a place. */
function lineOf(ground: Site['ground'], { from, to }: Pick<Alley, 'from' | 'to'>) {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  // The ground is known in a coarse net that has awnings and roofs in it: the lowest is the lane.
  const lowAt = (along: number, rangeM: number): number =>
    Math.min(
      ...[-1, -0.5, 0, 0.5, 1].map((share) =>
        ground(from[0] + ux * (along + share * rangeM), from[1] + uz * (along + share * rangeM)),
      ),
    );
  return { long, ux, uz, lowAt };
}

/** The walls of an alley, the long ones in pieces, each on the ground before it. */
export function panelsOf({ ground }: Pick<Site, 'ground'>, { from, to, walls }: Alley): Panel[] {
  const { ux, uz, lowAt } = lineOf(ground, { from, to });
  return walls.flatMap(([side, a, c, offA, offC, high]) => {
    const pieces = Math.ceil((c - a) / MOST_M);
    const turn = Math.atan2(offC - offA, c - a) * side;
    return Array.from({ length: pieces }, (_, i): Panel => {
      const share = (i + 0.5) / pieces;
      const along = a + (c - a) * share;
      const off = (offA + (offC - offA) * share) * side;
      const [x, z] = [from[0] + ux * along - uz * off, from[1] + uz * along + ux * off];
      const yaw = Math.atan2(uz * side, -ux * side) - turn;
      const wide = (c - a) / pieces / Math.cos(turn);
      return {
        x,
        z,
        yaw,
        wide,
        high: high === 0 ? FENCE_M : high,
        footY: lowAt(along, Math.max(4.5, wide / 2)),
        along,
        fence: high === 0,
      };
    });
  });
}

/** The lane itself where the city has only a lawn: asphalt with a gutter down the middle. */
function pave(
  { b, ground, roll }: Site,
  alley: Alley,
  [start, end]: readonly [number, number],
): void {
  const { ux, uz, lowAt } = lineOf(ground, alley);
  const cuts = Math.ceil((end - start) / 3);
  const point = (i: number, off: number): Point => {
    const along = start + ((end - start) * i) / cuts;
    const y = lowAt(along, 4.5) + LANE_LIFT_M;
    return [alley.from[0] + ux * along - uz * off, y, alley.from[1] + uz * along + ux * off];
  };
  for (let i = 0; i < cuts; i += 1) {
    const strips = [[-HALF_M, -0.25, false], [-0.25, 0.25, true], [0.25, HALF_M, false]] as const; // prettier-ignore
    for (const [left, right, gutter] of strips) {
      const wears = gutter ? GUTTER : ASPHALT[Math.floor(roll() * ASPHALT.length)]!;
      b.quad(point(i, right), point(i + 1, right), point(i + 1, left), point(i, left), wears);
    }
  }
}

/** Whoever walks down the middle of an alley is within reach of its free wall. */
const REACH_M = 3.4;

function* paintAlley(site: Site, tools: SquareTools, alley: Alley): Building<SquareLife | void> {
  const { b, ground, roll } = site;
  const panels = panelsOf(site, alley);
  if (alley.lane !== undefined) pave(site, alley, alley.lane);
  yield;
  // The free wall is the one nearest to the middle that is wide enough for a crowd.
  const wide = panels.filter((panel) => panel.wide > 5 && !panel.fence);
  const middleM = Math.hypot(alley.to[0] - alley.from[0], alley.to[1] - alley.from[1]) / 2;
  const free = wide.sort(
    (one, other) => Math.abs(one.along - middleM) - Math.abs(other.along - middleM),
  )[0]!;

  let next = alley.first;
  for (const panel of panels) {
    const w = panel.wide - 0.24;
    b.at(panel.x, panel.footY + 0.12, panel.z, panel.yaw, () => {
      if (panel.fence) {
        b.box(0, -0.9, -0.05, panel.wide, panel.high + 1, 0.1, BOARDS);
        for (const share of [-0.49, 0, 0.49])
          b.box(share * panel.wide, -0.9, -0.15, 0.12, panel.high + 1.15, 0.12, BOARDS);
      }
      b.box(0, -0.06, OUT_M - BOARD_M / 2, panel.wide - 0.08, panel.high + 0.12, BOARD_M, EDGE);
      b.at(0, 0, OUT_M, 0, () => {
        const brush = brushOn(b, w, panel.high);
        if (panel === free)
          brush.shape([[0, 0], [w, 0], [w, panel.high], [0, panel.high]], PRIMER); // prettier-ignore
        else MURALS[next % MURALS.length]!(brush, roll);
      });
    });
    if (panel.fence) {
      const along = layOut({ x: panel.x, y: panel.footY, z: panel.z }, panel.yaw);
      const half = panel.wide / 2;
      site.solids.push(along.solid(-half, -0.25, half, 0.05, panel.high));
    }
    if (panel !== free) next += 1;
    yield;
  }

  const laid = layOut({ x: free.x, y: free.footY, z: free.z }, free.yaw);
  const [cx, cz] = laid.out(-free.wide / 2 + 0.9, 0.55);
  const [low] = groundUnder(ground, cx, cz, 0.3);
  b.at(cx, low, cz, free.yaw, () => {
    b.box(0, 0, 0, 0.7, 0.36, 0.42, CRATE);
    CANS.forEach((wears, i) => {
      const [x, z] = [(i % 3) * 0.2 - 0.2, i < 3 ? 0.09 : -0.09];
      b.tin(x, 0.3, z, 0.055, 0.055, 0.2, wears, { sides: 7 });
      b.tin(x, 0.5, z, 0.025, 0.025, 0.05, CAP, { sides: 5 });
    });
  });
  yield;

  const spray = parkBuilder();
  const ends: number[] = [];
  spray.at(free.x, free.footY + 0.12, free.z, free.yaw, () => {
    TAGS.forEach((tag, i) => {
      spray.at(0, 0, OUT_M + 0.02 + i * 0.012, 0, () => {
        tag(brushOn(spray, free.wide - 0.24, free.high), roll);
      });
      ends.push(spray.triangles * 3);
    });
  });
  const sprayed = tools.hang(`${alley.id}-tags`, `what is sprayed in ${alley.name}`, spray.finish()); // prettier-ignore
  let many = 0;
  const show = (): void => {
    sprayed.geometry.setDrawRange(0, ends[many - 1] ?? 0);
  };
  show();
  const { mixer } = tools.host;
  const add = {
    prompt: 'Spray',
    run(): void {
      many += 1;
      show();
      mixer.play('placeItem', { rate: 1.9, gain: 0.35 });
      mixer.cue('airBrake', { at: { x: free.x, z: free.z }, strength: 0.25, rate: 2.2 });
    },
  };
  // By morning somebody has always been round with a roller.
  const roller = {
    prompt: 'Paint it over',
    run(): void {
      many = 0;
      show();
      mixer.play('placeItem', { rate: 0.6, gain: 0.5 });
    },
  };
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt: () => null,
    step: () => undefined,
    offer({ onFoot, x, z, y }) {
      if (!onFoot || Math.abs(y - free.footY) > 2) return null;
      const [along, out] = laid.into(x, z);
      if (Math.abs(along) > free.wide / 2 || out < 0 || out > REACH_M) return null;
      return many < TAGS.length ? add : roller;
    },
    leave: () => undefined,
  };
}

export const alleySquares: readonly Square[] = ALLEYS.map((alley) => ({
  name: alley.id,
  note: `the murals of ${alley.name}`,
  x: (alley.from[0] + alley.to[0]) / 2,
  z: (alley.from[1] + alley.to[1]) / 2,
  seenM: 210,
  landY: 1,
  build: (site, tools) => paintAlley(site, tools, alley),
}));
