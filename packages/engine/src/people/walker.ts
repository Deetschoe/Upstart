/** One person on their feet, as numbers. `street-life.ts` moves them and `body.ts` draws them. */

import { strangerLook, type CharacterLook } from '../character/look.js';
import type { Answer } from './greeting.js';
import type { StagedPerson } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { STRANGER_VOICE } from './chatter.js';
import type { Extra } from './extras.js';
import { createBout, type Bout } from './fight.js';
import type { Heed } from './heed.js';
import type { Idle, Person, Voice } from './person.js';
import type { Injury } from './talk.js';
import type { Tumble } from './tumble.js';

export type Doing =
  | 'walk'
  /** At the edge of a street, looking both ways. */
  | 'kerb'
  /** Stopped for a while, doing whatever they do with their hands. */
  | 'linger'
  | 'chat'
  /** Standing or sitting where they belong. */
  | 'keep'
  /** With the player. */
  | 'talk'
  | 'flinch'
  | 'dodge'
  | 'thrown'
  | 'down'
  | 'rising'
  | 'fuming'
  /** After the player with their fists up: running, closing in, or waiting for a turn. */
  | 'hunt'
  | 'swing'
  | 'flee'
  /** In uniform, and wherever whoever sent them wants them. */
  | 'duty'
  /** Taken up with a horn. What they are doing about it is in `heed`. */
  | 'heed';

/** Somewhere to be: a post on the pavement, or where a story step put them. */
export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  /** Left out, the street. */
  readonly y?: number | undefined;
  readonly seated: boolean;
}

/** Where an officer has to be, and how fast. Rewritten by whoever sent them. */
export interface Duty {
  x: number;
  z: number;
  headingRad: number;
  paceMps: number;
}

export type Reaction = 'again' | 'bumped' | 'punched' | 'missed' | 'hitByCar' | 'hitByBike';
export type ReactionVoice = Pick<Voice, Reaction | 'drunk' | 'night'>;

export interface Walker {
  /** `null` for a passer-by. */
  readonly person: Person | null;
  readonly look: CharacterLook;
  readonly voice: ReactionVoice;
  readonly idle: Idle;
  readonly paceMps: number;
  /** 0..1, theirs for good: when they blink, how they sway, which side of the crowd they are. */
  readonly seed: number;
  staged: StagedPerson | null;
  spot: Spot | null;
  /** Only an officer has one. They come and go with the police, not with the crowd. */
  duty: Duty | null;
  /** The simple figure of a park or a pier that they stand in for. See `step-in.ts`. */
  readonly extra: Extra | null;
  /** At whatever the figure is at, and moving as it does. Not so once anything came between. */
  isInPlace: boolean;

  x: number;
  y: number;
  z: number;
  headingRad: number;
  /** Over the ground just now, for the legs. */
  speedMps: number;

  doing: Doing;
  /** Seconds left of it, where it has an end. */
  leftS: number;
  /** On the pavement graph: the corner behind and the corner ahead. -1 for neither. */
  from: number;
  to: number;
  linkKind: number;
  homeX: number;
  homeZ: number;
  rangeM: number;
  /** Looking at a phone while they walk. */
  distracted: boolean;

  partner: Walker | null;
  tumble: Tumble | null;
  hopVx: number;
  hopVz: number;
  hopS: number;
  readonly bout: Bout;
  hurtBy: Injury | null;
  /** Until they can be startled, bumped or stopped for a chat again. */
  startleCoolS: number;
  bumpCoolS: number;
  chatCoolS: number;
  greetCoolS: number;
  /** Has seen somebody they know, and has a hand up. */
  waveS: number;
  /** Their answer to something the player said, and for how much longer it shows. */
  signal: Answer | null;
  signalS: number;

  /** How annoyed the player's horn has made them, in seconds that run off by themselves. */
  noiseS: number;
  /** Has their head turned to the player, from further off than they would bother otherwise. */
  alertS: number;
  heed: Heed | null;

  /** Walls near them, and where they were looked up. */
  walls: readonly Blocker[];
  wallsX: number;
  wallsZ: number;
  wallsS: number;
  streetY: number;
  streetS: number;
  /** For noticing that they are getting nowhere. */
  stuckS: number;
  /** Up against something that will not step aside, for this long. */
  pressedS: number;
  /** Off the straight line because a wall is on it, which way, and for how long by now. */
  dodgeRad: number;
  dodgeS: number;
  /** Until they look where they are going again. */
  feelS: number;
  unseenS: number;
}

export function createWalker(
  who:
    | { readonly person: Person }
    | { readonly strangerSeed: number }
    | {
        readonly look: CharacterLook;
        readonly voice?: ReactionVoice;
        readonly extra?: Extra;
      },
  x: number,
  z: number,
  headingRad: number,
  random: () => number,
): Walker {
  const person = 'person' in who ? who.person : null;
  const extra = 'extra' in who ? (who.extra ?? null) : null;
  const seed = random();
  const haunt = person?.haunt;
  const strangerIdle: readonly Idle[] = ['phone', 'phone', 'hands-on-hips', 'plain', 'look-up'];
  return {
    person,
    look:
      'person' in who ? who.person.look : 'look' in who ? who.look : strangerLook(who.strangerSeed),
    voice: person?.voice ?? ('voice' in who ? who.voice : undefined) ?? STRANGER_VOICE,
    idle:
      extra !== null
        ? 'plain'
        : haunt === undefined
          ? (strangerIdle[Math.floor(seed * strangerIdle.length)] ?? 'plain')
          : haunt.kind === 'staged'
            ? 'plain'
            : haunt.idle,
    paceMps: haunt?.kind === 'stroll' ? haunt.paceMps : 1.15 + seed * 0.55,
    seed,
    staged: null,
    spot: null,
    duty: null,
    extra,
    isInPlace: extra !== null,
    x,
    y: 0,
    z,
    headingRad,
    speedMps: 0,
    doing: 'walk',
    leftS: 0,
    from: -1,
    to: -1,
    linkKind: 0,
    homeX: haunt?.kind === 'stroll' ? haunt.x : x,
    homeZ: haunt?.kind === 'stroll' ? haunt.z : z,
    rangeM: haunt?.kind === 'stroll' ? haunt.radiusM : 120,
    distracted: false,
    partner: null,
    tumble: null,
    hopVx: 0,
    hopVz: 0,
    hopS: 0,
    bout: createBout(seed, person?.mood ?? null),
    hurtBy: null,
    startleCoolS: 0,
    bumpCoolS: 0,
    chatCoolS: 5 + seed * 20,
    greetCoolS: 0,
    waveS: 0,
    signal: null,
    signalS: 0,
    noiseS: 0,
    alertS: 0,
    heed: null,
    walls: [],
    wallsX: Infinity,
    wallsZ: Infinity,
    wallsS: 0,
    streetY: 0,
    streetS: 0,
    stuckS: 0,
    pressedS: 0,
    dodgeRad: 0,
    dodgeS: 0,
    feelS: 0,
    unseenS: 0,
  };
}

/** Off their feet, or getting back on them. Nothing else can start until it is over. */
export function isFloored(walker: Walker): boolean {
  return walker.doing === 'thrown' || walker.doing === 'down' || walker.doing === 'rising';
}
