import { readFileSync } from 'node:fs';

import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { decodeStreets, withRoadLines } from '../traffic/streets.js';
import { resolveCarCollision } from '../vehicle/collision.js';
import { marksInShot, PHOTO_MARKS } from '../world/photo-marks.js';
import { SIGHT_PINS } from '../world/sight-pins.js';
import { resolveWalkerCollision } from '../world/blockers.js';
import {
  ARCH,
  BRIDGE_ROADS,
  bridgeSolids,
  cableY,
  DECK,
  deckY,
  GLASSES,
  isInTheWay,
  onBridge,
  partAt,
  placeAt,
  railingAt,
  ROAD_S,
  ROPE_M,
  ROPES,
  SPAN,
  TOLL_S,
  TOWER,
  WALK_S,
  WALK_START,
  wayAt,
} from './bridge-plan.js';
import { shoreSolids } from './shore-solids.js';

/** Every few metres of the walk. */
const WALK = Array.from({ length: 236 }, (_, n) => WALK_S.from + 5 + n * 10);

describe('the size of the bridge', () => {
  it('is that of the real one', () => {
    const [south, north] = [placeAt(SPAN.south, 0), placeAt(SPAN.north, 0)];
    expect(Math.abs(Math.hypot(south[0] - north[0], south[1] - north[1]) - 1280)).toBeLessThan(6);
    expect(-SPAN.southEnd).toBe(343);
    expect(SPAN.northEnd - SPAN.north).toBe(343);
    expect(TOWER.top).toBe(227);
    expect(TOWER.top - deckY(0)).toBeCloseTo(152, 0);
    // Room for a ship: 67 m from the water to the lowest of the steel in the middle.
    expect(deckY(SPAN.north / 2) - DECK.trussDeep - 1).toBeGreaterThan(67);
    // With the approaches, 2,737 m from abutment to abutment.
    expect(ROAD_S.to - ROAD_S.from).toBeGreaterThan(2600);
    expect(ROPE_M).toBeCloseTo(50 * 0.3048, 6);
    expect(ARCH.to - ARCH.from).toBeGreaterThan(97);
  });

  it('hangs its road on cables that sag to it in the middle, and has them over the towers', () => {
    expect(cableY(SPAN.south)).toBeCloseTo(TOWER.cable, 5);
    expect(cableY(SPAN.north)).toBeCloseTo(TOWER.cable, 5);
    for (const s of ROPES) expect(cableY(s) ?? 0).toBeGreaterThan(deckY(s) + 2);
    expect((cableY(SPAN.north / 2) ?? 0) - deckY(SPAN.north / 2)).toBeLessThan(5);
  });

  it('has a road without a step or a steep place in it', () => {
    for (let s = ROAD_S.from; s < ROAD_S.to; s += 1) {
      expect(Math.abs(deckY(s + 1) - deckY(s))).toBeLessThan(0.07);
    }
  });
});

