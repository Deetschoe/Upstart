/**
 * How high each station of the freeways lies.
 *
 * Nobody publishes it, but little is left to choose: a deck clears the streets below it and the
 * decks that pass under it, no ramp is steeper than a car takes at speed, a ramp is as high as the
 * road it leaves, and each foot lies on its street. What is left over is settled by what the real
 * thing is, a beam as straight as it can be some eleven metres over South of Market.
 */
import { nearest } from './net.mjs';
import { TWINS } from './roads.mjs';

/** From the top of a deck to the bottom of its girder. */
export const depthOf = ({ half }) => (half > 5.4 ? 1.7 : half > 3.6 ? 1.35 : 1.15);
const CLEAR_M = 4.7;
const MAX_GRADE = { main: 0.055, ramp: 0.062 };
/** What the city would like, metres over its ground. */
const WANT = { E80: 11.2, W80: 11.2, N280: 11, S280: 11, N101: 10, S101: 10 };
/** Most a deck may bend over a crest or through a dip, 1 / metres: a car has to stay on it. */
const MAX_BEND = { main: 0.0048, ramp: 0.007 };
const ROUNDS = 12000;
const EASE = 0.02;
const BANK_M = 45;

/** Pairs of roads that touch in plan: at which heights they have to be, and how. */
export function relations(roads) {
  const all = Object.values(roads);
  const ties = [];
  const over = [];
  const links = [];
  for (const road of all) {
    const last = road.stations.length - 1;
    for (const [end, isOpen] of [
      [0, road.from === 0],
      [last, road.to === 0],
    ]) {
      if (!isOpen) continue;
      const here = road.stations[end];
      const found = all
        .filter((other) => other !== road)
        .map((other) => ({ other, at: nearest(other, here.x, here.z, 3) }))
        .filter(({ at }) => at !== null)
        // Two that end in the same place both end on the one that goes on.
        .sort((a, b) => Number(a.at.isPast || isTip(a)) - Number(b.at.isPast || isTip(b)) || a.at.off - b.at.off); // prettier-ignore
      if (found.length > 0) links.push({ road, other: found[0].other, end });
    }
  }
  const isTied = new Set();
  for (const { road, other, end } of links) {
    const step = end === 0 ? 1 : -1;
    for (let i = end; road.stations[i] !== undefined; i += step) {
      const here = road.stations[i];
      const at = nearest(other, here.x, here.z, 40);
      if (at === null || at.off > here.half + at.half + 0.4) break;
      ties.push({ a: here, road, other, at, isChild: true });
      isTied.add(`${road.name}/${other.name}/${i}`);
    }
  }
  for (const road of all) {
    for (const other of all) {
      if (road === other) continue;
      road.stations.forEach((here, index) => {
        const at = nearest(other, here.x, here.z, 40);
        const isTwin = TWINS.some((pair) => pair.includes(road.name) && pair.includes(other.name));
        // Decks that only just touch are cut back from each other instead.
        if (at === null || at.off > here.half + at.half + (isTwin ? 2.5 : -0.9)) return;
        const isLinked =
          isTied.has(`${road.name}/${other.name}/${index}`) ||
          isTied.has(`${other.name}/${road.name}/${at.index}`) ||
          isTied.has(`${other.name}/${road.name}/${at.index + 1}`);
        if (isLinked) return;
        if (here.level === at.level || isTwin) {
          if (road.name < other.name) ties.push({ a: here, road, other, at, isChild: false });
        } else if (here.level > at.level) {
          over.push({ a: here, road, other, at });
        }
      });
    }
  }
  return { ties, over, links };
}

const isTip = ({ other, at }) => {
  const long = other.stations.at(-1).s;
  const s = other.stations[at.index].s;
  return s < 14 || s > long - 14;
};

