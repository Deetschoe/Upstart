/**
 * The people of the city, put together: who is about, what they look like, what they say.
 *
 * `street-life.ts` decides, `body.ts` draws, `talk.ts` remembers and `dialogue-panel.ts` asks.
 * This is where they meet the game.
 */

import { MeshLambertMaterial, Vector3 } from 'three';

import { createVoices, heardFrom } from '../audio/voices.js';
import { IMPACTS } from '../audio/sfx.js';
import type { LoadedCharacter } from '../character/loader.js';
import { atLevel, isRampAt, onStreet } from '../freeway/aloft.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { FocusTarget, WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { playSound } from '../sights/sounds.js';
import { reportCrime, reportOfficers } from '../wanted/bus.js';
import type { Blocker } from '../world/blockers.js';
import { createCrowd, MOST_BODIES, type Crowd, type Scenery } from './body.js';
import { createBubbles, lineSeconds, type Mouth } from './bubbles.js';
import type { PersonId } from './cast-ids.js';
import { personById } from './cast.js';
import { createDialoguePanel } from './dialogue-panel.js';
import type { Extra } from './extras.js';
import { isHidden, pickFocus } from './focus.js';
import { fadeAnnoyance, linesHere, replyTo, soundOf, type Answer, type Tone } from './greeting.js';
import { FACE } from './honk.js';
import { KIT_ID, createKit, type Kit } from './kit.js';
import { createPeoplePaint, lendStreetPaint } from './people-paint.js';
import type { Person } from './person.js';
import { isFighting } from './fight.js';
import {
  partyGoers,
  passingCars,
  reportGrievances,
  reportPedestrians,
  reportPunchable,
} from './presence.js';
import { createStepIn } from './step-in.js';
import { answerTo } from './small-talk.js';
import { createStreetLife, type StreetView } from './street-life.js';
import { createMemory, startTalk, type Injury } from './talk.js';
import { isFloored, type Walker } from './walker.js';
import { woof } from './woof.js';

const REACH_M = 2.3;
/** With the car right there the button is probably meant for the car. */
const REACH_BY_CAR_M = 1.6;
const FACING_RAD = 1.15;
/** Past this the conversation is over whether they like it or not. */
const LOST_M = 6;
/** The press that ends a talk must not start the next one. */
const AFTER_TALK_S = 0.8;
/** With a free chair this near, somebody who has said everything is not asked again. */
const SEAT_WINS_M = 1.6;
/** Long enough to turn round and say it. */
const STOPPED_S = 2.2;
const NEAR_CAR_M = 3.2;
/** Slower than this they are pushed over, and only cross about it. On a bicycle it takes more. */
const RUN_OVER_MPS = 3.5;
const RIDDEN_OVER_MPS = 6;

const STAFF_GREET_M = 3.6;
const WAVE_M = 6.5;
const REMARK_M = 4.5;
const PERSON_RADIUS_M = 0.26;

/** How long each answer takes to give. */
const ANSWER_S: Readonly<Record<Answer, number>> = Object.freeze({
  wave: 1.8,
  nod: 1.4,
  laugh: 2.2,
  ignore: 0,
  offended: 2.6,
});
/** Longer than it takes for a blow to show in the next frame. */
const JUST_HIT_S = 0.3;
/** Somebody focused on may pass behind a post, but not walk round a corner. */
const OUT_OF_SIGHT_S = 0.7;

/** Long enough to have read what the player said. */
const HEARD_S = 0.9;
/** Beside them, whichever way they face. */
const AT_ELBOW_M = 2.6;
const PLAYER_HEAD_M = 2.05;

/** After the player, or getting away from them. */
const isBusyWithPlayer = (who: Walker): boolean => isFighting(who) || who.doing === 'flee';

/** Somebody who could be talked to: on the pavement, or dancing at the party. */
interface Candidate {
  person: Person | null;
  walker: Walker | null;
  x: number;
  z: number;
}

