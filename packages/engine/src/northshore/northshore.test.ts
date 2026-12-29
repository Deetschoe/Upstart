import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { AREAS } from '../outer/areas/index.js';
import { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { siteAt } from '../layers/sights-layer.js';
import { SIGHT_SITES } from '../sights/sites.js';
import { layOut } from '../sights/shapes.js';
import { pushOut } from '../world/blockers.js';
import { farShore } from './afar.js';
import { floorOf } from './aquatic.js';
import { rowAt, seatAt, TABLE_Y } from './cove.js';
import { cutOf, hangarFloor, hangarSolids, inHangar } from './hangars.js';
import { harbourFloor } from './harbours.js';
import { HOUSE_ROW } from './houses.js';
import { litPanel } from './kit.js';
import { terraceAt } from './marina-green.js';
import { walkAt } from './marsh.js';
import { STAIR_RUN, stairFloor } from './meadow.js';
import { createMovers, dogBody, sailor } from './movers.js';
import { ART } from './north-art.js';
import { outlineOf, planked, type Rib } from './round.js';
import { deckOf } from './ships.js';
import {
  BATHHOUSE,
  BOARDWALK,
  CURVED_PIER,
  CURVED_Y,
  EAST_DOCKS,
  FOUNDERS_DOOR,
  HANGAR_Y,
  HANGARS,
  HOUSES,
  ORGAN,
  PORT,
  SHIP_PIER_Y,
  SQUARE_RIGGER,
  TURNTABLE,
  WARMING_HUT,
  WATER_Y,
  WEST_DOCKS,
} from './shore-plan.js';

const materials = { get: () => new MeshBasicMaterial() };
const host = { materials } as unknown as WorldHost;

/** The tallest step on a walk along a line, and whether there is a floor all the way. */
function walk(
  points: readonly (readonly [number, number])[],
  floor: (x: number, z: number) => number | null,
): { worst: number; gaps: number } {
  let [worst, gaps] = [0, 0];
  let before: number | null = null;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [p, q] = [points[i] ?? [0, 0], points[i + 1] ?? [0, 0]];
    const steps = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.3);
    for (let k = 0; k <= steps; k += 1) {
      const t = k / steps;
      const y = floor(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
      if (y === null) gaps += 1;
      else if (before !== null) worst = Math.max(worst, Math.abs(y - before));
      before = y ?? before;
    }
  }
  return { worst, gaps };
}

describe('the places along the northern shore', () => {
  it('are each put up for whoever stands before what is in them', () => {
    const port = layOut({ x: PORT.x, y: 0, z: PORT.z }, PORT.yawRad);
    const [x, z] = port.out(FOUNDERS_DOOR.x, FOUNDERS_DOOR.z);
    expect(siteAt(x, z)?.id).toBe('fort-mason');
    expect(siteAt(TURNTABLE.x, TURNTABLE.z)?.id).toBe('aquatic-park');
    expect(siteAt(BATHHOUSE.x, BATHHOUSE.z)?.id).toBe('aquatic-park');
    expect(siteAt(ORGAN.x, ORGAN.z)?.id).toBe('marina');
    for (const at of [...HANGARS, WARMING_HUT, { x: -3110, z: -2930 }])
      expect(siteAt(at.x, at.z)?.id).toBe('crissy-field');
  });

  it('have every pin of theirs inside their own reach', () => {
    for (const { x, z, name } of AREAS['fortmason']?.places ?? [])
      expect(siteAt(x, z), name).toBeDefined();
  });

  it('have floors without a step nobody can take', () => {
    const stairs = walk(STAIR_RUN.map(([x, , z]) => [x, z] as const), stairFloor); // prettier-ignore
    expect(stairs.gaps).toBe(0);
    expect(stairs.worst).toBeLessThan(0.45);
    const boards = walk(BOARDWALK, walkAt);
    expect(boards.gaps).toBe(0);
    expect(boards.worst).toBeLessThan(0.1);
    const pier = walk(CURVED_PIER, (x, z) => floorOf(x, z, CURVED_Y));
    expect(pier.gaps).toBe(0);
    expect(pier.worst).toBe(0);
  });

  it('keep the feet aboard the old ship, and only of those who are up there', () => {
    const { x, z } = SQUARE_RIGGER;
    const deck = deckOf(x, z) ?? 0;
    expect(deck).toBeGreaterThan(SHIP_PIER_Y);
    expect(floorOf(x, z, deck)).toBe(deck);
    expect(floorOf(x, z, WATER_Y)).toBeNull();
    expect(floorOf(TURNTABLE.x, TURNTABLE.z, 8)).toBe(TABLE_Y);
  });

  it('have steps to sit on that rise from the sand', () => {
    const rows = [0, 1, 2].map((row) => {
      const [x, z] = seatAt(4, row);
      return rowAt(x, z) ?? Number.NaN;
    });
    expect(rows[1]).toBeGreaterThan(rows[0] ?? 0);
    expect(rows[2]).toBeGreaterThan(rows[1] ?? 0);
    expect(rowAt(0, 0)).toBeNull();
  });

  it('let one stand on every dock and on the steps of the organ', () => {
    for (const { from, to } of [...EAST_DOCKS, ...WEST_DOCKS])
      expect(harbourFloor((from[0] + to[0]) / 2, (from[1] + to[1]) / 2)).not.toBeNull();
    expect(harbourFloor(-1700, -3250)).toBeNull();
    const ups = new Set<number>();
    for (let a = 0; a < 6.28; a += 0.1)
      for (let r = 1; r < 6; r += 0.2)
        ups.add(terraceAt(ORGAN.x + 6 + Math.sin(a) * r, ORGAN.z + 2 - Math.cos(a) * r) ?? 0);
    const levels = [...ups].sort((p, q) => p - q);
    expect(levels.length).toBeGreaterThan(2);
    levels.slice(1).forEach((up, i) => expect(up - (levels[i] ?? 0)).toBeLessThan(0.45));
  });
});

