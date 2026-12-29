import { describe, expect, it } from 'vitest';

import { COAST } from '../outer/areas/coast.js';
import type { Blocker } from '../world/blockers.js';
import { isInside } from '../outer/areas/index.js';
import {
  BOARD,
  DOOR,
  LOBBY,
  SLIDES,
  TANKS,
  TIERS,
  TRAPEZE,
  hallFloor,
  isTank,
  onSlide,
  tankEdges,
} from './baths-plan.js';
import { BATHS, BEACH, RUIN_POOLS, SAND_Y, TUNNEL, VIEWER, isIn, shoreAt } from './coast-plan.js';
import { isInTunnel, rockY, tunnelRoom, tunnelX } from './headland.js';
import { nearest } from './troupe.js';
import { EVERY_S, LINES, brokeAt, washAt, waveAt } from './surf.js';

/** Whether a point lies inside the walls themselves, which bend with the tunnel. */
function isWithin({ minX, maxX, minZ, maxZ, outline }: Blocker, x: number, z: number): boolean {
  if (x <= minX || x >= maxX || z <= minZ || z >= maxZ) return false;
  if (outline === undefined) return true;
  let isInside = false;
  for (let at = 0; at + 3 < outline.length; at += 4) {
    const [ax, az, bx, bz] = outline.slice(at, at + 4) as unknown as [number, number, number, number]; // prettier-ignore
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) isInside = !isInside;
  }
  return isInside;
}

describe('the baths of 1896', () => {
  it('have six tanks and more, seven slides, and no water outside the walls', () => {
    expect(SLIDES).toHaveLength(7);
    expect(TANKS).toHaveLength(7);
    for (const { x0, x1, z0, z1 } of TANKS) {
      expect(isIn(BATHS.hall, x0, z0)).toBe(true);
      expect(isIn(BATHS.hall, x1, z1)).toBe(true);
      expect(hallFloor((x0 + x1) / 2, (z0 + z1) / 2)).toBe(BATHS.bottomY);
    }
  });

  it('let every slide, the board and the trapeze end over water, and begin on the deck', () => {
    for (const slide of SLIDES) {
      expect(hallFloor(slide.x, slide.z)).toBe(BATHS.deckY);
      const [x, y, z] = onSlide(slide, 1);
      expect(isTank(x, z)).toBe(true);
      expect(isTank(x + slide.dx, z + slide.dz)).toBe(true);
      expect(y).toBeGreaterThan(BATHS.waterY);
      // Down all the way.
      let before = Infinity;
      for (let t = 0.1; t <= 1; t += 0.05) {
        const at = onSlide(slide, t)[1];
        expect(at).toBeLessThanOrEqual(before);
        before = at;
      }
    }
    expect(isTank(BOARD.x, BOARD.z + BOARD.out + 1)).toBe(true);
    expect(isTank(TRAPEZE.x, TRAPEZE.z)).toBe(true);
    expect(hallFloor(TRAPEZE.from, TRAPEZE.z)).toBe(BATHS.deckY);
    // Whoever hangs on it does not touch the water.
    expect(TRAPEZE.topY - TRAPEZE.long).toBeGreaterThan(BATHS.waterY + 1);
  });

  it('have steps out of every tank that no edge stands across', () => {
    const edges = tankEdges();
    for (const tank of TANKS) {
      let ways = 0;
      for (let x = tank.x0 + 0.1; x < tank.x1; x += 0.4) {
        for (let z = tank.z0 + 0.1; z < tank.z1; z += 0.4) {
          const floor = hallFloor(x, z) ?? 0;
          if (floor < BATHS.deckY - 0.4 || floor >= BATHS.deckY) continue;
          if (!edges.some((one) => x > one.minX && x < one.maxX && z > one.minZ && z < one.maxZ)) {
            ways += 1;
          }
        }
      }
      // The foot of the L is one water with the long tank, and has steps of its own.
      expect(ways).toBeGreaterThan(0);
    }
  });

  it('have their door in the wall by the hill, with tiers that climb beside it', () => {
    expect(hallFloor(DOOR.x + 2, (DOOR.z0 + DOOR.z1) / 2)).toBe(BATHS.deckY);
    expect(LOBBY.x).toBe(BATHS.hall.x1);
    const top = hallFloor(TIERS.x + TIERS.deep * TIERS.count - 0.1, TIERS.z0 + 3) ?? 0;
    expect(top).toBeCloseTo(BATHS.deckY + TIERS.high * TIERS.count, 5);
    expect(hallFloor(BATHS.hall.x1 + 3, -120)).toBeNull();
  });

  it('are what the brass viewer looks at', () => {
    const { hall } = BATHS;
    const [dx, dz] = [(hall.x0 + hall.x1) / 2 - VIEWER.x, (hall.z0 + hall.z1) / 2 - VIEWER.z];
    const off = Math.atan2(dx, dz) - VIEWER.headingRad;
    expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.25);
  });
});

