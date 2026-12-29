/**
 * What the bison want. Each has a few plain needs (to eat, to lie down and chew, to rid itself of
 * an itch, to be near the others) and does what presses most, so that the herd spreads over the
 * paddock, lies down and gets up again all day without anybody telling it to.
 *
 * No three in here: they are drawn from what these say, in bison.ts.
 */

import type { Spot2 } from './park-plan.js';

export type Act = 'graze' | 'walk' | 'stand' | 'lie' | 'wallow' | 'scratch' | 'come' | 'eat';
export type Kind = 'bull' | 'cow' | 'calf';

export interface Bison {
  readonly id: number;
  readonly kind: Kind;
  /** Of a bull's size. */
  readonly size: number;
  x: number;
  z: number;
  yaw: number;
  mps: number;
  act: Act;
  actS: number;
  leftS: number;
  /** All of them 0..1, and the higher the worse. */
  hungry: number;
  tired: number;
  itchy: number;
  toX: number;
  toZ: number;
  /** What it does once it is there. */
  then: Act;
}

export interface Hay {
  readonly x: number;
  readonly z: number;
  /** How much of it is left, seconds of eating. */
  leftS: number;
}

export interface Herd {
  readonly all: readonly Bison[];
  readonly hay: Hay | null;
  step(deltaS: number, isNight: boolean): void;
  /** Somebody whistles: whoever is near and awake looks up and comes to see. How many do. */
  call(x: number, z: number): number;
  feed(x: number, z: number): void;
}

export interface Pasture {
  /** Inside the fence, and how far from it. */
  isIn(x: number, z: number, marginM: number): boolean;
  /** Where the herd belongs. */
  readonly middle: Spot2;
  readonly spreadM: number;
  /** The bare hollow of dust that they roll in, and the post that they rub on. */
  readonly dust: Spot2;
  readonly post: Spot2;
}

const KINDS: readonly Kind[] = ['bull', 'cow', 'cow', 'calf', 'cow', 'bull', 'cow', 'calf', 'cow', 'cow']; // prettier-ignore
const SIZE: Readonly<Record<Kind, number>> = { bull: 1, cow: 0.86, calf: 0.52 };
const LASTS_S: Readonly<Record<Act, readonly [number, number]>> = {
  graze: [9, 26],
  walk: [60, 60],
  stand: [3, 9],
  lie: [40, 110],
  wallow: [7, 12],
  scratch: [6, 11],
  come: [40, 40],
  eat: [30, 60],
};
const WALK_MPS = 0.85;
const COME_MPS = 1.7;
/** Of their own length: no nearer to one another than this. */
const APART_M = 2.7;

const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from)); // prettier-ignore

