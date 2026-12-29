import { describe, expect, it } from 'vitest';

import { isOnLake } from './boats.js';
import { createHelm } from './helm.js';

const plan = { isClear: isOnLake, topMps: 3.4, turnRadps: 0.9, gather: 0.7, reachM: 1.7 };

describe('a boat on Blue Heron Lake', () => {
  it('goes where one looks', () => {
    const helm = createHelm({ ...plan, isClear: () => true });
    for (let i = 0; i < 600; i += 1) helm.step(1 / 60, Math.PI / 2);
    expect(helm.at.x).toBeGreaterThan(20);
    expect(Math.abs(helm.at.yaw - Math.PI / 2)).toBeLessThan(0.05);
  });

  it('never leaves the water, wherever one looks', () => {
    const helm = createHelm(plan);
    Object.assign(helm.at, { x: -5060, z: 950, yaw: 0 });
    expect(isOnLake(helm.at.x, helm.at.z)).toBe(true);
    let far = 0;
    for (let i = 0; i < 60 * 240; i += 1) {
      helm.step(1 / 60, Math.sin(i / 700) * 4);
      expect(isOnLake(helm.at.x, helm.at.z)).toBe(true);
      far = Math.max(far, Math.hypot(helm.at.x + 5060, helm.at.z - 950));
    }
    expect(far).toBeGreaterThan(30);
  });
});