describe('a place on the bridge', () => {
  it('is found again from the metres of the world, round the bend as well', () => {
    for (let s = ROAD_S.from + 5; s < ROAD_S.to; s += 13) {
      for (const off of [-12, 0, 8, 12]) {
        const [x, z] = placeAt(s, off);
        const at = onBridge(x, z);
        expect(at?.off).toBeCloseTo(off, 0);
        expect(Math.abs((at?.s ?? 0) - s)).toBeLessThan(1.2);
      }
    }
  });

  it('is road for six lanes and a walk on either side, and then nothing', () => {
    for (const s of WALK) {
      expect(partAt({ s, off: 0 })).toBe('road');
      expect(partAt({ s, off: 9 })).toBe('road');
      expect(partAt({ s, off: 11.6 })).toBe('pavement');
      expect(partAt({ s, off: -11.6 })).toBe('pavement');
      expect(partAt({ s, off: railingAt(s) + 0.3 })).toBeNull();
    }
    // Round the leg of a tower there is a place to stand.
    expect(partAt({ s: 0, off: 18.5 })).toBe('pavement');
    expect(partAt({ s: 60, off: 18.5 })).toBeNull();
  });

  it('has its lanes run into the streets of the city', () => {
    const file = new URL('../../../../content/sf/outer/lanes.txt', import.meta.url);
    const { junctions, streets } = withRoadLines(
      decodeStreets(readFileSync(file, 'utf8')),
      BRIDGE_ROADS,
      () => 0,
    );
    const [north, south] = streets.slice(-2);
    expect(junctions[north?.from ?? 0]?.isOpen).toBeUndefined();
    expect(junctions[south?.to ?? 0]?.isOpen).toBeUndefined();
    // One street of the city brings cars to it, and one takes them on.
    const city = streets.slice(0, -2).filter(({ oneWay }) => oneWay);
    expect(city.some(({ to }) => to === north?.from)).toBe(true);
    expect(city.some(({ from }) => from === south?.to)).toBe(true);
  });

  it('is in the lanes for all the traffic, from one end to the other', () => {
    const ways = BRIDGE_ROADS.map((road) => {
      const half = (road.lanesEachWay * road.laneWidthM) / 2;
      expect(road.oneWay).toBe(true);
      for (const { x, z } of road.points) {
        const at = onBridge(x, z);
        // Before the plaza the lanes are on the city's own tar.
        if (at === null || at.s <= ROAD_S.from) continue;
        for (const beside of [-half, 0, half]) {
          expect(partAt({ s: at.s, off: at.off + beside }), `${at.s} ${beside}`).toBe('road');
        }
      }
      return road.points
        .flatMap(({ x, z }) => onBridge(x, z)?.s ?? [])
        .filter((s) => s > ROAD_S.from - 1);
    });
    // North on the one and south on the other.
    expect(ways[0]?.[0]).toBeCloseTo(ROAD_S.from, 0);
    expect(ways[0]?.at(-1)).toBeCloseTo(ROAD_S.to, 0);
    expect(ways[1]?.at(-1)).toBeCloseTo(ROAD_S.from, 0);
    // They meet up there, so that nobody who drives into the fog is gone for good.
    expect(BRIDGE_ROADS[1]?.points[0]).toEqual(BRIDGE_ROADS[0]?.points.at(-1));
  });

  it('opens out to the plaza, with grass between the two halves of the road at its end', () => {
    expect(partAt({ s: TOLL_S, off: 30 })).toBe('road');
    expect(partAt({ s: TOLL_S, off: -20 })).toBe('road');
    expect(partAt({ s: ROAD_S.from + 1, off: 13 })).toBeNull();
    // The way up to the walk from the paths on the hill.
    expect(partAt({ s: -690, off: 16 })).toBe('pavement');
    expect(partAt({ s: -676, off: 11.6 })).toBe('pavement');
  });
});

describe('the railing', () => {
  it('keeps in whoever walks into it, at every metre of either side', () => {
    for (let s = WALK_S.from + 4; s < WALK_S.to - 4; s += 1) {
      for (const side of [1, -1]) {
        const out = railingAt(s);
        const [fromX, fromZ] = placeAt(s, side * (out - 0.7));
        const [toX, toZ] = placeAt(s, side * (out + 0.4));
        const at = { x: fromX, z: fromZ };
        const near = bridgeSolids().filter(
          (one) =>
            one.minX < fromX + 5 &&
            one.maxX > fromX - 5 &&
            one.minZ < fromZ + 5 &&
            one.maxZ > fromZ - 5,
        );
        // A runner's pace, thirty times a second.
        for (let step = 0; step < 12; step += 1) {
          at.x += (toX - fromX) * 0.19;
          at.z += (toZ - fromZ) * 0.19;
          Object.assign(at, resolveWalkerCollision(at, deckY(s) + 0.16, 0.35, near));
        }
        // Round a tower the rail runs across their way, and they slide along it.
        const end = onBridge(at.x, at.z);
        if (end === null) throw new Error('Off the bridge altogether.');
        expect(Math.abs(end.off), `${s} ${side}`).toBeLessThan(railingAt(end.s) + 0.05);
      }
    }
  });
});

