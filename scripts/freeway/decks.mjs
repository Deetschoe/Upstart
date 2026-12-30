/** Where each deck ends on either side, and where its columns can stand. */
import { depthOf } from './heights.mjs';
import { nearest } from './net.mjs';

/** Who keeps its width where two decks meet. The ramp gives way to the road. */
const RANK = { E80: 0, W80: 0, N280: 0, S280: 0, N101: 1, S101: 1, off7s: 3, off8s: 3 };
const rankOf = (name) => RANK[name] ?? 2;
/** Two carriageways with less than this between them are built as one, metres. */
const JOINED_M = 2.6;
/** One deck, if no higher than this over the other. */
const SAME_M = 1.1;
/** And nobody drives from one to the other over more of a step than this. */
const STEP_M = 0.24;

/** Edges: a wall, a wall for both directions, open to the deck beside it, nothing left of it. */
export const EDGE = Object.freeze({ wall: 0, median: 1, open: 2 });

/** What the line square to a road meets of the others: `u` metres to the right. */
function across(road, station, others) {
  const [nx, nz] = [-station.hz, station.hx];
  const found = [];
  for (const other of others) {
    if (other === road) continue;
    let best = null;
    for (let i = 0; i + 1 < other.stations.length; i++) {
      const [a, b] = [other.stations[i], other.stations[i + 1]];
      if (Math.abs(a.x - station.x) > 45 || Math.abs(a.z - station.z) > 45) continue;
      const side = (p) => (p.x - station.x) * station.hx + (p.z - station.z) * station.hz;
      const [sa, sb] = [side(a), side(b)];
      if (sa > 0 === sb > 0 || Math.abs(a.hx * station.hx + a.hz * station.hz) < 0.5) continue;
      const t = sa / (sa - sb);
      const [x, z] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
      const u = (x - station.x) * nx + (z - station.z) * nz;
      if (Math.abs(u) > 32 || (best !== null && Math.abs(best.u) < Math.abs(u))) continue;
      best = { other, u, y: a.y + (b.y - a.y) * t, half: a.half + (b.half - a.half) * t };
    }
    if (best !== null) found.push(best);
  }
  return found;
}

export function cutEdges(roads) {
  const all = Object.values(roads);
  for (const road of all) {
    for (const station of road.stations) {
      const edge = { left: station.half, right: station.half };
      const kind = { left: EDGE.wall, right: EDGE.wall };
      for (const { other, u, y, half } of across(road, station, all)) {
        const side = u > 0 ? 'right' : 'left';
        const far = Math.abs(u);
        const gap = far - half - station.half;
        const rise = Math.abs(y - station.y);
        if (rise > SAME_M) {
          // Beside each other at different heights: each gives up half of what is not there.
          if (rise < 5 && gap < 0.3)
            edge[side] = Math.min(edge[side], station.half + gap / 2 - 0.15);
          continue;
        }
        const [mine, theirs] = [rankOf(road.name), rankOf(other.name)];
        const isTwin = mine === theirs && mine < 2;
        if (isTwin) {
          if (gap > JOINED_M) continue;
          edge[side] = station.half + gap / 2;
          // The first of the two carries both: its columns stand under the pair.
          station.twin = { side, isFirst: road.name < other.name, wide: gap / 2 + 2 * half };
          kind[side] = rise > STEP_M ? EDGE.wall : road.name < other.name ? EDGE.median : EDGE.open;
        } else if (mine > theirs || (mine === theirs && road.name > other.name)) {
          if (gap > 0.25) continue;
          edge[side] = Math.min(edge[side], far - half);
          kind[side] = rise > STEP_M ? EDGE.wall : EDGE.open;
        } else if (gap <= 0.25 && far + half > station.half + 0.3) {
          kind[side] = rise > STEP_M ? EDGE.wall : EDGE.open;
        }
      }
      station.left = edge.left;
      station.right = edge.right;
      station.leftKind = kind.left;
      station.rightKind = kind.right;
      station.isGone = edge.left + edge.right < 0.35;
    }
  }
  // Where a ramp has just begun or is about to end, there is a corner that belongs to neither.
  for (const road of all) {
    for (const station of road.stations) {
      for (const [key, sign] of [
        ['left', -1],
        ['right', 1],
      ]) {
        if (station[`${key}Kind`] !== EDGE.open || station.isGone) continue;
        const u = sign * (station[key] + 0.7);
        const isDeckAt = (other) => {
          const at = nearest(other, station.x - station.hz * u, station.z + station.hx * u, 14);
          return other !== road && at !== null && !at.isPast && at.off < at.half + 0.1;
        };
        if (!all.some(isDeckAt)) station[`${key}Kind`] = EDGE.wall;
      }
    }
  }
}

const SPAN = { best: 30, least: 17, most: 54 };
/** Half of a column. */
export const COLUMN_M = 0.85;
/** From here down a wall of concrete stands under the deck instead. */
export const WALL_M = 3.6;

