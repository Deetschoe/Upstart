/**
 * The people of the park. There are places for hundreds of them and bodies for sixty: whoever has
 * a place near the player is given a body, and those on a path go by in a stretch of it that
 * moves along with him, so the promenade is busy wherever he is on it.
 */

import {
  createExtra,
  offerExtras,
  type Extra,
  type ExtraClothes,
  type ExtraPlace,
} from '../people/extras.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import { lathe, strut } from '../sights/shapes.js';
import { buildVisitor, JOINTS, PARTS } from '../wharf/folk.js';
import type { Blocker } from '../world/blockers.js';
import type { Ring, Spot2 } from './park-plan.js';
import { paint, turnBetween, WOOD } from './parts.js';
import { raisePuppets, type Body, type Puppet, type Puppets } from './puppets.js';

export type Doing =
  | 'stand'
  | 'look'
  | 'tai-chi'
  | 'dance'
  | 'throw'
  | 'skate'
  | 'play'
  | 'sit'
  | 'lounge'
  | 'lie'
  | 'drum';

/** Somewhere that somebody is to be found. */
export interface Post {
  readonly x: number;
  readonly z: number;
  /** A floor that is not the ground. */
  readonly y?: number;
  readonly yaw: number;
  readonly doing: Doing;
  /** Not for every hour: some come for the music, and nobody has a picnic at night. */
  readonly when?: 'day' | 'music';
  /** Skaters go round this, thrown things go to it. */
  readonly round?: Spot2;
  /** What there is to talk about there, if not simply the park. */
  readonly place?: ExtraPlace;
}

/** A way that people take, by its middle. */
export interface Trail {
  readonly line: Ring;
  readonly isClosed: boolean;
  /** Half of what they keep to. */
  readonly halfM: number;
  /** No wheels on a footpath. */
  readonly hasWheels: boolean;
  readonly place?: ExtraPlace;
}

type Shape = 'upright' | 'seated' | 'drummer' | 'rider';
const COUNT: Readonly<Record<Shape, number>> = { upright: 32, seated: 16, drummer: 4, rider: 4 };
/** Of those upright, who are under way when there is a path near by. */
const WALKERS = 14;
const SEEN_M = 150;
const LET_GO_M = 175;
const LIVELY_M = 45;
const TURNS = 4;
/** The stretch of a path that is peopled, half of it either way. */
const WINDOW_M = 280;
const SORT_S = 0.6;

const [HEAD, ARM_L, ARM_R, LEG_L, LEG_R] = [1, 2, 3, 4, 5] as const;
/** And what he sits on or has between his knees, which stays when a full body takes his place. */
const HIPS = [...JOINTS.map(([x, y]) => [x, y, 0] as const), [0, 0, 0] as const];
/** How a rider sits over the ground, and behind the middle of the bicycle. */
const SADDLE = Object.freeze({ up: 0.12, back: 0.2 });

function bicycle(b: PlaceBuilder, hex: number): void {
  const frame = paint(hex);
  const tyre = paint(0x24262a);
  for (const z of [-0.52, 0.52])
    b.at(0, 0.34, z, 0, () => {
      for (let i = 0; i < 12; i += 1) {
        const [p, q] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
        strut(b, [0, Math.sin(p) * 0.32, Math.cos(p) * 0.32], [0, Math.sin(q) * 0.32, Math.cos(q) * 0.32], 0.045, tyre, 3); // prettier-ignore
      }
    });
  strut(b, [0, 0.34, -0.52], [0, 0.3, 0], 0.04, frame, 3);
  strut(b, [0, 0.3, 0], [0, 0.88, -0.18], 0.045, frame, 3);
  strut(b, [0, 0.3, 0], [0, 0.8, 0.38], 0.05, frame, 3);
  strut(b, [0, 0.8, -0.15], [0, 0.82, 0.38], 0.045, frame, 3);
  strut(b, [0, 0.34, 0.52], [0, 1.0, 0.36], 0.045, frame, 3);
  strut(b, [-0.24, 1.0, 0.38], [0.24, 1.0, 0.38], 0.04, tyre, 3);
  b.box(0, 0.88, -0.2, 0.13, 0.05, 0.24, tyre);
}

