import { describe, expect, it } from 'vitest';

import { createAirportClock } from './clock.js';
import { departureOf, minuteOf, SERVICES } from './flights.js';
import { SOLID } from './hall-plan.js';
import { groundMin, planeNow, turnAt, wayOf, type OnTheWay } from './movements.js';
import { TERMINALS } from './terminals.js';

const MIDNIGHT = Date.UTC(2026, 5, 10, 7);

describe('the planes of the timetable', () => {
  it('leave from every gate there is, one to a gate', () => {
    const gates = TERMINALS.flatMap((t) => t.gates.map(({ id }) => `${t.id} ${id}`)).sort();
    expect(SERVICES.map((one) => `${one.terminal} ${one.gate}`).sort()).toEqual(gates);
    expect(new Set(SERVICES.map(({ code }) => code)).size).toBe(SERVICES.length);
  });

  it('come and go without a jump, a dive or a turn on the spot', () => {
    for (const { gate } of SERVICES) {
      const way = wayOf(gate);
      const steps: readonly (readonly [number, (s: number) => OnTheWay])[] = [
        [way.inS, (s) => way.inbound(way.inS - s)],
        [way.outS, (s) => way.outbound(s)],
      ];
      for (const [long, at] of steps) {
        let last = at(0);
        for (let s = 0.1; s < long; s += 0.1) {
          const now = at(s);
          expect(now.up).toBeGreaterThanOrEqual(0);
          expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(14);
          expect(Math.abs(now.up - last.up)).toBeLessThan(3);
          const by = now.headingRad - last.headingRad;
          expect(Math.abs(Math.atan2(Math.sin(by), Math.cos(by)))).toBeLessThan(0.12);
          last = now;
        }
      }
      const [end, off] = [way.inbound(0.01), way.outbound(0)];
      for (const at of [end, off]) {
        expect(Math.hypot(at.x - way.stand.x, at.z - way.stand.z)).toBeLessThan(0.5);
        expect(Math.cos(at.headingRad - way.stand.headingRad)).toBeGreaterThan(0.99);
      }
    }
  });

  it('keep clear of each other all day and all night', () => {
    let least = Infinity;
    for (let s = 0; s < 86_400; s += 3) {
      const moving = SERVICES.map((one) => turnAt(one, s / 60))
        .filter(({ stage }) => stage === 'in' || stage === 'out')
        .map(planeNow)
        .filter((at): at is OnTheWay => at !== null && at.up < 40);
      moving.forEach((p, n) => {
        for (const q of moving.slice(n + 1))
          least = Math.min(least, Math.hypot(p.x - q.x, p.z - q.z));
      });
    }
    expect(least).toBeGreaterThan(30);
  });

  it('roll round the buildings and not through them', () => {
    const walls = SOLID.flatMap(({ blockers }) => blockers);
    for (const { gate } of SERVICES) {
      const way = wayOf(gate);
      for (let s = 0; s < way.outS; s += 0.5) {
        const at = way.outbound(s);
        for (const along of [-15, 0, 15]) {
          const [x, z] = [
            at.x + Math.sin(at.headingRad) * along,
            at.z + Math.cos(at.headingRad) * along,
          ];
          const hit = walls.find((w) => x > w.minX && x < w.maxX && z > w.minZ && z < w.maxZ);
          expect(hit, `${gate} after ${String(s)} s`).toBeUndefined();
        }
      }
    }
  });

  it('go when the board says so, and wait for whoever has a seat', () => {
    for (let min = 0; min < 1440; min += 7) {
      for (const one of SERVICES) {
        const turn = turnAt(one, min);
        const { inMin, status } = departureOf(one, MIDNIGHT + min * 60_000);
        if (status === 'BOARDING' && inMin < groundMin(one) - 2) expect(turn.stage).toBe('stand');
        if (status === 'DEPARTED' && inMin < -2) expect(['out', 'away']).toContain(turn.stage);
      }
    }
    const [one] = SERVICES;
    if (one === undefined) return;
    for (let min = 0; min < 1440; min += 11) expect(turnAt(one, min, true).stage).toBe('stand');
  });
});

describe('the clock of the airport', () => {
  it('goes on where the sky stands still, and leaves a real one alone', () => {
    let sky = MIDNIGHT;
    const clock = createAirportClock(() => sky);
    clock.update(10, true);
    expect(clock.nowMs).toBe(MIDNIGHT + 10_000);
    sky += 16;
    clock.update(0.016, true);
    expect(clock.nowMs).toBe(MIDNIGHT + 10_016);
    sky += 5 * 3_600_000;
    clock.update(0.016, true);
    expect(clock.nowMs).toBe(sky);
    expect(minuteOf(MIDNIGHT + 90_000)).toBeCloseTo(1.5);
  });
});
