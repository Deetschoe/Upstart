import { describe, expect, it } from 'vitest';

import { LANES as CITY } from './lanes-on-disk.js';
import { LANES as MISSION } from './lanes-mission.js';
import { createLaneGraph, lightAt, pointAlong, type Lane, type Path } from './lanes.js';
import { decodeStreets, withRoadLines, type StreetMap } from './streets.js';

const missionMap = decodeStreets(MISSION);
const cityMap = decodeStreets(CITY);

const cross: StreetMap = {
  junctions: [
    { x: 0, z: 0 },
    { x: 100, z: 0 },
    { x: -100, z: 0 },
    { x: 0, z: 100 },
    { x: 0, z: -100 },
  ],
  streets: [1, 2, 3, 4].map((to) => ({
    from: 0,
    to,
    widthM: 10,
    oneWay: false,
    points: [
      { x: 0, y: 0, z: 0 },
      { x: to === 1 ? 100 : to === 2 ? -100 : 0, y: 0, z: to === 3 ? 100 : to === 4 ? -100 : 0 },
    ],
  })),
};

function widestGap(path: Path): number {
  let widest = 0;
  for (let i = 1; i < path.at.length; i += 1) {
    widest = Math.max(widest, (path.at[i] ?? 0) - (path.at[i - 1] ?? 0));
  }
  return widest;
}

describe('street data', () => {
  it('unpacks both worlds, inside the land they were baked from', () => {
    expect(missionMap.streets.length).toBeGreaterThan(90);
    expect(cityMap.streets.length).toBeGreaterThan(2500);
    for (const { points } of missionMap.streets) {
      for (const { x, z, y } of points) {
        expect(x).toBeGreaterThanOrEqual(-500);
        expect(x).toBeLessThanOrEqual(250);
        expect(z).toBeGreaterThanOrEqual(1250);
        expect(z).toBeLessThanOrEqual(2000);
        expect(y).toBeGreaterThan(4);
        expect(y).toBeLessThan(23);
      }
    }
  });

  it('refuses a file that was cut short', () => {
    expect(() => decodeStreets(MISSION.slice(0, 200))).toThrow(/cut short/);
  });

  it('joins a declared road onto the junction it ends beside', () => {
    const joined = withRoadLines(
      cross,
      [
        {
          points: [
            { x: 110, z: 5 },
            { x: 400, z: 5 },
          ],
          lanesEachWay: 2,
          laneWidthM: 3.6,
          speedMps: 20,
        },
      ],
      () => 7,
    );
    const road = joined.streets[joined.streets.length - 1];
    expect(road?.from).toBe(1);
    expect(joined.junctions).toHaveLength(6);
    expect(road?.points.every((point) => point.y === 7)).toBe(true);
    expect(createLaneGraph(joined).lanes.filter((lane) => lane.speedMps === 20)).toHaveLength(4);
  });

  it('lays the lanes of a one-way road on both sides of its line', () => {
    const line = (points: { x: number; z: number }[]) => ({
      points,
      lanesEachWay: 3,
      oneWay: true,
      laneWidthM: 3,
      speedMps: 20,
    });
    const [start, end] = [{ x: 110, z: 5 }, { x: 400, z: 5 }]; // prettier-ignore
    const joined = withRoadLines(
      cross,
      [line([start, end]), line([end, { x: 260, z: 60 }, start])],
      () => 7,
    );
    const lanes = createLaneGraph(joined).lanes.filter((lane) => lane.speedMps === 20);
    expect(lanes).toHaveLength(6);
    // Going east, the kerb is on the south side.
    const out = lanes.slice(0, 3).map((lane) => Math.round(lane.zs[0] ?? NaN));
    expect(out).toEqual([8, 5, 2]);
  });
});

