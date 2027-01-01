import { describe, expect, it } from 'vitest';

import { createCar } from '../traffic/driving.js';
import { LANES } from '../traffic/lanes-on-disk.js';
import { createLaneGraph, pointAlong, type Lane } from '../traffic/lanes.js';
import { nearestLane } from '../traffic/routes.js';
import { decodeStreets } from '../traffic/streets.js';
import { createPursuer, type Hazard, type Pursuer, type Quarry, type Terrain } from './pursuit.js';

const graph = createLaneGraph(decodeStreets(LANES));
const FRAME_S = 1 / 60;
const NOBODY: readonly Hazard[] = [];
const OPEN: Terrain = { graph, isOpen: () => true };

/** Streets with houses along them: anything further than this from a lane is a wall. */
const near: Lane[] = [];
const point = { x: 0, y: 0, z: 0 };
const known = new Map<string, boolean>();
function isStreet(x: number, z: number): boolean {
  const key = `${String(Math.round(x))},${String(Math.round(z))}`;
  const was = known.get(key);
  if (was !== undefined) return was;
  near.length = 0;
  graph.near(x, z, 12, near);
  const isCorner = graph.junctions.some((at) => Math.hypot(at.x - x, at.z - z) < 13);
  const is =
    isCorner ||
    near.some((lane) => {
      for (let s = 0; s <= lane.lengthM; s += 2) {
        pointAlong(lane, s, point);
        const awayM = Math.hypot(point.x - x, point.z - z);
        if (awayM < 7) return true;
        if (awayM > 20) s += awayM - 14;
      }
      return false;
    });
  known.set(key, is);
  return is;
}
const HOUSES: Terrain = { graph, isOpen: (_x, _z, x, z) => isStreet(x, z) };

function standing(x: number, z: number, stopM = 4): Quarry {
  return { x, z, vx: 0, vz: 0, stopM };
}

/** Somewhere on a street in the middle of town, a car's position along it. */
function onStreet(x: number, z: number): { x: number; z: number; headingRad: number } {
  const place = nearestLane(graph, x, z, 80);
  if (place === null) throw new Error('no street there');
  const s = Math.min(place.s, place.lane.lengthM - 1);
  pointAlong(place.lane, s, point);
  const at = { x: point.x, z: point.z };
  pointAlong(place.lane, s + 1, point);
  return { ...at, headingRad: Math.atan2(point.x - at.x, point.z - at.z) };
}

function chaser(x: number, z: number, turn = 0): Pursuer {
  const lane = graph.lanes[0];
  if (lane === undefined) throw new Error('no lanes');
  const one = createPursuer(createCar(-900, 'police', 0, lane));
  const at = onStreet(x, z);
  one.place(at.x, at.z, at.headingRad + turn, 0);
  return one;
}

/** Runs it until it stands by the quarry, and says how long that took. */
function arrive(
  one: Pursuer,
  quarry: Quarry,
  terrain: Terrain,
  hazards = NOBODY,
  mostS = 60,
): number {
  for (let t = 0; t < mostS; t += FRAME_S) {
    if (one.wantsPlan) one.plan(quarry, terrain);
    one.step(FRAME_S, quarry, 27, terrain, hazards);
    const awayM = Math.hypot(one.car.x - quarry.x, one.car.z - quarry.z);
    if (awayM < quarry.stopM + 2.5 && one.car.speedMps < 0.5) return t;
  }
  return Infinity;
}

/** All over town, a few streets apart from one another. */
const TRIPS = Array.from({ length: 24 }, (_, i) => {
  const lane = graph.lanes[Math.floor((i + 0.5) * (graph.lanes.length / 24))];
  if (lane === undefined) throw new Error('no lane');
  pointAlong(lane, lane.lengthM / 2, point);
  const angle = i * 2.4;
  return {
    from: { x: point.x, z: point.z },
    to: { x: point.x + Math.sin(angle) * 140, z: point.z + Math.cos(angle) * 140 },
  };
}).filter(({ to }) => nearestLane(graph, to.x, to.z, 70) !== null);

