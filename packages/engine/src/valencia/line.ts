/**
 * The line in the middle of the street. Everybody waits their turn, looks, steps back, stands
 * about for a while telling the others, goes off along the pavement and gets in line again. The
 * player can be one of them. Only where everybody is: `stargazer.ts` gives them arms and legs.
 *
 * Metres of the plan: `v` runs down the street, and the line stands uphill of the telescope.
 */

export type Doing = 'waits' | 'looks' | 'marvels' | 'talks' | 'strolls';

/** Somebody on their feet. */
export interface Walker {
  u: number;
  v: number;
  /** The way they look, along the plan. */
  du: number;
  dv: number;
  /** Metres walked, for their legs. */
  walkedM: number;
  isWalking: boolean;
}

export interface Waiting extends Walker {
  doing: Doing;
  /** Seconds they have been doing it. */
  forS: number;
  /** Which way along their way off the street, while they stroll. */
  leg: number;
  /** Where they stand and talk. */
  spot: number;
  readonly talkS: number;
}

export interface Spot {
  readonly u: number;
  readonly v: number;
}

export interface LineRules {
  /** Where the eye goes to, and which way whoever looks is turned. */
  readonly eye: Spot;
  readonly first: Spot;
  readonly stepM: number;
  readonly marvel: Spot;
  readonly talk: readonly Spot[];
  /** Off to the pavement and back to the end of the line. */
  readonly round: readonly Spot[];
  /** What everybody looks at who has nothing else to look at. */
  readonly at: Spot;
}

export const LOOK_S = 5.4;
const MARVEL_S = 2.8;
export const WALK_MPS = 1.2;
/** The player may stand this far from their place before it is somebody else's. */
export const LOST_M = 2;
/** They are not made to wait for whoever is behind them, nor whoever is behind them for ever. */
const PATIENCE_S = 25;

/** The player, among the numbers of the others. */
const PLAYER = -1;

export interface Line {
  readonly people: readonly Waiting[];
  /** How many stand in it, the player with them. */
  readonly waiting: number;
  /** `null` while the player is not in it; `0` is whoever is next. */
  readonly place: number | null;
  /** Where the player should be standing now. */
  readonly playerSpot: Spot | null;
  /** The telescope is the player's. */
  readonly isPlayersTurn: boolean;
  /** Where somebody would join. */
  readonly end: Spot;
  join(): void;
  /** Out of the line, or away from the telescope. */
  leave(): void;
  step(deltaS: number, player: Spot | null): void;
}

/** Turns somebody that way, as quickly as people turn. */
export function face(one: Walker, du: number, dv: number, deltaS: number): void {
  const now = Math.atan2(one.du, one.dv);
  const want = Math.atan2(du, dv);
  const by = Math.atan2(Math.sin(want - now), Math.cos(want - now));
  const next = now + by * Math.min(1, deltaS * 6);
  one.du = Math.sin(next);
  one.dv = Math.cos(next);
}

/** @returns Whether they are there. */
export function go(one: Walker, to: Spot, deltaS: number, isBackwards = false): boolean {
  const [du, dv] = [to.u - one.u, to.v - one.v];
  const far = Math.hypot(du, dv);
  if (far < 0.03) {
    one.isWalking = false;
    return true;
  }
  const by = Math.min(far, WALK_MPS * deltaS * (isBackwards ? 0.6 : 1));
  one.u += (du / far) * by;
  one.v += (dv / far) * by;
  one.walkedM += isBackwards ? -by : by;
  one.isWalking = true;
  // A step to the side is taken looking the way they were.
  if (!isBackwards && far > 0.25) face(one, du, dv, deltaS);
  return false;
}

