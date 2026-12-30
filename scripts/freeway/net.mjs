/** The lines of the freeways as `content/osm/freeways.txt` has them, joined into roads. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ROADS } from './roads.mjs';

/** Furthest apart two stations of a road may be, and nearest, metres. A bend has more of them. */
const FAR_M = 12;
const NEAR_M = 4;
/** What a road may turn between two stations, radians. */
const TURN = 0.075;
/** A lane, and what is left of the deck beside the lanes on either side, metres. */
export const LANE_M = 3.5;
const SHOULDER_M = 1.35;
const RAMP_SHOULDER_M = 1.55;
/** Metres along the road for each metre it gets wider. */
const TAPER = 14;

export function readFreeways(root) {
  const ways = new Map();
  for (const line of readFileSync(join(root, 'content/osm/freeways.txt'), 'utf8').split('\n')) {
    if (line === '' || line.startsWith('#')) continue;
    const [id, kind, lanes, level, ...steps] = line.split(' ');
    const points = [];
    let [x, z] = [0, 0];
    for (let at = 0; at + 1 < steps.length; at += 2) {
      x += Number(steps[at]);
      z += Number(steps[at + 1]);
      points.push({ x: x / 10, z: z / 10 });
    }
    ways.set(Number(id), {
      isMain: kind[0] === 'M',
      isRail: kind[0] === 'R',
      isBridge: kind[1] === 'B',
      lanes: Number(lanes),
      level: Number(level),
      points,
    });
  }
  return ways;
}

const lerp = (a, b, t) => a + (b - a) * t;

/** Through every corner of the map, round instead of cornered. Centripetal, so it never loops. */
function rounded(points) {
  const out = [];
  const at = (index) => points[Math.min(points.length - 1, Math.max(0, index))];
  for (let i = 0; i + 1 < points.length; i++) {
    const [p1, p2] = [at(i), at(i + 1)];
    const long = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const p0 = i === 0 ? { x: 2 * p1.x - p2.x, z: 2 * p1.z - p2.z } : at(i - 1);
    const p3 = i + 2 === points.length ? { x: 2 * p2.x - p1.x, z: 2 * p2.z - p1.z } : at(i + 2);
    const knot = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)));
    const [d1, d2, d3] = [knot(p0, p1), knot(p1, p2), knot(p2, p3)];
    const tangent = (axis) => [
      ((p1[axis] - p0[axis]) / d1 - (p2[axis] - p0[axis]) / (d1 + d2) + (p2[axis] - p1[axis]) / d2) * d2,
      ((p2[axis] - p1[axis]) / d2 - (p3[axis] - p1[axis]) / (d2 + d3) + (p3[axis] - p2[axis]) / d3) * d2,
    ]; // prettier-ignore
    const [tx, tz] = [tangent('x'), tangent('z')];
    const steps = Math.max(1, Math.ceil(long / 1.5));
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      const [a, b, c, d] = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, 3 * t ** 2 - 2 * t ** 3, t ** 3 - t ** 2]; // prettier-ignore
      out.push({
        x: a * p1.x + b * tx[0] + c * p2.x + d * tx[1],
        z: a * p1.z + b * tz[0] + c * p2.z + d * tz[1],
        way: p1.way,
      });
    }
  }
  out.push(points.at(-1));
  return out;
}

