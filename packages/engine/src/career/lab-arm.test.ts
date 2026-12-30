import { describe, expect, it } from 'vitest';

import { ARM_AT, ARM_STOPS, armPose, buildArm, REACH_M } from './lab-arm.js';

const EVERY_S = 1 / 60;
const poses = Array.from({ length: 1800 }, (_, i) => armPose(i * EVERY_S));

describe('the robot in the lab', () => {
  it('stays in its cage', () => {
    for (const { turnRad } of poses) {
      expect(Math.abs(ARM_AT.x - REACH_M * Math.cos(turnRad))).toBeLessThan(0.6);
      expect(Math.abs(ARM_AT.z + REACH_M * Math.sin(turnRad))).toBeLessThan(0.36);
    }
  });

  it('never jumps, and never drags a tip across a plate', () => {
    poses.forEach((pose, i) => {
      const next = poses[i + 1];
      if (next === undefined) return;
      const turned = Math.abs(next.turnRad - pose.turnRad);
      expect(turned).toBeLessThan(0.03);
      expect(Math.abs(next.downM - pose.downM)).toBeLessThan(0.012);
      if (pose.downM > 0.005) expect(turned).toBeLessThan(1e-9);
    });
  });

  it('goes all the way down at every stop, and round again after the last', () => {
    ARM_STOPS.forEach(({ downM }, stop) => {
      const lowest = Math.max(...poses.filter((one) => one.stop === stop).map((one) => one.downM));
      expect(lowest).toBeCloseTo(downM, 3);
    });
    expect(new Set(poses.slice(-900).map(({ stop }) => stop)).size).toBe(ARM_STOPS.length);
  });

  it('is a small thing to draw', () => {
    const arm = buildArm(0x336699);
    expect(arm.getAttribute('position').count / 3).toBeLessThan(400);
    arm.dispose();
  });
});