/** The drum he has between his knees. */
function drum(b: PlaceBuilder): void {
  lathe(b, 0, 0, 0.42, [[0.12, 0.02], [0.09, 0.26], [0.17, 0.5], [0.17, 0.6], [0, 0.6]], (ring) => (ring === 3 ? paint(0xeadfc8) : ring === 2 ? paint(0xb4482c) : WOOD), 8); // prettier-ignore
}

function bodyOf(shape: Shape, roll: () => number, wears: (clothes: ExtraClothes) => void): Body {
  const isRider = shape === 'rider';
  return {
    joints: HIPS,
    build(b, mark): void {
      const hex = isRider ? [0x2f6fa8, 0xc8372f, 0x2f7a5c, 0xe0a02c][Math.floor(roll() * 4)]! : 0;
      b.at(0, isRider ? SADDLE.up : 0, isRider ? -SADDLE.back : 0, 0, () => {
        const isSeated = shape === 'seated' || shape === 'drummer';
        wears(buildVisitor(b, roll, { size: 1, hasPhone: false, isSeated }, mark));
      });
      if (isRider) bicycle(b, hex);
      if (shape === 'drummer') drum(b);
      mark();
    },
  };
}

interface Somebody {
  readonly shape: Shape;
  readonly beat: number;
  readonly size: number;
  /** Where he is, for the others; `null` has no body to show. */
  post: Post | null;
  /** Under way: which side he keeps to, how fast, and at what point of the stretch he is. */
  readonly side: number;
  readonly mps: number;
  readonly start: number;
  readonly gait: 'walk' | 'jog' | 'skate' | 'ride';
  isWalking: boolean;
  isShown: boolean;
  y: number;
  sampled: boolean;
  aside: number;
  /** How far behind the others' his clock is, for the times that he was kept talking. */
  lateS: number;
  readonly extra: Extra;
}

interface Measured extends Trail {
  readonly at: readonly number[];
  readonly long: number;
}

