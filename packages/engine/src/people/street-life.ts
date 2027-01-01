/**
 * Who is about, and what they do: the whole crowd as rules, without a picture.
 *
 * Only the people near the player exist. They are made round a corner, behind the camera or far
 * down the street, and unmade the same way, so the pavement always seems to have been this busy.
 */

import type { CharacterLook } from '../character/look.js';
import { isByFreeway } from '../outer/freeways.js';
import { pushOut, wallAhead } from '../world/blockers.js';
import type { StagedPerson, WorldKind, WorldPose } from '../runtime/world-layer.js';
import type { Honk } from '../vehicle/horn.js';
import type { Blocker } from '../world/blockers.js';
import type { PersonId } from './cast-ids.js';
import { CAST, personById } from './cast.js';
import { OVERHEARD } from './chatter.js';
import { dodgeSide, isStruck, type Ride } from './danger.js';
import { extraVoice } from './extra-lines.js';
import { lookOf } from './extra-look.js';
import { isBound } from './extra-pose.js';
import type { Extra } from './extras.js';
import { createBrawl, isCommitted, isFighting, isProtected, isTimid } from './fight.js';
import { createHeeds, type Heard } from './heed.js';
import { leftCars, type LeftCar, type Passing } from './presence.js';
import type { Injury } from './talk.js';
import { startTumble, stepTumble } from './tumble.js';
import { createWalker, isFloored, type Reaction, type Walker } from './walker.js';
import { PAVEMENT, STREET, chooseLink, createMissionWalks, type Walks } from './walks.js';

/** One punch, the last one it took, or a car. */
export type Harm = 'punched' | 'beaten' | Exclude<Injury, 'punch'>;

export interface StreetHost {
  streetAt(x: number, z: number): number;
  groundAt(x: number, z: number): number;
  isRoad(x: number, z: number): boolean | null;
  footprintsNear(x: number, z: number, radiusM: number): readonly Blocker[];
  /** What the traffic is doing, for anybody about to step into it. */
  cars(): readonly Passing[];
  say(who: Walker, text: string, loud: boolean): void;
  /** Somebody was run into by the player, at this speed. */
  struck(who: Walker, by: Injury, speedMps: number): void;
  /** Somebody's fist has reached the player. */
  hitPlayer(who: Walker, amount: number): void;
  /** Somebody who was thrown has come down. */
  landed(who: Walker, speedMps: number): void;
  /** The player walked into somebody, not hard. */
  bumped?(who: Walker): void;
  /** The player hurt somebody on purpose or by driving into them, for whoever keeps the law. */
  harmed?(who: Walker, how: Harm, speedMps: number): void;
  readonly random: () => number;
}

/** Rewritten by the caller every frame. */
export interface StreetView {
  world: WorldKind;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  speedMps: number;
  onFoot: boolean;
  ride: Ride | null;
  cameraX: number;
  cameraZ: number;
  forwardX: number;
  forwardZ: number;
  /** A glance behind. Whoever it puts out of sight is not to be forgotten for it. */
  lookBack: boolean;
  night: number;
  /** A panel is up: nobody starts anything. */
  held: boolean;
  /** In a room, only the staged people of that room are about. */
  inRoom: ((x: number, z: number) => boolean) | null;
}

export interface StreetLife {
  /** Everybody there is. Those a room hides are in here, standing still. */
  readonly walkers: readonly Walker[];
  update(deltaS: number, view: StreetView): void;
  /** The staged list, exactly. Cheap to call with the same array again. */
  stage(people: readonly StagedPerson[]): void;
  /** Named people who are somewhere else just now. */
  exclude(ids: ReadonlySet<PersonId>): void;
  startTalk(who: Walker): void;
  endTalk(who: Walker): void;
  /** Who is in the way of it. It lands a moment later, when the fist does. */
  punch(x: number, z: number, headingRad: number): Walker | null;
  /**
   * They have a reason to come after the player: false when they are the sort who runs, or are
   * needed where they are.
   */
  provoke(who: Walker): boolean;
  /** Puts somebody new on the street, out of a car the player has taken, and provokes them. */
  eject(x: number, z: number, headingRad: number, look?: CharacterLook): Walker;
  /** Puts an officer on the street. They stand where they are until their duty says otherwise. */
  deploy(x: number, z: number, headingRad: number, look: CharacterLook): Walker;
  /** Puts somebody in the place of a simple figure, to do as it does. */
  enlist(extra: Extra): Walker;
  /** Takes one off it again. */
  recall(who: Walker): void;
  /** Who is after the player just now. */
  readonly attackers: readonly Walker[];
  /** The fight is over, whoever was winning. */
  calm(): void;
  react(who: Walker, reaction: Reaction): void;
  /** The player's horn. Tells who does something about it. See `heed.ts`. */
  hear(honk: Honk): readonly Heard[];
  /** Whether a room, or its absence, keeps this one out of sight. */
  isAbout(who: Walker): boolean;
  /** What stands round them, looked up even for somebody who has never taken a step. */
  wallsRound(who: Walker): readonly Blocker[];
  clear(): void;
}

const MISSION_CROWD = 12;
const MISSION_CROWD_AT_NIGHT = 8;
const CITY_CROWD = 6;
/** Bodies there are for people who were not asked for, over and above anybody staged. */
export const MOST_AMBIENT = 14;

const NEAREST_SPAWN_M = 16;
const IN_VIEW_SPAWN_M = 55;
const FURTHEST_SPAWN_M = 80;
const FORGET_M = 95;
const FORGET_BEHIND_M = 48;
const STAGED_WITHIN_M = 75;
const STAGED_RETRY_S = 0.3;
/** After arriving somewhere the street is filled at once, before anybody has looked at it. */
const FRESH_S = 1.6;
const ARRIVED_M = 45;
const TRY_EVERY_S = 0.22;

const RADIUS_M = 0.3;
const KEEP_RIGHT_M = 0.38;
const TURN_RATE = 5.5;
const CHAT_REACH_M = 3.4;
const CHAT_APART_M = 1.05;
const SEE_WALLS_M = 9;
/** How far ahead they look for a wall, how near one may pass, and how often they look. */
const FEEL_M = 1.4;
const FEEL_MARGIN_M = 0.18;
const FEEL_EVERY_S = 0.16;
/** The ways round one, the smallest first. */
const DODGES: readonly number[] = [Math.PI / 6, Math.PI / 3, Math.PI / 2];
/** Against a wall this long they notice, and going round one this long they give it up. */
const NOTICED_S = 0.5;
const ROUND_S = 7;
const RISE_S = 1.35;
/** A gap in the traffic worth stepping into, the far kerb, and how long they wait for one. */
const GAP_S = 2.6;
const WIDE_M = 14;
const PATIENCE_S = 9;
/** How close to a road its pavement is, where nobody has drawn one. */
const PAVEMENT_M = 4;
/** More than any street here climbs from one height to the next, and far less than a storey. */
const CLIMB_M = 0.9;
/** Further up or down than this they are on another floor, or another street. */
const REACH_UP_M = 1.6;
const SAME_STREET_M = 3;
/** Cannot get back to where they belong for this long, and they are put there. */
const LOST_S = 6;
/** Somebody being led is put back with whoever leads them once they are this far behind. */
const LEFT_BEHIND_M = 12;
const LOST_IN_SIGHT_S = 15;
/** From here it is one step and down. */
const SEAT_IN_REACH_M = 1.3;
/** The clip starts now and the fist arrives this much later, with the sound of it. */
export const BLOW_LANDS_S = 0.3;
const PUNCH_M = 1.55;
/** They may have moved by then, but not out of the way. */
const STILL_THERE_M = 1.9;
const STAGGER_S = 0.62;
/** A bruise lasts this long, and then it takes as many punches as ever. */
const BRUISED_S = 14;
const OUT_COLD_S = 9;
const WARY_S = 45;
const WARY_M = 3;
/** Somebody run over gets up angry, if whoever did it has got out to look. */
const BLAME_M = 14;

