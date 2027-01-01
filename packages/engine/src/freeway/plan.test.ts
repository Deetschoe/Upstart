import { readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';

import { readHouses } from '../outer/bake/houses.js';
import { LANES } from '../traffic/lanes-on-disk.js';
import { createLaneGraph, pointAlong } from '../traffic/lanes.js';
import { decodeStreets } from '../traffic/streets.js';
import { decodeSfGround } from '../world/sf-ground.js';
import type { SfHeightfield } from '../world/sf-heightfield.js';
import {
  EDGE,
  ROADS,
  STEP_UP_M,
  WALLED_M,
  askDeck,
  ceilingAt,
  decksAt,
  depthOf,
  floorAt,
  edgeOf,
  isDeck,
  placeOn,
  roadOf,
  withoutDecks,
  type Station,
} from './plan.js';

const FEET = Object.freeze({
  onto: ['on4', 'on5', 'on6', 'on8e', 'on8w', 'on10', 'on13', 'E80', 'N280', 'S101', 'S280'],
  off: ['off4', 'off5', 'off6', 'off7', 'off7s', 'off8w', 'off8s', 'off9', 'off13', 'W80', 'N280', 'N101', 'S280'], // prettier-ignore
});
const floor = askDeck();
const streets = withoutDecks(decodeStreets(LANES));
let ground: SfHeightfield;

beforeAll(async () => {
  const file = readFileSync(new URL('../../../../content/sf/ground.bin', import.meta.url));
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  ({ heightfield: ground } = await decodeSfGround(bytes as ArrayBuffer));
});

function* along(stepM = 2): Generator<{ readonly name: string; readonly at: Station }> {
  for (const road of ROADS) {
    for (let s = 0; s <= road.longM; s += stepM) yield { name: road.name, at: placeOn(road, s) };
  }
}

describe('the decks', () => {
  it('climb no steeper than seven in a hundred, and bend no more than a car follows', () => {
    for (const { name, stations } of ROADS) {
      stations.forEach((a, i) => {
        const [b, c] = [stations[i + 1], stations[i + 2]];
        if (b === undefined) return;
        const rise = (b.y - a.y) / (b.s - a.s);
        expect(Math.abs(rise), `${name} at ${a.s.toFixed(0)} m`).toBeLessThan(0.07);
        if (c === undefined) return;
        const bend = ((c.y - b.y) / (c.s - b.s) - rise) / ((c.s - a.s) / 2);
        expect(Math.abs(bend), `${name} at ${b.s.toFixed(0)} m`).toBeLessThan(0.011);
      });
    }
  });

  it('are driven from end to end without a step, a hole or a wall', () => {
    for (const road of ROADS) {
      let y = placeOn(road, 0).y;
      for (let s = 0; s < road.longM - 0.5; s += 1) {
        const { x, z } = placeOn(road, s + 0.25);
        const on = floorAt(x, z, y + 0.3, floor);
        expect(on, `${road.name} at ${s} m`).not.toBeNull();
        expect(Math.abs((on?.y ?? 0) - y), `${road.name} at ${s} m`).toBeLessThan(0.35);
        y = on?.y ?? y;
      }
    }
  });

  it('begin and end on their street or on another deck', () => {
    for (const road of ROADS) {
      for (const [end, feet] of [[0, FEET.onto], [road.longM, FEET.off]] as const) {
        const { x, y, z } = placeOn(road, end);
        if (feet.includes(road.name)) {
          expect(Math.abs(y - ground.heightAt(x, z)), `${road.name} at ${end}`).toBeLessThan(0.25);
          continue;
        }
        let nearest = Infinity;
        const step = end === 0 ? 1 : -1;
        const inside = placeOn(road, end + step);
        decksAt(inside.x, inside.z, (at) => {
          if (at.road !== road) nearest = Math.min(nearest, Math.abs(at.y - inside.y));
        });
        const isBridgeEnd = (road.name === 'E80' && end > 0) || (road.name === 'W80' && end === 0);
        if (!isBridgeEnd) expect(nearest, `${road.name} at ${end}`).toBeLessThan(0.3);
      }
    }
  }); // prettier-ignore

  it('keep clear of one another where they cross', () => {
    for (const { name, at } of along(4)) {
      decksAt(at.x, at.z, (other) => {
        const apart = at.y - other.y;
        if (apart < STEP_UP_M) return;
        expect(apart - depthOf(at), `${name} at ${at.s.toFixed(0)} m`).toBeGreaterThan(4.3);
      });
    }
  });

  it('are found by who is on them and not by who is under them', () => {
    const skyway = roadOf('E80');
    if (skyway === null) throw new Error('no skyway');
    const { x, y, z, ground: low } = placeOn(skyway, 1500);
    expect(floorAt(x, z, y, floor)?.y).toBeCloseTo(y, 1);
    expect(floorAt(x, z, low + 0.2, floor)).toBeNull();
    expect(ceilingAt(x, z, low + 1.8)).toBeCloseTo(y - 1.7, 0);
  });
});

describe('under the decks', () => {
  it('every street has the height of a lorry above it', () => {
    let crossed = 0;
    for (const street of streets.streets) {
      street.points.forEach((a, i) => {
        const b = street.points[i + 1];
        if (b === undefined) return;
        const long = Math.hypot(b.x - a.x, b.z - a.z);
        for (let m = 0; m < long; m += 2) {
          const t = m / long;
          const [x, z] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
          const y = a.y + (b.y - a.y) * t;
          decksAt(x, z, ({ road, s, u, y: deckY }) => {
            const at = placeOn(road, s);
            // At its foot a ramp and its street are one.
            if (Math.min(s, road.longM - s) < 50 && deckY - y < 3) return;
            if (Math.abs(u) > at.half) return;
            crossed += 1;
            expect(deckY - depthOf(at) - y, `${road.name} at ${s.toFixed(0)} m, ${x.toFixed(0)} ${z.toFixed(0)}`).toBeGreaterThan(4.6); // prettier-ignore
          });
        }
      });
    }
    expect(crossed).toBeGreaterThan(400);
  });

  it('no column stands in a lane, in a house or through another deck', () => {
    /** The middle of every lane, metre by metre, by the square of 4 m it is in. */
    const tarmac = new Map<string, { x: number; z: number }[]>();
    const key = (x: number, z: number): string => `${Math.floor(x / 4)} ${Math.floor(z / 4)}`;
    const { lanes, junctions } = createLaneGraph(streets);
    expect(junctions.length).toBeGreaterThan(1000);
    for (const lane of lanes) {
      for (let s = 0; s <= lane.lengthM; s += 1) {
        const at = { x: 0, y: 0, z: 0 };
        pointAlong(lane, s, at);
        const there = tarmac.get(key(at.x, at.z));
        if (there === undefined) tarmac.set(key(at.x, at.z), [at]);
        else there.push(at);
      }
    }
    const bad: string[] = [];
    for (const road of ROADS) {
      for (const { s, columns } of road.bents) {
        for (const { x, z, footY } of columns) {
          const where = `${road.name} at ${s} m, ${x.toFixed(0)} ${z.toFixed(0)}`;
          if (ground.heightAt(x, z) - footY > 2.4) bad.push(`${where} in a house`);
          for (const [dx, dz] of [[-4, -4], [0, -4], [4, -4], [-4, 0], [0, 0], [4, 0], [-4, 4], [0, 4], [4, 4]] as const) {
            for (const lane of tarmac.get(key(x + dx, z + dz)) ?? []) {
              if (Math.hypot(lane.x - x, lane.z - z) < 1.7) bad.push(`${where} in a lane`);
            }
          }
          const top = placeOn(road, s).y;
          decksAt(x, z, (other) => {
            if (other.road !== road && other.y < top - 3) bad.push(`${where} on ${other.road.name}`);
          });
        }
      }
    }
    expect([...new Set(bad)]).toEqual([]);
  }); // prettier-ignore

  it('no house that was added later reaches up through a deck', () => {
    const list = new URL('../../../../content/osm/yard-houses.txt', import.meta.url);
    const bad = readHouses(readFileSync(list, 'utf8')).filter(({ rings: [walls = []], heightM }) =>
      walls.some(({ x, z }) => {
        let isThrough = false;
        decksAt(x, z, ({ road, s, u, y }) => {
          const at = placeOn(road, s);
          if (Math.abs(u) < at.half && at.ground + heightM > y - depthOf(at)) isThrough = true;
        });
        return isThrough;
      }),
    );
    expect(bad.map(({ centre }) => centre)).toEqual([]);
  });

  it('something holds up every stretch that no wall does', () => {
    for (const road of ROADS) {
      if (road.name === 'S280' || road.name === 'S101' || road.name === 'W80') continue;
      let last = 0;
      for (const { s } of road.bents) {
        for (let m = last; m <= s; m += 3) {
          const { y, ground: low, left, right } = placeOn(road, m);
          if (y - low < WALLED_M || left + right < 3) last = m;
        }
        // The longest is where the Central Freeway goes along over 13th Street, and in the city that
        // stands on beams right across it.
        expect(s - last, `${road.name} at ${s} m`).toBeLessThan(95);
        last = s;
      }
    }
  });
});

describe('their edges', () => {
  it('have a wall wherever there is no deck beside them', () => {
    const open: string[] = [];
    for (const road of ROADS) {
      const { name, stations } = road;
      stations.forEach((a, i) => {
        const b = stations[i + 1];
        if (b === undefined || a.left + a.right < 0.4 || b.left + b.right < 0.4) return;
        for (const side of [-1, 1]) {
          if (edgeOf(a, b, side) !== EDGE.open) continue;
          const y = (a.y + b.y) / 2;
          const beside = (m: number): [number, number] => {
            const reach = (at: Station): number => side * ((side < 0 ? at.left : at.right) + m);
            const [p, q] = [reach(a), reach(b)];
            return [(a.x - a.hz * p + b.x - b.hz * q) / 2, (a.z + a.hx * p + b.z + b.hx * q) / 2];
          };
          const on = floorAt(...beside(0.9), y, floor);
          if (on !== null && Math.abs(on.y - y) <= 1.4) continue;
          // The last of a ramp that runs out there is narrower than that, and has the wall itself.
          let isTip = false;
          decksAt(...beside(0.1), (deck) => {
            const at = placeOn(deck.road, deck.s);
            const outer = deck.u < 0 ? at.leftEdge : at.rightEdge;
            isTip ||= deck.road !== road && Math.abs(deck.y - y) < 0.5 && outer !== EDGE.open;
          });
          if (!isTip) open.push(`${name} at ${a.s.toFixed(0)} m`);
        }
      });
    }
    expect(open).toEqual([]);
  });
});

describe('the ground below', () => {
  it('has no freeway on it any more, and every street it had', () => {
    const before = decodeStreets(LANES);
    const decks = before.streets.filter(isDeck);
    // Those that come up from US-101 are only in the map of the whole city.
    expect(decks.length).toBeGreaterThan(30);
    expect(decks.every(({ oneWay }) => oneWay)).toBe(true);
    const twoWay = (list: typeof before.streets): number => list.filter(({ oneWay }) => !oneWay).length;
    expect(twoWay(streets.streets)).toBe(twoWay(before.streets));
    expect(streets.streets.some(isDeck)).toBe(false);
  }); // prettier-ignore
});
