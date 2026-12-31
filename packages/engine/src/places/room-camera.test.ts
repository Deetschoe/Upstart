import { describe, expect, it } from 'vitest';

import { armAtTable, armInRoom, armUnderLamps, overShoulder } from './room-camera.js';

const SIZE = { width: 8, depth: 10, height: 3.5 };
const ORIGIN = { x: 100, y: -120, z: 50 };
const at = (x: number, z: number): { x: number; y: number; z: number } => ({
  x: ORIGIN.x + x,
  y: ORIGIN.y + 1.5,
  z: ORIGIN.z + z,
});
const arm = (from: [number, number], to: [number, number]): number =>
  armInRoom(SIZE, ORIGIN, at(...from), at(...to));

/** A chair, and what is on the table before it. */
const seatAt = (x: number, z: number, headingRad: number) => ({
  x,
  z,
  headingRad,
  table: { x: x + Math.sin(headingRad) * 0.6, z: z + Math.cos(headingRad) * 0.6 },
});

describe('the camera indoors', () => {
  it('has its whole arm in the middle of the room', () => {
    expect(arm([0, 5], [0, 1])).toBe(1);
  });

  it('stops at the side walls and the back one', () => {
    expect(arm([2.8, 5], [6.8, 5])).toBeCloseTo(0.175);
    expect(arm([-2.8, 5], [-6.8, 5])).toBeCloseTo(0.175);
    expect(arm([0, 8.8], [0, 12.8])).toBeCloseTo(0.175);
  });

  it('hangs out of the front for somebody looking in, and not along the windows', () => {
    expect(arm([0, 1], [0, -3])).toBe(1);
    expect(arm([0, 1], [-3.2, -1.4])).toBeCloseTo(0.5 / 2.4);
  });

  it('stays under the ceiling for somebody looking steeply down', () => {
    const over = { x: ORIGIN.x, y: ORIGIN.y + 5.5, z: ORIGIN.z + 3 };
    expect(armInRoom(SIZE, ORIGIN, at(0, 5), over)).toBeCloseTo(1.75 / 4);
  });

  it('stays in for somebody who is not at the door', () => {
    expect(arm([2.4, 2], [2.4, -2])).toBeCloseTo(0.375);
  });

  it('goes by where the front door is, or by there being none', () => {
    const [from, to] = [at(2.4, 1), at(2.4, -3)];
    expect(armInRoom(SIZE, ORIGIN, from, to, 2.4)).toBe(1);
    expect(armInRoom(SIZE, ORIGIN, at(0, 1), at(0, -3), null)).toBeCloseTo(0.125);
  });

  it('turns from one to the other without a jump', () => {
    let last = arm([0, 1], [0, -3]);
    for (let turn = 0.01; turn < 1.5; turn += 0.01) {
      const next = arm([0, 1], [Math.sin(turn) * 4, 1 - Math.cos(turn) * 4]);
      expect(Math.abs(next - last)).toBeLessThan(0.08);
      last = next;
    }
  });

  it('never answers less than nothing for somebody inside a wall', () => {
    expect(arm([4.2, 5], [8, 5])).toBe(0);
  });

  it('stops short of a lampshade, and takes no notice of one beside it or overhead', () => {
    const under = (x: number, z: number): number =>
      armUnderLamps([{ x, y: 1.5, z }], ORIGIN, at(0, 8), at(0, 4));
    expect(under(0, 5)).toBeCloseTo(2.2 / 4);
    expect(under(1, 5)).toBe(1);
    expect(under(0, 8.2)).toBe(1);
    expect(under(0, 7.6)).toBe(1);
  });
});

describe('the camera behind somebody who eats', () => {
  it('comes close to somebody who is eating, and no closer than it was', () => {
    expect(armAtTable(at(0, 5), at(0, 0.4))).toBeCloseTo(0.5);
    expect(armAtTable(at(0, 5), at(0, 4))).toBe(1);
  });

  it('looks over the shoulder with more room behind it', () => {
    const beside = (x: number, headingRad: number): number =>
      Math.sin(overShoulder(SIZE, seatAt(x, 5, headingRad)) - headingRad);
    // Facing the back wall, the camera swings out to the middle of the room.
    expect(beside(3.2, 0)).toBeGreaterThan(0.5);
    expect(beside(-3.2, 0)).toBeLessThan(-0.5);
  });

  it('looks over the other one if a guest sits in that view, and stays if both are taken', () => {
    const seat = seatAt(1, 5, 0);
    const alone = overShoulder(SIZE, seat);
    const guest = (look: number) => ({ x: 1 - Math.sin(look) * 0.9, z: 5 - Math.cos(look) * 0.9 });
    expect(overShoulder(SIZE, seat, [guest(alone + Math.PI)])).toBe(alone);
    const other = overShoulder(SIZE, seat, [guest(alone)]);
    expect(Math.sin(other)).toBeCloseTo(-Math.sin(alone));
    // The waiter is only passing through: he is worth going round, but not for a guest.
    expect(overShoulder(SIZE, seat, [], [guest(alone)])).toBe(other);
    expect(overShoulder(SIZE, seat, [guest(other)], [guest(alone)])).not.toBe(other);
    const all = [0.6, 0.95, 1.75, 2.4].flatMap((way) => [guest(way), guest(-way)]);
    expect(overShoulder(SIZE, seat, all)).toBe(alone);
  });

  it('looks from beside him where his back is to a wall', () => {
    const look = overShoulder(SIZE, seatAt(-3.45, 5, Math.PI / 2));
    // The arm goes the other way, and has to go away from the wall.
    expect(-Math.sin(look)).toBeGreaterThan(0.1);
  });
});