describe('the ruin and its tunnel', () => {
  it('lie in ground that the area has made flat and cleared of streets', () => {
    for (const { x0, x1, z0, z1 } of RUIN_POOLS) {
      const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
      const flat = COAST.level.find(({ within }) => isInside(within, x, z));
      expect(flat?.y).toBe(BATHS.bottomY);
      expect(COAST.streets.some((within) => isInside(within, x, z))).toBe(true);
    }
  });

  it('is open from one mouth to the other', () => {
    // Whoever is inside has only the walls of the room round him.
    const { blockers } = tunnelRoom();
    expect(blockers.length).toBeGreaterThan(1);
    for (let z = TUNNEL.z0 - 0.5; z > TUNNEL.z1 + 1; z -= 0.5) {
      const x = tunnelX(z);
      expect(isInTunnel(x, z)).toBe(true);
      const isShut = blockers.some((one) => isWithin(one, x, z));
      expect(isShut).toBe(false);
      const beside = [-1, 1].map((way) => x + way * (TUNNEL.half + 0.6));
      if (z > TUNNEL.z1) {
        expect(beside.every((at) => blockers.some((one) => isWithin(one, at, z)))).toBe(true);
      }
    }
    // And has a hill over it.
    expect(rockY(TUNNEL.x, (TUNNEL.z0 + TUNNEL.z1) / 2)).toBeGreaterThan(TUNNEL.floorY + 4);
  });
});

describe('the surf', () => {
  const blank = { out: 0, high: 0, broken: 0, up: 0 };

  it('comes in one line after another, breaks, and runs up the sand and back', () => {
    const z = 1000;
    const outs = Array.from({ length: LINES }, (_, line) => waveAt(line, z, 500, { ...blank }).out);
    expect(new Set(outs.map((out) => Math.round(out))).size).toBeGreaterThanOrEqual(LINES - 1);
    let isIn = false;
    let highest = 0;
    let last = { ...blank };
    for (let s = 500; s < 500 + EVERY_S * LINES; s += 0.25) {
      const now = waveAt(3, z, s, { ...blank });
      expect(now.up).toBeGreaterThanOrEqual(0);
      expect(now.high).toBeGreaterThanOrEqual(0);
      if (now.out < last.out && last.out > 0) {
        // On its way it never goes back out, and never mends.
        expect(now.broken).toBeGreaterThanOrEqual(last.broken - 1e-6);
      }
      highest = Math.max(highest, now.high);
      isIn ||= now.up > 5;
      last = now;
    }
    expect(isIn).toBe(true);
    expect(highest).toBeGreaterThan(1.1);
    expect(highest).toBeLessThan(2.6);
  });

  it('ends at the sand on the beach, and at the rocks north of it', () => {
    for (let z = BEACH.fromZ; z < BEACH.toZ; z += 100) expect(washAt(z)).toBe(shoreAt(z));
    // On the seaward side of the sea wall of the baths.
    for (let z = -200; z < -70; z += 10) expect(washAt(z)).toBeLessThan(BATHS.hall.x0 - 8);
    expect(SAND_Y).toBeGreaterThan(0);
    expect(Number.isFinite(brokeAt(0, -150, 100))).toBe(true);
  });
});

describe('people on a long beach', () => {
  it('are always the ones that belong near the player', () => {
    for (const z of [200, 1300, 2400]) {
      const at = nearest(137, z, 300);
      expect(Math.abs(at - z)).toBeLessThanOrEqual(150);
      expect((at - 137) % 300).toBeCloseTo(0, 6);
    }
  });
});
