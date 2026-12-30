/**
 * How somebody on foot takes being honked at: only the rules, and the words.
 *
 * What decides it is where they are (in front of the bumper, on the road, at their post), what
 * they are like (the same temper a fight goes by) and how much of it they have had already.
 * `heed.ts` carries it out.
 */

import type { Honk } from '../vehicle/horn.js';
import type { Expression } from '../character/expression.js';

export type Heeding =
  /** Turns round to see who that was. */
  | 'look'
  | 'jump'
  | 'shrug'
  | 'wave'
  | 'laugh'
  /** Out of the way of the car, and then a look at who is in it. */
  | 'aside'
  /** The rest of the crossing, at a trot. */
  | 'hurry'
  | 'cross'
  /** Over to the driver's window, to have a word. */
  | 'comeUp'
  /** Leaves a post for a moment, to see what the noise is. */
  | 'inspect'
  /** An officer. A word, and nothing written down. */
  | 'warn';

/** How far a horn is anybody's business, and how far a bell is. */
export const HORN_M = 24;
export const BELL_M = 11;

/** Seconds of being annoyed that one honk is worth. They run off by themselves. */
export const HONK_ANNOYS_S = 7;
/** A horn that is still going, each time it is news again. */
export const HELD_ANNOYS_S = 4;
const MOST_ANNOYED_S = 45;
/** Twice is a hurry. Three times in a row is a character trait. */
const TIRED_OF_IT_S = 2.2 * HONK_ANNOYS_S;
const HAD_ENOUGH_S = 3 * HONK_ANNOYS_S;

const HALF_ROAD_M = 6;
/** Half a car, somebody's shoulders and a bit of room. */
const IN_THE_WAY_M = { horn: 1.7, bell: 0.9 } as const;
const IN_THE_WAY_AHEAD_M = { horn: 11, bell: 7 } as const;
const COMES_UP_M = 15;
const NEAR_M = 9;
/** Closer than this there is nothing to go and find out. */
const PLAIN_TO_SEE_M = 6;

export interface Bystander {
  /** Past the front bumper, and to the side of it. */
  readonly aheadM: number;
  readonly acrossM: number;
  readonly apartM: number;
  readonly isOnRoad: boolean;
  readonly isTimid: boolean;
  /** Puts up with one punch at most. */
  readonly isHot: boolean;
  readonly mood: 'happy' | 'neutral' | 'angry';
  readonly isChild: boolean;
  readonly isOfficer: boolean;
  /** In a chair, a room or the middle of being led somewhere: they stay put, whatever happens. */
  readonly isBound: boolean;
  /** Belongs in one place, and may be away from it for a moment. */
  readonly keepsPost: boolean;
  /** A shop or a story needs them, so nothing here is a reason to pick a quarrel. */
  readonly isNeeded: boolean;
  /** How annoyed they are, this honk included. */
  readonly annoyedS: number;
  readonly last: Heeding | null;
}

export function annoyedBy(honk: Pick<Honk, 'nth' | 'isBell'>, beforeS: number): number {
  const by = honk.isBell ? 2.5 : honk.nth === 0 ? HONK_ANNOYS_S : HELD_ANNOYS_S;
  return Math.min(MOST_ANNOYED_S, Math.max(0, beforeS) + by);
}

export function isInTheWay(who: Pick<Bystander, 'aheadM' | 'acrossM'>, isBell: boolean): boolean {
  const kind = isBell ? 'bell' : 'horn';
  return (
    who.aheadM > -0.3 &&
    who.aheadM < IN_THE_WAY_AHEAD_M[kind] &&
    Math.abs(who.acrossM) < IN_THE_WAY_M[kind]
  );
}

/** One of these, but not what they did the last time. */
function another(from: readonly Heeding[], last: Heeding | null, roll: number): Heeding {
  const left = from.filter((one) => one !== last);
  const list = left.length > 0 ? left : from;
  return list[Math.min(list.length - 1, Math.floor(roll * list.length))] ?? 'look';
}

/**
 * What they do about it, `null` for nothing.
 * @param roll 0 to 1, so that two people alike do not act alike.
 */
