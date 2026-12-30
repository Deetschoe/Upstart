/** What lies under the freeways: the heights of the city as baked, its streets, tracks and houses. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { decodeSfGround } from '../../packages/engine/src/world/sf-ground.ts';
import { readWays } from '../../packages/engine/src/world/sf-ways.ts';
import { DROPPED } from './roads.mjs';

/** Half of a street, kerb to kerb, as `world/sf-streets.ts` lays it out where there is room. */
function halfOf({ kind, lanes }) {
  if (kind === 'link') return Math.min(8.5, Math.max(1, lanes) * 1.9 + 0.9);
  if (kind === 'service') return Math.max(2.8, lanes * 1.9);
  return Math.min(8.5, Math.max(6.4, lanes * 1.55 + 2.3));
}

const DRIVEN = new Set(['avenue', 'street', 'link', 'service']);
/** A wall of a house, seen from the ground beside it. */
const HOUSE_M = 2.4;

export async function readCity(root, roads, freeways) {
  const file = readFileSync(join(root, 'content/sf/ground.bin'));
  const { heightfield } = await decodeSfGround(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  );
  /** Of the ground, or of whatever stands on it. */
  const topAt = (x, z) => heightfield.heightAt(x, z);
  /** Lowest nearby, which is the ground beside a house and not its roof. */
  const floor = (x, z, reach = 8) => {
    let least = Infinity;
    for (let i = -reach; i <= reach; i += 2) {
      for (let j = -reach; j <= reach; j += 2) least = Math.min(least, topAt(x + i, z + j));
    }
    return least;
  };
  const isHouse = (x, z) => topAt(x, z) > floor(x, z) + HOUSE_M;
  /** Of the ground, a house or not. */
  const heightAt = (x, z) => {
    const y = topAt(x, z);
    const least = floor(x, z);
    if (y > least + 6) return least;
    const wide = y > 24 ? floor(x, z, 30) : y;
    return y > wide + 18 ? wide : y;
  };
  const { transform } = JSON.parse(
    readFileSync(join(root, 'content/georef/san_francisco_california_usa.json'), 'utf8'),
  );
  const { horizontalScale, offsetX, offsetZ } = transform;

  const pieces = [];
  const add = (points, half, kind, driven = half) => {
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i], points[i + 1]];
      pieces.push({ a, b, half, kind, driven });
    }
  };
  const lines = [
    ...Object.values(roads).map(({ line }) => line),
    ...DROPPED.map((id) => freeways.get(id).points),
  ];
  const isOurs = (points) =>
    lines.some((line) =>
      [points[0], points[points.length >> 1], points.at(-1)].every(({ x, z }) =>
        line.some((p) => Math.hypot(p.x - x, p.z - z) < 1.6),
      ),
    );
  const text = readFileSync(join(root, 'content/osm/san-francisco-ways.txt'), 'utf8');
  for (const way of readWays(text, horizontalScale)) {
    if (!DRIVEN.has(way.kind) || way.level !== 0) continue;
    const points = way.points.map(({ x, y }) => ({ x: x + offsetX, z: offsetZ - y }));
    if (way.kind === 'link' && isOurs(points)) continue;
    // The game drives two abreast even where the real street has one lane.
    add(points, halfOf(way), way.kind, Math.max(3.9, way.lanes * 1.75 + 0.3));
  }
  for (const { isRail, points, level } of freeways.values()) {
    if (isRail && level === 0) add(points, 2, 'rail');
  }
  const cells = new Map();
  const CELL = 40;
  for (const piece of pieces) {
    const { a, b } = piece;
    for (let cx = Math.floor((Math.min(a.x, b.x) - 24) / CELL); cx <= Math.floor((Math.max(a.x, b.x) + 24) / CELL); cx++) {
      for (let cz = Math.floor((Math.min(a.z, b.z) - 24) / CELL); cz <= Math.floor((Math.max(a.z, b.z) + 24) / CELL); cz++) {
        const key = `${cx} ${cz}`;
        cells.set(key, [...(cells.get(key) ?? []), piece]);
      }
    }
  } // prettier-ignore
  /** Streets and tracks whose edge is within `reach` of a point, `gap` metres from it. */
  const near = (x, z, reach) => {
    const found = [];
    for (const piece of cells.get(`${Math.floor(x / CELL)} ${Math.floor(z / CELL)}`) ?? []) {
      const { a, b, half, kind, driven } = piece;
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.min(
        1,
        Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
      );
      const at = { x: a.x + dx * t, z: a.z + dz * t };
      const gap = Math.hypot(at.x - x, at.z - z) - half;
      if (gap < reach)
        found.push({
          gap,
          kind,
          toLane: gap + half - driven,
          ...at,
          y: heightAt(at.x, at.z),
          dx,
          dz,
        });
    }
    return found;
  };
  const ground = ({ x, z, hx, hz, half, bank = 0 }) => {
    const mid = heightAt(x, z);
    let most = mid;
    for (let aside = -half; aside <= half; aside += 1) {
      const y = heightAt(x - hz * aside, z + hx * aside);
      if (y < mid + HOUSE_M) most = Math.max(most, y - bank * aside);
    }
    return most;
  };
  /** Metres up for each metre to the right, where a road leaves its street. */
  const bankAt = ({ x, z, hx, hz, half }) => {
    const y = (aside) => heightAt(x - hz * aside, z + hx * aside);
    const wide = half * 0.75;
    const bank = (y(wide) - y(-wide)) / (2 * wide);
    return Math.abs(bank) < 0.09 ? bank : 0;
  };
  return {
    heightAt,
    ground,
    bankAt,
    near,
    floor,
    topAt,
    isHouse,
    streets: ({ x, z }, half) => near(x, z, half - 0.4).filter(({ kind }) => kind !== 'rail'),
  };
}
