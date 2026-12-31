import { describe, expect, it } from 'vitest';

import type { Spot } from '../places/room-kit.js';
import { resolveWalkerCollision, wallAhead, type Blocker } from '../world/blockers.js';
import { AT_TUB } from './bathroom.js';
import { AT_DESK, AT_MUSIC, AT_STOVE, AT_WINDOW, BEDSIDE, buildFlat } from './flat.js';
import {
  ACROSS_Z,
  ARCH,
  armInFlat,
  BATH_DOOR,
  FLAT_SIZE,
  HALF,
  INNER_WALLS,
  INSIDE,
  SKIN_M,
} from './plan.js';

const ORIGIN = Object.freeze({ x: 0, y: -120, z: 0 });
const KINDS = ['good', 'plain', 'bad'] as const;
/** As in the runtime. */
const RADIUS_M = 0.35;
const MARGIN_M = 0.3;
const STEP_M = 0.1;

type Cell = readonly [number, number];
const keyOf = ([column, row]: Cell): string => `${String(column)},${String(row)}`;

/** Every place in the flat that somebody gets to from the front door by walking. */
function walkable(solids: readonly Blocker[]): readonly { x: number; z: number }[] {
  const at = ([column, row]: Cell): { x: number; z: number } => ({
    x: INSIDE.x + column * STEP_M,
    z: INSIDE.z + row * STEP_M,
  });
  const isFree = ({ x, z }: { x: number; z: number }): boolean => {
    if (Math.abs(x) > HALF - RADIUS_M || z < RADIUS_M || z > FLAT_SIZE.depth - RADIUS_M) {
      return false;
    }
    const pushed = resolveWalkerCollision({ x, z }, ORIGIN.y, RADIUS_M, solids);
    return Math.hypot(pushed.x - x, pushed.z - z) < 1e-6;
  };
  const queue: Cell[] = [[0, 0]];
  const seen = new Set(queue.map(keyOf));
  const found: { x: number; z: number }[] = [];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    found.push(at(next));
    const [column, row] = next;
    const around: Cell[] = [
      [column + 1, row],
      [column - 1, row],
      [column, row + 1],
      [column, row - 1],
    ];
    for (const cell of around) {
      if (seen.has(keyOf(cell)) || !isFree(at(cell))) continue;
      seen.add(keyOf(cell));
      queue.push(cell);
    }
  }
  return found;
}

describe('the plan of the flat', () => {
  it('is that of a small one, some 400 square feet', () => {
    expect(FLAT_SIZE.width * FLAT_SIZE.depth).toBeGreaterThan(35);
    expect(FLAT_SIZE.width * FLAT_SIZE.depth).toBeLessThan(39);
  });

  it('has the bathroom door straight ahead of whoever comes in', () => {
    expect(INSIDE.headingRad).toBe(0);
    expect((BATH_DOOR.from + BATH_DOOR.to) / 2).toBeCloseTo(INSIDE.x);
    expect(BATH_DOOR.to - BATH_DOOR.from).toBeGreaterThan(RADIUS_M * 2 + 0.4);
    expect(ARCH.to - ARCH.from).toBeGreaterThan(RADIUS_M * 2 + 0.8);
  });

  it.each(KINDS)('lets everybody walk into every room of the %s one', (kind) => {
    const spots = walkable(buildFlat(kind, ORIGIN, 'day').blockers);
    const isNear = (to: Spot, withinM: number): boolean =>
      spots.some(({ x, z }) => Math.hypot(x - to.x, z - to.z) < withinM);
    for (const spot of [AT_STOVE, AT_MUSIC, AT_TUB, BEDSIDE, AT_WINDOW, AT_DESK]) {
      expect(isNear(spot, 0.2), JSON.stringify(spot)).toBe(true);
    }
    // And there is room to turn round in each of them.
    const bathroom = spots.filter(({ x, z }) => x > SKIN_M && z > ACROSS_Z + 0.4);
    const room = spots.filter(({ x }) => x < -0.4);
    expect(bathroom.length * STEP_M ** 2).toBeGreaterThan(0.9);
    expect(room.length * STEP_M ** 2).toBeGreaterThan(3);
  });

  it.each(KINDS)('never has the camera in an inner wall of the %s one, or behind it', (kind) => {
    const { blockers } = buildFlat(kind, ORIGIN, 'day');
    const bad: string[] = [];
    for (const { x, z } of walkable(blockers)) {
      for (let turn = 0; turn < 24; turn += 1) {
        const heading = (turn / 24) * Math.PI * 2;
        const from = { x, y: ORIGIN.y + 1.5, z };
        const to = {
          x: x + Math.sin(heading) * 3.6,
          y: ORIGIN.y + 2.7,
          z: z + Math.cos(heading) * 3.6,
        };
        let clear = armInFlat(ORIGIN, from, to);
        for (const box of blockers) {
          const enter = wallAhead(from, to, MARGIN_M, box);
          if (enter < clear && from.y + (to.y - from.y) * enter < box.maxY) clear = enter;
        }
        for (let share = 0; share <= 1; share += 0.05) {
          const [cx, cz] = [x + (to.x - x) * clear * share, z + (to.z - z) * clear * share];
          const isInWall = INNER_WALLS.some(
            (wall) => cx > wall.x0 && cx < wall.x1 && cz > wall.z0 && cz < wall.z1,
          );
          // Out at the front only through the front door.
          const isOut =
            Math.abs(cx) > HALF || cz > FLAT_SIZE.depth || (cz < 0 && (x < 0 || cx < 0));
          if (isInWall || isOut) bad.push(`${x.toFixed(1)}, ${z.toFixed(1)}, ${String(turn)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
