/**
 * A line that never ends: whoever gets to the front goes in, everybody behind moves up one after
 * the other, and somebody new walks up and stands at the back. Those who have been served come
 * out again, eat standing about, and go home.
 *
 * Only where everybody is. The line may bend round corners. Metres of the plan out in the street
 * (`creamery.ts`), and of the room indoors (`scoops-room.ts`).
 */

import { face, go, WALK_MPS, type Spot, type Walker } from './line.js';

export interface Turned extends Spot {
  /** What whoever stands there looks at. */
  readonly at: Spot;
}

/** How somebody new comes up to the line. */
export interface Way {
  readonly from: readonly Spot[];
  /** The last stretch is walked beside the line and not through it. */
  readonly beside?: number;
}

export interface QueueRules {
  /** From whoever is next back along the line, and on as far as it could ever get. */
  readonly path: readonly Spot[];
  readonly stepM: number;
  /** The line and whoever is on the way to it. */
  readonly people: number;
  /** How many stand in it to begin with. */
  readonly standing: number;
  readonly everyS: number;
  /** From the front of the line to where they are out of sight. */
  readonly goes: readonly Spot[];
  readonly ways: readonly Way[];
  /** Those who come out: from out of sight to the pavement, their places on it, and off. */
  readonly out?: {
    readonly people: number;
    readonly comes: readonly Spot[];
    readonly spots: readonly Turned[];
    readonly offs: readonly (readonly Spot[])[];
  };
}

export interface Queuer extends Walker {
  doing: 'comes' | 'waits' | 'goes';
  /** Metres of the line between them and the front. */
  atM: number;
  way: number;
  leg: number;
}

export interface Eater extends Walker {
  doing: 'inside' | 'comes' | 'eats' | 'leaves';
  forS: number;
  spot: number;
  /** Their way home. */
  route: readonly Spot[];
  leg: number;
}

export interface Queue {
  readonly people: readonly Queuer[];
  readonly eaters: readonly Eater[];
  /** How many stand in it. */
  readonly waiting: number;
  /** Whoever is next, once they are at the front. */
  readonly next: Queuer | null;
  /**
   * @param player Nobody comes out of thin air or goes into it where they would see it.
   * @param isHeld Nobody goes in for now: somebody is being let through.
   */
  step(deltaS: number, player: Spot, isHeld?: boolean): void;
}

/** Nobody starts before there is this much more than a place in front of them. */
const GAP = 1.24;
/** Between one who goes in and one who comes out, for a door that lets one through at a time. */
const DOOR_S = 2.6;
const NEAR_M = 22;

/** Where the line is `atM` from its front, and the way forward there. */
export function alongOf(path: readonly Spot[]): (atM: number) => Spot & { du: number; dv: number } {
  const legs = path.slice(1).map((to, n) => {
    const from = path[n] ?? to;
    const long = Math.hypot(to.u - from.u, to.v - from.v);
    return { from, long, du: (from.u - to.u) / long, dv: (from.v - to.v) / long };
  });
  return (atM) => {
    let left = Math.max(0, atM);
    for (const [n, { from, long, du, dv }] of legs.entries()) {
      if (left <= long || n === legs.length - 1) return { u: from.u - du * left, v: from.v - dv * left, du, dv }; // prettier-ignore
      left -= long;
    }
    return { u: 0, v: 0, du: 0, dv: 1 };
  };
}

const farOf = (a: Spot, b: Spot): number => Math.hypot(a.u - b.u, a.v - b.v);

