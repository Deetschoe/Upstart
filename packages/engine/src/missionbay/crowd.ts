/**
 * The people of Mission Bay: scientists on their way to a lift, prams and dogs along the creek,
 * lunch on the lawn, and in the evening the fans round the arena. There are places for more of
 * them than there are bodies: whoever has a place near the player is given one, and those on a way
 * go by in the stretch of it that he is on. Up close the street puts full bodies in their stead.
 */

import { minutesOfDay } from '../career/day-dial.js';
import { FORE_L, FORE_R, HEAD as SNOUT, HIND_L, HIND_R, TAIL } from '../park/critter-bodies.js';
import { turnBetween } from '../park/parts.js';
import { createPuppets, type Puppet } from '../park/puppets.js';
import {
  createExtra,
  offerExtras,
  type Extra,
  type ExtraClothes,
  type ExtraDoing,
} from '../people/extras.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import { PARTS } from '../wharf/folk.js';
import type { Blocker } from '../world/blockers.js';
import { bodyOf, DECK_M, DOG_AT, DOGS, GEAR, HELD, SEAT_M } from './crowd-bodies.js';
import { isEvening, POSTS, TRAILS, WAYS, type Doing, type Kind, type Post } from './crowd-plan.js'; // prettier-ignore
import { lineOf, nearestTo, onLine } from './line.js';

/** How many of each there are: under way first, then those who have a place. */
const UNDER_WAY: Readonly<Partial<Record<Kind, number>>> = {
  scientist: 8,
  porter: 2,
  pram: 3,
  walker: 5,
  dog: DOGS.length,
  jogger: 5,
  scooter: 4,
  fan: 6,
  paddler: 3,
};
const IN_PLACE: Readonly<Partial<Record<Kind, number>>> = {
  scientist: 10,
  walker: 3,
  sitter: 11,
  fan: 14,
  angler: 3,
};
const PACE: Readonly<Partial<Record<Kind, number>>> = {
  scientist: 1.45,
  porter: 1,
  pram: 1.1,
  walker: 1.2,
  dog: 1.3,
  jogger: 2.9,
  scooter: 4.6,
  fan: 1.4,
  paddler: 1.35,
};
const SAYS: Readonly<Record<Doing, ExtraDoing>> = {
  talk: 'stand',
  look: 'look',
  cheer: 'dance',
  lunch: 'lounge',
  throw: 'throw',
  sit: 'sit',
  fish: 'look',
};

const SEEN_M = 140;
const LET_GO_M = 165;
const LIVELY_M = 40;
const TURNS = 4;
/** The stretch of a way that is peopled, half of it either side of the player. */
const STRETCH_M = 200;
const WAY_NEAR_M = 110;
const SORT_S = 0.7;
const WATER_Y = -0.35;
const [HEAD, ARM_L, ARM_R, LEG_L, LEG_R] = [1, 2, 3, 4, 5] as const;

interface Way {
  readonly trail: (typeof TRAILS)[number];
  readonly line: ReturnType<typeof lineOf>;
  /** Where the player is along it, and how far off. */
  s: number;
  awayM: number;
}

interface Somebody {
  readonly kind: Kind;
  readonly beat: number;
  readonly size: number;
  readonly side: number;
  /** Against the way of the line if it is less than nought; nought for those who stay. */
  readonly mps: number;
  readonly start: number;
  readonly dog: number;
  way: Way | null;
  post: Post | null;
  isShown: boolean;
  isSampled: boolean;
  y: number;
  aside: number;
  /** For the times that somebody kept him talking. */
  lateS: number;
  readonly extra: Extra;
}

