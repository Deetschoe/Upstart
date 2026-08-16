import { describe, expect, it } from 'vitest';

import { summonCarCommand, summonSpot, SUMMON_DISTANCE_M, type SummonSpot } from './summon-car.js';

/** Records where the command asked for the car, from a player standing where it says. */
function harness(x = 0, z = 0, facingRad = 0) {
  const placed: SummonSpot[] = [];
  return {
    placed,
    command: summonCarCommand({
      player: () => ({ x, z, facingRad }),
      place: (spot) => placed.push(spot),
    }),
  };
}

describe('summonSpot', () => {
  /**
   * The whole point of this file. `vehicle-math.ts` puts forward at `(sin θ, cos θ)` with
   * `+z` South, so heading `0` faces South — the convention that, got backwards, parks the
   * car behind the player at every facing and looks like the car is running away.
   */
  describe('puts the car in front, in the engine frame', () => {
    it('facing 0 — South, so +z', () => {
      const spot = summonSpot(0, 0, 0, 10);

      expect(spot.z).toBeGreaterThan(0);
      expect(spot.z).toBeCloseTo(10);
      expect(spot.x).toBeCloseTo(0);
    });

    it('facing +π/2 — East, so +x', () => {
      const spot = summonSpot(0, 0, Math.PI / 2, 10);

      expect(spot.x).toBeGreaterThan(0);
      expect(spot.x).toBeCloseTo(10);
      expect(spot.z).toBeCloseTo(0);
    });

    it('facing π — North, so −z', () => {
      const spot = summonSpot(0, 0, Math.PI, 10);

      expect(spot.z).toBeLessThan(0);
      expect(spot.z).toBeCloseTo(-10);
      expect(spot.x).toBeCloseTo(0);
    });

    it('facing −π/2 — West, so −x', () => {
      const spot = summonSpot(0, 0, -Math.PI / 2, 10);

      expect(spot.x).toBeLessThan(0);
      expect(spot.x).toBeCloseTo(-10);
      expect(spot.z).toBeCloseTo(0);
    });
  });

  it('is measured from the player, not from the origin', () => {
    const spot = summonSpot(-125, 1625, 0, 4);

    expect(spot.x).toBeCloseTo(-125);
    expect(spot.z).toBeCloseTo(1629);
  });

  it('lands exactly the asked-for distance away, at an angle that is not cardinal', () => {
    const spot = summonSpot(12, -8, 0.7, SUMMON_DISTANCE_M);

    expect(Math.hypot(spot.x - 12, spot.z + 8)).toBeCloseTo(SUMMON_DISTANCE_M);
  });

  it('hands the car the player’s own heading, so it faces the same way', () => {
    expect(summonSpot(0, 0, 2.1, 4).headingRad).toBe(2.1);
    expect(summonSpot(0, 0, -2.1, 4).headingRad).toBe(-2.1);
  });
});

describe('summonCarCommand', () => {
  it('places the car ahead of wherever the player is standing', () => {
    // Facing East, so the car goes to +x at the summon distance.
    const { command, placed } = harness(40, 1500, Math.PI / 2);
    const reply = command.run([]);

    expect(placed).toHaveLength(1);
    expect(placed[0]?.x).toBeCloseTo(40 + SUMMON_DISTANCE_M);
    expect(placed[0]?.z).toBeCloseTo(1500);
    expect(placed[0]?.headingRad).toBe(Math.PI / 2);
    expect(reply.tone).toBe('system');
  });

  it('clears the player’s body — the 0.35 m radius plus the car’s 2.2 m half-length', () => {
    const { command, placed } = harness();
    command.run([]);

    // Rear bumper distance from the player's centre, the car facing away from them.
    expect(SUMMON_DISTANCE_M - 2.2).toBeGreaterThan(0.35);
    expect(placed[0]?.z).toBeCloseTo(SUMMON_DISTANCE_M);
  });

  it('takes no arguments, and says so rather than guessing', () => {
    const { command, placed } = harness();
    const reply = command.run(['here']);

    expect(placed).toEqual([]);
    expect(reply.tone).toBe('error');
    expect(reply.text).toContain(command.usage);
  });
});