/** Each road as stations `{x, z, s, hx, hz, lanes, level, half}`, the way it is driven. */
export function layRoads(ways) {
  const roads = {};
  for (const [name, spec] of Object.entries(ROADS)) {
    const corners = [];
    for (const id of spec.ways) {
      const way = ways.get(id);
      if (way === undefined) throw new Error(`${name}: way ${id} is not in the file`);
      for (const point of way.points) {
        const last = corners.at(-1);
        if (last !== undefined && Math.hypot(last.x - point.x, last.z - point.z) < 0.4) {
          last.way = way;
          continue;
        }
        if (last !== undefined && point === way.points[0]) {
          throw new Error(`${name}: way ${id} does not go on where the one before ends`);
        }
        corners.push({ ...point, way });
      }
    }
    const fine = rounded(corners);
    let far = 0;
    fine.forEach((point, index) => {
      const before = fine[index - 1];
      far += before === undefined ? 0 : Math.hypot(point.x - before.x, point.z - before.z);
      point.s = far;
    });
    const total = far;
    const first = ways.get(spec.ways[0]).points;
    const last = ways.get(spec.ways.at(-1)).points;
    const long = (points) =>
      points.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0), 0); // prettier-ignore
    let from = spec.from ?? 0;
    let to = total - (spec.to ?? 0);
    if (spec.startM !== undefined) from = long(first) - spec.startM;
    if (spec.endM !== undefined) to = total - long(last) + spec.endM;
    if (spec.startZ !== undefined) from = fine.find(({ z }) => z <= spec.startZ).s;
    if (spec.endZ !== undefined) to = fine.findLast(({ z }) => z <= spec.endZ).s;
    const at = (s) => {
      let index = fine.findIndex((point) => point.s >= s);
      if (index < 1) index = index === 0 ? 1 : fine.length - 1;
      const [a, b] = [fine[index - 1], fine[index]];
      const t = (s - a.s) / (b.s - a.s || 1);
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const run = Math.hypot(dx, dz) || 1;
      return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), hx: dx / run, hz: dz / run, way: a.way };
    };
    const turn = (a, b) =>
      Math.abs(Math.atan2(a.hx * b.hz - a.hz * b.hx, a.hx * b.hx + a.hz * b.hz));
    const stations = [];
    let s = from;
    while (s < to - 0.5) {
      const here = at(s);
      stations.push({ ...here, s: s - from });
      let step = NEAR_M;
      while (step < FAR_M && turn(here, at(Math.min(to, s + step + 1))) < TURN) step += 1;
      const left = to - s;
      s += left < step * 1.5 ? (left <= step ? left : left / 2) : step;
    }
    stations.push({ ...at(to), s: to - from });
    // As the road goes, not as one piece of it does.
    stations.forEach((station, index) => {
      const [a, b] = [stations[Math.max(0, index - 1)], stations[Math.min(stations.length - 1, index + 1)]]; // prettier-ignore
      if (index > 0 && index < stations.length - 1) {
        const run = Math.hypot(b.x - a.x, b.z - a.z);
        [station.hx, station.hz] = [(b.x - a.x) / run, (b.z - a.z) / run];
      }
      const { way } = station;
      station.lanes = Math.min(spec.lanes ?? 9, way.lanes);
      station.level = way.level;
      station.isBridge = way.isBridge;
      station.isMain = way.isMain;
      station.own = station.lanes * (LANE_M / 2) + (way.isMain ? SHOULDER_M : RAMP_SHOULDER_M);
      delete station.way;
    });
    for (const station of stations) {
      station.half = Math.max(...stations.map((o) => o.own - Math.abs(o.s - station.s) / TAPER));
    }
    roads[name] = { name, spec, stations, line: fine, from, to: total - to };
  }
  return roads;
}

/** The nearest place of a road to a point: how far along, how far aside (right is more), how near. */
export function nearest(road, x, z, reach = 40) {
  let best = null;
  const { stations } = road;
  for (let i = 0; i + 1 < stations.length; i++) {
    const [a, b] = [stations[i], stations[i + 1]];
    if (Math.abs(a.x - x) > reach + FAR_M || Math.abs(a.z - z) > reach + FAR_M) continue;
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const squared = dx * dx + dz * dz;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / squared));
    const [ex, ez] = [x - a.x - dx * t, z - a.z - dz * t];
    const off = Math.hypot(ex, ez);
    if (off > reach || (best !== null && best.off <= off)) continue;
    const isPast = (i === 0 && t === 0) || (i + 2 === stations.length && t === 1);
    best = {
      off,
      aside: Math.sign(dx * ez - dz * ex) * off,
      index: i,
      t,
      isPast: isPast && Math.abs((x - a.x) * dx + (z - a.z) * dz) / Math.sqrt(squared) - (t ? Math.sqrt(squared) : 0) > 0.6, // prettier-ignore
      half: lerp(a.half, b.half, t),
      level: t < 0.5 ? a.level : b.level,
    };
  }
  return best;
}