/** Columns that hold the decks up and stand in nobody's way: `{s, at: [u, …]}`, u metres to the right. */
export function standColumns(roads, city) {
  const all = Object.values(roads);
  const missing = [];
  const taken = [];
  /** `gap` or `toLane`: beside the street, or between two lanes going opposite ways. */
  const canStand = (road, here, u, from = 'gap') => {
    const x = here.x - here.hz * u;
    const z = here.z + here.hx * u;
    const bottom = here.y - depthOf(here);
    const inWay = (way) => way[from] < COLUMN_M + (way.kind === 'rail' ? 1.2 : 0.55);
    if (city.near(x, z, 6).some(inWay)) return false;
    for (const [dx, dz] of [
      [0, 0],
      [1.5, 0],
      [-1.5, 0],
      [0, 1.5],
      [0, -1.5],
    ]) {
      if (city.isHouse(x + dx, z + dz)) return false;
    }
    for (const other of all) {
      const at = nearest(other, x, z, 14);
      if (at === null || at.isPast) continue;
      const [a, b] = [other.stations[at.index], other.stations[at.index + 1]];
      if (other === road ? Math.abs(a.s - here.s) < 60 : a.y + (b.y - a.y) * at.t > bottom + 0.2) continue; // prettier-ignore
      if (at.off < at.half + COLUMN_M + 0.5) return false;
    }
    return taken.every((o) => Math.hypot(o.x - x, o.z - z) > 3.2);
  };
  const place = ({ stations }, s) => {
    const i = Math.max(1, stations.findIndex((station) => station.s >= s)); // prettier-ignore
    const [a, b] = [stations[i - 1], stations[i]];
    const t = (s - a.s) / (b.s - a.s);
    const out = { s, twin: a.twin ?? b.twin };
    for (const key of ['x', 'z', 'y', 'g', 'half', 'left', 'right', 'hx', 'hz']) out[key] = a[key] + (b[key] - a[key]) * t; // prettier-ignore
    return out;
  };
  /** One bent: the pair of columns, or the one, that leaves the least of the deck hanging. */
  const bent = (road, s) => {
    const here = place(road, s);
    const { twin } = here;
    if (here.left + here.right < 3 || here.y - here.g < WALL_M || twin?.isFirst === false) return { cost: 0, at: [] }; // prettier-ignore
    const left = here.left + (twin?.side === 'left' ? twin.wide : 0);
    const right = here.right + (twin?.side === 'right' ? twin.wide : 0);
    const wide = left + right;
    const free = [];
    const inStreet = new Set();
    for (let u = -Math.ceil(left) - 9; u <= right + 9; u += 0.5) {
      if (canStand(road, here, u)) free.push(u);
      else if (canStand(road, here, u, 'toLane')) {
        inStreet.add(u);
        free.push(u);
      }
    }
    let best = null;
    const tryOut = (at, extra) => {
      const [a, b] = [at[0], at.at(-1)];
      let cost = extra + 4 * at.filter((u) => inStreet.has(u)).length;
      // Out from under the deck it needs a longer beam, further in it leaves the edge hanging.
      for (const hang of [a + left, right - b]) {
        cost +=
          hang < 0 ? 1.5 - hang * 0.9 : hang < 0.9 ? 1.2 : Math.max(0, hang - wide * 0.3) * 0.9;
        if (hang > 13) return;
      }
      if (best === null || cost < best.cost) best = { cost, at, inStreet: at.map((u) => inStreet.has(u)) }; // prettier-ignore
    };
    for (const a of free) {
      if (wide < 8.2) tryOut([a], Math.abs(a - (right - left) / 2) * 0.8);
      for (const b of free) {
        if (b - a < 3) continue;
        const most = wide > 20 ? 19 : 12;
        if (b - a <= most) tryOut([a, b], 0.6);
        else {
          const mid = free.reduce(
            (m, u) => (Math.abs(u - (a + b) / 2) < Math.abs(m - (a + b) / 2) ? u : m),
            a,
          );
          if (Math.min(mid - a, b - mid) > 3) tryOut([a, mid, b], 0.9);
          else if (b - a < 38) tryOut([a, b], 1 + (b - a - most) * 0.25);
        }
      }
    }
    return best;
  };
  const STEP = 3;
  for (const road of all) {
    const count = Math.floor(road.stations.at(-1).s / STEP);
    road.bents = [];
    const spots = [];
    // The cheapest chain of spans from one end to the other.
    const chain = [{ cost: 0, from: -1 }];
    let reach = 0;
    for (let k = 1; k <= count; k++) {
      spots[k] = bent(road, k * STEP);
      if (spots[k] === null) continue;
      let best = null;
      for (let j = Math.max(0, k - SPAN.most / STEP); j < k; j++) {
        const span = (k - j) * STEP;
        if (chain[j] === undefined || (span < SPAN.least && j > 0 && spots[k].at.length > 0))
          continue;
        const cost = chain[j].cost + spots[k].cost + ((span - SPAN.best) / 5) ** 2 * 0.4 + (spots[k].at.length ? 0.5 : 0); // prettier-ignore
        if (best === null || cost < best.cost) best = { cost, from: j };
      }
      if (best === null) {
        if ((k - reach) * STEP <= SPAN.least) continue;
        missing.push({ road: road.name, from: reach * STEP, to: k * STEP });
        best = { cost: chain[reach].cost + 200, from: reach };
      }
      chain[k] = best;
      reach = k;
    }
    for (let k = reach; k > 0; k = chain[k].from) {
      const { at } = spots[k];
      if (at.length === 0) continue;
      road.bents.unshift({ s: k * STEP, at, inStreet: spots[k].inStreet });
      const here = place(road, k * STEP);
      for (const u of at) taken.push({ x: here.x - here.hz * u, z: here.z + here.hx * u });
    }
  }
  return missing;
}