export function solve(roads, { ground, streets, heightAt, bankAt }) {
  const { ties, over, links } = relations(roads);
  const all = Object.values(roads);
  for (const road of all) {
    for (const station of road.stations) {
      station.bank = 0;
      station.g = heightAt(station.x, station.z);
      station.low = ground(station) + 0.15;
      station.under = [];
      for (const street of streets(station, station.half - 0.5)) {
        station.under.push(street);
      }
    }
    // The ground as a hill has it, not as each kerb does.
    for (const station of road.stations) {
      const near = road.stations.filter((o) => Math.abs(o.s - station.s) < 90);
      station.calm = near.reduce((sum, o) => sum + o.g, 0) / near.length;
    }
  }
  for (const road of all) {
    const { stations, spec, name } = road;
    const last = stations.length - 1;
    const isMain = WANT[name] !== undefined;
    road.grade = isMain ? MAX_GRADE.main : MAX_GRADE.ramp;
    road.bend = isMain ? MAX_BEND.main : MAX_BEND.ramp;
    stations.forEach((station, index) => {
      station.fixed = null;
      const footS = Math.min(road.from > 0 || spec.startZ ? station.s : Infinity, road.to > 0 || spec.endZ ? stations[last].s - station.s : Infinity); // prettier-ignore
      station.footS = footS;
      if (footS < BANK_M) {
        // It leaves the street as crooked as the street lies on its hill.
        station.bank = bankAt(footS === 0 ? station : stations[station.s < BANK_M && (road.from > 0 || spec.startZ) ? 0 : last]) * (1 - footS / BANK_M); // prettier-ignore
        station.low = ground(station) + Math.min(0.15, 0.02 + footS / 60);
      }
      if (footS === 0) station.fixed = station.g + 0.02;
      for (const { y, kind } of station.under) {
        // At its foot a ramp runs into its junction, and into the slip lanes of it, and not over them.
        if (footS < 8 || (kind === 'link' && footS < 45)) continue;
        station.low = Math.max(station.low, y + CLEAR_M + depthOf(station));
      }
      if (index === 0 && spec.startM !== undefined) station.fixed = spec.startY;
      if (index === last && spec.endM !== undefined) station.fixed = spec.endY;
      const isByBridge = (spec.endM && stations[last].s - station.s < 480) || (spec.startM && station.s < 480); // prettier-ignore
      station.want = isMain && !isByBridge ? station.calm + WANT[name] : null;
      station.y = station.fixed ?? Math.max(station.low, station.want ?? station.g + 8);
    });
  }
  const other = ({ at, other: road }) => [
    road.stations[at.index],
    road.stations[at.index + 1],
    at.t,
  ];
  for (let round = 0; round < ROUNDS; round++) {
    const share = round > ROUNDS * 0.9 ? 0 : round > ROUNDS * 0.6 ? 0.04 : 0.5;
    for (const { stations } of all) {
      for (let i = 1; i < stations.length - 1; i++) {
        const [a, b, c] = [stations[i - 1], stations[i], stations[i + 1]];
        const t = (b.s - a.s) / (c.s - a.s);
        const before = stations[i - 2] ?? a;
        const after = stations[i + 2] ?? c;
        // Straight as far as two either side, which bends less in one place than one either side.
        const t2 = after.s === before.s ? 0.5 : (b.s - before.s) / (after.s - before.s);
        const straight =
          (a.y + (c.y - a.y) * t) * 0.6 + (before.y + (after.y - before.y) * t2) * 0.4;
        b.y += (straight - b.y) * share;
        if (b.want !== null && share > 0) b.y += (b.want - b.y) * EASE * 0.24 * share;
      }
    }
    for (const tie of ties) {
      const [p, q, t] = other(tie);
      const gap = p.y + (q.y - p.y) * t - tie.a.y;
      if (tie.isChild) {
        tie.a.y += gap * 0.85;
        p.y -= gap * 0.15 * (1 - t);
        q.y -= gap * 0.15 * t;
      } else {
        tie.a.y += gap / 2;
        p.y -= (gap / 2) * (1 - t);
        q.y -= (gap / 2) * t;
      }
    }
    for (const pair of over) {
      const [p, q, t] = other(pair);
      const short = p.y + (q.y - p.y) * t + CLEAR_M + depthOf(pair.a) - pair.a.y;
      if (short > 0) {
        pair.a.y += short * 0.55;
        p.y -= short * 0.45 * (1 - t);
        q.y -= short * 0.45 * t;
      }
    }
    for (const { stations, bend } of all) {
      for (let i = 1; i < stations.length - 1; i++) {
        const [a, b, c] = [stations[i - 1], stations[i], stations[i + 1]];
        const t = (b.s - a.s) / (c.s - a.s);
        const bow = b.y - a.y - (c.y - a.y) * t;
        const most = (bend * (b.s - a.s) * (c.s - b.s)) / 2;
        if (Math.abs(bow) <= most) continue;
        const fix = (bow - Math.sign(bow) * most) / (1 + (1 - t) ** 2 + t * t);
        b.y -= fix;
        a.y += fix * (1 - t);
        c.y += fix * t;
      }
    }
    for (const { stations, grade } of all) {
      for (let i = 0; i < stations.length; i++) {
        const here = stations[i];
        if (here.y < here.low) here.y = here.low;
        if (here.fixed !== null) here.y = here.fixed;
        const next = stations[i + 1];
        if (next === undefined) continue;
        const most = (next.s - here.s) * grade;
        const rise = next.y - here.y;
        if (Math.abs(rise) > most) {
          const fix = rise - Math.sign(rise) * most;
          const share = here.fixed !== null ? 0 : next.fixed !== null ? 1 : 0.5;
          here.y += fix * share;
          next.y -= fix * (1 - share);
        }
      }
    }
  }
  // A ramp beside its road is exactly as high as it.
  for (const tie of ties) {
    if (!tie.isChild) continue;
    const [p, q, t] = other(tie);
    tie.a.y = p.y + (q.y - p.y) * t;
  }
  return { ties, over, links };
}
