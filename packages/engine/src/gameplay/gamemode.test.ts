import { describe, expect, it } from 'vitest';

import {
  CREATIVE_SPEED_SCALE,
  GAME_MODE_RULES,
  type GameModeTarget,
  createGameModeState,
  gameModeCommand,
  parseGameMode,
} from './gamemode.js';

/** Stands in for the controller. The two properties a mode is allowed to write. */
function target(): GameModeTarget {
  return { speedScale: 1, unlimitedSprint: false };
}

describe('game mode rules', () => {
  it('leaves survival exactly as the game already was', () => {
    // This is the regression guard for the whole feature, and it is deliberately literal.
    // Creative is new and can be judged by playing it; survival is the existing game, and a
    // change here would be a change nobody asked for hidden inside a change they did.
    expect(GAME_MODE_RULES.survival).toEqual({
      speedScale: 1,
      unlimitedSprint: false,
      mayFly: false,
      invulnerable: false,
    });
  });

  it('applies survival as the identity, whatever drunkenness asked for', () => {
    const character = target();
    character.unlimitedSprint = true;
    const state = createGameModeState();

    state.applyTo(character, 0.42);

    // 0.42 is the drunk scale. Survival passes it through untouched, so being drunk in
    // survival costs the same speed it cost before any of this existed.
    expect(character).toEqual({ speedScale: 0.42, unlimitedSprint: false });
  });

  it('grants permission to fly without putting anyone in the air', () => {
    // The distinction the whole feature turns on. An earlier version wrote `flying` onto the
    // character here, which meant entering creative pinned you in the sky with no way to walk
    // around in it. Flight is entered by double-tapping jump — see `character/flight.ts`.
    const character = target();
    const state = createGameModeState('creative');

    state.applyTo(character, 1);

    expect(state.rules.mayFly).toBe(true);
    expect(character).not.toHaveProperty('flying');
  });

  it('multiplies the drunk scale in creative rather than cancelling it', () => {
    // A creative character who has been drinking is still slower than a sober one. Replacing
    // the scale instead of composing would silently undo the drunk state's only real cost.
    const character = target();
    const state = createGameModeState('creative');

    state.applyTo(character, 0.42);

    expect(character.speedScale).toBeCloseTo(0.42 * CREATIVE_SPEED_SCALE, 6);
    expect(character.unlimitedSprint).toBe(true);
  });

  it('puts everything back on the way out of creative', () => {
    // Applied every frame rather than on change, so switching back has nothing to undo — but
    // that is only true if survival really does rewrite both. It does; this says so.
    const character = target();
    const state = createGameModeState('creative');
    state.applyTo(character, 1);
    state.set('survival');
    state.applyTo(character, 1);

    expect(character).toEqual({ speedScale: 1, unlimitedSprint: false });
  });

  it('reports whether the mode actually moved', () => {
    const state = createGameModeState();
    expect(state.set('creative')).toBe(true);
    expect(state.set('creative')).toBe(false);
    expect(state.mode).toBe('creative');
  });
});

describe('parseGameMode', () => {
  it('takes the spellings a player would actually type', () => {
    for (const word of ['survival', 'Survival', 'SURVIVAL', 's', '0']) {
      expect(parseGameMode(word)).toBe('survival');
    }
    for (const word of ['creative', 'Creative', 'c', '1']) {
      expect(parseGameMode(word)).toBe('creative');
    }
  });

  it('rejects anything else rather than guessing', () => {
    // Guessing at `/gamemode cr` is how a player ends up in a mode they did not ask for and
    // cannot explain. The command prints usage instead.
    expect(parseGameMode('cr')).toBeNull();
    expect(parseGameMode('')).toBeNull();
    expect(parseGameMode('2')).toBeNull();
  });
});

describe('/gamemode', () => {
  it('switches, and says so', () => {
    const state = createGameModeState();
    const command = gameModeCommand(state);

    const reply = command.run(['creative']);

    expect(state.mode).toBe('creative');
    expect(reply.tone).toBe('system');
    expect(reply.text).toContain('creative');
  });

  it('says when there was nothing to do', () => {
    const state = createGameModeState();
    expect(gameModeCommand(state).run(['survival']).text).toContain('Already');
  });

  it('prints usage and the current mode when called bare', () => {
    // Half the time the bare command is a question, not a mistake.
    const state = createGameModeState('creative');
    const reply = gameModeCommand(state).run([]);

    expect(reply.tone).toBe('error');
    expect(reply.text).toContain('survival|creative');
    expect(reply.text).toContain('currently creative');
  });

  it('leaves the mode alone when the argument is not a mode', () => {
    const state = createGameModeState();
    const reply = gameModeCommand(state).run(['banana']);

    expect(state.mode).toBe('survival');
    expect(reply.tone).toBe('error');
    expect(reply.text).toContain('banana');
  });
});
