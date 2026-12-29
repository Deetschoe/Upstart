import { describe, expect, it } from 'vitest';

import { fogRoundAt } from '../bay/fog.js';
import { gateClearAt, gateInsideAt } from '../bay/gate-fog.js';
import { on, SPAN, TOLL_S } from './bridge-plan.js';
import { wispsAt } from './wisps.js';

describe('the fog at the bridge', () => {
  it('leaves the air clear from the plaza to the north tower', () => {
    for (let s = TOLL_S; s <= SPAN.north; s += 20) {
      const [x, y, z] = on(s, 11.6, 1.7);
      expect(gateClearAt(x, z), String(s)).toBeGreaterThan(0.95);
      expect(fogRoundAt(x, y, z), String(s)).toBeLessThan(0.05);
    }
  });

  it('is so thick beyond it that nobody sees the end of the road', () => {
    expect(fogRoundAt(...on(SPAN.northEnd + 30, 11.6, 1.7))).toBeGreaterThan(0.95);
    // Whoever flies over it sees the hills.
    const [x, , z] = on(SPAN.northEnd + 30, 0);
    expect(gateInsideAt(x, 260, z)).toBe(0);
  });

  it('is none of the business of the city', () => {
    expect(gateClearAt(0, 0)).toBe(0);
    expect(gateClearAt(-2400, -2700)).toBe(0);
    expect(gateInsideAt(600, 40, -5600)).toBe(0);
  });

  it('blows through the cables early and late, and at no other time', () => {
    expect(wispsAt(7.5 * 60)).toBe(1);
    expect(wispsAt(19.5 * 60)).toBe(1);
    let clear = 0;
    for (let minute = 7 * 60; minute < 20 * 60; minute += 1) if (wispsAt(minute) === 0) clear += 1;
    expect(clear / (13 * 60)).toBeGreaterThan(0.55);
    expect(wispsAt(13 * 60)).toBe(0);
    expect(wispsAt(60)).toBe(0);
  });
});
