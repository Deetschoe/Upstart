import { describe, expect, it } from 'vitest';

import { resolveWalkerCollision, type Blocker } from '../world/blockers.js';
import { acrossShaft, alongShaft, HALL, isAir, isInside, laneX, planOf, PLATFORM_Y, shaftX, shaftZ, TRACK_Y, zoneAt, type Plan } from './plan.js'; // prettier-ignore
import { collectSolids, solidOf } from './solid.js';
import { frameOf, hallY, localX, localZ, STATIONS, worldX, worldZ } from './stations.js';

const PLANS = STATIONS.map(planOf);

/** One step of somebody in a station, with the game's own way of keeping people out of walls. */
function walker(plan: Plan, startX: number, startY: number, startZ: number) {
  const f = frameOf(plan.station);
  const solids = plan.walls.map((each) => solidOf(f, each, plan.y));
  let [x, y, z] = [startX, startY, startZ];
  return {
    get at() {
      return { x, y, z, zone: zoneAt(plan, x, y, z) };
    },
    step(dx: number, dz: number): void {
      const asked = { x: worldX(f, x + dx, z + dz), z: worldZ(f, x + dx, z + dz) };
      const near: Blocker[] = [];
      collectSolids(solids, asked.x, y + plan.y, asked.z, 6, near);
      const to = resolveWalkerCollision(asked, y + plan.y, 0.35, near);
      [x, z] = [localX(f, to.x, to.z), localZ(f, to.x, to.z)];
      const zone = zoneAt(plan, x, y, z);
      y = zone?.floor(x, z) ?? y;
    },
  };
}

function towards(who: ReturnType<typeof walker>, x: number, z: number): number {
  for (let n = 0; n < 900; n += 1) {
    const { at } = who;
    const [dx, dz] = [x - at.x, z - at.z];
    const away = Math.hypot(dx, dz);
    if (away < 0.3) return 0;
    who.step((dx / away) * 0.12, (dz / away) * 0.12);
  }
  return Math.hypot(x - who.at.x, z - who.at.z);
}

describe('where the stations are', () => {
  it('turns their metres into the city and back', () => {
    for (const station of STATIONS) {
      const f = frameOf(station);
      const [x, z] = [worldX(f, 7, -13), worldZ(f, 7, -13)];
      expect(localX(f, x, z)).toBeCloseTo(7);
      expect(localZ(f, x, z)).toBeCloseTo(-13);
    }
  });
  it('numbers them along the line', () => {
    STATIONS.forEach(({ index }, n) => {
      expect(index).toBe(n);
    });
  });
});

describe.each(
  PLANS.filter((plan) => plan.shafts.length > 0).map((plan) => [plan.station.name, plan] as const),
)('the way down at %s', (_, plan) => {
  it('leads from both corners through the hall to the platform', () => {
    for (const [n, at] of plan.shafts.entries()) {
      const who = walker(plan, shaftX(at, -0.4, 0), at.top, shaftZ(at, -0.4, 0));
      const end = at.run + at.landing / 2;
      expect(towards(who, shaftX(at, end, 0), shaftZ(at, end, 0))).toBe(0);
      expect(who.at.y).toBeCloseTo(0);
      const corners = plan.corridors[n]?.corners ?? [];
      const [cx = 0, cz = 0, dx = 0, dz = 0] = corners.slice(4);
      const [mx, mz] = [(cx + dx) / 2, (cz + dz) / 2];
      expect(towards(who, mx * 0.9, mz * 0.96)).toBe(0);
      expect(who.at.zone?.kind).toBe('hall');
      for (const [x, z] of [[laneX(2), mz > 0 ? 12 : -12], [laneX(2), -8], [0, -8], [0, 5.5], [3.6, 5.6], [3.6, -20]] as const) {
          expect(towards(who, x, z)).toBe(0);
        } // prettier-ignore
      expect(who.at.y).toBeCloseTo(PLATFORM_Y);
      expect(who.at.zone?.kind).toBe('platform');
    }
  });

  it('has walls without a gap', () => {
    let seed = 7;
    const roll = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const starts = [
        ...plan.shafts.map((at) => [shaftX(at, 9, 0), at.top - 9 / Math.sqrt(3), shaftZ(at, 9, 0)] as const),
        [6, 0, 0] as const,
        [0, 0, -20] as const,
        [0, PLATFORM_Y, 30] as const,
        [7, TRACK_Y, 10] as const,
      ]; // prettier-ignore
    for (const [x, y, z] of starts) {
      const who = walker(plan, x, y, z);
      let turn = 0;
      let lost = '';
      for (let n = 0; n < 2500; n += 1) {
        if (n % 40 === 0) turn = roll() * Math.PI * 2;
        who.step(Math.sin(turn) * 0.1, Math.cos(turn) * 0.1);
        const { zone, x: px, z: pz } = who.at;
        // Back up in the street is a way out, and the only one.
        const isUp = plan.shafts.some((at) => {
          const s = alongShaft(at, px, pz);
          return s > -2 && s < 0.6 && Math.abs(acrossShaft(at, px, pz)) < 3;
        });
        if (isUp) break;
        if (zone === null) lost ||= `${n} at ${px.toFixed(1)} ${pz.toFixed(1)}`;
      }
      expect(lost).toBe('');
    }
  });

  it('has corridors without dents, which open into the hall', () => {
    for (const { corners } of plan.corridors) {
      const [mx, mz] = [0, 1].map((n) => corners.reduce((sum, value, i) => sum + (i % 2 === n ? value / 4 : 0), 0)); // prettier-ignore
      expect(isInside(corners, mx ?? 0, mz ?? 0)).toBe(true);
      for (let i = 0; i < 8; i += 2) expect(isInside(corners, corners[i] ?? 0, corners[i + 1] ?? 0, 0.01)).toBe(true); // prettier-ignore
    }
  });

  it('has air where a head is and none in a wall', () => {
    for (const at of plan.shafts) {
      expect(isAir(plan, shaftX(at, 2, 0), at.top + 1, shaftZ(at, 2, 0))).toBe(true);
      expect(isAir(plan, shaftX(at, at.run + 1, 0), 1.7, shaftZ(at, at.run + 1, 0))).toBe(true);
    }
    expect(isAir(plan, 0, 1.7, -20)).toBe(true);
    expect(isAir(plan, HALL.x + 0.2, 1.7, 0)).toBe(false);
    expect(isAir(plan, 0, -4, -20)).toBe(true);
    expect(isAir(plan, 0, -0.5, -20)).toBe(false);
  });
});

describe('how deep they are', () => {
  it('keeps the hall under every pavement over it', () => {
    for (const plan of PLANS) {
      for (const at of plan.shafts) expect(at.top).toBeGreaterThanOrEqual(6.79);
      expect(plan.y).toBe(hallY(plan.station));
    }
  });
});