function measured(trail: Trail): Measured {
  const line = trail.isClosed ? [...trail.line, trail.line[0]!] : trail.line;
  const at = [0];
  for (let i = 1; i < line.length; i += 1)
    at.push(at[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  return { ...trail, line, at, long: at[at.length - 1]! };
}

/** The point of a trail nearest to somewhere: how far along it, and how far off. */
function nearestOn(trail: Measured, x: number, z: number): { s: number; away: number } {
  let best = { s: 0, away: Infinity };
  for (let i = 0; i + 1 < trail.line.length; i += 1) {
    const [ax, az] = trail.line[i]!;
    const [bx, bz] = trail.line[i + 1]!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const away = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (away < best.away) best = { s: trail.at[i]! + Math.hypot(dx, dz) * t, away };
  }
  return best;
}

/** Rewritten by every call. */
const place = { x: 0, z: 0, yaw: 0 };
function along(trail: Measured, wanted: number, side: number): boolean {
  let s = wanted;
  if (trail.isClosed) s = ((s % trail.long) + trail.long) % trail.long;
  else if (s < 0 || s > trail.long) return false;
  let i = 0;
  while (i + 2 < trail.at.length && trail.at[i + 1]! < s) i += 1;
  const [ax, az] = trail.line[i]!;
  const [bx, bz] = trail.line[i + 1]!;
  const long = trail.at[i + 1]! - trail.at[i]! || 1;
  const t = (s - trail.at[i]!) / long;
  const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
  place.x = ax + (bx - ax) * t + uz * side;
  place.z = az + (bz - az) * t - ux * side;
  place.yaw = Math.atan2(ux, uz);
  return true;
}

export interface Folk {
  readonly puppets: Puppets;
  step(now: Readonly<Step>): void;
  /** Somebody with a dog, by number. `null` when he is not about. */
  walker(n: number): Readonly<Puppet> | null;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

export function* createFolk(
  host: WorldHost,
  posts: readonly Post[],
  trails: readonly Trail[],
  /** Whether the band is playing. */
  isMusic: (now: Readonly<Step>) => boolean,
  /** The mesh is called after it, and two lots of people may be about at once. */
  name = 'folk',
): Building<Folk> {
  const roll = dice(4242);
  const shapes = (Object.keys(COUNT) as Shape[]).flatMap((shape) =>
    Array.from({ length: COUNT[shape] }, () => shape),
  );
  const clothes: ExtraClothes[] = [];
  const bodies = shapes.map((shape) => bodyOf(shape, roll, (wears) => clothes.push(wears)));
  yield;
  const puppets = yield* raisePuppets(host, name, bodies);
  yield;
  const people = shapes.map((shape, i): Somebody => {
    const gait = shape === 'rider' ? 'ride' : i % 8 < 4 ? 'walk' : i % 8 < 6 ? 'jog' : 'skate';
    const beat = roll() * 20;
    const size = 0.93 + roll() * 0.14;
    return {
      shape,
      beat,
      size,
      post: null,
      side: roll(),
      mps: { walk: 1.25, jog: 2.9, skate: 4.1, ride: 5.4 }[gait] * (0.9 + roll() * 0.2) * (i % 2 === 0 ? 1 : -1), // prettier-ignore
      start: roll() * WINDOW_M,
      gait,
      isWalking: i < WALKERS || shape === 'rider',
      isShown: false,
      y: 0,
      sampled: false,
      aside: 0,
      lateS: 0,
      extra: createExtra(
        {
          clothes: clothes[i]!,
          place: 'park',
          isChild: false,
          isSeated: shape === 'seated' || shape === 'drummer',
          doing: 'stand',
          size,
        },
        puppets.all[i]!,
      ),
    };
  });
  const withdraw = offerExtras(people.map(({ extra }) => extra));
  const lines = trails.map(measured);
  const shapeOf = (doing: Doing): Shape =>
    doing === 'drum'
      ? 'drummer'
      : doing === 'sit' || doing === 'lounge' || doing === 'lie'
        ? 'seated'
        : 'upright';
  const lots = (Object.keys(COUNT) as Shape[]).map((shape) => ({
    shape,
    posts: posts.filter((post) => shapeOf(post.doing) === shape),
  }));
  yield;

  let sortS = 0;
  let trail: Measured | null = null;
  let mine = 0;
  let turn = 0;

  const isOpen = (post: Post, now: Readonly<Step>): boolean =>
    post.when === undefined || (post.when === 'day' ? !now.night : isMusic(now));

  function sort(now: Readonly<Step>): void {
    let best = 130;
    trail = null;
    for (const line of lines) {
      const near = nearestOn(line, now.x, now.z);
      if (near.away >= best) continue;
      best = near.away;
      trail = line;
      mine = near.s;
    }
    for (const { shape, posts: places } of lots) {
      const free = people.filter((one) => one.shape === shape && !one.isWalking);
      for (const one of free) {
        const { post } = one;
        if (post === null || one.extra.isHeld) continue;
        if (Math.hypot(post.x - now.x, post.z - now.z) > LET_GO_M || !isOpen(post, now))
          one.post = null;
      }
      const taken = new Set(free.map(({ post }) => post));
      // Whoever the others have come for is there first.
      const wanted = places
        .filter((post) => !taken.has(post) && isOpen(post, now))
        .map((post) => ({
          post,
          away: Math.hypot(post.x - now.x, post.z - now.z),
          rank: post.doing === 'play' ? 0 : 1,
        }))
        .filter(({ away }) => away < SEEN_M)
        .sort((one, other) => one.rank - other.rank || one.away - other.away);
      const idle = free.filter(({ post }) => post === null);
      for (const { post } of wanted) {
        if (idle.length === 0) break;
        // Each place has somebody of its own, or the same shirt would be the nearest everywhere.
        const whose = Math.abs(Math.floor(post.x * 7 + post.z * 13)) % idle.length;
        const [one] = idle.splice(whose, 1);
        one!.post = post;
        one!.sampled = false;
      }
    }
  }

  /** Tells the street where he is now and what he is up to. */
  function report(one: Somebody, puppet: Readonly<Puppet>): void {
    const { extra } = one;
    extra.isShown = one.isShown;
    if (!one.isShown) return;
    const isRider = one.shape === 'rider';
    const back = isRider ? SADDLE.back * one.size : 0;
    extra.x = puppet.x - Math.sin(puppet.yaw) * back;
    extra.y = puppet.y + (isRider ? SADDLE.up * one.size : 0);
    extra.z = puppet.z - Math.cos(puppet.yaw) * back;
    extra.floor = one.y;
    extra.yaw = puppet.yaw;
    extra.lean = puppet.lean;
    extra.tilt = puppet.tilt;
    if (one.isWalking) {
      extra.doing = one.gait;
      extra.mps = Math.abs(one.mps);
      extra.place = trail?.place ?? 'park';
    } else {
      extra.doing = one.post?.doing ?? 'stand';
      extra.mps = extra.doing === 'skate' ? 3.6 : 0;
      extra.place = one.post?.place ?? 'park';
    }
  }

  function limbs(one: Somebody, puppet: Puppet, t: number, dance: number): void {
    const { swing, out } = puppet;
    swing.fill(0);
    out.fill(0);
    puppet.lean = 0;
    puppet.tilt = 0;
    if (one.isWalking) {
      const mps = Math.abs(one.mps);
      if (one.gait === 'walk' || one.gait === 'jog') {
        const isJog = one.gait === 'jog';
        const p = t * (isJog ? 9.4 : 5.6) + one.beat;
        const far = Math.sin(p) * (isJog ? 0.75 : 0.46);
        swing[LEG_L] = far;
        swing[LEG_R] = -far;
        swing[ARM_L] = (isJog ? 0.55 : 0) - far * 0.8;
        swing[ARM_R] = (isJog ? 0.55 : 0) + far * 0.8;
        puppet.lean = isJog ? 0.12 : 0.03;
        puppet.y += Math.abs(Math.cos(p)) * (isJog ? 0.07 : 0.025);
      } else if (one.gait === 'skate') {
        const p = Math.sin(t * 3.1 + one.beat);
        puppet.lean = 0.24;
        puppet.tilt = p * 0.09;
        swing[LEG_L] = 0.15 + Math.max(0, -p) * -0.7;
        swing[LEG_R] = 0.15 + Math.max(0, p) * -0.7;
        out[LEG_L] = Math.max(0, -p) * 0.32;
        out[LEG_R] = -Math.max(0, p) * 0.32;
        swing[ARM_L] = p * 0.7;
        swing[ARM_R] = -p * 0.7;
      } else {
        const p = t * mps * 1.1 + one.beat;
        swing[LEG_L] = 0.62 + Math.sin(p) * 0.42;
        swing[LEG_R] = 0.62 - Math.sin(p) * 0.42;
        swing[ARM_L] = 1.02;
        swing[ARM_R] = 1.02;
      }
      return;
    }
    const doing = one.post?.doing ?? 'stand';
    const slow = Math.sin(t * 0.7 + one.beat);
    out[HEAD] = 0;
    swing[HEAD] = 0;
    switch (doing) {
      case 'dance': {
        const p = dance + one.beat;
        puppet.y += Math.abs(Math.sin(p)) * 0.07;
        puppet.yaw += Math.sin(p * 0.25) * 0.9;
        puppet.tilt = Math.sin(p) * 0.09;
        swing[ARM_L] = 1.6 + Math.sin(p) * 0.8;
        swing[ARM_R] = 1.6 + Math.cos(p) * 0.8;
        out[ARM_L] = 0.35;
        out[ARM_R] = -0.35;
        swing[LEG_L] = Math.sin(p) * 0.35;
        swing[LEG_R] = -Math.sin(p) * 0.35;
        return;
      }
      case 'skate': {
        const p = Math.sin(t * 2.7 + one.beat);
        puppet.lean = 0.2;
        puppet.tilt = 0.12 + p * 0.06;
        swing[LEG_L] = Math.max(0, -p) * -0.7;
        swing[LEG_R] = Math.max(0, p) * -0.7;
        out[ARM_L] = 0.7 + p * 0.3;
        out[ARM_R] = -0.7 + p * 0.3;
        return;
      }
      case 'throw': {
        // The disc is in the air for the half of it that he waits.
        const p = ((t / 4 + (one.post?.yaw ?? 0) / (Math.PI * 2)) % 1 + 1) % 1; // prettier-ignore
        const flick = p < 0.12 ? Math.sin((p / 0.12) * Math.PI) : 0;
        swing[ARM_R] = flick * 1.5 + (p > 0.85 ? (p - 0.85) * 8 : 0);
        out[ARM_R] = flick * -0.7;
        puppet.yaw += flick * 0.5;
        swing[LEG_L] = flick * 0.4;
        return;
      }
      case 'play':
        // Something of brass, held up in both hands.
        swing[ARM_L] = 1.35;
        swing[ARM_R] = 1.35 + Math.sin(dance * 2) * 0.05;
        out[ARM_L] = -0.35;
        out[ARM_R] = 0.35;
        puppet.tilt = Math.sin(dance * 0.5 + one.beat * 0.1) * 0.04;
        return;
      case 'drum': {
        const p = dance * 2;
        swing[ARM_L] = 0.75 + Math.max(0, Math.sin(p)) * 0.5;
        swing[ARM_R] = 0.75 + Math.max(0, -Math.sin(p + one.beat * 0.05)) * 0.5;
        out[ARM_L] = -0.25;
        out[ARM_R] = 0.25;
        swing[HEAD] = Math.sin(dance) * 0.12;
        return;
      }
      case 'lie':
        puppet.lean = -1.36;
        puppet.y += 0.03;
        swing[LEG_R] = 0.2 + slow * 0.12;
        swing[ARM_L] = -0.2;
        swing[ARM_R] = 2.7;
        return;
      case 'lounge':
        // On the grass: his legs before him, and his hands behind.
        puppet.y -= 0.7;
        swing[LEG_L] = 1.1;
        swing[LEG_R] = 0.95 + slow * 0.08;
        swing[ARM_L] = one.beat < 10 ? -0.55 : 0.7;
        swing[ARM_R] = Math.max(-0.5, Math.sin(t * 0.9 + one.beat)) * 1.1;
        swing[HEAD] = slow * 0.14;
        return;
      case 'sit':
        swing[ARM_L] = 0.7 + slow * 0.12;
        swing[ARM_R] = 0.7 + Math.max(0, Math.sin(t * 1.7 + one.beat)) * 0.4;
        swing[HEAD] = slow * 0.1;
        return;
      case 'tai-chi': {
        // Very slowly from one side to the other, with the hands going round something large.
        const p = t * 0.45 + (one.post?.yaw ?? 0);
        const [side, push] = [Math.sin(p), Math.cos(p)];
        puppet.tilt = side * 0.07;
        puppet.yaw += side * 0.5;
        puppet.y -= 0.03 + Math.abs(side) * 0.03;
        swing[ARM_L] = 1.15 + push * 0.45;
        swing[ARM_R] = 1.15 - push * 0.45;
        out[ARM_L] = 0.25 + side * 0.35;
        out[ARM_R] = -0.25 + side * 0.35;
        out[LEG_L] = 0.22;
        out[LEG_R] = -0.22;
        return;
      }
      case 'look':
      case 'stand':
        swing[ARM_L] = 0.06 + slow * 0.05;
        swing[ARM_R] = 0.1 + Math.max(0, Math.sin(t * 0.43 + one.beat)) * 0.9;
        puppet.tilt = slow * 0.02;
        puppet.yaw += Math.sin(t * 0.23 + one.beat) * 0.3;
    }
  }

  const blockers = people.map((): Blocker & { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number } => ({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 })); // prettier-ignore

  return {
    puppets,
    walker(n): Readonly<Puppet> | null {
      const i = n * 8 + 1;
      const one = people[i];
      return one?.isShown === true && one.isWalking ? puppets.all[i]! : null;
    },
    collectBlockers(x, z, radiusM, out): void {
      people.forEach((one, i) => {
        const puppet = puppets.all[i]!;
        // Whoever comes along steps out of the way, and only those who stay are in it.
        if (!one.isShown || one.extra.isPlayed || one.isWalking || one.post?.doing === 'skate')
          return;
        if (Math.hypot(puppet.x - x, puppet.z - z) > radiusM + 0.4) return;
        const box = blockers[i]!;
        const half = one.post?.doing === 'lie' ? 0.45 : 0.24;
        box.minX = puppet.x - half;
        box.maxX = puppet.x + half;
        box.minZ = puppet.z - half;
        box.maxZ = puppet.z + half;
        box.maxY = puppet.y + 1.6;
        out.push(box);
      });
    },
    dispose(): void {
      withdraw();
      puppets.dispose();
    },
    step(now): void {
      sortS -= now.deltaS;
      if (sortS <= 0) {
        sortS = SORT_S;
        sort(now);
      } else if (trail !== null) mine = nearestOn(trail, now.x, now.z).s;
      turn = (turn + 1) % TURNS;
      const clock = now.elapsedS;
      const dance = clock * (Math.PI / 0.54);
      const look = now.camera.matrixWorld.elements;
      const eye = now.camera.position;
      const about = now.night ? 0.35 : 1;
      people.forEach((one, i) => {
        const puppet = puppets.all[i]!;
        const { extra } = one;
        if (extra.isHeld) one.lateS += now.deltaS;
        // Things that are thrown keep to everybody's clock, or nobody would catch them.
        const t = one.isWalking || one.post?.doing === 'skate' ? clock - one.lateS : clock;
        puppets.without(i, 0, PARTS, extra.isPlayed);
        let isThere = false;
        if (one.isWalking) {
          const line: Measured | null = trail;
          if (
            line !== null &&
            (line.hasWheels || one.gait === 'walk' || one.gait === 'jog') &&
            one.side < about
          ) {
            // prettier-ignore
            const run = Math.min(WINDOW_M, line.isClosed ? line.long : WINDOW_M);
            const raw = one.start + one.mps * t - mine;
            const s = mine + ((((raw + run / 2) % run) + run) % run) - run / 2;
            const share = one.gait === 'walk' ? 0.72 + 0.28 * one.side : one.gait === 'jog' ? 0.66 : one.gait === 'skate' ? 0.38 : 0.2; // prettier-ignore
            const side = line.halfM * share * (one.mps > 0 ? -1 : 1);
            isThere = along(line, s, side + one.aside);
            if (isThere) {
              const [dx, dz] = [place.x - now.x, place.z - now.z];
              const away = Math.hypot(dx, dz);
              // A step to the side for somebody who stands in the way.
              const wanted = away < 2.4 && !extra.isHeld ? (side > 0 ? 1.3 : -1.3) : 0;
              one.aside += (wanted - one.aside) * Math.min(1, now.deltaS * 3);
              puppet.x = place.x;
              puppet.z = place.z;
              puppet.yaw = one.mps > 0 ? place.yaw : place.yaw + Math.PI;
            }
          }
        } else if (one.post !== null) {
          const { post } = one;
          isThere = true;
          puppet.x = post.x;
          puppet.z = post.z;
          puppet.yaw = post.yaw;
          if (post.doing === 'skate' && post.round !== undefined) {
            const radius = Math.hypot(post.x - post.round[0], post.z - post.round[1]);
            const a = post.yaw + (t * 3.6) / Math.max(3, radius);
            puppet.x = post.round[0] + Math.sin(a) * radius;
            puppet.z = post.round[1] + Math.cos(a) * radius;
            puppet.yaw = a + Math.PI / 2;
          }
        }
        if (!isThere) {
          if (one.isShown) puppets.hide(i);
          one.isShown = false;
          extra.isShown = false;
          return;
        }
        const [ex, ez] = [puppet.x - eye.x, puppet.z - eye.z];
        const away = Math.hypot(ex, ez);
        const isBehind = ex * -look[8]! + ez * -look[10]! < -6;
        const isDue = i % TURNS === turn;
        if (one.isShown && !extra.isPlayed && (isBehind || away > LIVELY_M) && !isDue) return;
        if (
          !one.sampled ||
          (one.isWalking && (isDue || away < 15)) ||
          one.post?.doing === 'skate'
        ) {
          const floor = one.post?.y ?? host.groundAt(puppet.x, puppet.z);
          one.y = one.sampled && one.isShown ? one.y + (floor - one.y) * 0.4 : floor;
          one.sampled = true;
        }
        puppet.y = one.y;
        puppet.size = one.size;
        limbs(one, puppet, t, dance);
        // Those who only stand about turn to somebody who comes up to them.
        if (one.post?.doing === 'stand') {
          const [px, pz] = [now.x - puppet.x, now.z - puppet.z];
          if (Math.hypot(px, pz) < 3.5)
            puppet.yaw += turnBetween(puppet.yaw, Math.atan2(px, pz)) * 0.8;
        }
        // Benches, chairs and boxes are all of a height.
        if (one.post?.doing === 'sit') puppet.y -= 0.3;
        // And the drummers' log is a little lower.
        if (one.post?.doing === 'drum') puppet.y -= 0.38;
        puppets.pose(i);
        one.isShown = true;
        report(one, puppet);
      });
      puppets.send();
    },
  };
}