describe('the six lanes', () => {
  it('are free from end to end for a car, which does not ask how high a thing is', () => {
    const solid = [...bridgeSolids(), ...shoreSolids()];
    const held: string[] = [];
    for (let s = ROAD_S.from + 6; s < ROAD_S.to - 6; s += 1) {
      for (const way of [1, -1] as const) {
        for (const lane of [-3.05, 0, 3.05]) {
          const [x, z] = placeAt(s, wayAt(s, way) + lane);
          const [nextX, nextZ] = placeAt(s + 1, wayAt(s + 1, way) + lane);
          const pose = { x, z, headingRad: Math.atan2(nextX - x, nextZ - z), speedMps: 20 };
          const near = solid.filter(
            (one) =>
              isInTheWay(one, deckY(s)) &&
              one.minX < x + 5 &&
              one.maxX > x - 5 &&
              one.minZ < z + 5 &&
              one.maxZ > z - 5,
          );
          if (resolveCarCollision(pose, { halfWidthM: 0.95, halfLengthM: 2.2 }, near) !== pose) {
            held.push(`${s} ${way} ${lane}`);
          }
        }
      }
    }
    expect(held).toEqual([]);
  });
});

describe('the bridge on the map', () => {
  const pin = SIGHT_PINS.find(({ id }) => id === 'landmark Golden Gate Bridge');

  it('puts people on the walk, looking along it, with nothing in their way', () => {
    const at = onBridge(WALK_START.x, WALK_START.z);
    if (at === null) throw new Error('Not on the bridge.');
    expect(partAt(at)).toBe('pavement');
    expect(pin?.stand).toEqual(WALK_START);
    const ahead = onBridge(
      WALK_START.x + Math.sin(WALK_START.headingRad) * 10,
      WALK_START.z + Math.cos(WALK_START.headingRad) * 10,
    );
    expect(ahead === null ? null : partAt(ahead)).toBe('pavement');
    const { x, z } = WALK_START;
    // The very same place, that is: nothing pushed them off it.
    expect(resolveWalkerCollision({ x, z }, deckY(-628) + 0.16, 0.35, bridgeSolids())).toEqual({
      x,
      z,
    });
  });

  it('is known to the camera by its south tower', () => {
    const mark = PHOTO_MARKS.find(({ name }) => name === 'Golden Gate Bridge');
    const [x, z] = placeAt(SPAN.south, 0);
    expect(mark).toMatchObject({ x, z });
    // The lowest ground beside it is the sea, and heights are counted from there.
    expect(mark?.heightM).toBeCloseTo(TOWER.top, 0);
    expect(pin).toMatchObject({ x, z });
  });

  it('is known to the camera on its own deck by either tower', () => {
    const [x, z] = placeAt(SPAN.north, 0);
    const mark = PHOTO_MARKS.find(({ name }) => name === 'Golden Gate Bridge');
    for (const part of mark?.parts?.slice(1) ?? []) {
      expect(part.x).toBeCloseTo(x, 0);
      expect(part.z).toBeCloseTo(z, 0);
    }
    const camera = new PerspectiveCamera(60, 1.5, 0.5, 9000);
    const isKnown = (from: number, to: number): boolean => {
      const [eyeX, eyeZ] = placeAt(from, 11.6);
      const [toX, toZ] = placeAt(to, 5);
      camera.position.set(eyeX, deckY(from) + 1.7, eyeZ);
      camera.lookAt(toX, deckY(from) + 4, toZ);
      camera.updateMatrixWorld(true);
      const frame = { left: -0.6, right: 0.6, bottom: -0.6, top: 0.6 };
      return marksInShot({ camera, frame, groundAt: () => 0 }).some(
        ({ name }) => name === 'Golden Gate Bridge',
      );
    };
    for (const s of [-300, -120, 500, 1000, 1200]) expect(isKnown(s, s + 60)).toBe(true);
    expect(isKnown(120, 60)).toBe(true);
    // Out to the end of the land with both towers behind.
    expect(isKnown(-120, -400)).toBe(false);
  });

  it('has telescopes one can get to', () => {
    for (const { s, off } of GLASSES) expect(partAt({ s, off: off - 0.6 })).toBe('pavement');
  });
});
