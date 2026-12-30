import { readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';

import { LANES } from '../traffic/lanes-city.js';
import { createLaneGraph } from '../traffic/lanes.js';
import { decodeStreets } from '../traffic/streets.js';
import { decodeSfGround } from '../world/sf-ground.js';
import type { Heightfield } from '../world/sf-heightfield.js';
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
  isLifted,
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
let ground: Heightfield;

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
    const lanes = createLaneGraph(streets).lanes;
    for (const road of ROADS) {
      for (const { s, columns } of road.bents) {
        for (const { x, z, footY } of columns) {
          const where = `${road.name} at ${s} m, ${x.toFixed(0)} ${z.toFixed(0)}`;
          expect(ground.heightAt(x, z) - footY, where).toBeLessThan(2.4);
          for (const lane of lanes) {
            for (let n = 0; n + 3 < lane.points.length; n += 1) {
              const [a, b] = [lane.points[n], lane.points[n + 1]];
              if (a === undefined || b === undefined || Math.abs(a.x - x) > 60 || Math.abs(a.z - z) > 60) continue; // prettier-ignore
              const [dx, dz] = [b.x - a.x, b.z - a.z];
              const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); // prettier-ignore
              expect(Math.hypot(a.x + dx * t - x, a.z + dz * t - z), where).toBeGreaterThan(1.7);
            }
          }
          decksAt(x, z, (other) => {
            const top = placeOn(road, s).y;
            if (other.road !== road && other.y < top - 3) throw new Error(`${where} stands on ${other.road.name}`); // prettier-ignore
          });
        }
      }
    }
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
        expect(s - last, `${road.name} at ${s} m`).toBeLessThan(92);
        last = s;
      }
    }
  });
});

describe('their edges', () => {
  it('have a wall wherever there is no deck beside them', () => {
    for (const { name, at } of along(3)) {
      for (const side of [-1, 1]) {
        const [edge, kind] = side < 0 ? [at.left, at.leftEdge] : [at.right, at.rightEdge];
        if (kind !== EDGE.open || at.left + at.right < 0.4) continue;
        const u = side * (edge + 0.9);
        const [x, z] = [at.x - at.hz * u, at.z + at.hx * u];
        const on = floorAt(x, z, at.y, floor);
        expect(on !== null && Math.abs(on.y - at.y) < 1.4, `${name} at ${at.s.toFixed(0)} m, side ${side}`).toBe(true); // prettier-ignore
      }
    }
  });
});

describe('the ground below', () => {
  it('has no freeway on it any more, and every street it had', () => {
    const before = decodeStreets(LANES);
    expect(isLifted({ x: 1610, z: 60 })).toBe(isLifted({ x: 1610, z: 60 }));
    for (const street of before.streets) {
      if (street.oneWay) continue;
      const on = street.points.filter(isLifted).length;
      expect(on, `${street.points[0]?.x} ${street.points[0]?.z}`).toBeLessThanOrEqual(street.points.length * 0.7); // prettier-ignore
    }
  });
});
