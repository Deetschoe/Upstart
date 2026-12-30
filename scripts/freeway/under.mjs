/** What is under the freeways: lots between the streets, the houses and the columns that hold them up. */

/** Air under a deck where one can park a van and lift its lid. */
const AIR_M = 4.7;
const STEP_M = 3;
const ASIDE_M = 1.5;
/** From a kerb, so that the pavement stays free, and from a track. */
const KERB_M = 4.4;
const TRACK_M = 3;
/** Lower than this it is the creek. */
const WATER_Y = 1.1;
const LEAST = { wideM: 7.5, longM: 18 };
const MOST_LONG_M = 66;
/** Between two lots of one road. */
const GAP_M = 1;
const SLOPE = 0.09;
/** No freight yard of the railway is a car park. */
const YARD = { minX: 1850, maxX: 2420, minZ: 640, maxZ: 1400 };

const placeOn = ({ stations }, s) => {
  const i = Math.max(1, stations.findIndex((at) => at.s >= s)); // prettier-ignore
  const [a, b] = [stations[i - 1], stations[i]];
  const t = (s - a.s) / (b.s - a.s);
  const mix = (key) => a[key] + (b[key] - a[key]) * t;
  return { x: mix('x'), z: mix('z'), hx: mix('hx'), hz: mix('hz'), y: mix('y'), half: mix('half') };
};
const across = ({ x, z, hx, hz }, u) => [x - hz * u, z + hx * u];

export function lotsUnder(roads, city) {
  const all = Object.values(roads);
  const taken = new Set();
  const squareOf = (x, z) => `${Math.round(x / 1.5)} ${Math.round(z / 1.5)}`;
  /** Whether a lower deck, or the foot of a ramp, is in the way. */
  const low = new Set();
  for (const { stations } of all) {
    for (const at of stations) {
      if (at.y - at.g > AIR_M + 1.6) continue;
      for (let u = -at.half - 1.6; u <= at.half + 1.6; u += 1) {
        for (const along of [-1.5, 0, 1.5]) {
          const [x, z] = across(at, u);
          low.add(squareOf(x + at.hx * along, z + at.hz * along));
        }
      }
    }
  }
  const isFree = (x, z) => {
    if (x > YARD.minX && x < YARD.maxX && z > YARD.minZ && z < YARD.maxZ) return false;
    const key = squareOf(x, z);
    if (low.has(key) || taken.has(key)) return false;
    if (city.heightAt(x, z) < WATER_Y || city.isHouse(x, z)) return false;
    return city.near(x, z, KERB_M).every(({ gap, kind }) => kind === 'rail' && gap > TRACK_M);
  };

  const lots = [];
  for (const road of all) {
    const longM = road.stations.at(-1).s;
    /** The widest free stretch across, every few metres. */
    const rows = [];
    for (let s = 3; s < longM - 3; s += STEP_M) {
      const at = placeOn(road, s);
      let best = null;
      let from = null;
      const reach = Math.floor((at.half + 1.2) / ASIDE_M) * ASIDE_M;
      for (let u = -reach; u <= reach + ASIDE_M; u += ASIDE_M) {
        const ok = u <= reach && isFree(...across(at, u));
        if (ok) from ??= u;
        if (ok || from === null) continue;
        const to = u - ASIDE_M;
        if (best === null || to - from > best[1] - best[0]) best = [from, to];
        from = null;
      }
      rows.push({ s, span: best });
    }
    for (let i = 0; i < rows.length;) {
      const first = rows[i];
      if (first.span === null || first.span[1] - first.span[0] < LEAST.wideM) {
        i += 1;
        continue;
      }
      let [lo, hi] = first.span;
      let j = i + 1;
      for (; j < rows.length && rows[j].s - first.s <= MOST_LONG_M; j += 1) {
        const { span } = rows[j];
        if (span === null) break;
        const [a, b] = [Math.max(lo, span[0]), Math.min(hi, span[1])];
        // Rather another lot than one that is only a strip because of its last few metres.
        if (b - a < LEAST.wideM || (b - a < (hi - lo) * 0.72 && rows[j].s - first.s > LEAST.longM)) break; // prettier-ignore
        [lo, hi] = [a, b];
      }
      const last = rows[j - 1];
      i = Math.max(j, i + 1);
      if (last.s - first.s < LEAST.longM) continue;
      const lot = { road: road.name, from: first.s, to: last.s - GAP_M, lo, hi };
      const heights = [];
      const wide = Math.max(2, Math.round((hi - lo) / 3));
      const long = Math.max(2, Math.round((lot.to - lot.from) / 3));
      for (let n = 0; n <= long; n += 1) {
        const at = placeOn(road, lot.from + ((lot.to - lot.from) * n) / long);
        heights.push(Array.from({ length: wide + 1 }, (_, k) => city.heightAt(...across(at, lo + ((hi - lo) * k) / wide)))); // prettier-ignore
      }
      const steep = Math.max(
        ...heights.flatMap(
          (row, n) =>
          row.map((y, k) => Math.max(Math.abs(y - (heights[n + 1]?.[k] ?? y)), Math.abs(y - (row[k + 1] ?? y)))), // prettier-ignore
        ),
      );
      if (steep > SLOPE * 3 + 0.35) continue;
      for (let s = lot.from; s <= lot.to; s += 0.7) {
        for (let u = lo; u <= hi; u += 0.7) taken.add(squareOf(...across(placeOn(road, s), u)));
      }
      // The way in is where a street is nearest.
      let gate = null;
      const tryAt = (side, at, x, z) => {
        const gaps = city.near(x, z, 14).filter(({ kind }) => kind !== 'rail').map(({ gap }) => gap); // prettier-ignore
        const gap = Math.min(...gaps, Infinity);
        if (gap < (gate?.gap ?? Infinity)) gate = { side, at, gap };
      };
      for (let s = lot.from + 5; s <= lot.to - 5; s += 2) {
        for (const [side, u] of [[0, lo], [1, hi]]) tryAt(side, s, ...across(placeOn(road, s), u)); // prettier-ignore
      }
      for (let u = lo + 3.5; u <= hi - 3.5; u += 1) {
        for (const [side, s] of [[2, lot.from], [3, lot.to]]) tryAt(side, u, ...across(placeOn(road, s), u)); // prettier-ignore
      }
      lots.push({ ...lot, heights, gate: gate === null ? null : { side: gate.side, at: gate.at } });
    }
  }
  return lots;
}
