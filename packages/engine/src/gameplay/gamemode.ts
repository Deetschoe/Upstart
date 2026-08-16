/**
 * Survival and creative, and the `/gamemode` command that switches between them.
 *
 * Pure: no scene, no DOM, no controller. It holds one enum and a table of what that enum
 * means, and hands the table to whoever owns the character — the same split as
 * `character/combat.ts`, and for the same reason, which is that this is the part with rules
 * in it and rules are what is worth testing.
 *
 * ## This is not `PlayerMode`
 *
 * `runtime.ts` already has `PlayerMode = 'onFoot' | 'driving'`: where the player's input is
 * going right now. `GameMode` is what the world is allowed to do to the player. They are
 * orthogonal and must stay two types — you can be driving in creative, and folding them into
 * one union would make that state unrepresentable for no gain.
 *
 * ## Why there is no hysteresis here
 *
 * Every other threshold in the engine has some — gait at 3.1/2.5 m/s, drunkenness at
 * 0.3/0.2 — because a player can sit on top of a continuous value and flicker across it.
 * This one is a typed command. There is nothing to sit on top of, and a mode that resisted
 * being changed back would be a bug rather than damping.
 */

import type { ChatCommand } from '../ui/chat.js';

export type GameMode = 'survival' | 'creative';

/**
 * Creative's multiplier on walk, run and sprint speed.
 *
 * 3× puts a sprint at 19.2 m/s, about 69 km/h — faster than the car cruises, which is the
 * point: creative exists to get across the map and look at something, and if walking there
 * were quicker by car the mode would not be doing its job. It is not higher because the
 * animator clamps playback at 1.9×, so beyond roughly this the legs stop keeping up with the
 * ground and the character starts to skate.
 *
 * It multiplies `controller.speedScale` rather than adding a second multiplier beside it.
 * Drunkenness already owns that property, and two independent scales on one speed is how you
 * get a drunk creative character moving at exactly one of the two rates depending on which
 * system wrote last.
 */
export const CREATIVE_SPEED_SCALE = 3;

/** What a mode is, expressed as the four things it changes. */
export interface GameModeRules {
  /** Multiplier applied *on top of* whatever survival already wanted — see above. */
  readonly speedScale: number;
  readonly unlimitedSprint: boolean;
  /**
   * Whether the player is *allowed* to fly — not whether they currently are.
   *
   * The distinction is the whole reason this is named `mayFly`. The first version called it
   * `flying` and wrote it straight onto the controller every frame, which meant entering
   * creative put the character permanently in the air and there was no way to walk around
   * in it. Permission is a standing rule; flight is a thing you are doing, it lives in
   * `character/flight.ts`, and it is entered by double-tapping jump.
   */
  readonly mayFly: boolean;
  /** Whether `damage()` is ignored outright. */
  readonly invulnerable: boolean;
}

/**
 * Survival is the identity row on purpose, and it is worth stating rather than implying:
 * every value in it is the value the character already had before this module existed, so
 * applying survival every frame is indistinguishable from not applying anything. That is
 * what makes "survival is exactly today's game" a property the tests can assert rather than
 * a claim someone has to re-check by hand.
 */
export const GAME_MODE_RULES: Readonly<Record<GameMode, GameModeRules>> = Object.freeze({
  survival: Object.freeze({
    speedScale: 1,
    unlimitedSprint: false,
    mayFly: false,
    invulnerable: false,
  }),
  creative: Object.freeze({
    speedScale: CREATIVE_SPEED_SCALE,
    unlimitedSprint: true,
    mayFly: true,
    invulnerable: true,
  }),
});

/**
 * The part of `CharacterController` a mode writes to.
 *
 * Structural rather than the controller itself, so the state machine can be tested against a
 * plain object and so this module never has to import anything that imports `three`.
 */
export interface GameModeTarget {
  speedScale: number;
  unlimitedSprint: boolean;
}

export interface GameModeState {
  readonly mode: GameMode;
  readonly rules: GameModeRules;
  /** @returns Whether the mode actually changed, so the caller can say "already in it". */
  set(mode: GameMode): boolean;
  /**
   * Writes the mode onto the character. Called every frame rather than on change, because
   * `speedScale` has another author — drunkenness — and last writer wins.
   *
   * @param baseSpeedScale What survival wanted the scale to be this frame. Creative
   * multiplies it rather than replacing it, so a drunk creative character is still slower
   * than a sober one instead of having their impairment silently cancelled.
   */
  applyTo(target: GameModeTarget, baseSpeedScale: number): void;
}

export function createGameModeState(initial: GameMode = 'survival'): GameModeState {
  let mode = initial;

  return {
    get mode(): GameMode {
      return mode;
    },

    get rules(): GameModeRules {
      return GAME_MODE_RULES[mode];
    },

    set(next: GameMode): boolean {
      if (next === mode) {
        return false;
      }
      mode = next;
      return true;
    },

    // `flying` is deliberately not written here. It is not a property of the mode — see
    // `mayFly` above — and writing it every frame is exactly what pinned the character in
    // the air for as long as creative was on. The runtime drives it from `flight.ts`.
    applyTo(target: GameModeTarget, baseSpeedScale: number): void {
      const rules = GAME_MODE_RULES[mode];
      target.speedScale = baseSpeedScale * rules.speedScale;
      target.unlimitedSprint = rules.unlimitedSprint;
    },
  };
}

/**
 * The spellings a player might type. The initials and the numbers are Minecraft's, and are
 * here because that is the muscle memory anyone typing `/gamemode` already has.
 */
export function parseGameMode(word: string): GameMode | null {
  switch (word.toLowerCase()) {
    case 'survival':
    case 's':
    case '0':
      return 'survival';
    case 'creative':
    case 'c':
    case '1':
      return 'creative';
    default:
      return null;
  }
}

export function gameModeCommand(state: GameModeState): ChatCommand {
  const usage = 'Usage: /gamemode <survival|creative>';
  return {
    name: 'gamemode',
    usage,
    summary: 'Switch between survival and creative.',
    group: 'world',
    run(args: readonly string[]) {
      const [word] = args;
      if (word === undefined) {
        // The bare command reports where you are as well as how to move, because half the
        // time it was typed to find out.
        return { tone: 'error', text: `${usage} — currently ${state.mode}.` };
      }
      const next = parseGameMode(word);
      if (next === null) {
        return { tone: 'error', text: `No such game mode: "${word}". ${usage}` };
      }
      return state.set(next)
        ? { tone: 'system', text: `Game mode set to ${next}.` }
        : { tone: 'system', text: `Already in ${next} mode.` };
    },
  };
}