export function createLine(count: number, rules: LineRules): Line {
  const slotAt = (n: number): Spot => ({
    // From the side of whoever is next back to the middle, and nobody exactly behind anybody.
    u: rules.first.u * 0.5 ** n + (n === 0 ? 0 : Math.sin(n * 2.4) * 0.1),
    v: rules.first.v - n * rules.stepM,
  });
  /** How many are not in the line to begin with, but on their way round. */
  const away = Math.min(rules.talk.length, Math.max(0, count - 7));
  const line: number[] = [];
  const people: Waiting[] = Array.from({ length: count }, (_, n) => {
    const k = n - (count - away);
    const isAway = k >= 0;
    // Some are nearly back, or the line would be short until the first ones are.
    const leg = rules.round.length - 1 - k;
    const isBack = isAway && k < 3 && leg > 0;
    const spot = isAway && !isBack ? k : -1;
    const at = isBack ? rules.round[leg - 1] : isAway ? rules.talk[k] : slotAt(n);
    if (!isAway) line.push(n);
    return {
      ...(at ?? rules.marvel),
      du: 0,
      dv: 1,
      doing: isBack ? 'strolls' : isAway ? 'talks' : 'waits',
      forS: spot * 3,
      walkedM: 0,
      isWalking: false,
      leg: isBack ? leg : 0,
      spot,
      talkS: 11 + ((n * 5) % 7),
    };
  });
  /** Whoever is at the telescope, or on the way to it. */
  let viewer: number | null = null;
  let turnS = 0;
  let isThere = false;

  function start(one: Waiting, doing: Doing): void {
    one.doing = doing;
    one.forS = 0;
  }

  const freeSpot = (): number => {
    const taken = new Set(people.filter(({ doing }) => doing === 'talks').map(({ spot }) => spot));
    const free = rules.talk.findIndex((_, n) => !taken.has(n));
    return free < 0 ? 0 : free;
  };

  function act(one: Waiting, n: number, deltaS: number): void {
    one.forS += deltaS;
    switch (one.doing) {
      case 'waits': {
        const at = line.indexOf(n);
        const to = viewer === n ? rules.eye : slotAt(Math.max(0, at));
        const isIn = go(one, to, deltaS);
        if (!isIn) return;
        if (viewer !== n) face(one, rules.at.u - one.u + Math.sin(n) * 0.8, 1.6, deltaS);
        else {
          isThere = true;
          turnS = 0;
          start(one, 'looks');
        }
        return;
      }
      case 'looks':
        face(one, rules.at.u - one.u, 0.02, deltaS);
        if (one.forS < LOOK_S) return;
        start(one, 'marvels');
        return;
      case 'marvels': {
        const isBack = go(one, rules.marvel, deltaS, true);
        face(one, rules.at.u - one.u, rules.at.v - one.v, deltaS);
        if (isBack && viewer === n) viewer = null;
        if (one.forS < MARVEL_S) return;
        one.spot = freeSpot();
        start(one, 'talks');
        return;
      }
      case 'talks': {
        const to = rules.talk[one.spot] ?? rules.marvel;
        if (go(one, to, deltaS)) {
          const middle = rules.talk[(one.spot + 1) % rules.talk.length] ?? rules.at;
          face(one, middle.u - to.u, middle.v - to.v, deltaS);
        }
        if (one.forS < one.talkS) return;
        one.leg = 0;
        start(one, 'strolls');
        return;
      }
      case 'strolls': {
        const to = rules.round[one.leg];
        if (to !== undefined) {
          if (go(one, to, deltaS)) one.leg += 1;
          return;
        }
        line.push(n);
        start(one, 'waits');
      }
    }
  }

  return {
    people,
    get waiting() {
      return line.length;
    },
    get place() {
      const at = line.indexOf(PLAYER);
      return at < 0 ? null : at;
    },
    get playerSpot() {
      if (viewer === PLAYER) return rules.eye;
      const at = line.indexOf(PLAYER);
      return at < 0 ? null : slotAt(at);
    },
    get isPlayersTurn() {
      return viewer === PLAYER;
    },
    get end() {
      return slotAt(line.length);
    },
    join(): void {
      if (viewer !== PLAYER && !line.includes(PLAYER)) line.push(PLAYER);
    },
    leave(): void {
      if (viewer === PLAYER) viewer = null;
      const at = line.indexOf(PLAYER);
      if (at >= 0) line.splice(at, 1);
    },
    step(deltaS, player): void {
      if (viewer === null) {
        const next = line[0];
        const at = next === undefined ? null : next === PLAYER ? player : (people[next] ?? null);
        const first = slotAt(0);
        // Nobody goes up before they have got to the front.
        if (next !== undefined && at !== null && Math.hypot(at.u - first.u, at.v - first.v) < 0.6) {
          line.shift();
          viewer = next;
          isThere = false;
          turnS = 0;
        }
      } else if (viewer === PLAYER && !isThere) {
        turnS += deltaS;
        if (player !== null && Math.hypot(player.u - rules.eye.u, player.v - rules.eye.v) < 0.5)
          isThere = true;
        else if (turnS > PATIENCE_S) viewer = null;
      }
      people.forEach((one, n) => {
        act(one, n, deltaS);
      });
    },
  };
}
