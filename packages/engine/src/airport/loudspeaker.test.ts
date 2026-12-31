import { describe, expect, it } from 'vitest';

import { boardOf, SERVICES, servicesFrom } from './flights.js';
import { callsBetween, renderingCall } from './loudspeaker.js';
import { TERMINALS } from './terminals.js';

const MIDNIGHT = Date.UTC(2026, 9, 10, 7);

describe('the loudspeaker', () => {
  it('calls every plane of the day as the board has it', () => {
    for (const t of TERMINALS) {
      const boarding = new Map<string, number>();
      for (let s = 0; s < 86_400; s += 1) {
        for (const call of callsBetween(t, MIDNIGHT + s * 1000, MIDNIGHT + s * 1000 + 1000)) {
          if (call.code === null) continue;
          boarding.set(call.code, (boarding.get(call.code) ?? 0) + 1);
          if (s % 7 > 0) continue;
          const one = boardOf(SERVICES, MIDNIGHT + s * 1000 + 1000, null).find(({ flight }) => flight.code === call.code); // prettier-ignore
          expect(one?.status).toBe(call.isLast ? 'FINAL CALL' : 'BOARDING');
        }
      }
      for (const { code, everyMin } of servicesFrom(t.id)) {
        expect(boarding.get(code), code).toBe((2 * 1440) / everyMin);
      }
    }
  });

  it('keeps quiet about what was missed', () => {
    const [t] = TERMINALS;
    if (t === undefined) return;
    expect(callsBetween(t, MIDNIGHT, MIDNIGHT)).toHaveLength(0);
    expect(callsBetween(t, MIDNIGHT, MIDNIGHT + 3_600_000)).toHaveLength(0);
    expect(callsBetween(t, MIDNIGHT + 60_000, MIDNIGHT)).toHaveLength(0);
  });

  it('is neither silent nor too loud', () => {
    const work = renderingCall('Last call for Denver, gate D 3. Last call!');
    let step = work.next();
    while (step.done !== true) step = work.next();
    let [peak, sum] = [0, 0];
    for (const one of step.value) {
      expect(Number.isFinite(one)).toBe(true);
      peak = Math.max(peak, Math.abs(one));
      sum += one * one;
    }
    expect(peak).toBeLessThan(1.6);
    expect(Math.sqrt(sum / step.value.length)).toBeGreaterThan(0.02);
  });
});