export function heedingOf(who: Bystander, honk: Honk, roll: number): Heeding | null {
  const { isBell } = honk;
  const { annoyedS, last } = who;
  if (who.apartM > (isBell ? BELL_M : HORN_M)) return null;
  if (who.isOfficer) return isBell ? null : annoyedS > TIRED_OF_IT_S ? 'warn' : 'look';

  const isTiredOfIt = annoyedS > TIRED_OF_IT_S;
  if (who.isBound) {
    if (isTiredOfIt && !who.isChild) return another(['cross', 'look'], last, roll);
    return another(who.mood === 'happy' ? ['look', 'wave'] : ['look', 'shrug'], last, roll);
  }
  if (isInTheWay(who, isBell)) return 'aside';
  const isCrossing =
    who.isOnRoad && !who.keepsPost && who.aheadM > 0 && Math.abs(who.acrossM) < HALF_ROAD_M;
  if (isCrossing && (roll < 0.75 || who.isTimid)) return 'hurry';

  if (who.isChild) return another(['laugh', 'wave', 'jump'], last, roll);
  if (isBell)
    return roll < 0.4 ? null : another(['look', 'wave', 'shrug'], last, (roll - 0.4) / 0.6);

  if (annoyedS > HAD_ENOUGH_S && who.isHot && !who.isNeeded && !who.isTimid) {
    if (who.apartM < COMES_UP_M && !who.keepsPost) return 'comeUp';
  }
  if (who.keepsPost && who.apartM > PLAIN_TO_SEE_M && last !== 'inspect') {
    // The first one makes them start. Whoever does it again has their attention.
    if (last !== null || roll > 0.65) return 'inspect';
    return roll < 0.35 ? 'jump' : 'look';
  }
  if (isTiredOfIt) {
    return another(who.isTimid ? ['jump', 'shrug'] : ['cross', 'cross', 'shrug'], last, roll);
  }
  if (who.apartM < NEAR_M) {
    if (who.isTimid) return another(['jump', 'jump', 'look'], last, roll);
    if (who.mood === 'happy') return another(['wave', 'jump', 'shrug', 'laugh'], last, roll);
    if (who.mood === 'angry') return another(['cross', 'cross', 'shrug'], last, roll);
    return another(['look', 'shrug', 'jump', 'wave', 'cross'], last, roll);
  }
  // Down the street it is only a horn, and this is a city.
  if (roll < 0.35) return null;
  return another(['look', 'look', 'shrug', 'wave'], last, (roll - 0.35) / 0.65);
}

export const FACE: Readonly<Record<Heeding, Expression>> = Object.freeze({
  look: 'neutral',
  jump: 'neutral',
  shrug: 'neutral',
  wave: 'happy',
  laugh: 'happy',
  aside: 'neutral',
  hurry: 'neutral',
  cross: 'angry',
  comeUp: 'angry',
  inspect: 'neutral',
  warn: 'angry',
});

/** Shouted across a street, so short. */
export const SAYS: Readonly<
  Record<Heeding | 'aside again' | 'at the window' | 'bell' | 'dog', readonly string[]>
> = Object.freeze({
  look: ['What?', 'Huh?', 'Me?', 'Who, me?', 'Was that for me?', 'Yes? Hello?', 'What did I do?'],
  jump: [
    'AAH!',
    'My coffee!',
    'Jeez!',
    'I just bit my tongue!',
    'There goes my heart rate.',
    'I dropped a whole thought!',
  ],
  shrug: [
    'What do you want ME to do?',
    "It's a city. There are people in it.",
    'Honk at the fog, why not.',
    'Good for you!',
    'Is that a question?',
    'I have legs, not wings.',
  ],
  wave: ['Hey, you!', 'Hi! Do I know you?', 'Nice horn!', 'Hello to you too!', 'Looking good!'],
  laugh: ['Again! Again!', 'Ha! Do it again!', 'Beep beep!', 'It sounds like my uncle!'],
  aside: [
    "I'm walking here!",
    'Okay, okay!',
    'All yours, your majesty.',
    "I'm moving, I'm moving!",
    'Go! Go around! Fine.',
    'You could say please.',
    'These are my good shoes!',
  ],
  'aside again': [
    'I MOVED already!',
    'There is no more sideways!',
    'Pick a lane and love it!',
    'Take the whole street, then!',
  ],
  hurry: [
    'Going, going!',
    "It's a crosswalk!",
    "I'm walking here! Quickly!",
    'I have the little man!',
    'Two seconds!',
  ],
  cross: [
    'Lay off the horn!',
    'We HEARD you!',
    'Some of us live here!',
    'Honk again. I dare you.',
    'You know what? No.',
    'Does it make the car faster?',
    'Who gave you a license?',
  ],
  comeUp: [
    'Right. That is IT.',
    'Oh, now I am coming over.',
    'You. Window. Down.',
    "Don't you drive off!",
  ],
  'at the window': [
    'Is it stuck? Do you need help?',
    'Do that ONE more time.',
    'I was having such a nice day.',
    'Use your words! You have words!',
    'I will stand here all afternoon.',
  ],
  inspect: [
    'What was that?',
    'Everything all right out there?',
    'Hold on. What is going on?',
    'Is that for us?',
    'Who is making that racket?',
  ],
  warn: [
    'Hey. Easy on the horn.',
    'That horn is for emergencies.',
    "One more and we're having a chat.",
    'Horn. Hands. Off.',
  ],
  dog: ['Easy, boy! Easy!', 'He hates horns.', 'Now look what you did.', 'Down! It is only a car.'],
  bell: ['Ding ding yourself!', 'Oh! Sorry!', 'Go ahead!', 'Bike lane is that way!', 'Cute bell!'],
});

/** Hands out lines so that nobody says what was only just said. */
export function createSayings(random: () => number): (of: keyof typeof SAYS) => string {
  /** The last few of each, oldest first. */
  const lately = new Map<keyof typeof SAYS, string[]>();
  return (of) => {
    const lines = SAYS[of];
    const used = lately.get(of) ?? [];
    const fresh = lines.filter((line) => !used.includes(line));
    const line = fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))] ?? '';
    used.push(line);
    if (used.length > Math.floor(lines.length / 2)) used.shift();
    lately.set(of, used);
    return line;
  };
}