export interface Crowd {
  readonly mesh: ReturnType<typeof createPuppets>['mesh'];
  readonly triangles: number;
  step(now: Readonly<Step>): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

export function* createCrowd(host: WorldHost): Building<Crowd> {
  const roll = dice(941);
  const made: Partial<Record<Kind, number>> = {};
  const clothes: ExtraClothes[] = [];
  const cast = [UNDER_WAY, IN_PLACE].flatMap((many, isPlaced) =>
    (Object.entries(many) as [Kind, number][]).flatMap(([kind, count]) =>
      Array.from({ length: count }, () => ({ kind, isPlaced: isPlaced === 1 })),
    ),
  );
  const bodies = cast.map(({ kind }) => {
    const n = made[kind] ?? 0;
    made[kind] = n + 1;
    return bodyOf(kind, n, roll, (wears) => clothes.push(wears));
  });
  yield;
  const puppets = createPuppets(host, 'mission-bay-crowd', [...bodies, ...DOGS]);
  yield;
  const people = cast.map(({ kind, isPlaced }, i): Somebody => {
    const size = 0.93 + roll() * 0.13;
    const beat = roll() * 20;
    return {
      kind,
      beat,
      size,
      side: 0.3 + roll() * 0.7,
      mps: isPlaced ? 0 : (PACE[kind] ?? 1) * (0.9 + roll() * 0.2) * (i % 2 === 0 ? 1 : -1),
      start: roll() * STRETCH_M,
      dog: kind === 'dog' ? bodies.length + cast.slice(0, i).filter((one) => one.kind === kind).length : -1, // prettier-ignore
      way: null,
      post: null,
      isShown: false,
      isSampled: false,
      y: 0,
      aside: 0,
      lateS: 0,
      extra: createExtra(
        {
          clothes: clothes[i]!,
          place: 'lab',
          isChild: false,
          isSeated: kind === 'sitter' || kind === 'paddler',
          doing: 'stand',
          size,
          // What they hold on to is made for these hands and no others.
          keepsFigure: kind === 'scooter' || kind === 'paddler' || kind === 'angler',
        },
        puppets.all[i]!,
      ),
    };
  });
  const withdraw = offerExtras(people.map(({ extra }) => extra));
  const ways = TRAILS.map((trail): Way => ({ trail, line: lineOf(trail.line), s: 0, awayM: Infinity })); // prettier-ignore
  yield;

  let sortS = 0;
  let turn = 0;
  let evening = false;
  const isOpen = ({ when }: Post): boolean => when === 'any' || (when === 'evening') === evening;
  const isUp = ({ kind }: Somebody): boolean => (kind === 'fan' ? evening : kind !== 'paddler' && kind !== 'pram' ? true : !evening); // prettier-ignore

  function sortWays(now: Readonly<Step>): void {
    const near = ways.filter(({ awayM }) => awayM < WAY_NEAR_M);
    let isMoved = false;
    for (const one of people) {
      if (one.mps === 0) continue;
      const goes = WAYS[one.kind] ?? [];
      const wants = near
        .filter(({ trail }) => goes.includes(trail.way))
        .map((way) => ({
          way,
          // Near by, not crowded already, and what he likes best.
          cost:
            way.awayM +
            people.filter((other) => other !== one && other.way === way).length * 9 +
            goes.indexOf(way.trail.way) * 12 -
            (way === one.way ? 45 : 0),
        }))
        .sort((a, b) => a.cost - b.cost)[0]?.way;
      if (wants === one.way) continue;
      // One at a time, and nobody who could be seen to vanish.
      const puppet = puppets.all[people.indexOf(one)]!;
      const away = Math.hypot(puppet.x - now.x, puppet.z - now.z);
      if (one.isShown && (isMoved || (away < 70 && wants !== undefined) || one.extra.isHeld))
        continue;
      if (one.isShown) isMoved = true;
      one.way = wants ?? null;
      one.isSampled = false;
    }
  }

  function sortPosts(now: Readonly<Step>): void {
    const free = people.filter((one) => one.mps === 0);
    for (const one of free) {
      const { post } = one;
      if (post === null || one.extra.isHeld) continue;
      if (Math.hypot(post.x - now.x, post.z - now.z) > LET_GO_M || !isOpen(post)) one.post = null;
    }
    const taken = new Set(free.map(({ post }) => post));
    const wanted = POSTS.filter((post) => !taken.has(post) && isOpen(post))
      .map((post) => ({ post, away: Math.hypot(post.x - now.x, post.z - now.z) }))
      .filter(({ away }) => away < SEEN_M)
      .sort((a, b) => a.away - b.away);
    for (const { post } of wanted) {
      const idle = free.filter((one) => one.post === null && one.kind === post.by);
      // The same place has the same person whenever that can be.
      const one = idle[Math.abs(Math.floor(post.x * 7 + post.z * 13)) % (idle.length || 1)];
      if (one === undefined) continue;
      one.post = post;
      one.isSampled = false;
    }
  }

  function limbs(one: Somebody, puppet: Puppet, t: number): void {
    const { swing, out } = puppet;
    swing.fill(0);
    out.fill(0);
    puppet.lean = 0;
    puppet.tilt = 0;
    const slow = Math.sin(t * 0.7 + one.beat);
    if (one.kind === 'paddler') {
      const p = t * 2.1 + one.beat;
      puppet.tilt = Math.sin(p) * 0.04;
      out[HELD] = Math.sin(p) * 0.42;
      swing[ARM_L] = 1.15 + Math.sin(p) * 0.35;
      swing[ARM_R] = 1.15 - Math.sin(p) * 0.35;
      return;
    }
    if (one.mps !== 0) {
      if (one.kind === 'scooter') {
        puppet.lean = 0.05;
        swing[ARM_L] = 0.72;
        swing[ARM_R] = 0.72;
        swing[LEG_L] = 0.2;
        swing[LEG_R] = -0.16;
        // The board stays flat under him.
        swing[GEAR] = -0.05;
        return;
      }
      const isJog = one.kind === 'jogger';
      const p = t * (isJog ? 9.4 : 5.6) + one.beat;
      const far = Math.sin(p) * (isJog ? 0.75 : 0.46);
      const pushes = one.kind === 'pram' || one.kind === 'porter';
      swing[LEG_L] = far;
      swing[LEG_R] = -far;
      swing[ARM_L] = pushes ? 0.78 : (isJog ? 0.55 : 0) - far * 0.8;
      swing[ARM_R] = pushes ? 0.78 : (isJog ? 0.55 : 0) + far * 0.8;
      if (one.kind === 'dog') swing[ARM_L] = 0.12;
      if (pushes) return;
      puppet.lean = isJog ? 0.12 : 0.03;
      puppet.y += Math.abs(Math.cos(p)) * (isJog ? 0.07 : 0.025);
      return;
    }
    switch (one.post?.doing) {
      case 'cheer': {
        // Up all together when it goes in, and nobody knows what to do with his hands between.
        const wave = Math.max(0, Math.sin(t * 0.42) - 0.35) * 1.5;
        const up = Math.min(1, wave * 1.6) * (0.75 + 0.25 * Math.sin(one.beat * 3));
        puppet.y += up * Math.abs(Math.sin(t * 7 + one.beat)) * 0.14;
        swing[ARM_R] = 0.35 + up * 2.45 + Math.sin(t * 6 + one.beat) * 0.2 * up;
        swing[ARM_L] = one.beat < 9 ? up * 2.6 : 0.25 + slow * 0.1;
        out[ARM_R] = up * 0.25;
        out[ARM_L] = up * -0.25;
        puppet.tilt = slow * 0.03;
        swing[HELD] = swing[ARM_R]!;
        out[HELD] = out[ARM_R]!;
        return;
      }
      case 'lunch':
        puppet.y -= 0.7;
        swing[LEG_L] = 1.1;
        swing[LEG_R] = 0.95 + slow * 0.08;
        swing[ARM_L] = one.beat < 10 ? -0.55 : 0.7;
        swing[ARM_R] = Math.max(-0.5, Math.sin(t * 0.9 + one.beat)) * 1.1;
        swing[HEAD] = slow * 0.14;
        return;
      case 'sit':
        puppet.y -= 0.3;
        swing[ARM_L] = 0.7 + slow * 0.12;
        swing[ARM_R] = 0.7 + Math.max(0, Math.sin(t * 1.7 + one.beat)) * 0.4;
        swing[HEAD] = slow * 0.1;
        return;
      case 'throw': {
        const p = (((t / 4 + (one.post.yaw > 0 ? 0 : 0.5)) % 1) + 1) % 1;
        const flick = p < 0.12 ? Math.sin((p / 0.12) * Math.PI) : 0;
        swing[ARM_R] = flick * 1.5 + (p > 0.85 ? (p - 0.85) * 8 : 0);
        out[ARM_R] = flick * -0.7;
        puppet.yaw += flick * 0.5;
        swing[LEG_L] = flick * 0.4;
        return;
      }
      case 'fish': {
        const pull = Math.max(0, Math.sin(t * 0.5 + one.beat) - 0.8) * 2;
        swing[ARM_L] = 0.75;
        swing[ARM_R] = 0.85 + pull;
        swing[HELD] = swing[ARM_R]!;
        return;
      }
      default: {
        // Talking is done with the hands, and by one of them at a time.
        const says = Math.sin(t * 0.31 + one.beat * 5) > 0.2 ? 1 : 0;
        swing[ARM_L] = 0.06 + slow * 0.05 + says * 0.5;
        swing[ARM_R] = 0.1 + says * (0.7 + Math.sin(t * 5 + one.beat) * 0.25);
        swing[HEAD] = says * Math.sin(t * 4.2 + one.beat) * 0.06;
        puppet.tilt = slow * 0.02;
      }
    }
  }

  function walkDog(one: Somebody, owner: Readonly<Puppet>, t: number): void {
    const dog = puppets.all[one.dog]!;
    const [sin, cos] = [Math.sin(owner.yaw), Math.cos(owner.yaw)];
    const [x, z] = [DOG_AT.x * one.size, DOG_AT.z * one.size];
    dog.x = owner.x + x * cos + z * sin;
    dog.z = owner.z - x * sin + z * cos;
    dog.y = one.y;
    dog.yaw = owner.yaw + Math.sin(t * 0.8 + one.beat) * 0.12;
    const p = t * 8.5 + one.beat;
    const far = one.extra.isHeld ? 0 : Math.sin(p) * 0.45;
    dog.swing.fill(0);
    dog.out.fill(0);
    dog.swing[FORE_L] = far;
    dog.swing[HIND_R] = far;
    dog.swing[FORE_R] = -far;
    dog.swing[HIND_L] = -far;
    // Whatever it is, it has to be smelled.
    dog.swing[SNOUT] = Math.max(0, Math.sin(t * 0.4 + one.beat)) * -0.5;
    dog.out[TAIL] = Math.sin(t * 14) * 0.45;
    puppets.pose(one.dog);
  }

  function report(one: Somebody, puppet: Readonly<Puppet>): void {
    const { extra } = one;
    extra.isShown = true;
    extra.x = puppet.x;
    extra.y = puppet.y + (one.kind === 'scooter' ? DECK_M * one.size : 0);
    extra.z = puppet.z;
    extra.floor = one.y;
    extra.yaw = puppet.yaw;
    extra.lean = puppet.lean;
    extra.tilt = puppet.tilt;
    extra.mps = Math.abs(one.mps);
    extra.place = one.way?.trail.place ?? one.post?.place ?? 'lab';
    if (one.post !== null) extra.doing = SAYS[one.post.doing];
    else if (one.kind === 'jogger') extra.doing = 'jog';
    else extra.doing = one.kind === 'scooter' ? 'ride' : one.kind === 'paddler' ? 'row' : 'walk';
  }

  const at = { x: 0, z: 0, yaw: 0 };
  /** Puts somebody where he is on his way by now. Nobody is there when that is past its end. */
  function goAlong(one: Somebody, puppet: Puppet, t: number, now: Readonly<Step>): boolean {
    const { way } = one;
    if (way === null) return false;
    const { line, trail } = way;
    const run = Math.min(STRETCH_M, line.longM);
    // A short way is walked from end to end; on a long one the stretch goes along with him.
    const middle = Math.min(line.longM - run / 2, Math.max(run / 2, way.s));
    const raw = one.start + one.mps * t - middle;
    const s = middle + ((((raw + run / 2) % run) + run) % run) - run / 2;
    const side = trail.halfM * one.side * (one.mps > 0 ? 1 : -1);
    onLine(line, s, side + one.aside, at);
    const isNear = Math.hypot(at.x - now.x, at.z - now.z) < 2.4 && !one.extra.isHeld;
    one.aside += ((isNear ? Math.sign(side) * 1.2 : 0) - one.aside) * Math.min(1, now.deltaS * 3);
    puppet.x = at.x;
    puppet.z = at.z;
    puppet.yaw = one.mps > 0 ? at.yaw : at.yaw + Math.PI;
    return true;
  }

  const boxes = people.map(() => ({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 }));

  function gone(one: Somebody, i: number): void {
    if (one.isShown) {
      puppets.hide(i);
      if (one.dog >= 0) puppets.hide(one.dog);
    }
    one.isShown = false;
    one.extra.isShown = false;
  }

  function step(now: Readonly<Step>): void {
    sortS -= now.deltaS;
    if (sortS <= 0) {
      sortS = SORT_S;
      evening = isEvening(minutesOfDay(now.skyMs));
      for (const way of ways) Object.assign(way, nearestTo(way.line, now.x, now.z));
      sortWays(now);
      sortPosts(now);
    }
    turn = (turn + 1) % TURNS;
    const look = now.camera.matrixWorld.elements;
    const eye = now.camera.position;
    people.forEach((one, i) => {
      const puppet = puppets.all[i]!;
      const { extra, post } = one;
      if (extra.isHeld) one.lateS += now.deltaS;
      const t = one.mps === 0 ? now.elapsedS : now.elapsedS - one.lateS;
      puppets.without(i, 0, PARTS, extra.isPlayed);
      if (!isUp(one) || (post === null && !goAlong(one, puppet, t, now))) {
        gone(one, i);
        return;
      }
      if (post !== null) [puppet.x, puppet.z, puppet.yaw] = [post.x, post.z, post.yaw];
      const [ex, ez] = [puppet.x - eye.x, puppet.z - eye.z];
      const away = Math.hypot(ex, ez);
      if (away > LET_GO_M) {
        gone(one, i);
        return;
      }
      const isBehind = ex * -look[8]! + ez * -look[10]! < -6;
      const isDue = i % TURNS === turn;
      if (one.isShown && !extra.isPlayed && (isBehind || away > LIVELY_M) && !isDue) return;
      if (!one.isSampled || (one.mps !== 0 && (isDue || away < 15))) {
        const floor = one.kind === 'paddler' ? WATER_Y - SEAT_M : host.groundAt(puppet.x, puppet.z); // prettier-ignore
        one.y = one.isSampled && one.isShown ? one.y + (floor - one.y) * 0.4 : floor;
        one.isSampled = true;
      }
      puppet.y = one.kind === 'paddler' ? one.y + Math.sin(t * 1.1 + one.beat) * 0.03 : one.y;
      puppet.size = one.size;
      limbs(one, puppet, t);
      if (post?.doing === 'talk') {
        const [px, pz] = [now.x - puppet.x, now.z - puppet.z];
        if (Math.hypot(px, pz) < 3) puppet.yaw += turnBetween(puppet.yaw, Math.atan2(px, pz)) * 0.8;
      }
      puppets.pose(i);
      if (one.dog >= 0) walkDog(one, puppet, t);
      one.isShown = true;
      report(one, puppet);
    });
    puppets.send();
  }

  return {
    mesh: puppets.mesh,
    triangles: puppets.triangles,
    step,
    collectBlockers(x, z, radiusM, out): void {
      people.forEach((one, i) => {
        // Whoever comes along steps aside; only those who stay are in the way.
        if (!one.isShown || one.extra.isPlayed || one.mps !== 0) return;
        const puppet = puppets.all[i]!;
        if (Math.hypot(puppet.x - x, puppet.z - z) > radiusM + 0.4) return;
        const box = boxes[i]!;
        box.minX = puppet.x - 0.24;
        box.maxX = puppet.x + 0.24;
        box.minZ = puppet.z - 0.24;
        box.maxZ = puppet.z + 0.24;
        box.maxY = puppet.y + 1.6;
        out.push(box);
      });
    },
    dispose(): void {
      withdraw();
      puppets.dispose();
    },
  };
}