export function createHerd(pasture: Pasture, roll: () => number): Herd {
  const { middle, spreadM, dust, post } = pasture;
  const within = (tries = 12): Spot2 => {
    for (let i = 0; i < tries; i += 1) {
      const [a, r] = [roll() * Math.PI * 2, Math.sqrt(roll()) * spreadM];
      const [x, z] = [middle[0] + Math.sin(a) * r, middle[1] + Math.cos(a) * r];
      if (pasture.isIn(x, z, 6)) return [x, z];
    }
    return middle;
  };
  const all = KINDS.map((kind, id): Bison => {
    const [x, z] = within();
    const bison: Bison = { id, kind, size: SIZE[kind] * (0.95 + roll() * 0.1), x, z, yaw: roll() * 6.28, mps: 0, act: 'graze', actS: 0, leftS: 2 + roll() * 14, hungry: roll(), tired: roll() * 0.7, itchy: roll() * 0.6, toX: x, toZ: z, then: 'graze' }; // prettier-ignore
    return bison;
  });
  let hay: Hay | null = null;

  function begin(one: Bison, act: Act): void {
    const [from, to] = LASTS_S[act];
    one.act = act;
    one.actS = 0;
    one.leftS = from + roll() * (to - from);
  }
  function send(one: Bison, x: number, z: number, then: Act, act: Act = 'walk'): void {
    one.toX = x;
    one.toZ = z;
    one.then = then;
    begin(one, act);
  }
  const isFree = (act: Act): boolean => !all.some((one) => one.act === act || (one.act === 'walk' && one.then === act)); // prettier-ignore

  function choose(one: Bison, isNight: boolean): void {
    if (one.tired > (isNight ? 0.3 : 0.85)) return begin(one, 'lie');
    if (one.itchy > 0.8 && one.kind !== 'calf') {
      if (one.id % 2 === 0 && isFree('wallow')) return send(one, dust[0], dust[1], 'wallow');
      if (isFree('scratch')) return send(one, post[0] + 1.3, post[1], 'scratch');
    }
    if (one.kind === 'calf') {
      // Never far from its mother, who is the one before it.
      const cow = all[one.id - 1]!;
      if (Math.hypot(cow.x - one.x, cow.z - one.z) > 7)
        return send(one, cow.x + 2.6, cow.z + 1, 'graze');
    }
    const away = Math.hypot(one.x - middle[0], one.z - middle[1]);
    if (away > spreadM || (one.act === 'graze' && roll() < 0.4)) {
      const [x, z] = away > spreadM ? within() : near(one);
      return send(one, x, z, 'graze');
    }
    begin(one, one.act === 'graze' && roll() < 0.35 ? 'stand' : 'graze');
  }
  function near(one: Bison): Spot2 {
    const [a, r] = [one.yaw + (roll() - 0.5) * 2, 5 + roll() * 12];
    const spot: Spot2 = [one.x + Math.sin(a) * r, one.z + Math.cos(a) * r];
    return pasture.isIn(spot[0], spot[1], 5) ? spot : within();
  }

  function go(one: Bison, deltaS: number): void {
    const [dx, dz] = [one.toX - one.x, one.toZ - one.z];
    const away = Math.hypot(dx, dz);
    const top = (one.act === 'come' ? COME_MPS : WALK_MPS) * (one.kind === 'calf' ? 1.25 : 1);
    if (away < (one.then === 'eat' ? 1.7 + (one.id % 3) * 0.5 : 0.6)) {
      begin(one, one.then);
      return;
    }
    const turn = turnTo(one.yaw, Math.atan2(dx, dz));
    one.yaw += Math.max(-0.9, Math.min(0.9, turn * 1.5)) * deltaS;
    const wanted = Math.abs(turn) > 1 ? top * 0.25 : top;
    one.mps += (wanted - one.mps) * Math.min(1, deltaS * 1.6);
  }

  return {
    all,
    get hay() {
      return hay;
    },
    step(deltaS, isNight): void {
      if (hay !== null && hay.leftS <= 0) {
        hay = null;
        for (const one of all) if (one.act === 'eat') begin(one, 'stand');
      }
      for (const one of all) {
        one.actS += deltaS;
        one.leftS -= deltaS;
        const eats = one.act === 'graze' || one.act === 'eat';
        one.hungry = Math.min(1, Math.max(0, one.hungry + (eats ? -0.02 : 0.004) * deltaS));
        one.tired = Math.min(1, Math.max(0, one.tired + (one.act === 'lie' ? -0.012 : 0.0045) * deltaS)); // prettier-ignore
        const rubs = one.act === 'wallow' || one.act === 'scratch';
        one.itchy = Math.min(1, Math.max(0, one.itchy + (rubs ? -0.12 : 0.004) * deltaS));
        if (one.act === 'eat' && hay !== null) hay.leftS -= deltaS;
        if (one.act === 'walk' || one.act === 'come') go(one, deltaS);
        else one.mps = Math.max(0, one.mps - deltaS * 2);
        // It grazes on a step at a time.
        const step = one.act === 'graze' && one.actS % 7 > 5.6 ? 0.22 : one.mps;
        let [x, z] = [one.x + Math.sin(one.yaw) * step * deltaS, one.z + Math.cos(one.yaw) * step * deltaS]; // prettier-ignore
        for (const other of all) {
          if (other === one) continue;
          const [dx, dz] = [x - other.x, z - other.z];
          const away = Math.hypot(dx, dz) || 0.01;
          const least = APART_M * ((one.size + other.size) / 2);
          if (away >= least || one.act === 'lie') continue;
          // Whoever is under way goes round, and so does the lesser of two who stand.
          const push = Math.min(least - away, deltaS * 0.7);
          x += (dx / away) * push - (dz / away) * push * 0.6;
          z += (dz / away) * push + (dx / away) * push * 0.6;
        }
        if (pasture.isIn(x, z, 1.6)) {
          one.x = x;
          one.z = z;
        } else if (one.act === 'walk' || one.act === 'come') begin(one, 'stand');
        if (one.leftS <= 0) choose(one, isNight);
      }
    },
    call(x, z): number {
      let count = 0;
      for (const one of all) {
        const away = Math.hypot(one.x - x, one.z - z);
        if (away > 75 || one.act === 'lie' || count >= 4) continue;
        count += 1;
        send(one, x + (count - 2.5) * 2.4, z, 'stand', 'come');
      }
      return count;
    },
    feed(x, z): void {
      hay = { x, z, leftS: 70 };
      let count = 0;
      for (const one of [...all].sort(
        (p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z),
      )) {
        // prettier-ignore
        if (count >= 4 || Math.hypot(one.x - x, one.z - z) > 90) break;
        count += 1;
        send(one, x, z, 'eat', 'come');
      }
    },
  };
}
