import { describe, expect, it } from 'vitest';

import type { SummonSpot } from './summon-car.js';
import { SPAWN_DISTANCE_M, spawnItemCommands, type SpawnKind } from './spawn-item.js';

interface Placed {
  readonly kind: SpawnKind;
  readonly spot: SummonSpot;
}

function harness(player = { x: 0, z: 0, facingRad: 0 }) {
  const placed: Placed[] = [];
  const commands = spawnItemCommands({
    player: () => player,
    spawn: (kind, spot) => {
      placed.push({ kind, spot });
    },
  });
  const byName = new Map(commands.map((command) => [command.name, command]));
  return { commands, placed, byName };
}

describe('spawnItemCommands', () => {
  it('registers exactly the four the player types', () => {
    const { commands } = harness();

    expect(commands.map((command) => command.name)).toEqual(['trash', 'food', 'drink', 'building']);
  });

  it('places the kind the command is named after', () => {
    const { placed, byName } = harness();

    for (const name of ['trash', 'food', 'drink']) {
      byName.get(name)?.run([]);
    }

    expect(placed.map((entry) => entry.kind)).toEqual(['trash', 'food', 'drink']);
  });

  it('puts it in front of the player, not on top of them', () => {
    // Facing 0 is South, which is `+z` — the convention `vehicle-math.ts` sets and this obeys.
    const { placed, byName } = harness({ x: 10, z: -4, facingRad: 0 });

    byName.get('trash')?.run([]);

    expect(placed[0]?.spot.x).toBeCloseTo(10, 6);
    expect(placed[0]?.spot.z).toBeCloseTo(-4 + SPAWN_DISTANCE_M, 6);
  });

  it('follows the way the player is looking', () => {
    // A quarter turn from South is East, so the offset moves from `z` to `x`.
    const { placed, byName } = harness({ x: 0, z: 0, facingRad: Math.PI / 2 });

    byName.get('food')?.run([]);

    expect(placed[0]?.spot.x).toBeCloseTo(SPAWN_DISTANCE_M, 6);
    expect(placed[0]?.spot.z).toBeCloseTo(0, 6);
  });

  it('lands close enough to use without being underfoot', () => {
    // `PICKUP_RADIUS_M` is 1.4 and `PLAYER_RADIUS_M` is 0.35: the drop has to be outside the
    // player's own body and inside a single step. Two metres is the only band that is both.
    expect(SPAWN_DISTANCE_M).toBeGreaterThan(1.4);
    expect(SPAWN_DISTANCE_M).toBeLessThan(3);
  });

  it('answers rather than spawning when given an argument it has no use for', () => {
    const { placed, byName } = harness();

    const reply = byName.get('drink')?.run(['double']);

    expect(reply?.tone).toBe('error');
    expect(placed).toEqual([]);
  });

  it('confirms in the log, so the drop is not silent when it lands behind you', () => {
    const { byName } = harness();

    expect(byName.get('trash')?.run([]).tone).toBe('system');
  });
});