function angleTo(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** The same request again: worth new lines and nothing else. */
function samePlace(a: StagedPerson, b: StagedPerson): boolean {
  return (
    a.at.x === b.at.x &&
    a.at.z === b.at.z &&
    a.at.headingRad === b.at.headingRad &&
    a.y === b.y &&
    (a.seated ?? false) === (b.seated ?? false)
  );
}

/** Until the first frame says otherwise. */
const NOWHERE: StreetView = Object.freeze({
  world: 'mission',
  x: Infinity,
  y: 0,
  z: Infinity,
  headingRad: 0,
  speedMps: 0,
  onFoot: false,
  ride: null,
  cameraX: 0,
  cameraZ: 0,
  forwardX: 0,
  forwardZ: 1,
  night: 0,
  held: false,
  lookBack: false,
  inRoom: null,
});

interface Chat {
  readonly a: Walker;
  readonly b: Walker;
  readonly lines: readonly string[];
  next: number;
  waitS: number;
}

/** Out through the nearest side of a car that stands there. A moving one is for `tumble.ts`. */
function stepAsideOf(who: Walker, car: LeftCar): void {
  if (Math.abs(car.speedMps) > 1 || Math.abs(car.y - who.y) > 2) return;
  const sin = Math.sin(car.headingRad);
  const cos = Math.cos(car.headingRad);
  const dx = who.x - car.x;
  const dz = who.z - car.z;
  const along = dx * sin + dz * cos;
  const across = dx * cos - dz * sin;
  const endM = car.spec.lengthM / 2 + RADIUS_M - Math.abs(along);
  const sideM = car.spec.widthM / 2 + RADIUS_M - Math.abs(across);
  if (endM <= 0 || sideM <= 0) return;
  const isEnd = endM < sideM;
  const alongM = isEnd ? endM * Math.sign(along || 1) : 0;
  const acrossM = isEnd ? 0 : sideM * Math.sign(across || 1);
  who.x += sin * alongM + cos * acrossM;
  who.z += cos * alongM - sin * acrossM;
}

export function createStreetLife(
  host: StreetHost,
  makeWalks: () => Walks = createMissionWalks,
): StreetLife {
  const { random } = host;
  const walkers: Walker[] = [];
  const chats: Chat[] = [];
  let walks: Walks | null = null;
  let world: WorldKind | null = null;
  let staged: readonly StagedPerson[] = [];
  let stagedDirty = false;
  /** Somebody staged is too far off for now. Asked again soon, not on every frame. */
  let stagedWaitS = 0;
  let away: ReadonlySet<PersonId> = new Set();
  let freshS = 0;
  /** The street under the player, asked for now and then: every probe is a ray. */
  let underfootY = 0;
  let underfootS = 0;
  let trySpawnS = 0;
  let playerY = 0;
  let lastSaid = '';
  let lastX = Infinity;
  let lastZ = Infinity;
  let inRoom: StreetView['inRoom'] = null;
  let lastView: StreetView = NOWHERE;
  let strangers = Math.floor(random() * 100000);
  let overheard = Math.floor(random() * OVERHEARD.length);
  let eavesdropS = 4;
  const found: number[] = [];
  const blows: { who: Walker; dirX: number; dirZ: number; inS: number }[] = [];

  const any = (list: readonly string[]): string =>
    list[Math.min(list.length - 1, Math.floor(random() * list.length))] ?? '';

  const react = (who: Walker, reaction: Reaction): void => {
    const lines = who.voice[reaction];
    let line = any(lines);
    // Three punches in a row should not get the same answer three times.
    if (line === lastSaid && lines.length > 1) {
      line = lines[(lines.indexOf(line) + 1) % lines.length] ?? line;
    }
    lastSaid = line;
    host.say(who, line, reaction !== 'bumped' && reaction !== 'again');
  };

  const leaveChat = (who: Walker): void => {
    const { partner } = who;
    if (partner === null) return;
    who.partner = null;
    partner.partner = null;
    for (const one of [who, partner]) {
      one.chatCoolS = 25 + random() * 30;
      if (one.doing === 'chat') resume(one);
    }
    const index = chats.findIndex((chat) => chat.a === who || chat.b === who);
    if (index >= 0) chats.splice(index, 1);
  };

  /** Back to whatever they were about before something happened to them. */
  function resume(who: Walker): void {
    who.leftS = 0;
    if (who.duty !== null) {
      who.doing = 'duty';
      return;
    }
    if (who.spot !== null) {
      who.doing = 'keep';
      return;
    }
    who.doing = 'walk';
    // Wherever they ended up, the pavement starts again at the nearest corner.
    if (walks !== null && (who.to < 0 || distanceToCorner(who) > 30)) {
      who.to = cornerInSight(who);
      who.from = -1;
      who.linkKind = PAVEMENT;
    }
  }

  /** The nearest corner they can walk straight to, or the nearest if there is none. */
  function cornerInSight(who: Walker): number {
    if (walks === null) return -1;
    const graph = walks;
    graph.near(who.x, who.z, 30, found);
    const away = (point: number): number =>
      Math.hypot(graph.x(point) - who.x, graph.z(point) - who.z);
    found.sort((a, b) => away(a) - away(b));
    const open = found
      .slice(0, 8)
      .find((point) => isClear(who.x, who.z, graph.x(point), graph.z(point)));
    return open ?? graph.nearest(who.x, who.z, 60);
  }

  const distanceToCorner = (who: Walker): number =>
    walks === null || who.to < 0
      ? Infinity
      : Math.hypot(walks.x(who.to) - who.x, walks.z(who.to) - who.z);

  const remove = (who: Walker): void => {
    leaveChat(who);
    brawl.drop(who);
    const index = walkers.indexOf(who);
    if (index >= 0) walkers.splice(index, 1);
  };

  const find = (id: PersonId): Walker | null =>
    walkers.find((who) => who.person?.id === id) ?? null;

  // ---- coming and going ------------------------------------------------------

  /** Whether somebody could appear here without being seen to. */
  const isHidden = (x: number, z: number, view: StreetView): boolean => {
    const dx = x - view.cameraX;
    const dz = z - view.cameraZ;
    const distance = Math.hypot(dx, dz);
    if (distance < NEAREST_SPAWN_M) return false;
    if (dx * view.forwardX + dz * view.forwardZ < distance * 0.3) return true;
    if (distance >= IN_VIEW_SPAWN_M) return true;
    const from = { x: view.cameraX, z: view.cameraZ };
    const to = { x, z };
    return host
      .footprintsNear((from.x + x) / 2, (from.z + z) / 2, distance / 2 + 2)
      .some((wall) => wallAhead(from, to, 0, wall) <= 1);
  };

  const isFree = (x: number, z: number): boolean =>
    walkers.every((who) => Math.hypot(who.x - x, who.z - z) > 2.2);

  /** Zero is what the ground says while its tile is still on the way. */
  const isLoaded = (x: number, z: number): boolean => host.streetAt(x, z) !== 0;

  const settle = (who: Walker): void => {
    // Nobody starts out inside a wall. Whoever has a place of their own was put there on purpose.
    if (who.spot === null) {
      for (const wall of host.footprintsNear(who.x, who.z, 1)) {
        const push = pushOut(who.x, who.z, RADIUS_M, wall);
        if (push === null) continue;
        who.x += push.x;
        who.z += push.z;
      }
    }
    who.streetY = host.streetAt(who.x, who.z);
    who.y = who.spot?.y ?? who.streetY;
    walkers.push(who);
  };

  const putOnWalk = (who: Walker, point: number): void => {
    if (walks === null) return;
    const link = chooseLink(
      walks,
      point,
      { from: -1, homeX: who.homeX, homeZ: who.homeZ, radiusM: who.rangeM },
      random,
    );
    if (link === null || link.kind !== PAVEMENT) {
      who.to = point;
    } else {
      who.from = point;
      who.to = link.to;
      // Somewhere along it, or the whole city would step off the same corners.
      const share = random() * 0.8;
      who.x += (walks.x(link.to) - who.x) * share;
      who.z += (walks.z(link.to) - who.z) * share;
      who.headingRad = Math.atan2(walks.x(link.to) - who.x, walks.z(link.to) - who.z);
    }
  };

  /** A corner in reach of the player that `accept` likes, tried a few times at random. */
  const corner = (
    x: number,
    z: number,
    radiusM: number,
    accept: (x: number, z: number) => boolean,
  ): number => {
    if (walks === null) return -1;
    walks.near(x, z, radiusM, found);
    for (let turn = 0; turn < 7 && found.length > 0; turn += 1) {
      const point = found[Math.floor(random() * found.length)] ?? -1;
      if (point >= 0 && accept(walks.x(point), walks.z(point))) return point;
    }
    return -1;
  };

  const inReach = (x: number, z: number, view: StreetView, freshM = 9): boolean => {
    const distance = Math.hypot(x - view.x, z - view.z);
    if (distance > FURTHEST_SPAWN_M || !isFree(x, z)) return false;
    // The height is a ray into the terrain, so it is asked last.
    return (freshS > 0 ? distance > freshM : isHidden(x, z, view)) && isLoaded(x, z);
  };

  /** Somebody with a name who lives round here and is not out yet. */
  const spawnNamed = (view: StreetView): boolean => {
    const start = Math.floor(random() * CAST.length);
    // Those who keep to a spot come first: that corner without its record seller is a hole in it.
    for (let turn = 0; turn < CAST.length * 2; turn += 1) {
      const person = CAST[(start + turn) % CAST.length];
      if (person === undefined) continue;
      const { haunt } = person;
      if (haunt.kind !== (turn < CAST.length ? 'post' : 'stroll')) continue;
      if (away.has(person.id) || find(person.id) !== null) continue;
      if (staged.some((one) => one.id === person.id)) continue;
      const distance = Math.hypot(haunt.x - view.x, haunt.z - view.z);
      if (haunt.kind === 'post') {
        if (distance > 70 || !inReach(haunt.x, haunt.z, view, 2)) continue;
        const who = createWalker({ person }, haunt.x, haunt.z, haunt.headingRad, random);
        who.spot = {
          x: haunt.x,
          z: haunt.z,
          headingRad: who.headingRad,
          seated: haunt.seated ?? false,
        };
        who.doing = 'keep';
        settle(who);
        return true;
      }
      if (distance > haunt.radiusM + 45) continue;
      const point = corner(haunt.x, haunt.z, haunt.radiusM, (x, z) => inReach(x, z, view));
      if (point < 0 || walks === null) continue;
      const who = createWalker({ person }, walks.x(point), walks.z(point), 0, random);
      putOnWalk(who, point);
      settle(who);
      return true;
    }
    return false;
  };

  const stranger = (x: number, z: number, headingRad: number): Walker => {
    strangers += 1;
    return createWalker({ strangerSeed: strangers }, x, z, headingRad, random);
  };

  const spawnStranger = (view: StreetView, room: number): boolean => {
    // Ahead rather than all round: nobody meets the people behind them.
    const x = view.x + view.forwardX * 28;
    const z = view.z + view.forwardZ * 28;
    if (walks === null) return spawnRoamer(view);
    const point = corner(x, z, 62, (px, pz) => inReach(px, pz, view));
    if (point < 0) return false;
    const who = stranger(walks.x(point), walks.z(point), 0);
    putOnWalk(who, point);
    who.distracted = who.idle === 'phone' && random() < 0.5;
    settle(who);
    if (room > 1 && who.from >= 0 && random() < 0.3) {
      // Two who have already been standing there for a while.
      const angle = random() * Math.PI * 2;
      const other = stranger(
        who.x + Math.sin(angle) * CHAT_APART_M,
        who.z + Math.cos(angle) * CHAT_APART_M,
        angle + Math.PI,
      );
      other.from = who.from;
      other.to = who.to;
      settle(other);
      startChat(who, other, 20 + random() * 25);
    }
    return true;
  };

  /**
   * Off the graph: beside a road, not on it, and level with it.
   *
   * Out there one height answers for everything, the highest thing at that point, so a roof and
   * a pavement are told apart by the road next to them and by nothing else.
   */
  const isPavement = (x: number, z: number): boolean => {
    if (host.isRoad(x, z) !== false || isByFreeway(x, z)) return false;
    const y = host.groundAt(x, z);
    for (let turn = 0; turn < 8; turn += 1) {
      const angle = (turn * Math.PI) / 4;
      const roadX = x + Math.sin(angle) * PAVEMENT_M;
      const roadZ = z + Math.cos(angle) * PAVEMENT_M;
      if (host.isRoad(roadX, roadZ) !== true) continue;
      if (Math.abs(host.streetAt(roadX, roadZ) - y) < CLIMB_M) return true;
    }
    return false;
  };

  const spawnRoamer = (view: StreetView): boolean => {
    for (let turn = 0; turn < 5; turn += 1) {
      const angle = Math.atan2(view.forwardX, view.forwardZ) + (random() - 0.5) * 2.4;
      const distance = 14 + random() * (FURTHEST_SPAWN_M - 14);
      const x = view.x + Math.sin(angle) * distance;
      const z = view.z + Math.cos(angle) * distance;
      if (!isPavement(x, z) || !inReach(x, z, view)) continue;
      const who = stranger(x, z, random() * Math.PI * 2);
      who.headingRad = roamHeading(who) ?? who.headingRad;
      settle(who);
      return true;
    }
    return false;
  };

  /** The clearest way on: as straight as it can be, on the pavement, along the road. */
  function roamHeading(who: Walker): number | null {
    let best: number | null = null;
    let bestScore = 0;
    for (let turn = 0; turn < 12; turn += 1) {
      const off = (turn % 2 === 0 ? 1 : -1) * Math.ceil(turn / 2) * (Math.PI / 6);
      const heading = who.headingRad + off;
      let score = 0;
      for (let ahead = 1; ahead <= 4; ahead += 1) {
        const x = who.x + Math.sin(heading) * ahead * 1.6;
        const z = who.z + Math.cos(heading) * ahead * 1.6;
        if (!isPavement(x, z)) break;
        score += 1;
      }
      score -= Math.abs(off) * 0.35;
      // There may be pavement on the far side of a wall too.
      if (score > bestScore && isOpen(who, heading, 2.4)) {
        bestScore = score;
        best = heading;
      }
    }
    return best;
  }

  /** Knocked into the road, or anywhere else they would not have gone: the nearest way off it. */
  function headBack(who: Walker): boolean {
    for (let away = 2; away <= 16; away += 2) {
      for (let turn = 0; turn < 12; turn += 1) {
        const angle = who.headingRad + (turn * Math.PI) / 6;
        const x = who.x + Math.sin(angle) * away;
        const z = who.z + Math.cos(angle) * away;
        if (!isPavement(x, z) || !isClear(who.x, who.z, x, z)) continue;
        who.homeX = x;
        who.homeZ = z;
        who.leftS = 0.4 + away / who.paceMps;
        return true;
      }
    }
    return false;
  }

  const syncStaged = (view: StreetView): void => {
    stagedDirty = false;
    stagedWaitS = STAGED_RETRY_S;
    for (let index = walkers.length - 1; index >= 0; index -= 1) {
      const who = walkers[index];
      if (who === undefined || who.staged === null) continue;
      const wanted = staged.find((one) => one.id === who.person?.id);
      if (wanted === who.staged) continue;
      if (wanted !== undefined && samePlace(wanted, who.staged)) {
        who.staged = wanted;
        continue;
      }
      if (
        wanted === undefined &&
        who.staged.y === undefined &&
        who.person?.haunt.kind === 'stroll'
      ) {
        // Done with, and out on the street: they go about their day.
        who.staged = null;
        who.spot = null;
        who.homeX = who.person.haunt.x;
        who.homeZ = who.person.haunt.z;
        if (who.doing === 'keep') resume(who);
        continue;
      }
      remove(who);
    }
    for (const one of staged) {
      const at = one.lead ?? one.at;
      const about = find(one.id);
      if (about?.staged === one) continue;
      const far = Math.hypot(at.x - view.x, at.z - view.z) > STAGED_WITHIN_M;
      if (far || (one.y === undefined && !isLoaded(at.x, at.z))) {
        // Asked for somewhere else, so not here either.
        if (about !== null) remove(about);
        stagedDirty = true;
        continue;
      }
      if (about !== null) remove(about);
      const who = createWalker({ person: personById(one.id) }, at.x, at.z, at.headingRad, random);
      who.staged = one;
      who.spot = {
        x: at.x,
        z: at.z,
        headingRad: at.headingRad,
        y: one.y,
        seated: one.seated ?? false,
      };
      who.doing = 'keep';
      settle(who);
    }
  };

  const countAmbient = (): number => {
    let count = 0;
    for (const who of walkers) if (who.staged === null && who.duty === null) count += 1;
    return count;
  };

  const forget = (deltaS: number, view: StreetView): void => {
    const most = view.world === 'mission' ? MOST_AMBIENT : CITY_CROWD + 2;
    let ambient = countAmbient();
    for (let index = walkers.length - 1; index >= 0; index -= 1) {
      const who = walkers[index];
      if (who === undefined || who.duty !== null || who.extra !== null) continue;
      const dx = who.x - view.x;
      const dz = who.z - view.z;
      const distance = Math.hypot(dx, dz, who.y - view.y);
      if (who.staged !== null) {
        if (distance > STAGED_WITHIN_M + 15 && who.doing !== 'talk') {
          remove(who);
          stagedDirty = true;
        }
        continue;
      }
      if (who.doing === 'talk' || brawl.isIn(who)) continue;
      const id = who.person?.id;
      const behind =
        !view.lookBack &&
        (who.x - view.cameraX) * view.forwardX + (who.z - view.cameraZ) * view.forwardZ < 0;
      who.unseenS = behind && distance > FORGET_BEHIND_M ? who.unseenS + deltaS : 0;
      const wanted =
        distance < FORGET_M &&
        who.unseenS < 2.5 &&
        (ambient <= most || !behind || distance < 20) &&
        // Even in plain sight: one of them vanishing is odd, and two of them is odder.
        (id === undefined || !away.has(id)) &&
        !(who.stuckS > 9 && behind);
      if (wanted) continue;
      remove(who);
      ambient -= 1;
    }
  };

  const populate = (deltaS: number, view: StreetView): void => {
    if (view.held) return;
    trySpawnS -= deltaS;
    if (trySpawnS > 0 && freshS <= 0) return;
    trySpawnS = TRY_EVERY_S;
    const ambient = countAmbient();
    const wanted =
      view.world === 'city'
        ? CITY_CROWD
        : Math.round(MISSION_CROWD + (MISSION_CROWD_AT_NIGHT - MISSION_CROWD) * view.night);
    // From the air they are specks, and there are no pavements under half of it.
    if (view.y - underfootY > 25) return;
    if (view.world === 'mission' && ambient < MOST_AMBIENT && spawnNamed(view)) return;
    if (ambient < wanted) spawnStranger(view, wanted - ambient);
  };

  // ---- moving ----------------------------------------------------------------

  const turnTo = (who: Walker, heading: number, deltaS: number, rate = TURN_RATE): void => {
    who.headingRad += angleTo(who.headingRad, heading) * (1 - Math.exp(-rate * deltaS));
  };

  const wallsFor = (who: Walker, deltaS: number): readonly Blocker[] => {
    who.wallsS -= deltaS;
    if (who.wallsS <= 0 || Math.hypot(who.x - who.wallsX, who.z - who.wallsZ) > SEE_WALLS_M - 3) {
      who.walls = host.footprintsNear(who.x, who.z, SEE_WALLS_M);
      who.wallsX = who.x;
      who.wallsZ = who.z;
      who.wallsS = 3 + who.seed;
    }
    return who.walls;
  };

  /** Moves them, and puts them back out of any wall that was in the way. */
  const shift = (who: Walker, dx: number, dz: number, deltaS: number): void => {
    // In a chair or a saddle they rock, and stay in it.
    if (who.doing === 'flinch' && who.isInPlace && who.spot?.seated === true) return;
    // Off the graph there are no footprints either: what stands up out of the street is a wall.
    if (walks === null && who.spot?.y === undefined && (dx !== 0 || dz !== 0)) {
      const y = host.groundAt(who.x, who.z);
      // From their front, not their middle: half of them would be in the wall by then.
      const reach = 1 + RADIUS_M / Math.hypot(dx, dz);
      if (host.groundAt(who.x + dx * reach, who.z + dz * reach) - y > CLIMB_M) return;
    }
    who.x += dx;
    who.z += dz;
    // In a room the floor plan is somebody else's, and staged people do not wander.
    if (who.spot?.y !== undefined) return;
    for (const wall of wallsFor(who, deltaS)) {
      const push = pushOut(who.x, who.z, RADIUS_M, wall);
      if (push === null) continue;
      who.x += push.x;
      who.z += push.z;
    }
    for (const car of leftCars()) stepAsideOf(who, car);
  };

  const ground = (who: Walker, deltaS: number, view: StreetView): void => {
    if (who.spot?.y !== undefined) {
      who.streetY = who.spot.y;
    } else if (who.extra !== null && isBy(who, who.extra, 0.7)) {
      // A pier, a floor or a rink of the place's own.
      who.streetY = who.extra.floor;
    } else {
      who.streetS -= deltaS;
      if (who.streetS <= 0) {
        who.streetY = host.streetAt(who.x, who.z);
        const far = Math.hypot(who.x - view.x, who.z - view.z) > 22;
        who.streetS = who.speedMps <= 0.05 ? 0.8 : far ? 0.3 : 0.12;
      }
    }
    if (who.tumble === null) who.y += (who.streetY - who.y) * (1 - Math.exp(-14 * deltaS));
  };

  /** Whether nothing solid stands in the next few steps that way. */
  function isOpen(who: Walker, heading: number, metres: number): boolean {
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    if (walks === null) {
      let y = host.groundAt(who.x, who.z);
      const long = metres + RADIUS_M;
      const steps = Math.ceil(long / 0.6);
      for (let step = 1; step <= steps; step += 1) {
        const far = (long * step) / steps;
        const next = host.groundAt(who.x + sin * far, who.z + cos * far);
        if (next - y > CLIMB_M) return false;
        y = next;
      }
    }
    const to = { x: who.x + sin * metres, z: who.z + cos * metres };
    return wallsFor(who, 0).every((wall) => wallAhead(who, to, FEEL_MARGIN_M, wall) > 1);
  }

  /** How far off the straight line to go because there is a wall on it. */
  const wayRound = (who: Walker, heading: number, left: number, deltaS: number): number => {
    who.feelS -= deltaS;
    if (who.feelS <= 0) {
      who.feelS = FEEL_EVERY_S * (0.8 + who.seed * 0.4);
      // Not as far as the place itself, which may well be beside a wall.
      const metres = Math.min(FEEL_M, left - RADIUS_M);
      const wasRound = who.dodgeRad;
      who.dodgeRad = 0;
      if (metres > 0.05 && who.spot?.y === undefined && !isOpen(who, heading, metres)) {
        const side = Math.sign(wasRound || angleTo(heading, who.headingRad) || who.seed - 0.5) || 1;
        const same = DODGES.map((off) => off * side);
        const other = same.map((off) => -off);
        // Once round one side they stay with it, or they would dither in front of it.
        const ways = wasRound === 0 ? same.flatMap((off) => [off, -off]) : [...same, ...other];
        who.dodgeRad = ways.find((off) => isOpen(who, heading + off, metres)) ?? 0;
      }
    }
    who.dodgeS = who.dodgeRad === 0 ? Math.max(0, who.dodgeS - deltaS * 2) : who.dodgeS + deltaS;
    return who.dodgeRad;
  };

  /** Seen that this leads nowhere: a moment to take it in, and then some other way. */
  const thinkAgain = (who: Walker, waitS: number): void => {
    who.stuckS = 0;
    who.pressedS = 0;
    who.dodgeS = 0;
    who.dodgeRad = 0;
    who.doing = 'linger';
    who.leftS = waitS + random() * 0.6;
  };

  /** One step towards somewhere, round walls and other people. Returns how far is left. */
  const walkTo = (
    who: Walker,
    x: number,
    z: number,
    paceMps: number,
    deltaS: number,
    view: StreetView,
  ): number => {
    let dx = x - who.x;
    let dz = z - who.z;
    const left = Math.hypot(dx, dz);
    if (left < 0.02) return left;
    dx /= left;
    dz /= left;
    let sideX = 0;
    let sideZ = 0;
    const avoid = (ox: number, oz: number, reach: number, hard: number): void => {
      const ax = who.x - ox;
      const az = who.z - oz;
      const apart = Math.hypot(ax, az);
      if (apart > reach || apart < 0.001) return;
      const push = ((reach - apart) / reach) * hard;
      sideX += (ax / apart) * push;
      sideZ += (az / apart) * push;
      // Straight at each other there is no side to it, so both go to their own right.
      const ahead = -(ax * dx + az * dz) / apart;
      if (ahead > 0.6) {
        sideX += -dz * push * 0.9;
        sideZ += dx * push * 0.9;
      }
    };
    for (const other of walkers) {
      if (other === who || other === who.partner || !isAbout(other)) continue;
      avoid(other.x, other.z, 1.25, 1.1);
    }
    // An officer is not trying to get past the player.
    if (view.onFoot && !isFighting(who) && who.duty === null) avoid(view.x, view.z, 1.5, 1.7);
    dx += sideX;
    dz += sideZ;
    const length = Math.hypot(dx, dz);
    if (length < 0.05) return left;
    const straight = Math.atan2(dx, dz);
    const heading = straight + wayRound(who, straight, left, deltaS);
    turnTo(who, heading, deltaS);
    // Feet follow the face, so nobody slides sideways.
    const facing = Math.max(0, Math.cos(angleTo(who.headingRad, heading)));
    const pace = paceMps * Math.min(1, length) * facing;
    who.speedMps += (pace - who.speedMps) * (1 - Math.exp(-6 * deltaS));
    const beforeX = who.x;
    const beforeZ = who.z;
    const step = Math.min(who.speedMps * deltaS, left);
    const stepX = Math.sin(who.headingRad) * step;
    const stepZ = Math.cos(who.headingRad) * step;
    shift(who, stepX, stepZ, deltaS);
    const got = Math.hypot(who.x - beforeX, who.z - beforeZ);
    const lost = Math.hypot(beforeX + stepX - who.x, beforeZ + stepZ - who.z);
    if (step > 1e-4 && lost > step * 0.5) {
      who.pressedS += deltaS;
      // The legs go by this, and nobody walks on the spot.
      who.speedMps = Math.min(who.speedMps, got / deltaS);
    } else {
      who.pressedS = Math.max(0, who.pressedS - deltaS * 2);
    }
    who.stuckS =
      got < paceMps * deltaS * 0.25 ? who.stuckS + deltaS : Math.max(0, who.stuckS - deltaS * 2);
    return Math.hypot(x - who.x, z - who.z);
  };

  const stop = (who: Walker, deltaS: number): void => {
    who.speedMps *= Math.exp(-10 * deltaS);
    if (who.speedMps < 0.02) who.speedMps = 0;
  };

  /** A car that would be here before they were across. */
  const isComing = (who: Walker, car: Passing): boolean => {
    if (car.speedMps < 1) return false;
    const dx = who.x - car.x;
    const dz = who.z - car.z;
    const sin = Math.sin(car.headingRad);
    const cos = Math.cos(car.headingRad);
    const ahead = dx * sin + dz * cos;
    return ahead > 0 && ahead < 4 + car.speedMps * GAP_S && Math.abs(dx * cos - dz * sin) < WIDE_M;
  };

  /** Nothing of the player's about to come through, and a gap in everybody else's. */
  const isClearToCross = (who: Walker, view: StreetView): boolean => {
    // Nobody waits all day. After that they step out, and the cars can do the waiting.
    if (who.leftS > -PATIENCE_S && host.cars().some((car) => isComing(who, car))) return false;
    const { ride } = view;
    if (ride === null || Math.abs(ride.speedMps) < 1) return true;
    const dx = who.x - ride.x;
    const dz = who.z - ride.z;
    const closing =
      (dx * Math.sin(ride.headingRad) + dz * Math.cos(ride.headingRad)) * Math.sign(ride.speedMps);
    return closing < 0 || Math.hypot(dx, dz) > Math.abs(ride.speedMps) * 4.5;
  };

  const strollOn = (who: Walker, deltaS: number, view: StreetView): void => {
    if (walks === null) {
      roamOn(who, deltaS, view);
      return;
    }
    if (who.to < 0) {
      who.to = cornerInSight(who);
      if (who.to < 0) {
        stop(who, deltaS);
        return;
      }
    }
    const tx = walks.x(who.to);
    const tz = walks.z(who.to);
    let dirX = tx - (who.from < 0 ? who.x : walks.x(who.from));
    let dirZ = tz - (who.from < 0 ? who.z : walks.z(who.from));
    const long = Math.hypot(dirX, dirZ) || 1;
    dirX /= long;
    dirZ /= long;
    const crossing = who.linkKind !== PAVEMENT;
    let right = crossing ? 0 : KEEP_RIGHT_M;
    // To the right of a corner there may be a house, and nobody gets there.
    if (wallsFor(who, 0).some((w) => pushOut(tx - dirZ * right, tz + dirX * right, RADIUS_M, w)))
      right = 0;
    const pace =
      who.linkKind === STREET
        ? Math.max(1.6, who.paceMps * 1.15)
        : who.paceMps * (who.distracted ? 0.8 : 1);
    // Their right as they walk: the heading turned a quarter clockwise seen from above.
    const left = walkTo(who, tx - dirZ * right, tz + dirX * right, pace, deltaS, view);
    const isWalled = who.pressedS > NOTICED_S || who.dodgeS > ROUND_S;
    if ((who.stuckS > 3.5 || isWalled) && who.from >= 0) {
      const back = who.from;
      who.from = who.to;
      who.to = back;
      who.stuckS = 0;
      if (isWalled) thinkAgain(who, 0.4);
      return;
    }
    if (isWalled) {
      who.to = cornerInSight(who);
      thinkAgain(who, 1);
      return;
    }
    const beyond = (who.x - tx) * dirX + (who.z - tz) * dirZ > -0.15;
    if (left > 0.45 && !(beyond && left < 1.6)) return;
    const next = chooseLink(
      walks,
      who.to,
      { from: who.from, homeX: who.homeX, homeZ: who.homeZ, radiusM: who.rangeM },
      random,
    );
    if (next === null) {
      who.doing = 'linger';
      who.leftS = 8;
      return;
    }
    const wasCrossing = who.linkKind === STREET;
    who.from = who.to;
    who.to = next.to;
    who.linkKind = next.kind;
    if (next.kind === STREET) {
      who.doing = 'kerb';
      who.leftS = 0.7 + random() * 1.8;
    } else if (!wasCrossing && random() < 0.13) {
      who.doing = 'linger';
      who.leftS = 4 + random() * 8;
    }
  };

  const roamOn = (who: Walker, deltaS: number, view: StreetView): void => {
    who.leftS -= deltaS;
    if (who.leftS <= 0 || who.pressedS > NOTICED_S) {
      who.pressedS = 0;
      who.leftS = 0.55;
      const heading = roamHeading(who);
      if (heading === null) {
        if (!isPavement(who.x, who.z) && headBack(who)) return;
        who.headingRad += Math.PI * (0.8 + random() * 0.4);
        who.doing = 'linger';
        who.leftS = 2 + random() * 3;
        return;
      }
      who.homeX = who.x + Math.sin(heading) * 4;
      who.homeZ = who.z + Math.cos(heading) * 4;
    }
    walkTo(who, who.homeX, who.homeZ, who.paceMps, deltaS, view);
  };

  /** Somebody the story is walking: after the point it moves, at whatever pace that takes. */
  const follow = (who: Walker, to: Readonly<WorldPose>, deltaS: number, view: StreetView): void => {
    const off = Math.hypot(to.x - who.x, to.z - who.z);
    if (off > LEFT_BEHIND_M) {
      who.x = to.x;
      who.z = to.z;
      settle(who);
    } else if (off > 0.15) {
      walkTo(who, to.x, to.z, Math.min(6.5, off * 2.2), deltaS, view);
      return;
    }
    stop(who, deltaS);
    turnTo(who, to.headingRad, deltaS, 5);
  };

  /** Runs to where they are wanted, and stands there looking at what they came for. */
  const serve = (who: Walker, deltaS: number, view: StreetView): void => {
    const { duty } = who;
    if (duty === null) {
      resume(who);
      return;
    }
    if (duty.paceMps > 0 && Math.hypot(duty.x - who.x, duty.z - who.z) > 0.2) {
      walkTo(who, duty.x, duty.z, duty.paceMps, deltaS, view);
      return;
    }
    stop(who, deltaS);
    turnTo(who, duty.headingRad, deltaS, 9);
  };

  const isBy = (who: Walker, at: Readonly<{ x: number; z: number }>, withinM: number): boolean =>
    Math.hypot(at.x - who.x, at.z - who.z) < withinM;

  /** Goes wherever the figure under them goes. */
  const doAs = (who: Walker, extra: Extra, deltaS: number): void => {
    who.x = extra.x;
    who.z = extra.z;
    who.speedMps = extra.mps;
    turnTo(who, extra.yaw, deltaS, 16);
  };

  const keepSpot = (who: Walker, deltaS: number, view: StreetView): void => {
    const { spot } = who;
    if (who.staged?.lead !== undefined) {
      follow(who, who.staged.lead, deltaS, view);
      return;
    }
    if (spot === null) {
      resume(who);
      return;
    }
    if (who.extra !== null && who.isInPlace) {
      doAs(who, who.extra, deltaS);
      return;
    }
    const off = Math.hypot(spot.x - who.x, spot.z - who.z);
    // Thrown over a fence, say, with no way round it. Best done while nobody is looking.
    const lostS = Math.max(who.stuckS, who.dodgeS);
    const lost =
      lostS > LOST_S &&
      (lostS > LOST_IN_SIGHT_S || (isHidden(who.x, who.z, view) && isHidden(spot.x, spot.z, view)));
    if (lost) who.stuckS = who.dodgeS = 0;
    else if (off > 0.12 && who.extra !== null && off < SEAT_IN_REACH_M) {
      // The bench is a wall to everybody but whoever sits down on it.
      const step = Math.min(off, deltaS);
      who.x += ((spot.x - who.x) / off) * step;
      who.z += ((spot.z - who.z) / off) * step;
      who.speedMps = 1;
      turnTo(who, Math.atan2(spot.x - who.x, spot.z - who.z), deltaS, 8);
      return;
    } else if (off > 0.12) {
      walkTo(who, spot.x, spot.z, Math.min(1.5, 0.5 + off), deltaS, view);
      if (Math.hypot(spot.x - who.x, spot.z - who.z) > 0.12) return;
    }
    who.x = spot.x;
    who.z = spot.z;
    stop(who, deltaS);
    turnTo(who, spot.headingRad, deltaS, 3);
    who.isInPlace = Math.abs(angleTo(who.headingRad, spot.headingRad)) < 0.4;
  };

  // ---- each other --------------------------------------------------------------

  function startChat(a: Walker, b: Walker, seconds: number): void {
    a.partner = b;
    b.partner = a;
    for (const one of [a, b]) {
      one.doing = 'chat';
      one.leftS = seconds;
      one.distracted = false;
    }
    overheard = (overheard + 1) % OVERHEARD.length;
    chats.push({ a, b, lines: OVERHEARD[overheard] ?? [], next: 0, waitS: 1.2 + random() * 2 });
  }

  const pairUp = (): void => {
    for (const a of walkers) {
      if (a.doing !== 'walk' || a.chatCoolS > 0 || a.linkKind !== PAVEMENT) continue;
      for (const b of walkers) {
        if (b === a || b.doing !== 'walk' || b.chatCoolS > 0 || b.linkKind !== PAVEMENT) continue;
        if (Math.hypot(a.x - b.x, a.z - b.z) > CHAT_REACH_M) continue;
        if (!isClear(a.x, a.z, b.x, b.z)) continue;
        startChat(a, b, 9 + random() * 9);
        return;
      }
    }
  };

  const eavesdrop = (deltaS: number, view: StreetView): void => {
    eavesdropS -= deltaS;
    for (const chat of chats) {
      const near = Math.hypot(chat.a.x - view.x, chat.a.z - view.z) < 10;
      if (!near || view.held || !view.onFoot || chat.next >= chat.lines.length) continue;
      // One exchange at a time, however many pairs are standing about.
      if (chat.next === 0 && eavesdropS > 0) continue;
      eavesdropS = 6;
      chat.waitS -= deltaS;
      if (chat.waitS > 0) continue;
      const line = chat.lines[chat.next] ?? '';
      host.say(chat.next % 2 === 0 ? chat.a : chat.b, line, false);
      chat.next += 1;
      chat.waitS = 1.5 + line.length * 0.035;
      chat.a.leftS = Math.max(chat.a.leftS, 4);
      chat.b.leftS = Math.max(chat.b.leftS, 4);
    }
  };

  // ---- the player --------------------------------------------------------------

  /** Whether the way between two points is open, for somebody who has to walk it. */
  function isClear(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
    const from = { x: fromX, z: fromZ };
    const to = { x: toX, z: toZ };
    const long = Math.hypot(toX - fromX, toZ - fromZ);
    if (walks === null) {
      let y = host.groundAt(fromX, fromZ);
      const steps = Math.ceil(long / 1.2);
      for (let step = 1; step <= steps; step += 1) {
        const share = step / steps;
        const next = host.groundAt(fromX + (toX - fromX) * share, fromZ + (toZ - fromZ) * share);
        if (next - y > CLIMB_M) return false;
        y = next;
      }
    }
    return !host
      .footprintsNear((fromX + toX) / 2, (fromZ + toZ) / 2, long / 2 + 1)
      .some((wall) => wallAhead(from, to, RADIUS_M * 0.8, wall) <= 1);
  }

  const brawl = createBrawl(
    {
      walkTo: (who, x, z, paceMps, deltaS) => walkTo(who, x, z, paceMps, deltaS, lastView),
      shift,
      stop,
      turnTo,
      isClear,
      resume,
    },
    (who, amount) => {
      host.hitPlayer(who, amount);
    },
    random,
  );

  const provoke = (who: Walker): boolean => {
    if (isFloored(who) || isProtected(who) || who.duty !== null) return false;
    const comes = brawl.provoke(who, lastView, walkers.filter(isAbout));
    leaveChat(who);
    return comes;
  };

  /** The fist arrives. */
  const land = (who: Walker, dirX: number, dirZ: number): void => {
    const { bout } = who;
    who.hurtBy = 'punch';
    who.bumpCoolS = 2;
    bout.blows += 1;
    bout.quietS = 0;
    bout.joltS = 0.16;
    if (!isProtected(who)) {
      bout.hits += 1;
      bout.hitCoolS = BRUISED_S;
      if (bout.hits >= bout.temper.punches) {
        bout.out = true;
        // Whoever they were chatting to sees it happen.
        if (!brawl.isIn(who)) leaveChat(who);
        knockDown(who, dirX, dirZ, 3.4);
        host.harmed?.(who, 'beaten', 0);
        return;
      }
      host.harmed?.(who, 'punched', 0);
      if (isCommitted(who)) return;
    }
    // Once, when it starts. After that it is fists that do the talking.
    if (bout.hits <= 1 && who.duty === null) react(who, 'punched');
    who.doing = 'flinch';
    who.leftS = isProtected(who) ? 1.5 : STAGGER_S;
    who.hopVx = dirX * 2.6;
    who.hopVz = dirZ * 2.6;
  };

  const knockDown = (who: Walker, dirX: number, dirZ: number, speedMps: number): void => {
    leaveChat(who);
    who.tumble = startTumble(who, dirX, dirZ, speedMps, who.headingRad);
    who.doing = 'thrown';
    who.speedMps = 0;
    who.bout.hits = 0;
    brawl.drop(who);
  };

  const danger = (who: Walker, deltaS: number, ride: Ride, view: StreetView): void => {
    if (isFloored(who) || who.doing === 'talk') return;
    // A room upstairs is over the same spot on the map.
    if (Math.abs(who.y - view.y) > SAME_STREET_M) return;
    if (isStruck(ride, who.x, who.z, deltaS)) {
      const way = Math.sign(ride.speedMps);
      const sin = Math.sin(ride.headingRad) * way;
      const cos = Math.cos(ride.headingRad) * way;
      // Mostly the way it was going, and a bit off whichever side of the bonnet they were on.
      const aside = Math.max(-1, Math.min(1, (who.x - ride.x) * cos - (who.z - ride.z) * sin));
      const dirX = sin + cos * aside * 0.45;
      const dirZ = cos - sin * aside * 0.45;
      const length = Math.hypot(dirX, dirZ);
      const speed = Math.abs(ride.speedMps);
      who.hurtBy = ride.kind;
      knockDown(who, dirX / length, dirZ / length, ride.kind === 'bike' ? speed * 0.6 : speed);
      host.struck(who, ride.kind, speed);
      host.harmed?.(who, ride.kind, speed);
      return;
    }
    if (who.startleCoolS > 0 || who.spot?.y !== undefined) return;
    if (who.extra?.doing === 'row' || who.extra?.keepsFigure === true) return;
    const side = dodgeSide(ride, who.x, who.z);
    if (side === 0) return;
    who.startleCoolS = 4;
    leaveChat(who);
    // Three in ten freeze.
    if (random() < 0.3) {
      who.doing = 'flinch';
      who.leftS = 0.9;
      who.hurtBy = null;
      return;
    }
    who.hopVx = Math.cos(ride.headingRad) * side * 4.4;
    who.hopVz = -Math.sin(ride.headingRad) * side * 4.4;
    who.hopS = 0;
    who.doing = 'dodge';
    who.leftS = 0.5;
    if (who.duty === null) react(who, 'missed');
  };

  const bump = (who: Walker, view: StreetView): void => {
    if (who.duty !== null) return;
    if (!view.onFoot || view.held || who.bumpCoolS > 0 || view.speedMps < 2.2) return;
    if (isFloored(who) || who.doing === 'talk' || who.doing === 'dodge') return;
    if (brawl.isIn(who) || who.doing === 'flee') return;
    const dx = who.x - view.x;
    const dz = who.z - view.z;
    const apart = Math.hypot(dx, dz);
    if (apart > 0.78 || Math.abs(who.y - view.y) > 1.2) return;
    if (dx * Math.sin(view.headingRad) + dz * Math.cos(view.headingRad) < 0) return;
    who.bumpCoolS = 5;
    leaveChat(who);
    who.hopVx = (dx / (apart || 1)) * 1.5;
    who.hopVz = (dz / (apart || 1)) * 1.5;
    who.doing = 'flinch';
    who.leftS = 0.9;
    who.hurtBy = null;
    react(who, 'bumped');
    host.bumped?.(who);
  };

  const heeds = createHeeds(
    {
      walkTo: (who, x, z, paceMps, deltaS) => walkTo(who, x, z, paceMps, deltaS, lastView),
      stop,
      turnTo,
      isClear,
      isRoad: (x, z) => host.isRoad(x, z) === true,
      cornerOf: (who) =>
        walks === null || who.to < 0 || who.spot !== null
          ? null
          : { x: walks.x(who.to), z: walks.z(who.to) },
      leaveChat,
      resume,
      say: host.say,
    },
    random,
  );

  const act = (who: Walker, deltaS: number, view: StreetView): void => {
    who.noiseS -= deltaS;
    who.alertS -= deltaS;
    who.startleCoolS -= deltaS;
    who.bumpCoolS -= deltaS;
    who.chatCoolS -= deltaS;
    who.greetCoolS -= deltaS;
    const { bout } = who;
    bout.joltS -= deltaS;
    bout.waryS -= deltaS;
    bout.hitCoolS -= deltaS;
    if (bout.hitCoolS <= 0) bout.hits = 0;
    const toPlayer = Math.atan2(view.x - who.x, view.z - who.z);
    if (
      bout.waryS > 0 &&
      view.onFoot &&
      !isProtected(who) &&
      (who.doing === 'walk' || who.doing === 'linger' || who.doing === 'keep') &&
      Math.hypot(view.x - who.x, view.z - who.z) < WARY_M
    ) {
      brawl.flee(who, 2);
    }
    switch (who.doing) {
      case 'hunt':
      case 'swing':
      case 'flee':
        brawl.step(who, deltaS, view);
        break;
      case 'walk':
        strollOn(who, deltaS, view);
        break;
      case 'kerb':
        stop(who, deltaS);
        who.leftS -= deltaS;
        if (who.leftS <= 0 && isClearToCross(who, view)) who.doing = 'walk';
        break;
      case 'linger':
        stop(who, deltaS);
        who.leftS -= deltaS;
        if (who.leftS <= 0) {
          who.leftS = 0;
          who.doing = 'walk';
        }
        break;
      case 'chat': {
        const { partner } = who;
        if (partner === null) {
          resume(who);
          break;
        }
        const apart = Math.hypot(partner.x - who.x, partner.z - who.z);
        if (apart > CHAT_APART_M + 0.25) {
          walkTo(who, partner.x, partner.z, 0.9, deltaS, view);
        } else {
          stop(who, deltaS);
          turnTo(who, Math.atan2(partner.x - who.x, partner.z - who.z), deltaS);
        }
        who.leftS -= deltaS;
        if (who.leftS <= 0 || who.pressedS > NOTICED_S) leaveChat(who);
        break;
      }
      case 'keep':
        keepSpot(who, deltaS, view);
        break;
      case 'duty':
        serve(who, deltaS, view);
        break;
      case 'heed':
        heeds.step(who, deltaS, view);
        break;
      case 'talk':
        stop(who, deltaS);
        if (who.spot?.seated !== true) turnTo(who, toPlayer, deltaS);
        break;
      case 'flinch': {
        stop(who, deltaS);
        const ease = Math.exp(-7 * deltaS);
        shift(who, who.hopVx * deltaS, who.hopVz * deltaS, deltaS);
        who.hopVx *= ease;
        who.hopVz *= ease;
        if (who.spot?.seated !== true) turnTo(who, toPlayer, deltaS, 9);
        who.leftS -= deltaS;
        if (who.leftS > 0) break;
        if (brawl.isIn(who)) who.doing = 'hunt';
        else if (
          bout.wronged ||
          (who.hurtBy === 'punch' &&
            !isProtected(who) &&
            (isTimid(bout.temper) || bout.hits >= bout.temper.patience))
        ) {
          provoke(who);
        } else resume(who);
        break;
      }
      case 'dodge': {
        who.hopS += deltaS;
        shift(who, who.hopVx * deltaS, who.hopVz * deltaS, deltaS);
        turnTo(who, toPlayer, deltaS, 9);
        who.leftS -= deltaS;
        if (who.leftS <= 0) {
          who.doing = 'flinch';
          who.leftS = 0.9;
          who.hopVx *= 0.3;
          who.hopVz *= 0.3;
        }
        break;
      }
      case 'thrown': {
        const { tumble } = who;
        if (tumble === null) {
          resume(who);
          break;
        }
        const thump = stepTumble(tumble, deltaS, who.streetY);
        const dx = tumble.x - who.x;
        const dz = tumble.z - who.z;
        shift(who, dx, dz, deltaS);
        if (Math.hypot(tumble.x - who.x, tumble.z - who.z) > 0.01) {
          // Into a wall, and down it.
          tumble.vx *= 0.2;
          tumble.vz *= 0.2;
        }
        tumble.x = who.x;
        tumble.z = who.z;
        who.y = tumble.y;
        if (thump > 1.5) host.landed(who, thump);
        if (tumble.resting) {
          who.doing = 'down';
          who.leftS = bout.out ? OUT_COLD_S + who.seed * 4 : 0.9 + who.seed * 0.5;
        }
        break;
      }
      case 'down':
        who.leftS -= deltaS;
        if (who.leftS <= 0) {
          who.doing = 'rising';
          who.leftS = RISE_S;
        }
        break;
      case 'rising':
        who.leftS -= deltaS;
        if (who.leftS <= 0) {
          who.tumble = null;
          if (who.duty !== null) {
            bout.out = false;
            resume(who);
            break;
          }
          if (bout.out) {
            // Once was enough. They walk it off, and keep out of the way afterwards.
            bout.out = false;
            bout.waryS = WARY_S;
            brawl.flee(who, 5);
            break;
          }
          who.doing = 'fuming';
          who.leftS = 3.4;
          who.startleCoolS = 3;
          react(
            who,
            who.hurtBy === 'car' ? 'hitByCar' : who.hurtBy === 'bike' ? 'hitByBike' : 'punched',
          );
        }
        break;
      case 'fuming':
        stop(who, deltaS);
        turnTo(who, toPlayer, deltaS, 8);
        who.leftS -= deltaS;
        if (
          (who.hurtBy === 'car' || who.hurtBy === 'bike') &&
          who.leftS < 2 &&
          view.onFoot &&
          !isProtected(who) &&
          !isTimid(bout.temper) &&
          Math.hypot(view.x - who.x, view.z - who.z) < BLAME_M
        ) {
          provoke(who);
          break;
        }
        if (who.leftS <= 0) {
          who.hurtBy = null;
          resume(who);
        }
    }
    ground(who, deltaS, view);
  };

  function isAbout(who: Walker): boolean {
    if (inRoom === null) return true;
    return (
      (who.staged !== null || who.extra !== null) &&
      inRoom(who.spot?.x ?? who.x, who.spot?.z ?? who.z)
    );
  }

  const clear = (): void => {
    brawl.calm();
    heeds.clear();
    blows.length = 0;
    walkers.length = 0;
    chats.length = 0;
    stagedDirty = staged.length > 0;
    stagedWaitS = 0;
  };

  let pairS = 1;

  return {
    walkers,
    isAbout,
    react,
    clear,

    stage(people) {
      if (people === staged) return;
      staged = people;
      stagedDirty = true;
      stagedWaitS = 0;
    },

    exclude(ids) {
      away = ids;
    },

    wallsRound: (who) => wallsFor(who, 0),

    startTalk(who) {
      leaveChat(who);
      who.doing = 'talk';
    },
    endTalk(who) {
      if (who.doing !== 'talk') return;
      resume(who);
      who.chatCoolS = Math.max(who.chatCoolS, 10);
      who.greetCoolS = 12;
    },

    punch(x, z, headingRad) {
      let target: Walker | null = null;
      let nearest = PUNCH_M;
      for (const who of walkers) {
        if (
          !isAbout(who) ||
          isFloored(who) ||
          who.bout.out ||
          who.person?.isChild === true ||
          who.extra?.isChild === true ||
          Math.abs(who.y - playerY) > REACH_UP_M
        )
          continue;
        const dx = who.x - x;
        const dz = who.z - z;
        const apart = Math.hypot(dx, dz);
        if (apart >= nearest) continue;
        if (apart > 0.35 && Math.abs(angleTo(headingRad, Math.atan2(dx, dz))) > 1) continue;
        nearest = apart;
        target = who;
      }
      if (target === null) return null;
      blows.push({
        who: target,
        dirX: Math.sin(headingRad),
        dirZ: Math.cos(headingRad),
        inS: BLOW_LANDS_S,
      });
      return target;
    },

    hear: (honk) => heeds.hear(honk, lastView, walkers, isAbout),

    provoke,
    calm: brawl.calm,
    attackers: brawl.attackers,

    eject(x, z, headingRad, look) {
      strangers += 1;
      const known = look === undefined ? { strangerSeed: strangers } : { look };
      const who = createWalker(known, x, z, headingRad, random);
      // Out on their feet and not yet sure what happened.
      who.doing = 'flinch';
      who.leftS = 0.8;
      who.hurtBy = null;
      who.bout.wronged = true;
      // Whoever just lost their car does not wish anybody a good night.
      who.greetCoolS = 90;
      settle(who);
      return who;
    },

    deploy(x, z, headingRad, look) {
      const who = createWalker({ look }, x, z, headingRad, random);
      who.duty = { x, z, headingRad, paceMps: 0 };
      who.doing = 'duty';
      settle(who);
      return who;
    },
    recall: remove,
    enlist(extra) {
      const as = { look: lookOf(extra), voice: extraVoice(extra), extra };
      const who = createWalker(as, extra.x, extra.z, extra.yaw, random);
      const isSeated = isBound(extra);
      who.spot = {
        get x() {
          return extra.x;
        },
        get z() {
          return extra.z;
        },
        get headingRad() {
          return extra.yaw;
        },
        seated: isSeated,
      };
      who.doing = 'keep';
      settle(who);
      who.streetY = extra.floor;
      who.y = extra.floor;
      return who;
    },

    update(deltaS, view) {
      if (view.world !== world) {
        world = view.world;
        clear();
        walks = world === 'mission' ? (walks ?? makeWalks()) : null;
        freshS = FRESH_S;
      }
      if (Math.hypot(view.x - lastX, view.z - lastZ) > ARRIVED_M) freshS = FRESH_S;
      lastView = view;
      lastX = view.x;
      lastZ = view.z;
      inRoom = view.inRoom;

      stagedWaitS -= deltaS;
      if (stagedDirty && stagedWaitS <= 0) syncStaged(view);
      playerY = view.y;
      if (inRoom === null) {
        // The clock only runs once there is a street to put anybody on.
        underfootS -= deltaS;
        if (underfootS <= 0 || freshS > 0) {
          underfootS = 0.4;
          underfootY = host.streetAt(view.x, view.z);
        }
        if (underfootY !== 0) {
          populate(deltaS, view);
          freshS -= deltaS;
        }
        forget(deltaS, view);
        pairS -= deltaS;
        if (pairS <= 0 && !view.held) {
          pairS = 0.8;
          pairUp();
        }
        eavesdrop(deltaS, view);
      }
      for (let index = blows.length - 1; index >= 0; index -= 1) {
        const blow = blows[index];
        if (blow === undefined) continue;
        blow.inS -= deltaS;
        if (blow.inS > 0) continue;
        blows.splice(index, 1);
        const { who } = blow;
        const isThere = Math.hypot(who.x - view.x, who.z - view.z) < STILL_THERE_M;
        if (isThere && !isFloored(who) && walkers.includes(who)) land(who, blow.dirX, blow.dirZ);
      }
      if (inRoom !== null) brawl.calm();
      brawl.update(deltaS, view);
      heeds.update(deltaS);
      for (const who of walkers) {
        if (!isAbout(who)) continue;
        if (view.ride !== null) danger(who, deltaS, view.ride, view);
        bump(who, view);
        act(who, deltaS, view);
      }
    },
  };
}
