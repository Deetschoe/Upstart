import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { FOOT_Z } from '../outer/ground.js';
import type { RoadLine } from '../runtime/world-layer.js';
import { decodeStreets } from '../traffic/streets.js';

import { buildChunk, CHUNK_M, chunkX, chunkZ } from './chunk.js';
import { createGround } from './ground.js';
import { GRID_X0, GRID_Z0, SEAM_Z, seamHeightAt } from './land.js';
import { DOOR_Z, FRONT_X, padAt } from './site.js';
import { STREET_ENDS } from './street-ends.js';
import { FIRST_ROW, STREET_DX, STREET_X0, streetX, streetZ } from './town.js';

const ground = createGround();
const EDGE_M = 110;

/** The height of every up-facing triangle under a point. */
function drawnUnder(cx: number, cz: number): (x: number, z: number) => readonly number[] {
  const work = buildChunk(ground, cx, cz);
  let step = work.next();
  while (step.done !== true) step = work.next();
  const { geometry } = step.value;
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const x0 = chunkX(cx);
  const z0 = chunkZ(cz);
  const count = index === null ? position.count : index.count;
  const at = (n: number): number => (index === null ? n : index.getX(n));
  return (x, z) => {
    const px = x - x0;
    const pz = z - z0;
    const heights: number[] = [];
    for (let n = 0; n + 2 < count; n += 3) {
      const [a, b, c] = [at(n), at(n + 1), at(n + 2)];
      const ax = position.getX(a);
      const az = position.getZ(a);
      const bx = position.getX(b) - ax;
      const bz = position.getZ(b) - az;
      const cX = position.getX(c) - ax;
      const cZ = position.getZ(c) - az;
      const area = bx * cZ - cX * bz;
      // Upwards only: anticlockwise seen from above has a negative x-z area.
      if (area > -1e-4) continue;
      const u = ((px - ax) * cZ - cX * (pz - az)) / area;
      const v = (bx * (pz - az) - (px - ax) * bz) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const y = position.getY(a);
      heights.push(y + (position.getY(b) - y) * u + (position.getY(c) - y) * v);
    }
    return heights;
  };
}

describe('the ground south of the city', () => {
  it.each([
    ['where the freeway leaves the real streets', 2100, 8000],
    ['a neighbourhood', 700, 8900],
    ['the last streets of the city, west', -2300, 7960],
    ['the last streets of the city, east', 1200, 7960],
    ['the bend by the bay', 2500, 11800],
    ['the terminal', FRONT_X - 60, DOOR_Z - 60],
  ])('is drawn exactly where it is stood on: %s', (_name, x, z) => {
    const cx = Math.floor((x - GRID_X0) / CHUNK_M);
    const cz = Math.max(0, Math.floor((z - GRID_Z0) / CHUNK_M));
    const under = drawnUnder(cx, cz);
    let worst = 0;
    let missing = 0;
    let checked = 0;
    for (let n = 0; n < 400; n += 1) {
      // A street belongs to one square whole, so the edges may be the neighbour's to draw.
      const px = chunkX(cx) + EDGE_M + ((n * 0.754877) % 1) * (CHUNK_M - 2 * EDGE_M);
      const top = Math.max(FOOT_Z + 1, chunkZ(cz) + EDGE_M);
      const pz = top + ((n * 0.56984) % 1) * (chunkZ(cz + 1) - EDGE_M - top);
      const y = ground.heightAt(px, pz);
      if (y === null) throw new Error('no ground');
      // The bottom of the Bay is not drawn, and the airport's paving comes with the terminal.
      if (y < -0.9 || padAt(px, pz) !== null) continue;
      checked += 1;
      const gaps = under(px, pz).map((each) => Math.abs(each - y));
      if (gaps.length === 0) missing += 1;
      else worst = Math.max(worst, Math.min(...gaps));
    }
    expect(checked).toBeGreaterThan(40);
    expect(missing).toBe(0);
    expect(worst).toBeLessThan(0.02);
  });

  it('starts at the height the model ends', () => {
    for (let x = -2900; x < 3600; x += 37) {
      const y = ground.land.groundAt(x, SEAM_Z);
      expect(Math.abs(y - seamHeightAt(x))).toBeLessThan(0.01);
    }
  });

  it('leaves everything north of its first street to the real city', () => {
    expect(ground.heightAt(500, 1000)).toBeNull();
    expect(ground.heightAt(1330, FOOT_Z - 1)).toBeNull();
    expect(ground.heightAt(500, FOOT_Z)).not.toBeNull();
  });
});