describe('the open hangar', () => {
  it('has a floor, and nothing in its doorway', () => {
    const solids = hangarSolids([HANGAR_Y, HANGAR_Y, HANGAR_Y]);
    const { nave } = cutOf(HANGARS[0]);
    const doors = HANGARS[0].deep / 2;
    for (const across of [-nave + 2, 0, nave - 2]) {
      const [x, z] = inHangar(across, doors);
      expect(hangarFloor(x, z)).toBeCloseTo(HANGAR_Y + 0.03);
      for (const wall of solids) expect(pushOut(x, z, 0.34, wall)).toBeNull();
    }
    const [x, z] = inHangar(0, doors + 30);
    expect(hangarFloor(x, z)).toBeNull();
  });
});

describe('the houses along the Boulevard', () => {
  it('stand side by side without standing in each other', () => {
    expect(HOUSE_ROW.length).toBeGreaterThan(25);
    for (let i = 0; i + 1 < HOUSE_ROW.length; i += 1) {
      const [one, next] = [HOUSE_ROW[i], HOUSE_ROW[i + 1]];
      if (one === undefined || next === undefined) continue;
      const apart = Math.hypot(next.x - one.x, next.z - one.z);
      expect(apart, String(i)).toBeGreaterThan((one.wide + next.wide) / 2 - 0.6);
    }
  });
});

describe('what the shore is built with', () => {
  it('turns the planks of a hull outwards', () => {
    const ribs: Rib[] = [
      [-10, 1, 2, 3],
      [0, 2, 3, 3],
      [10, 1, 2, 3],
    ];
    const b = new PlaceBuilder();
    planked(b, ribs, -1, [[0, 1, { hex: 0xffffff }]], null);
    const { body } = b.finish();
    const at = body.getAttribute('position');
    expect(at.count).toBeGreaterThan(0);
    for (let i = 0; i < at.count; i += 3) {
      const [p, q, r] = [0, 1, 2].map((k) => {
        const v = i + k;
        return [at.getX(v), at.getY(v), at.getZ(v)] as const;
      });
      if (p === undefined || q === undefined || r === undefined) continue;
      const nx = (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]);
      const nz = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      const [mx, mz] = [(p[0] + q[0] + r[0]) / 3, (p[2] + q[2] + r[2]) / 3];
      expect(nx * mx + nz * mz).toBeGreaterThan(0);
    }
    expect(outlineOf(ribs)).toHaveLength(6);
  });

  it('lights the panes of a window and not the wall round it', () => {
    const lit = new PlaceBuilder();
    litPanel(lit, 0, 0, 0, 4, 12, [{ uv: ART.bay }, { uv: ART.bayLit }]);
    const { art } = lit.finish();
    // The whole wall by day, and over it at night only the glass.
    expect((art?.getAttribute('position').count ?? 0) / 3).toBeGreaterThan(2);
  });

  it('moves whatever moves without losing its shape', () => {
    const dog = { build: dogBody(0x806040, 0.5), farM: 100 };
    const boat = sailor([0, 0], [100, 0], 60, 0, WATER_Y);
    const extra = createMovers(
      host,
      'moving',
      { x: 0, y: 0, z: 0 },
      [{ ...dog, pose: (out, t) => Object.assign(out, { x: t, y: 1, z: 2, yaw: t, pitch: 0, roll: 0 }) }, boat], // prettier-ignore
      [],
    );
    const at = extra.meshes[0]?.geometry.getAttribute('position');
    const size = (): number => {
      let [low, high] = [Infinity, -Infinity];
      for (let i = 0; i < 24; i += 1) {
        low = Math.min(low, at?.getY(i) ?? 0);
        high = Math.max(high, at?.getY(i) ?? 0);
      }
      return high - low;
    };
    const step = (elapsedS: number): void =>
      extra.step?.({
        elapsedS,
        deltaS: 0.016,
        camera: { position: { x: 0, z: 0 } },
      } as unknown as Parameters<NonNullable<typeof extra.step>>[0]);
    step(1);
    const before = size();
    step(7);
    expect(before).toBeGreaterThan(0);
    expect(size()).toBeCloseTo(before, 3);
  });
});

describe('the shore from afar', () => {
  const work = farShore(host);
  let made = work.next();
  while (made.done !== true) made = work.next();
  const shore = made.value;

  it('stands in for every place that is not up, and never beside the real one', () => {
    shore.step(-1060, -3000, null, false, 1);
    expect(shore.meshes.every(({ visible }) => visible)).toBe(false);
    const isUp = (id: string): boolean | undefined =>
      shore.meshes.find(({ name }) => name === `far-${id}`)?.visible;
    expect(isUp('fort-mason')).toBe(true);
    shore.step(-1060, -3000, 'fort-mason', false, 1);
    expect(isUp('fort-mason')).toBe(false);
    expect(isUp('marina')).toBe(true);
    const known = new Set(SIGHT_SITES.map(({ id }) => id));
    for (const { name } of shore.meshes) expect(known.has(name.slice(4)), name).toBe(true);
  });

  it('is light enough to be drawn along with half the city', () => {
    const triangles = shore.meshes.reduce(
      (sum, { geometry }) => sum + geometry.getAttribute('position').count / 3,
      0,
    );
    expect(triangles).toBeGreaterThan(1000);
    expect(triangles).toBeLessThan(26_000);
    expect(Object.keys(HOUSES)).toHaveLength(5);
  });
});