describe('a police car', () => {
  it('gets to somebody a few streets away, between the houses, nearly every time', () => {
    const times = TRIPS.map(({ from, to }, i) => {
      const goal = onStreet(to.x, to.z);
      return arrive(
        chaser(from.x, from.z, i % 3 === 0 ? Math.PI : 0),
        standing(goal.x, goal.z),
        HOUSES,
      );
    });
    const arrived = times.filter((s) => s < Infinity);
    expect(TRIPS.length).toBeGreaterThan(15);
    expect(arrived.length / times.length).toBeGreaterThan(0.85);
    arrived.sort((a, b) => a - b);
    // A chase that takes a minute to turn up is no chase.
    expect(arrived[Math.floor(arrived.length / 2)] ?? 0).toBeLessThan(25);
  });

  it('keeps to the street on the way', () => {
    for (const { from, to } of TRIPS.slice(0, 8)) {
      const one = chaser(from.x, from.z);
      const goal = onStreet(to.x, to.z);
      const quarry = standing(goal.x, goal.z);
      for (let t = 0; t < 25; t += FRAME_S) {
        if (one.wantsPlan) one.plan(quarry, HOUSES);
        one.step(FRAME_S, quarry, 27, HOUSES, NOBODY);
        expect(isStreet(one.car.x, one.car.z)).toBe(true);
      }
    }
  });

  it('never takes more turn or more speed than a car has', () => {
    const [trip] = TRIPS;
    if (trip === undefined) throw new Error('no trip');
    const one = chaser(trip.from.x, trip.from.z, Math.PI);
    const goal = onStreet(trip.to.x, trip.to.z);
    const quarry = standing(goal.x, goal.z);
    let last = { x: one.car.x, z: one.car.z, headingRad: one.car.headingRad };
    for (let t = 0; t < 30; t += FRAME_S) {
      if (one.wantsPlan) one.plan(quarry, HOUSES);
      one.step(FRAME_S, quarry, 27, HOUSES, NOBODY);
      const { x, z, headingRad } = one.car;
      expect(Math.hypot(x - last.x, z - last.z)).toBeLessThan(27 * FRAME_S * 1.25);
      expect(Math.abs(headingRad - last.headingRad)).toBeLessThan(0.12);
      last = { x, z, headingRad };
    }
  });

  it('drives round a car left in the road', () => {
    const one = chaser(0, 0);
    const { x, z, headingRad } = one.car;
    const quarry = standing(x + Math.sin(headingRad) * 28, z + Math.cos(headingRad) * 28, 3);
    const wreck: Hazard = {
      x: x + Math.sin(headingRad) * 14,
      z: z + Math.cos(headingRad) * 14,
      radiusM: 1,
      vx: 0,
      vz: 0,
      isPerson: false,
    };
    let nearestM = Infinity;
    for (let t = 0; t < 12; t += FRAME_S) {
      if (one.wantsPlan) one.plan(quarry, OPEN);
      one.step(FRAME_S, quarry, 20, OPEN, [wreck]);
      nearestM = Math.min(nearestM, Math.hypot(one.car.x - wreck.x, one.car.z - wreck.z));
    }
    // Half a car and the metre the wreck is wide at.
    expect(nearestM).toBeGreaterThan(1.9);
    expect(Math.hypot(one.car.x - quarry.x, one.car.z - quarry.z)).toBeLessThan(8);
  });

  it('stops for somebody on foot rather than going over them', () => {
    const one = chaser(0, 0);
    const { x, z, headingRad } = one.car;
    const quarry = standing(x + Math.sin(headingRad) * 26, z + Math.cos(headingRad) * 26, 5);
    const them: Hazard = { x: quarry.x, z: quarry.z, radiusM: 0.4, vx: 0, vz: 0, isPerson: true };
    for (let t = 0; t < 10; t += FRAME_S) {
      if (one.wantsPlan) one.plan(quarry, OPEN);
      one.step(FRAME_S, quarry, 27, OPEN, [them]);
      expect(Math.hypot(one.car.x - them.x, one.car.z - them.z)).toBeGreaterThan(2.6);
    }
  });

  it('catches up with somebody who drives away slower than it can', () => {
    const one = chaser(0, 0);
    const lead = chaser(0, 0);
    const { headingRad } = lead.car;
    lead.place(
      lead.car.x + Math.sin(headingRad) * 60,
      lead.car.z + Math.cos(headingRad) * 60,
      headingRad,
      14,
    );
    const goal = onStreet(500, -500);
    const away = standing(goal.x, goal.z);
    let nearestM = Infinity;
    for (let t = 0; t < 40; t += FRAME_S) {
      if (lead.wantsPlan) lead.plan(away, HOUSES);
      lead.step(FRAME_S, away, 14, HOUSES, NOBODY);
      const quarry: Quarry = {
        x: lead.car.x,
        z: lead.car.z,
        vx: Math.sin(lead.car.headingRad) * lead.car.speedMps,
        vz: Math.cos(lead.car.headingRad) * lead.car.speedMps,
        stopM: 6,
      };
      if (one.wantsPlan) one.plan(quarry, HOUSES);
      one.step(FRAME_S, quarry, 27, HOUSES, NOBODY);
      nearestM = Math.min(nearestM, Math.hypot(one.car.x - quarry.x, one.car.z - quarry.z));
    }
    expect(nearestM).toBeLessThan(14);
  });

  it('is knocked aside, and drives on', () => {
    const one = chaser(0, 0);
    const { x, z } = one.car;
    one.knock(8, 0, 1);
    const quarry = standing(x + 100, z);
    for (let t = 0; t < 1.5; t += FRAME_S) one.step(FRAME_S, quarry, 20, OPEN, NOBODY);
    expect(one.car.x - x).toBeGreaterThan(1);
    expect(Math.abs(one.car.z - z)).toBeLessThan(4);
    expect(one.wantsPlan).toBe(true);
  });
});