describe('the roads', () => {
  const { lines } = ground.routes;

  /** The middle of every lane, both ways. */
  function* wheels(): Generator<{ line: number; lane: number; x: number; z: number }> {
    for (const [line, { points, lanesEachWay, laneWidthM }] of lines.entries()) {
      for (let n = 0; n + 1 < points.length; n += 1) {
        const a = points[n];
        const b = points[n + 1];
        if (a === undefined || b === undefined) continue;
        const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        for (let lane = 0; lane < lanesEachWay; lane += 1) {
          for (const side of [-1, 1]) {
            const out = side * (lane + 0.5) * laneWidthM;
            yield {
              line,
              lane: side * (lane + 1),
              x: a.x - ((b.z - a.z) / long) * out,
              z: a.z + ((b.x - a.x) / long) * out,
            };
          }
        }
      }
    }
  }

  function fromMiddle(points: RoadLine['points'], x: number, z: number): number {
    let least = Infinity;
    for (let n = 0; n + 1 < points.length; n += 1) {
      const a = points[n];
      const b = points[n + 1];
      if (a === undefined || b === undefined || Math.abs(a.z - z) > 60) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const along = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
      // Before the start or past the end of a line is not on it; a little over covers the bends.
      if (along < -0.1 || along > 1.1) continue;
      least = Math.min(least, Math.hypot(a.x + dx * along - x, a.z + dz * along - z));
    }
    return least;
  }

  it('carry on from one another', () => {
    const [freeway, narrow, ring] = lines.map(({ points }) => points);
    expect(freeway?.at(-1)).toEqual(narrow?.[0]);
    const end = narrow?.at(-1);
    const joint = ring?.[0];
    expect(
      Math.hypot((end?.x ?? 0) - (joint?.x ?? 9), (end?.z ?? 0) - (joint?.z ?? 9)),
    ).toBeLessThan(0.5);
    expect(ring?.at(-1)).toEqual(joint);
  });

  it('have nothing standing in a lane, the closed road least of all', () => {
    const hits = new Set<string>();
    for (const { kind, ax, az, bx, bz } of ground.fences.all) {
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
      for (let n = 0; n <= steps; n += 1) {
        const x = ax + ((bx - ax) * n) / steps;
        const z = az + ((bz - az) * n) / steps;
        for (const { points, lanesEachWay, laneWidthM } of lines) {
          const far = fromMiddle(points, x, z);
          // The concrete down the middle is where it should be.
          if (far > 0.8 && far < lanesEachWay * laneWidthM) {
            hits.add(`${kind} at ${x.toFixed(0)}, ${z.toFixed(0)}`);
          }
        }
      }
    }
    expect([...hits]).toEqual([]);
  });

  it('close 101 once, past the turn for the airport', () => {
    expect(ground.fences.all.filter(({ kind }) => kind === 'closed')).toHaveLength(1);
  });

  it('have no step a wheel would feel', () => {
    for (const { points } of lines) {
      for (let n = 0; n + 1 < points.length; n += 1) {
        const a = points[n];
        const b = points[n + 1];
        if (a === undefined || b === undefined) continue;
        let last: number | null = null;
        for (let t = 0; t < 1; t += 0.05) {
          const y = ground.heightAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
          if (y !== null && last !== null) expect(Math.abs(y - last)).toBeLessThan(0.3);
          last = y;
        }
      }
    }
  });

  it('are clear of houses', () => {
    const { town } = ground;
    let checked = 0;
    for (const { x, z } of wheels()) {
      const i = Math.floor((x + 28) / 105);
      const k = Math.floor((z - 1980) / 200);
      for (const { box } of town.lots(i, k)) {
        checked += 1;
        expect(x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ).toBe(false);
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
});

describe('the shore beside the freeway', () => {
  it('has no house, street or tree in the water, whatever the drawn coast says', () => {
    const { land, town } = ground;
    let bay = 0;
    for (let x = 2300; x < 3000; x += 20) {
      for (let z = FOOT_Z + 20; z < 8700; z += 20) {
        if (land.groundAt(x, z) > 0) continue;
        bay += 1;
        expect(town.streetAt(x, z), `${String(x)} ${String(z)}`).toBe(false);
      }
    }
    expect(bay).toBeGreaterThan(200);
    for (let i = Math.floor((2300 - STREET_X0) / STREET_DX); streetX(i) < 3000; i += 1) {
      for (let k = FIRST_ROW; k < FIRST_ROW + 5; k += 1) {
        for (const { box } of town.lots(i, k)) {
          expect(land.groundAt(box.maxX, box.minZ)).toBeGreaterThan(0);
          expect(land.groundAt(box.maxX, box.maxZ)).toBeGreaterThan(0);
        }
      }
    }
    const [cx, cz] = [
      Math.floor((2700 - GRID_X0) / CHUNK_M),
      Math.floor((FOOT_Z + 90 - GRID_Z0) / CHUNK_M),
    ];
    const under = drawnUnder(cx, cz);
    for (let x = chunkX(cx) + 4; x < chunkX(cx) + CHUNK_M; x += 11) {
      for (let z = FOOT_Z + 4; z < chunkZ(cz) + CHUNK_M; z += 11) {
        if (land.groundAt(x, z) < 0) expect(Math.max(-1, ...under(x, z))).toBeLessThan(0.5);
      }
    }
  });
});

describe('where the city ends', () => {
  const { town } = ground;
  const inBox = (x: number, z: number) => (lot: (typeof lots)[number]) =>
    x > lot.box.minX && x < lot.box.maxX && z > lot.box.minZ && z < lot.box.maxZ;
  const lots = Array.from({ length: 70 }, (_, n) => town.lots(n - 30, FIRST_ROW)).flat();

  it('knows every street that comes to the line', () => {
    const { streets } = decodeStreets(
      readFileSync(new URL('../../../../content/sf/outer/lanes.txt', import.meta.url), 'utf8'),
    );
    const found = streets.flatMap(({ points, widthM }) =>
      [points[0], points[points.length - 1]]
        .filter((point) => point !== undefined && Math.abs(point.z - FOOT_Z) < 0.2)
        .map((point) => ({ x: point?.x ?? 0, widthM })),
    );
    // Both halves of the freeway go on as the freeway, and need no street to.
    const halves = found.filter(({ x }) => {
      const road = ground.routes.near(x, FOOT_Z);
      return road?.route.id === 'freeway' && road.distance < road.half;
    });
    expect(halves).toHaveLength(2);
    expect(found).toHaveLength(STREET_ENDS.length + halves.length);
    for (const { x, widthM } of STREET_ENDS) {
      const same = found.find((each) => Math.abs(each.x - x) < 0.3);
      expect(same?.widthM).toBeCloseTo(widthM, 1);
    }
  });

  it('carries them on to the first street of the next town, with no house in the way', () => {
    expect(town.ends.length).toBeGreaterThan(12);
    for (const { x, turn, outX, toZ, isSlip } of town.ends) {
      if (!isSlip) expect(toZ).toBe(streetZ(FIRST_ROW + 1));
      for (let z = FOOT_Z + 0.5; z <= toZ; z += 1) {
        const middle = x + turn * (z - FOOT_Z);
        const surface = ground.surfaceAt(middle, z);
        expect(isSlip && surface === 'freeway' ? 'road' : surface).toBe('road');
        for (const side of [-outX, outX]) {
          expect(lots.some(inBox(middle + side * 0.99, z))).toBe(false);
        }
      }
    }
  });

  it('lets no street beside the freeway end in the grass', () => {
    const beside = STREET_ENDS.filter(({ x }) => {
      const road = ground.routes.near(x, FOOT_Z);
      return road !== null && road.distance < road.half + 110;
    });
    expect(beside.length).toBeGreaterThan(1);
    for (const { x } of beside) {
      const end = town.ends.find((each) => each.x === x);
      expect(end, String(x)).toBeDefined();
      if (end?.isSlip !== true) continue;
      const middle = x + end.turn * (end.toZ - FOOT_Z);
      expect(ground.surfaceAt(middle, end.toZ)).toBe('freeway');
    }
  });

  it('draws the freeway from the very line on, over all of its width', () => {
    const { points } = ground.routes.freeway;
    const first = points.find(({ z }) => Math.abs(z - FOOT_Z) < 0.01);
    expect(first).toBeDefined();
    if (first === undefined) return;
    const under = drawnUnder(
      Math.floor((first.x - GRID_X0) / CHUNK_M),
      Math.floor((FOOT_Z - GRID_Z0) / CHUNK_M),
    );
    let asked = 0;
    for (let x = first.x - 40; x <= first.x + 40; x += 1) {
      for (const south of [0.2, 1, 3, 6, 9, 14]) {
        const z = FOOT_Z + south;
        const road = ground.routes.near(x, z);
        if (road === null || road.distance > road.half - 0.2) continue;
        asked += 1;
        const y = ground.heightAt(x, z) ?? Number.NaN;
        expect(
          under(x, z).some((each) => Math.abs(each - y) < 0.03),
          `${x} ${z}`,
        ).toBe(true);
      }
    }
    expect(asked).toBeGreaterThan(100);
  });

  it('draws every house there is to walk into', () => {
    expect(lots.length).toBeGreaterThan(80);
    const seen = new Map<number, ReturnType<typeof drawnUnder>>();
    for (const { box } of lots) {
      const x = (box.minX + box.maxX) / 2;
      const z = (box.minZ + box.maxZ) / 2;
      const column = streetX(Math.floor((x - STREET_X0) / STREET_DX)) + STREET_DX / 2;
      const cx = Math.floor((column - GRID_X0) / CHUNK_M);
      const under = seen.get(cx) ?? drawnUnder(cx, Math.floor((FOOT_Z - GRID_Z0) / CHUNK_M));
      seen.set(cx, under);
      expect(under(x, z).some((y) => Math.abs(y - box.maxY) < 0.05)).toBe(true);
    }
  });
});