describe('lanes', () => {
  it('drives on the right', () => {
    const graph = createLaneGraph(cross);
    const east = graph.lanes.find((lane) => lane.from === 0 && lane.to === 1);
    // Heading +x with +z to the south, the right hand is towards +z.
    expect(east?.zs[0]).toBeCloseTo(2.5);
    const south = graph.lanes.find((lane) => lane.from === 0 && lane.to === 3);
    expect(south?.xs[0]).toBeCloseTo(-2.5);
  });

  it('offers left, straight and right, and never round and back where there is a way on', () => {
    const graph = createLaneGraph(cross);
    const arriving = graph.lanes.find((lane) => lane.from === 1 && lane.to === 0) as Lane;
    const bends = graph
      .turnsFrom(arriving)
      .map((turn) => Math.round(turn.bendRad * 10) / 10)
      .sort((a, b) => a - b);
    expect(bends).toEqual([-1.6, 0, 1.6]);
  });

  it('turns round at a dead end', () => {
    const graph = createLaneGraph(cross);
    const out = graph.lanes.find((lane) => lane.from === 0 && lane.to === 1) as Lane;
    expect(graph.turnsFrom(out).map((turn) => turn.to.street)).toEqual([out.street]);
  });

  it('knows which turns cross: oncoming straight does not, oncoming left does', () => {
    const graph = createLaneGraph(cross);
    const fromEast = graph.turnsFrom(graph.lanes.find((l) => l.from === 1) as Lane);
    const fromWest = graph.turnsFrom(graph.lanes.find((l) => l.from === 2) as Lane);
    const straight = fromEast.find((turn) => Math.abs(turn.bendRad) < 0.1);
    const oncoming = fromWest.find((turn) => Math.abs(turn.bendRad) < 0.1);
    const left = fromWest.find((turn) => turn.bendRad < -1);
    if (straight === undefined || oncoming === undefined || left === undefined) throw new Error();
    expect(straight.crosses).not.toContain(oncoming);
    expect(straight.crosses).toContain(left);
    expect(left.crosses).toContain(straight);
  });

  it.each([
    ['mission', missionMap],
    ['city', cityMap],
  ])('leaves no car stranded in the %s', (_, map) => {
    const graph = createLaneGraph(map, {
      openAt: (x, z) => map === missionMap && (x < -490 || x > 240 || z < 1260 || z > 1990),
    });
    let stranded = 0;
    for (const lane of graph.lanes) {
      const turns = graph.turnsFrom(lane);
      if (turns.length === 0 && graph.junctions[lane.to]?.open !== true) stranded += 1;
      for (const turn of turns) {
        const start = { x: 0, y: 0, z: 0 };
        const end = { x: 0, y: 0, z: 0 };
        pointAlong(lane, lane.lengthM, end);
        pointAlong(turn, 0, start);
        expect(Math.hypot(start.x - end.x, start.z - end.z)).toBeLessThan(0.01);
        expect(turn.lengthM).toBeLessThan(75);
      }
      expect(lane.at.every((at) => Number.isFinite(at))).toBe(true);
    }
    // One-way streets that end in a street running at them.
    expect(stranded / graph.lanes.length).toBeLessThan(0.02);
  });

  it('has no turn on the spot where two streets meet at a sliver of an angle', () => {
    const graph = createLaneGraph(cityMap);
    const on = { x: 0, y: 0, z: 0 };
    let sharpest = Infinity;
    for (const turn of graph.lanes.flatMap((lane) => graph.turnsFrom(lane))) {
      const first = { x: turn.xs[0] ?? 0, z: turn.zs[0] ?? 0 };
      pointAlong(turn, turn.lengthM, on);
      const gapM = Math.hypot(on.x - first.x, on.z - first.z);
      if (Math.abs(turn.bendRad) > 2.2 && gapM < 3) {
        sharpest = Math.min(sharpest, turn.lengthM);
      }
    }
    expect(sharpest).toBeGreaterThan(8);
  });

  it('has a car wait where the others can still come past it', () => {
    const graph = createLaneGraph(cityMap);
    const shorts = graph.lanes.slice(5000, 6000).map((lane) => graph.shortOf(lane));
    // Nearly always right at the line, and never back in the middle of the street.
    expect(shorts.filter((shortM) => shortM === 0).length).toBeGreaterThan(850);
    expect(Math.max(...shorts)).toBeGreaterThan(1);
    expect(Math.max(...shorts)).toBeLessThan(6);
  });

  it('keeps turns fine enough to look like curves', () => {
    const graph = createLaneGraph(cross);
    for (const turn of graph.turnsFrom(graph.lanes.find((l) => l.from === 1) as Lane)) {
      expect(widestGap(turn)).toBeLessThan(3);
    }
  });
});

describe('signals', () => {
  it('never gives both ways a green or an amber at once', () => {
    for (let junction = 0; junction < 12; junction += 1) {
      for (let s = 0; s < 40; s += 0.25) {
        const both = [lightAt(junction, 0, s), lightAt(junction, 1, s)];
        expect(both).toContain('red');
      }
    }
  });
});