export function createQueue(rules: QueueRules): Queue {
  const { path, stepM, everyS, goes, ways, out } = rules;
  const along = alongOf(path);
  const line: Queuer[] = [];
  const still = { du: 0, dv: 1, walkedM: 0, isWalking: false };

  const people = Array.from({ length: rules.people }, (_, n): Queuer => {
    const atM = n * stepM;
    const one: Queuer = { ...along(atM), walkedM: n * 0.4, isWalking: false, doing: 'waits', atM, way: 0, leg: 1 }; // prettier-ignore
    if (n < rules.standing) {
      line.push(one);
      return one;
    }
    // Some are on their way already, or nobody would come until the first ones have walked it.
    const share = (n - rules.standing + 1) / (rules.people - rules.standing + 1);
    one.doing = 'comes';
    one.way = n % ways.length;
    const from = ways[one.way]?.from ?? [];
    const [a, b] = [from[0] ?? one, from[1] ?? along(rules.standing * stepM)];
    one.u = a.u + (b.u - a.u) * share;
    one.v = a.v + (b.v - a.v) * share;
    return one;
  });
  const eaters = Array.from({ length: out?.people ?? 0 }, (_, n): Eater => {
    const spot = out?.spots[n];
    const isOut = spot !== undefined && n < (out?.people ?? 0) - 2;
    return { u: spot?.u ?? 0, v: spot?.v ?? 0, ...still, doing: isOut ? 'eats' : 'inside', forS: n * 4, spot: n, route: [], leg: 0 }; // prettier-ignore
  });

  let sinceInS = 0;
  let sinceOutS = 0;

  /** The farthest from the player: they are not to see where people come from. */
  const farthest = (of: readonly (Spot | undefined)[], player: Spot): number => {
    const away = of.map((one) => (one === undefined ? 0 : farOf(one, player)));
    return away.indexOf(Math.max(...away));
  };
  /** One corner after the other. @returns Whether that was the last. */
  function follow(one: Walker & { leg: number }, legs: readonly Spot[], deltaS: number): boolean {
    const to = legs[one.leg];
    if (to === undefined) return true;
    if (go(one, to, deltaS)) one.leg += 1;
    return one.leg >= legs.length;
  }

  function startOver(one: Queuer, player: Spot): void {
    one.doing = 'comes';
    one.way = farthest(ways.map(({ from }) => from[0]), player); // prettier-ignore
    one.leg = 1;
    const at = ways[one.way]?.from[0];
    if (at !== undefined) [one.u, one.v] = [at.u, at.v];
  }

  function come(one: Queuer, deltaS: number): void {
    const way = ways[one.way];
    if (way === undefined || !follow(one, way.from, deltaS)) return;
    const last = line.at(-1);
    const atM = last === undefined ? 0 : last.atM + stepM;
    const tail = along(atM);
    const isBeside = way.beside !== undefined && Math.abs(one.v - tail.v) > 0.3;
    go(one, isBeside ? { u: way.beside, v: tail.v } : tail, deltaS);
    if (farOf(one, tail) > 0.12) return;
    one.atM = atM;
    one.doing = 'waits';
    line.push(one);
  }

  function wait(one: Queuer, place: number, deltaS: number): void {
    const ahead = line[place - 1];
    const least = ahead === undefined ? 0 : ahead.atM + stepM;
    const goal = Math.max(place * stepM, least);
    if (!one.isWalking) one.isWalking = one.atM - goal > stepM * (GAP - 1) || (place === 0 && one.atM > 0.02); // prettier-ignore
    if (one.isWalking) {
      const by = Math.min(one.atM - goal, WALK_MPS * 0.75 * deltaS);
      one.atM -= Math.max(0, by);
      one.walkedM += Math.max(0, by);
      if (one.atM <= goal + 0.005) one.isWalking = false;
    }
    const n = people.indexOf(one);
    const { u, v, du, dv } = along(one.atM);
    // Nobody stands exactly behind anybody.
    const aside = Math.sin(n * 2.4) * 0.07;
    const settle = Math.min(1, deltaS * 4);
    one.u += (u + dv * aside - one.u) * settle;
    one.v += (v - du * aside - one.v) * settle;
    const glance = one.isWalking ? 0 : Math.sin(n * 2.1) * 0.5;
    face(one, du + dv * glance, dv - du * glance, deltaS);
  }

  function eat(one: Eater, n: number, deltaS: number, player: Spot): void {
    if (out === undefined) return;
    one.forS += deltaS;
    if (one.doing === 'inside') return;
    const spot = out.spots[one.spot];
    if (one.doing === 'comes') {
      if (!follow(one, out.comes, deltaS)) return;
      if (spot !== undefined && !go(one, spot, deltaS)) return;
      [one.doing, one.forS] = ['eats', 0];
    } else if (one.doing === 'eats') {
      if (spot !== undefined) face(one, spot.at.u - one.u, spot.at.v - one.v, deltaS);
      if (one.forS < 26 + ((n * 7) % 15)) return;
      one.route =
        out.offs[
          farthest(
            out.offs.map((legs) => legs.at(-1)),
            player,
          )
        ] ?? [];
      const away = one.route.map((at) => farOf(at, one));
      [one.doing, one.leg] = ['leaves', away.indexOf(Math.min(...away))];
    } else if (follow(one, one.route, deltaS)) {
      // Whoever came along with them sees them turn round and stroll back the other way.
      if (farOf(one, player) < NEAR_M && out.offs.length > 1) {
        const other = out.offs.find((legs) => legs.at(-1) !== one.route.at(-1)) ?? [];
        one.route = [...[...one.route].reverse(), ...other];
        one.leg = 1;
      } else [one.doing, one.forS, one.isWalking] = ['inside', 0, false];
    }
  }

  function comeOut(): void {
    if (out === undefined) return;
    const from = out.comes[0];
    const one = eaters.find(({ doing, forS }) => doing === 'inside' && forS > 3);
    const taken = new Set(eaters.filter(({ doing }) => doing !== 'inside' && doing !== 'leaves').map(({ spot }) => spot)); // prettier-ignore
    const spot = out.spots.findIndex((_, n) => !taken.has(n));
    if (one === undefined || from === undefined || spot < 0) return;
    Object.assign(one, { u: from.u, v: from.v, doing: 'comes', leg: 1, spot });
    const to = out.comes[1];
    if (to !== undefined) [one.du, one.dv] = [to.u - from.u, to.v - from.v];
    sinceOutS = 0;
  }

  const next = (): Queuer | null => {
    const [one] = line;
    return one !== undefined && one.atM < 0.03 ? one : null;
  };

  return {
    people,
    eaters,
    get waiting() {
      return line.length;
    },
    get next() {
      return next();
    },
    step(deltaS, player, isHeld = false): void {
      sinceInS += deltaS;
      sinceOutS += deltaS;
      const first = next();
      if (first !== null && !isHeld && sinceInS > everyS && sinceOutS > DOOR_S) {
        line.shift();
        first.doing = 'goes';
        first.leg = 0;
        sinceInS = 0;
      } else if (!isHeld && sinceInS > DOOR_S && sinceInS < everyS - 1 && sinceOutS > everyS * 0.8) comeOut(); // prettier-ignore
      for (const one of people) {
        if (one.doing === 'comes') come(one, deltaS);
        else if (one.doing === 'goes' && follow(one, goes, deltaS)) startOver(one, player);
      }
      line.forEach((one, place) => {
        wait(one, place, deltaS);
      });
      eaters.forEach((one, n) => {
        eat(one, n, deltaS, player);
      });
    },
  };
}
