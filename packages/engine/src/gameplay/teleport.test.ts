import { describe, expect, it } from 'vitest';

import type { ChatReply } from '../ui/chat.js';
import { teleportCommand, type TeleportTarget } from './teleport.js';

const SPAWN_X = -125;
const SPAWN_Z = 1625;

/** Records where the command sent the player, and what it was told is built there. */
function harness(
  builtAt: (x: number, z: number) => boolean = () => true,
  places?: ReadonlyMap<string, () => ChatReply>,
) {
  const moves: { x: number; z: number }[] = [];
  let x = SPAWN_X;
  let z = SPAWN_Z;
  const target: TeleportTarget = {
    position: () => ({ x, z }),
    moveTo: (nextX, nextZ) => {
      x = nextX;
      z = nextZ;
      moves.push({ x: nextX, z: nextZ });
    },
    built: builtAt,
  };
  return {
    moves,
    command: teleportCommand({
      target,
      spawnX: SPAWN_X,
      spawnZ: SPAWN_Z,
      ...(places === undefined ? {} : { places }),
    }),
  };
}

describe('teleportCommand', () => {
  it('moves to a position given in local metres', () => {
    const { command, moves } = harness();
    const reply = command.run(['40', '1500']);

    expect(moves).toEqual([{ x: 40, z: 1500 }]);
    expect(reply.tone).toBe('system');
    expect(reply.text).toContain('40.0, 1500.0 m');
  });

  it('names the tile it arrived in, so the F3 overlay can be checked against it', () => {
    const { command } = harness();
    // 250 m tiles: x 40 is tile 0, z 1500 is tile 6.
    expect(command.run(['40', '1500']).text).toContain('sf_p000_p006');
  });

  it('reads negative coordinates, which half the city has', () => {
    const { command, moves } = harness();
    command.run(['-300', '-40']);

    expect(moves).toEqual([{ x: -300, z: -40 }]);
  });

  it('goes back to spawn by name', () => {
    const { command, moves } = harness();
    command.run(['12', '34']);
    command.run(['spawn']);

    expect(moves[1]).toEqual({ x: SPAWN_X, z: SPAWN_Z });
  });

  describe('named destinations', () => {
    /** `/tp sf` is what people type for a world that only `/sf` can open. */
    function withSf() {
      const entered: string[] = [];
      const places = new Map<string, () => ChatReply>([
        [
          'sf',
          (): ChatReply => {
            entered.push('sf');
            return { tone: 'system', text: 'Loading San Francisco…' };
          },
        ],
      ]);
      return { entered, ...harness(() => true, places) };
    }

    it('forwards the word instead of reading it as a coordinate', () => {
      const { command, entered, moves } = withSf();
      const reply = command.run(['sf']);

      expect(entered).toEqual(['sf']);
      expect(moves).toEqual([]);
      expect(reply.tone).toBe('system');
    });

    it('is case-insensitive, like every other word this command takes', () => {
      const { command, entered } = withSf();
      command.run(['SF']);

      expect(entered).toEqual(['sf']);
    });

    it('lists itself in the usage, so it can be found without being told', () => {
      const { command } = withSf();

      expect(command.run([]).text).toContain('/tp sf');
    });

    it('still rejects a word with no destination behind it', () => {
      const { command, entered } = withSf();
      const reply = command.run(['oakland']);

      expect(entered).toEqual([]);
      expect(reply.tone).toBe('error');
    });
  });

  it('says where you are when asked for nothing', () => {
    const { command, moves } = harness();
    const reply = command.run([]);

    expect(moves).toEqual([]);
    expect(reply.tone).toBe('error');
    expect(reply.text).toContain(`${SPAWN_X.toFixed(1)}, ${SPAWN_Z.toFixed(1)} m`);
  });

  it('warns when the destination has nothing built on it', () => {
    // Potrero Hill is about 2.3 km from the Mission bake, which is 750 m across.
    const { command } = harness(() => false);
    const reply = command.run(['0', '4000']);

    expect(reply.text).toContain('nothing built here yet');
  });

  describe('refuses rather than moving nowhere', () => {
    it.each([
      ['a word', ['here', 'there']],
      ['half a position', ['40']],
      ['infinity', ['40', 'Infinity']],
    ])('%s', (_label, args) => {
      const { command, moves } = harness();
      const reply = command.run(args);

      expect(reply.tone).toBe('error');
      expect(moves).toEqual([]);
    });

    it('NaN, which would otherwise black-screen the camera and residency query', () => {
      const { command, moves } = harness();
      // `Number('')` is 0 and `Number('x')` is NaN — the second is the dangerous one,
      // because it propagates silently through every downstream calculation.
      const reply = command.run(['NaN', '10']);

      expect(reply.tone).toBe('error');
      expect(moves).toEqual([]);
    });
  });
});
