/**
 * How wanted the player is: the stars, the clocks behind them, and the three ways it ends.
 *
 * Nothing in here knows a street, a car or a sound. Crimes and seconds go in, stars and endings
 * come out, so the whole of it can be tried in a test in the time it takes to say so.
 *
 * The clock only runs while the game does. The pause menu or a hidden tab stops it, and
 * neither helps the player nor costs them anything.
 */

/** What the police take an interest in. */
export type Crime =
  /** A car taken with somebody in it. */
  | 'carjacking'
  /** Somebody beaten until they stayed down. */
  | 'knockout'
  /** Somebody run over. */
  | 'runOver'
  /** Driven hard into a car with a driver. */
  | 'crash'
  /** Past the arch at the airport without having shown a pass. */
  | 'trespass'
  /** An officer, or their car. */
  | 'officer';

/** How it ended. */
export type Ending = 'away' | 'faded' | 'caught';

/**
 * `clear` is nobody looking. `called` is the time before the first car. `chase` is while they
 * have eyes on the player, or know where they are. `searching` is when they have lost them.
 */
export type Phase = 'clear' | 'called' | 'chase' | 'searching';

export const MOST_STARS = 4;
/** However bad it gets. Each is a car to steer and up to two people to send running. */
export const MOST_POLICE_CARS = 5;

export const WANTED = Object.freeze({
  /** From the first crime to the first car round the corner. */
  arriveS: 30,
  /** One crash is several bumps, and a brawl several people. They count once in this long. */
  crimeEveryS: 6,
  /** Hitting the police is quicker than that. */
  officerEveryS: 2.5,
  /** In their sight for this long, one star more. */
  climbS: 60,
  /** Out of sight for less than this is a lamp post. */
  blinkAfterS: 2,
  /** Out of sight for this long gets away, by stars. At four there is no such number. */
  loseS: Object.freeze([0, 20, 25, 32]),
  /** Nobody gets away before this, or the whole thing would be over at the first corner. */
  leastS: 120,
  /** They have other things to do. Not at four stars. */
  mostS: 300,
  /** At four stars, how long until something to stop a car lies in the road. */
  spikesS: 40,
  /** And how long until it is over, wherever the player has got to. */
  certainS: 90,
});

/** What is kept between visits. */
export interface WantedRecord {
  readonly stars: number;
  readonly sinceS: number;
}

export interface Wanted {
  readonly stars: number;
  readonly phase: Phase;
  /** Since the first star. */
  readonly sinceS: number;
  /** Since the police last saw the player, and `0` while they do. */
  readonly unseenS: number;
  /** Since the fourth star, `0` before it. */
  readonly atMostS: number;
  /** How much of getting away is done, `0`–`1`. */
  readonly lostShare: number;
  /** One star more, or nothing: it was the same crash, or there are four already. */
  report(crime: Crime): boolean;
  /** They have the player. Ends it, and says whether there was anything to end. */
  arrest(): boolean;
  /**
   * Time goes by. `isSeen` is whether anybody can see the player, which counts from the moment
   * somebody is there to look. Answers with how it ended in this step, if it did.
   */
  step(deltaS: number, isSeen: boolean): Ending | null;
  /** The number of stars went up in the last step by itself. */
  readonly hasClimbed: boolean;
  /** Forgets everything, without an ending: another world, another game. */
  clear(): void;
  save(): WantedRecord | null;
  restore(record: WantedRecord): void;
}

export function createWanted(): Wanted {
  let stars = 0;
  let sinceS = 0;
  let unseenS = 0;
  let seenS = 0;
  let atMostS = 0;
  let coolS = 0;
  let officerCoolS = 0;
  let hasClimbed = false;

  const clear = (): void => {
    stars = 0;
    sinceS = 0;
    unseenS = 0;
    seenS = 0;
    atMostS = 0;
    coolS = 0;
    officerCoolS = 0;
    hasClimbed = false;
  };

  const add = (): boolean => {
    if (stars >= MOST_STARS) return false;
    stars += 1;
    seenS = 0;
    return true;
  };

  /** Somebody who has not arrived has not lost anybody. */
  const hasArrived = (): boolean => sinceS >= WANTED.arriveS;

  return {
    get stars() {
      return stars;
    },
    get phase(): Phase {
      if (stars === 0) return 'clear';
      if (!hasArrived()) return 'called';
      return stars < MOST_STARS && unseenS > WANTED.blinkAfterS ? 'searching' : 'chase';
    },
    get sinceS() {
      return sinceS;
    },
    get unseenS() {
      return unseenS;
    },
    get atMostS() {
      return atMostS;
    },
    get lostShare() {
      const needsS = WANTED.loseS[stars] ?? 0;
      if (needsS === 0) return 0;
      return Math.min(1, unseenS / needsS, sinceS / WANTED.leastS);
    },
    get hasClimbed() {
      return hasClimbed;
    },

    report(crime): boolean {
      if (crime === 'officer') {
        if (officerCoolS > 0) return false;
        officerCoolS = WANTED.officerEveryS;
      } else {
        if (coolS > 0) return false;
        coolS = WANTED.crimeEveryS;
      }
      return add();
    },

    arrest(): boolean {
      if (stars === 0) return false;
      clear();
      return true;
    },

    step(deltaS, isSeen): Ending | null {
      hasClimbed = false;
      coolS = Math.max(0, coolS - deltaS);
      officerCoolS = Math.max(0, officerCoolS - deltaS);
      if (stars === 0) return null;
      sinceS += deltaS;
      if (stars === MOST_STARS) atMostS += deltaS;
      if (!hasArrived()) return null;
      if (isSeen) {
        unseenS = 0;
        seenS += deltaS;
        if (seenS >= WANTED.climbS) hasClimbed = add();
      } else {
        unseenS += deltaS;
      }
      if (stars === MOST_STARS) {
        if (atMostS < WANTED.certainS) return null;
        clear();
        return 'caught';
      }
      if (sinceS >= WANTED.mostS) {
        clear();
        return 'faded';
      }
      if (sinceS >= WANTED.leastS && unseenS >= (WANTED.loseS[stars] ?? 0)) {
        clear();
        return 'away';
      }
      return null;
    },

    clear,

    save: () => (stars === 0 ? null : { stars, sinceS }),

    restore(record): void {
      clear();
      stars = Math.max(0, Math.min(MOST_STARS, Math.floor(record.stars)));
      // Nobody is standing next to somebody who has just opened the page. They are on their way.
      sinceS = Math.max(0, Math.min(record.sinceS, WANTED.arriveS - 10));
    },
  };
}