export function createPeople(host: WorldHost): WorldLayer {
  const { mixer, haptics } = host;
  const random = Math.random;
  const memory = createMemory(readStorage());
  const bubbles = createBubbles(host.container);
  const panel = createDialoguePanel(host.container, haptics);
  /** What they sound like. Never words: see `audio/gibberish.ts`. */
  const voices = createVoices(mixer);
  const voiceId = (who: Walker): string => who.person?.id ?? `passer-by ${String(who.seed)}`;

  let crowd: Crowd | null = null;
  let kit: Kit | null = null;
  let disposed = false;
  let isDrunk = false;
  let afterTalkS = 0;
  let remarkS = 6;
  let waveS = 3;
  /** A counter with three people behind it greets you one at a time. */
  let staffS = 0;
  let playerX = 0;
  let playerZ = 0;
  let onFoot = false;
  let target: Candidate | null = null;
  let talking: Candidate | null = null;
  /** A passer-by who stopped to be polite, and for how much longer. */
  let stopped: Walker | null = null;
  let stoppedS = 0;
  let blow = 0;
  /** While this is above zero, whatever kills the player was a fist. */
  let hitPlayerS = 0;
  let wasAlive = true;
  const standing: Walker[] = [];
  /** Who the player is focused on, and what they are about to answer. */
  let focused: Walker | null = null;
  /** For how long something solid has been between the two. */
  let unseenS = 0;
  let answering: { who: Walker; tone: Tone; inS: number; heard?: string } | null = null;
  const annoyance = new WeakMap<Walker, number>();
  const greeted = new WeakSet<Walker>();
  const overHead = new Vector3();
  const focusTarget: { -readonly [Key in keyof FocusTarget]: FocusTarget[Key] } = {
    name: null,
    x: 0,
    y: 0,
    z: 0,
    greeted: false,
    speaking: false,
  };
  const focusView = { x: 0, y: 0, z: 0, headingRad: 0 };
  const nearest: Candidate = { person: null, walker: null, x: 0, z: 0 };
  let partyIds: ReadonlySet<PersonId> = new Set();
  let partySize = 0;
  /** Staged lines that have been heard out, so a counter gets its button back. */
  const heard = new WeakSet<readonly string[]>();
  /** The same for what they call out to whoever comes in. */
  const calledOut = new WeakSet<readonly string[]>();
  const boxes = new WeakMap<Walker, { -readonly [Key in keyof Blocker]: Blocker[Key] }>();

  let width = host.container.clientWidth;
  let height = host.container.clientHeight;
  const measure = (): void => {
    width = host.container.clientWidth;
    height = host.container.clientHeight;
  };
  window.addEventListener('resize', measure);

  /** Over the head of a figure that nobody stands in for. */
  const figures = new WeakMap<Extra, Mouth>();
  const mouthOf = (who: Walker): Mouth | null => {
    const { extra } = who;
    if (extra?.keepsFigure !== true) return crowd?.bodyOf(who) ?? null;
    let mouth = figures.get(extra);
    if (mouth === undefined) {
      mouth = {
        get visible() {
          return extra.isShown;
        },
        headAt: (out) => out.set(extra.x, extra.y + 1.95 * extra.size, extra.z),
      };
      figures.set(extra, mouth);
    }
    return mouth;
  };

  const any = (list: readonly string[]): string => list[Math.floor(random() * list.length)] ?? '';

  const say = (who: Walker, text: string, loud = false): void => {
    const mouth = mouthOf(who);
    // Out of sight there is nobody to hang it on, and nobody shouts from behind a wall.
    if (text !== '' && mouth?.visible === true) {
      bubbles.say(mouth, text, loud);
      voices.say(who, voiceId(who), text, { loud });
    }
  };

  const resent = (who: Walker, by: Injury): void => {
    if (who.person === null) return;
    memory.of(who.person.id).grudge = by;
    memory.save();
  };

  const street = onStreet(host);
  const life = createStreetLife({
    // The street as drawn. The grid is up to a third of a metre over it.
    streetAt: (x, z) => (street.wheelAt ?? street.streetAt)(x, z),
    groundAt: (x, z) => street.groundAt(x, z),
    // What is left of the pavement under a ramp is not one.
    isRoad: (x, z) => (isRampAt(x, z) ? null : host.isRoad(x, z)),
    footprintsNear: (x, z, radiusM) => atLevel(-Infinity, () => host.footprintsNear(x, z, radiusM)),
    cars: passingCars,
    say,
    struck(who, by, speedMps) {
      const hard = Math.min(1, speedMps / 16);
      mixer.play(by === 'car' ? 'impact2' : 'impact1', { gain: 0.45 + hard * 0.4, rate: 1.1 });
      mixer.cue('struck', { at: who });
      if (speedMps > 6) mixer.cue('tumble', { at: who, delayS: 0.12 });
      haptics.crash(3 + speedMps * 0.45);
      // Whatever they were in the middle of saying, they are not any more.
      const mouth = mouthOf(who);
      if (mouth != null) bubbles.hush(mouth);
      voices.hush(who);
      resent(who, by);
    },
    hitPlayer(_who, amount) {
      blow = (blow + 1) % IMPACTS.length;
      mixer.play(IMPACTS[blow] ?? 'impact1', { gain: 0.7, rate: 0.95 + random() * 0.15 });
      host.hurt(amount);
      hitPlayerS = JUST_HIT_S;
    },
    landed(who, speedMps) {
      const away = Math.hypot(who.x - playerX, who.z - playerZ);
      if (away >= 40) return;
      const strength = Math.min(1, 0.4 + speedMps * 0.08);
      if (mixer.cue('knockDown', { at: who, strength })) {
        mixer.cue('getUp', { at: who, delayS: 1.6 });
      } else mixer.play('trashHit1', { gain: Math.min(0.5, speedMps * 0.06), rate: 0.8 });
    },
    bumped() {
      host.playPlayerLine?.('bump');
    },
    harmed(who, how, speedMps) {
      if (how === 'punched') {
        // Taking a swing at anybody else is a disagreement.
        if (who.duty !== null) reportCrime('officer');
      } else if (how === 'beaten') reportCrime(who.duty === null ? 'knockout' : 'officer');
      else if (speedMps > (how === 'car' ? RUN_OVER_MPS : RIDDEN_OVER_MPS)) {
        reportCrime(who.duty === null ? 'runOver' : 'officer');
      }
    },
    random,
  });
  reportPedestrians(life.walkers);
  reportPunchable(standing);
  reportGrievances({
    provoke(who) {
      const walker = life.walkers.find((one) => one === who);
      return walker !== undefined && life.provoke(walker);
    },
    eject: life.eject,
  });
  reportOfficers({
    deploy: life.deploy,
    recall: life.recall,
    isThere: (who) => life.walkers.includes(who),
  });

  const stepIn = createStepIn(life, MOST_BODIES);
  /** Some keep the figure they are, for what they have on: they only talk. */
  const hasBody = (who: Walker): boolean => who.extra?.keepsFigure !== true && life.isAbout(who);

  const view: StreetView = {
    world: 'mission',
    x: 0,
    y: 0,
    z: 0,
    headingRad: 0,
    speedMps: 0,
    onFoot: true,
    ride: null,
    cameraX: 0,
    cameraZ: 0,
    forwardX: 0,
    forwardZ: 1,
    lookBack: false,
    night: 0,
    held: false,
    inRoom: null,
  };
  /** Staged people of the room the player is in, whoever else is staged across the city. */
  const inRoom = (x: number, z: number): boolean =>
    Math.hypot(x - playerX, z - playerZ) < 40 && host.room?.()?.floorAt(x, z) !== null;

  const isSpeaking = (who: Walker): boolean => {
    const mouth = mouthOf(who);
    return mouth != null && bubbles.isTalking(mouth);
  };
  let scenery: { -readonly [Key in keyof Scenery]: Scenery[Key] } | null = null;

  host
    .character()
    .then((loaded: LoadedCharacter) => {
      if (disposed) return;
      const material = host.materials.get('people');
      if (!(material instanceof MeshLambertMaterial)) return;
      const paint = createPeoplePaint(material);
      lendStreetPaint(paint);
      crowd = createCrowd(host.scene, loaded, paint, (body) => {
        bubbles.hush(body);
      });
      kit = createKit(material);
      host.budget.addInstanced(KIT_ID, kit.mesh, 'what people carry: phones, a dog, records');
      undress = () => {
        lendStreetPaint(null);
        crowd?.dispose();
        host.budget.remove(KIT_ID);
        kit?.dispose();
        paint.dispose();
      };
    })
    .catch((error: unknown) => {
      // An empty street is a duller game and still a game.
      console.warn('[upstart] the people failed to load:', error);
    });
  let undress = (): void => undefined;

  /** Lines somebody staged has not said yet. */
  const unheard = (walker: Walker | null): readonly string[] | null => {
    const says = walker?.staged?.says;
    return says !== undefined && says.length > 0 && !heard.has(says) ? says : null;
  };

  const findTarget = (frame: WorldFrame): void => {
    target = null;
    if (!onFoot || frame.held || frame.detached || panel.open || afterTalkS > 0) return;
    const { x, y, z, headingRad } = frame.player;
    const { car } = frame;
    const byCar = car !== null && Math.hypot(car.x - x, car.z - z) < NEAR_CAR_M;
    // In a chair the button is the laptop's, and beside one it is whichever is nearer.
    const seatM = host.room?.()?.seatM ?? Number.POSITIVE_INFINITY;
    let best = Math.min(seatM, byCar ? REACH_BY_CAR_M : REACH_M);
    const consider = (px: number, py: number, pz: number): boolean => {
      const dx = px - x;
      const dz = pz - z;
      const apart = Math.hypot(dx, dz);
      if (apart >= best || Math.abs(py - y) > 1.6) return false;
      const off = Math.atan2(dx, dz) - headingRad;
      if (apart > 0.5 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > FACING_RAD) {
        return false;
      }
      best = apart;
      nearest.x = px;
      nearest.z = pz;
      target = nearest;
      return true;
    };
    for (const who of life.walkers) {
      if (!life.isAbout(who) || isFloored(who) || who.doing === 'fuming') continue;
      if (isFighting(who) || who.doing === 'flee' || who.duty !== null) continue;
      const serves = who.person?.serves === true || who.staged?.serves === true;
      if (serves && unheard(who) === null) continue;
      // Who has had his say at his table does not keep anybody from the chair next to him.
      if (seatM < SEAT_WINS_M && who.staged?.says !== undefined && unheard(who) === null) continue;
      if (!consider(who.x, who.y, who.z)) continue;
      nearest.walker = who;
      nearest.person = who.person;
    }
    for (const guest of partyGoers()) {
      if (!consider(guest.x, guest.y, guest.z)) continue;
      nearest.walker = null;
      nearest.person = personById(guest.id);
    }
  };

  const canBeSeen = (who: Walker): boolean =>
    mouthOf(who)?.visible === true && !isHidden(focusView, who, life.wallsRound(who));

  function* focusable(): Iterable<Walker> {
    for (const who of life.walkers) {
      if (!life.isAbout(who) || isFloored(who) || who.duty !== null) continue;
      if (who === focused ? unseenS < OUT_OF_SIGHT_S : canBeSeen(who)) yield who;
    }
  }

  /** Stops somebody where they are, turned to the player, for this long. */
  const hold = (who: Walker, seconds: number): void => {
    if (stopped !== null && stopped !== who) life.endTalk(stopped);
    life.startTalk(who);
    stopped = who;
    stoppedS = seconds;
  };

  const playerMouth: Mouth = {
    visible: true,
    headAt: (out) => out.set(playerX, view.y + PLAYER_HEAD_M, playerZ),
  };

  /** Whoever the player means when they say something out loud. */
  const listener = (headingRad: number, reachM: number): Walker | null => {
    const within = (who: Walker, m: number): boolean =>
      Math.hypot(who.x - playerX, who.z - playerZ) <= m;
    if (focused !== null && within(focused, reachM)) return focused;
    Object.assign(focusView, { x: playerX, y: view.y, z: playerZ, headingRad });
    const near = [...focusable()].filter((who) => within(who, reachM));
    const ahead = pickFocus(focusView, near, null);
    if (ahead !== null) return ahead;
    return near.find((who) => within(who, AT_ELBOW_M) && Math.abs(who.y - view.y) < 1.6) ?? null;
  };

  /** Too busy to be stopped for a word: in a temper, a fight, or running from one. */
  const isTakenUp = (who: Walker): boolean =>
    who.doing === 'dodge' ||
    who.doing === 'flinch' ||
    who.doing === 'fuming' ||
    isBusyWithPlayer(who);

  const answer = (who: Walker, tone: Tone, heardText?: string): void => {
    if (isFloored(who) || !life.isAbout(who) || who.duty !== null) return;
    const { person } = who;
    const words =
      heardText === undefined
        ? null
        : answerTo(
            heardText,
            { name: who.staged?.name ?? person?.name ?? null, hasNoTime: isTakenUp(who) },
            random(),
          ).line;
    if (words !== null && isBusyWithPlayer(who)) {
      say(who, words, true);
      return;
    }
    if (isBusyWithPlayer(who)) {
      voices.say(who, voiceId(who), soundOf('busy', random()), { loud: true });
      return;
    }
    const reply = replyTo(
      tone,
      {
        mood: person?.mood ?? 'neutral',
        annoyance: annoyance.get(who) ?? 0,
        grudge: who.doing === 'fuming' || (person !== null && memory.of(person.id).grudge !== null),
      },
      random(),
    );
    annoyance.set(who, reply.annoyance);
    who.signal = reply.answer;
    who.signalS = ANSWER_S[reply.answer];
    if (stopped === who) stoppedS = who.signalS;
    crowd?.setExpression(who, reply.expression, 3);
    if (words === null) voices.say(who, voiceId(who), soundOf(reply.answer, random()));
    else {
      // They stay until it can have been read.
      if (stopped === who) stoppedS = Math.max(stoppedS, lineSeconds(words));
      say(who, words);
    }
  };

  const converse = (with_: Candidate, person: Person): void => {
    const { walker } = with_;
    const staged = walker?.staged;
    const says = staged?.says;
    talking = { ...with_ };
    // What they were about to answer is overtaken by the conversation.
    if (answering?.who === walker) answering = null;
    if (walker !== null) {
      if (stopped === walker) stopped = null;
      const mouth = mouthOf(walker);
      if (mouth != null) bubbles.hush(mouth);
      life.startTalk(walker);
    }
    const talk = startTalk(person, memory.of(person.id), {
      drunk: isDrunk,
      night: CITY_UNIFORMS.night.value > 0.5,
      says,
      replies: staged?.replies,
      random,
    });
    // Somebody dancing at the party has no walker, and is heard from where they stand.
    const mouthAt = walker ?? { x: with_.x, z: with_.z };
    mixer.cue('talkOpen');
    // Whoever staged them may have given them another name for it.
    const speaker = {
      ...person,
      name: staged?.name ?? person.name,
      role: staged?.role ?? person.role,
    };
    panel.start(speaker, talk, {
      onLine(cross, text, pace) {
        voices.say(mouthAt, person.id, text, { pace });
        if (walker !== null) crowd?.setExpression(walker, cross ? 'angry' : 'happy', 4);
      },
      onSkip() {
        voices.hush(mouthAt);
      },
      mouth: () => (voices.isTalking(mouthAt) ? voices.isOpen(mouthAt) : null),
      onClose() {
        voices.hush(mouthAt);
        talking = null;
        afterTalkS = AFTER_TALK_S;
        if (walker !== null) life.endTalk(walker);
        if (disposed) return;
        if (says !== undefined) heard.add(says);
        memory.save();
        host.emit({
          kind: 'talk',
          who: person.id,
          ...(talk.chosen === null ? {} : { choice: talk.chosen }),
        });
        staged?.onHeard?.(talk.chosen);
      },
    });
  };

  /** Things people say or do without being asked, one at a time. */
  const remark = (frame: WorldFrame): void => {
    const { deltaS } = frame;
    remarkS -= deltaS;
    waveS -= deltaS;
    staffS -= deltaS;
    for (const who of life.walkers) {
      who.waveS -= deltaS;
      who.signalS -= deltaS;
      const cross = annoyance.get(who);
      if (cross !== undefined && cross > 0) annoyance.set(who, fadeAnnoyance(cross, deltaS));
    }
    if (!onFoot || frame.held || panel.open) return;
    const night = CITY_UNIFORMS.night.value > 0.5;
    for (const who of life.walkers) {
      if (who.greetCoolS > 0 || !life.isAbout(who) || isFloored(who)) continue;
      if (who.doing === 'chat' || who.doing === 'fuming' || who.doing === 'dodge') continue;
      if (isFighting(who) || who.doing === 'flee' || who.bout.waryS > 0) continue;
      if (who.duty !== null) continue;
      const { person } = who;
      const here = linesHere(who.staged);
      // Nobody passes the time of day with whoever just hit them.
      const cross = person !== null && memory.of(person.id).grudge !== null;
      if (cross || isSpeaking(who)) continue;
      const apart = Math.hypot(who.x - playerX, who.z - playerZ);
      if (apart > WAVE_M || mouthOf(who)?.visible !== true) continue;
      if (person?.serves === true) {
        if (apart > STAFF_GREET_M || staffS > 0) continue;
        staffS = 5;
        who.greetCoolS = 75;
        who.waveS = 1.4;
        if (here !== null) {
          say(who, calledOut.has(here) ? any(here) : (here[0] ?? ''));
          calledOut.add(here);
          return;
        }
        const known = memory.of(person.id);
        say(who, known.met === 0 ? (person.voice.first[0] ?? '') : any(person.voice.again));
        // Behind a counter this is all the small talk there is, so it is what counts.
        known.met += 1;
        memory.save();
        return;
      }
      if (remarkS <= 0 && apart < REMARK_M && (isDrunk || night)) {
        who.greetCoolS = 90;
        remarkS = 14 + random() * 14;
        say(who, any(here ?? (isDrunk ? who.voice.drunk : who.voice.night)));
        return;
      }
      if (waveS > 0 || person === null) continue;
      if (person.mood === 'angry' || memory.of(person.id).met === 0) continue;
      // They know you, so they say so.
      who.greetCoolS = 80;
      who.waveS = 1.7;
      waveS = 9;
      crowd?.setExpression(who, 'happy', 2.4);
      return;
    }
  };

  return {
    id: 'people',

    update(frame) {
      const { player, camera, deltaS } = frame;
      playerX = player.x;
      playerZ = player.z;
      onFoot = player.mode === 'onFoot' && player.alive && !player.flying;
      if (wasAlive && !player.alive && hitPlayerS > 0) host.playPlayerLine?.('fightLost');
      wasAlive = player.alive;
      hitPlayerS -= deltaS;
      afterTalkS -= deltaS;
      isDrunk = player.drunk === true;

      const guests = partyGoers();
      if (guests.length !== partySize) {
        partySize = guests.length;
        partyIds = new Set(guests.map((guest) => guest.id));
        life.exclude(partyIds);
      }
      life.stage(host.staged());

      view.world = frame.world;
      view.x = player.x;
      view.y = player.y;
      view.z = player.z;
      view.headingRad = player.headingRad;
      view.speedMps = player.speedMps;
      view.onFoot = onFoot;
      view.ride = frame.ride;
      view.cameraX = camera.position.x;
      view.cameraZ = camera.position.z;
      view.forwardX = frame.forwardX;
      view.forwardZ = frame.forwardZ;
      view.lookBack = frame.lookBack;
      view.night = CITY_UNIFORMS.night.value;
      // Nobody is hit in the middle of a sentence. The clock on their temper runs on.
      view.held = frame.held || panel.open;
      view.inRoom = (host.room?.() ?? null) === null ? null : inRoom;
      stepIn.update(deltaS, view);
      life.update(deltaS, view);
      standing.length = 0;
      for (const who of life.walkers) {
        if (life.isAbout(who) && !isFloored(who)) standing.push(who);
      }

      if (talking !== null) {
        const { walker } = talking;
        const x = walker?.x ?? talking.x;
        const z = walker?.z ?? talking.z;
        const gone = walker !== null && !life.walkers.includes(walker);
        // Moved by something else: a journey, a shop that shut, a knock.
        if (gone || !onFoot || Math.hypot(x - playerX, z - playerZ) > LOST_M) panel.close();
      }
      focusView.x = playerX;
      focusView.y = player.y;
      focusView.z = playerZ;
      const unseen = focused !== null && isHidden(focusView, focused, life.wallsRound(focused));
      unseenS = unseen ? unseenS + deltaS : 0;
      stoppedS -= deltaS;
      if (stopped !== null && stoppedS <= 0) {
        life.endTalk(stopped);
        stopped = null;
      }
      if (answering !== null) {
        answering.inS -= deltaS;
        // A recording that was late in arriving is still heard out.
        if (answering.inS <= 0 && host.isPlayerTalking?.() !== true) {
          const { who, tone, heard: words } = answering;
          answering = null;
          if (life.walkers.includes(who)) answer(who, tone, words);
        }
      }
      panel.update(deltaS);
      remark(frame);
      findTarget(frame);

      if (crowd !== null && kit !== null) {
        scenery ??= {
          camera,
          playerX: 0,
          playerY: 0,
          playerZ: 0,
          // By ear where they can be heard, and as long as the line is up where they cannot.
          isSpeaking: (who) =>
            voices.isTalking(who) || (mixer.speechLevel === 0 && isSpeaking(who)),
          talkEnergy: 0,
          talkCross: false,
        };
        scenery.camera = camera;
        scenery.playerX = playerX;
        scenery.playerY = player.y;
        scenery.playerZ = playerZ;
        scenery.talkEnergy = panel.speaking ? 1 : 0;
        scenery.talkCross = panel.cross;
        crowd.update(deltaS, frame.elapsedS, life.walkers, hasBody, scenery, kit);
        const { bodyOf } = crowd;
        stepIn.settle(bodyOf);
      }
      bubbles.update(deltaS, camera, width, height);
      voices.update(deltaS, {
        x: playerX,
        z: playerZ,
        forwardX: frame.forwardX,
        forwardZ: frame.forwardZ,
      });
    },

    prompt() {
      if (target === null) return null;
      const { person, walker } = target;
      if (person === null) return 'to say hello';
      return `to talk to ${walker?.staged?.name ?? person.name}`;
    },

    interact() {
      if (target === null) return false;
      const { person, walker } = target;
      if (person !== null) {
        converse(target, person);
        return true;
      }
      if (walker === null) return false;
      life.react(walker, 'again');
      crowd?.setExpression(walker, 'happy', 2);
      if (stopped !== null) life.endTalk(stopped);
      life.startTalk(walker);
      stopped = walker;
      stoppedS = STOPPED_S;
      afterTalkS = STOPPED_S;
      return true;
    },

    focus(headingRad) {
      if (headingRad === null || !onFoot || panel.open) {
        focused = null;
        return null;
      }
      focusView.x = playerX;
      focusView.y = view.y;
      focusView.z = playerZ;
      focusView.headingRad = headingRad;
      focused = pickFocus(focusView, focusable(), focused);
      if (focused === null) return null;
      mouthOf(focused)?.headAt(overHead);
      focusTarget.name = focused.staged?.name ?? focused.person?.name ?? null;
      focusTarget.x = focused.x;
      focusTarget.y = overHead.y;
      focusTarget.z = focused.z;
      focusTarget.greeted = greeted.has(focused);
      focusTarget.speaking = isSpeaking(focused);
      return focusTarget;
    },

    address(tone, afterS) {
      if (focused === null || panel.open) return false;
      const who = focused;
      if (tone === 'friendly') greeted.add(who);
      // They saw to their own hello just now, and this is the answer to the player's.
      who.greetCoolS = Math.max(who.greetCoolS, 30);
      // The last word counts, but never puts off an answer already on its way, or somebody
      // hammering the button would not get one at all.
      const dueS = answering?.who === who ? Math.min(answering.inS, afterS) : afterS;
      answering = { who, tone, inS: dueS };
      // Whoever is minding a counter answers from behind it, and nobody is talked out of a temper.
      // Nor out of a fight, or out of running away from one.
      if (who.person?.serves !== true && !isTakenUp(who)) hold(who, afterS + 0.5);
      return true;
    },

    tell(text, headingRad, reachM) {
      if (!onFoot || panel.open) return false;
      bubbles.say(playerMouth, text);
      const who = listener(headingRad, reachM);
      if (who === null) return false;
      const { tone } = answerTo(text, { name: null, hasNoTime: false }, 0);
      if (tone === 'friendly') greeted.add(who);
      who.greetCoolS = Math.max(who.greetCoolS, 30);
      answering = { who, tone, inS: HEARD_S, heard: text };
      if (who.person?.serves !== true && !isTakenUp(who)) hold(who, HEARD_S + 0.5);
      return true;
    },

    punch(x, z, headingRad) {
      const who = life.punch(x, z, headingRad);
      if (who === null) return false;
      resent(who, 'punch');
      if (isFloored(who)) host.playPlayerLine?.('fightWon');
      return true;
    },

    hear(honk) {
      for (const { who, act } of life.hear(honk)) {
        crowd?.setExpression(who, FACE[act], 3);
        if (who.person?.with === 'dog') {
          const ear = {
            x: honk.x,
            z: honk.z,
            forwardX: Math.sin(honk.headingRad),
            forwardZ: Math.cos(honk.headingRad),
          };
          const { gain, pan } = heardFrom(who, ear);
          playSound(host.mixer, woof(), gain * 0.5, pan);
        }
        // It counts against the player when they next say hello.
        if (FACE[act] !== 'angry') continue;
        annoyance.set(who, Math.min(1, (annoyance.get(who) ?? 0) + 0.25));
      }
    },

    collectMovers(x, z, radiusM, out) {
      // People give way to a car by getting out of it, or by not getting out of it.
      if (!onFoot) return;
      for (const who of life.walkers) {
        if ((who.spot === null && !isFighting(who)) || who.tumble !== null || !life.isAbout(who))
          continue;
        // Whoever comes along steps aside, as the figure under them does.
        if ((who.extra?.mps ?? 0) > 0 && who.isInPlace) continue;
        if (Math.hypot(who.x - x, who.z - z) > radiusM) continue;
        let box = boxes.get(who);
        if (box === undefined) {
          box = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 };
          boxes.set(who, box);
        }
        box.minX = who.x - PERSON_RADIUS_M;
        box.maxX = who.x + PERSON_RADIUS_M;
        box.minZ = who.z - PERSON_RADIUS_M;
        box.maxZ = who.z + PERSON_RADIUS_M;
        box.maxY = who.y + 1.8;
        out.push(box);
      }
    },

    vacate() {
      life.calm();
    },

    get busy() {
      return panel.open;
    },

    dispose() {
      disposed = true;
      window.removeEventListener('resize', measure);
      panel.dispose();
      voices.clear();
      bubbles.dispose();
      reportPedestrians([]);
      reportPunchable([]);
      reportGrievances(null);
      reportOfficers(null);
      stepIn.dispose();
      life.clear();
      undress();
    },
  };
}

function readStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
