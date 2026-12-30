import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { readQuarter, type Spot } from '../world/quarter.js';
import { textWide } from './letters.js';
import { LOBBIES, quarters } from './lobby-plan.js';

interface Doors {
  readonly buildings: readonly { readonly door: { readonly x: number; readonly z: number } }[];
}

/** How far off a wall is, for a front `half` as wide to each side: along all of it, and turned as it is. */
function offWall(at: Spot, yaw: number, half: number, ring: readonly Spot[]): number {
  let best = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const [ux, uz] = [(b.x - a.x) / long, (b.z - a.z) / long];
    const along = (at.x - a.x) * ux + (at.z - a.z) * uz;
    if (along < half || along > long - half) return;
    const off = Math.abs((at.x - a.x) * uz - (at.z - a.z) * ux);
    const askew = Math.abs(Math.sin(yaw) * ux + Math.cos(yaw) * uz) * half;
    best = Math.min(best, off + askew);
  });
  return best;
}

describe('the fronts of Mission Bay', () => {
  it('hangs every name flat on a wall that is long enough for it', () => {
    const url = new URL('../../../../content/osm/mission-bay.txt', import.meta.url);
    const rings = readQuarter(readFileSync(url, 'utf8')).flatMap(({ volumes }) =>
      volumes.filter(({ fromM }) => fromM === 0).flatMap((volume) => volume.rings),
    );
    for (const lobby of LOBBIES) {
      const half = textWide(lobby.name, lobby.front === 'brick' ? 1.35 : 0.62) / 2;
      const off = Math.min(...rings.map((ring) => offWall(lobby, lobby.yaw, half, ring)));
      expect(off, lobby.name).toBeLessThan(0.06);
    }
  });

  it('leaves the doors of the companies free', () => {
    const url = new URL('../../../../content/companies/companies.json', import.meta.url);
    const { buildings } = JSON.parse(readFileSync(url, 'utf8')) as Doors;
    for (const { name, front, x, z } of LOBBIES) {
      if (front === 'brick') continue;
      const half = textWide(name, 0.62) / 2;
      for (const { door } of buildings)
        expect(Math.hypot(door.x - x, door.z - z), name).toBeGreaterThan(half + 4);
    }
  });

  it('puts every one in a quarter, and nobody far from the rest of his', () => {
    const groups = quarters(LOBBIES, 330);
    expect(groups.flat()).toHaveLength(LOBBIES.length);
    expect(groups.length).toBeLessThan(18);
    for (const group of groups)
      for (const one of group)
        for (const other of group)
          expect(Math.hypot(one.x - other.x, one.z - other.z)).toBeLessThan(330);
  });
});
