import { describe, expect, it } from 'vitest';

import { arrowTurnDeg, dialFace, minutesOfDay } from './day-dial.js';

/** Monday 4 January 2027 in San Francisco, which is eight hours behind UTC then. */
const at = (hour: number, minute = 0): number => Date.UTC(2027, 0, 4, hour + 8, minute);

describe('dialFace', () => {
  it('has the sun cross from the morning to the evening', () => {
    const [nine, noon, four] = [dialFace(at(9)), dialFace(at(12, 10)), dialFace(at(16))];
    expect([nine.isNight, noon.isNight, four.isNight]).toEqual([false, false, false]);
    expect(nine.along).toBeLessThan(noon.along);
    expect(noon.along).toBeCloseTo(0.5, 1);
    expect(four.along).toBeGreaterThan(noon.along);
  });

  it('has the moon cross at night', () => {
    const [ten, five] = [dialFace(at(22)), dialFace(at(29))];
    expect([ten.isNight, five.isNight]).toEqual([true, true]);
    expect(ten.along).toBeLessThan(five.along);
  });

  it('tells the time in San Francisco, wherever the player is', () => {
    expect(dialFace(at(9, 41)).clock).toBe('9:41 AM');
    expect(dialFace(at(17, 30)).clock).toBe('5:30 PM');
  });

  it('counts the minutes since midnight there, for the clocks on towers', () => {
    expect(minutesOfDay(at(0, 5))).toBe(5);
    expect(minutesOfDay(at(17, 30))).toBe(17 * 60 + 30);
  });

  it('never leaves the dial, all year round', () => {
    for (let hours = 0; hours < 365 * 24; hours += 5) {
      const { along } = dialFace(at(hours));
      expect(along).toBeGreaterThanOrEqual(0);
      expect(along).toBeLessThanOrEqual(1);
    }
  });
});

describe('arrowTurnDeg', () => {
  // Facing north, which is towards smaller z. East is larger x, and is on the right.
  const north = { x: 0, z: -1 };

  it('turns clockwise from straight ahead', () => {
    expect(arrowTurnDeg(north, { x: 0, z: -20 })).toBe(0);
    expect(arrowTurnDeg(north, { x: 20, z: 0 })).toBe(90);
    expect(arrowTurnDeg(north, { x: 0, z: 20 })).toBe(180);
    expect(arrowTurnDeg(north, { x: -20, z: 0 })).toBe(270);
  });

  it('moves in steps, so that it is not redrawn for nothing', () => {
    expect(arrowTurnDeg(north, { x: 0.4, z: -20 })).toBe(0);
    expect(arrowTurnDeg(north, { x: -0.4, z: -20 })).toBe(0);
  });
});
