/**
 * The people of Chinatown who are there for something: card players, a class of tai chi, whoever
 * sells the greens on Stockton Street, two strings and a bow, and a lion. All of them in one draw,
 * with a body only while the player is near enough to see it.
 */

import type { Vector3 } from 'three';

import { minutesOfDay } from '../career/day-dial.js';
import { paint } from '../park/parts.js';
import { createBubbles, type Mouth } from '../people/bubbles.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import { playSound } from '../sights/sounds.js';
import { ball, strut } from '../sights/shapes.js';
import { buildFigure, figureOf, tube, type Figure } from '../valencia/folk-shapes.js';
import { createFolk, type Actor, type Pose } from '../valencia/folk.js';
import { everySo, reach, sit, smooth, stand, tell } from '../valencia/poses.js';
import type { Blocker } from '../world/blockers.js';
import { Onlooker } from '../world/sf-near.js';

import { DANCE_S, lionBack, lionDrum, lionFront, moodAt, moveLion, newLion, poseLion, STROKE_S, strokeAt, between } from './lion.js'; // prettier-ignore
import { clothesFor, DRUM, ERHU, ERHU_LINES, isOut, LINES, RING, SQUARE, type Post } from './people.js'; // prettier-ignore
import { crack, cymbal, drum, erhu, PHRASE_S } from './tones.js';

const SEEN_M = 62;
const LOST_M = 72;
const MAKE_S = 0.04;
const TALK_M = 1.9;
/** The lion lies there for so long between two dances, if nobody pays for one. */
const REST_S = 240;
/** Nobody has a dance to themselves by being anywhere in the quarter. */
const AUDIENCE_M = 48;
const DRUM_HEARD_M = 95;
const ERHU_HEARD_M = 34;
const DANCE_PRICE = 2;
const LETTUCE_PRICE = 3;
const TIP = 1;
const FEED_M = 3.4;
/** From the lettuce leaving the hand to the last leaf on the ground. */
const MEAL_S = 3.4;
const LEAVES = 6;

const SOLID_M = 0.27;

export interface Offer {
  readonly prompt: string;
  run(): void;
}

export interface Life {
  /** @param sellers Who has crates out in the streets that are up. */
  step(frame: WorldFrame, sellers: readonly Post[], isAbout: boolean): void;
  light(boost: number): void;
  readonly offer: Offer | null;
  movers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

interface Body {
  readonly post: Post;
  readonly actor: Actor;
  readonly y: number;
  readonly mouth: Mouth;
  readonly extra: Actor | null;
  heardS: number;
}

/** The long slow one: from foot to foot, and the hands going round something that is not there. */
function float(pose: Pose, t: number): void {
  stand(pose, 0, 0);
  const s = t * 0.55;
  const [sway, swell] = [Math.sin(s), Math.cos(s)];
  pose.look = -sway * 0.35;
  pose.up = 0;
  pose.tilt = 0;
  pose.lean = 0.04;
  pose.twist = sway * 0.5;
  pose.drop = 0.13 + 0.05 * Math.cos(s * 2);
  for (const [leg, side] of [[pose.legLeft, 1], [pose.legRight, -1]] as const) {
    leg.out = 0.3;
    leg.fore = 0.5 + side * sway * 0.22;
    leg.bend = 0.72 + side * sway * 0.34;
  } // prettier-ignore
  reach(pose.left, 0.36 + sway * 0.09, 0.06 - swell * 0.24);
  reach(pose.right, 0.36 - sway * 0.09, 0.06 + swell * 0.24);
  pose.left.turn = pose.right.turn = 0.7;
  pose.left.out = 0.25 + sway * 0.25;
  pose.right.out = 0.25 - sway * 0.25;
}

/** Cards in the left hand, and now and then one of them put down harder than it has to be. */
function play(pose: Pose, t: number, seed: number): void {
  sit(pose, t, seed, 0.47);
  const down = smooth(everySo(t + seed * 3.1, 9 + (seed % 5), 0.16));
  reach(pose.left, 0.27, 0.12, pose.lean);
  pose.left.turn = 0.5;
  reach(pose.right, 0.26 + down * 0.22, 0.1 - Math.sin(down * Math.PI) * 0.16 + down * 0.16, pose.lean); // prettier-ignore
  pose.right.turn = 0.45 - down * 0.2;
  pose.up = -0.3 + down * 0.12 + Math.max(0, Math.sin(t * 0.33 + seed)) * 0.32;
  pose.look *= 1.4;
}

/** The left hand on the strings, the right one drawing the bow across his knee. */
function bow(pose: Pose, t: number, isPlaying: boolean): void {
  sit(pose, t, 3, 0.42);
  const s = isPlaying ? Math.sin(t * 2.45) : -0.6;
  pose.lean = 0.06 + (isPlaying ? Math.sin(t * 0.8) * 0.05 : 0);
  pose.tilt = isPlaying ? Math.sin(t * 0.61) * 0.06 : 0;
  pose.up = -0.12;
  pose.look = 0.2;
  reach(pose.left, 0.3, -0.02 + (isPlaying ? Math.sin(t * 1.3) * 0.05 : 0.2), pose.lean);
  pose.left.turn = 0.35;
  reach(pose.right, 0.26, 0.38, pose.lean);
  pose.right.out = 0.28 + s * 0.24;
  pose.right.turn = 0.4 - s * 0.35;
}

function beat(pose: Pose, t: number, isGoing: boolean, seed: number): void {
  stand(pose, t, seed);
  if (!isGoing) return;
  const s = (t / STROKE_S) * Math.PI;
  pose.lean = 0.12 + Math.sin(s) * 0.02;
  pose.up = 0.1;
  reach(pose.left, 0.4, 0.1 + Math.sin(s) * 0.12, pose.lean);
  reach(pose.right, 0.4, 0.1 - Math.sin(s) * 0.12, pose.lean);
}
/** Two plates of brass, an arm's length from anybody's ear but his own. */
function clash(pose: Pose, t: number, sinceS: number, seed: number): void {
  stand(pose, t, seed);
  const apart = Math.min(1, sinceS / 0.3);
  for (const arm of [pose.left, pose.right]) {
    reach(arm, 0.34, 0.08, 0);
    arm.out = apart * 0.34;
    arm.turn = 0.75;
  }
}

/** A stool, the case open before it with what others have thought it worth, and the fiddle itself. */
const erhuThings = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      b.box(0, 0, 0, 0.36, 0.4, 0.3, paint(0x6b4a2a));
      const wood = paint(0x3a1a12);
      strut(b, [0.12, 0.52, 0.17], [0.12, 1.32, 0.24], 0.016, wood, 4);
      strut(b, [0.12, 0.5, 0.11], [0.12, 0.5, 0.25], 0.055, wood, 4);
      strut(b, [0.12, 0.5, 0.25], [0.12, 0.5, 0.256], 0.053, paint(0xc9b98a), 4);
      for (const y of [1.18, 1.26]) strut(b, [0.12, y, 0.14], [0.12, y, 0.24], 0.011, wood, 4);
      strut(b, [-0.36, 0.55, 0.24], [0.2, 0.53, 0.24], 0.007, paint(0xe8dfc8), 3);
      b.box(-0.1, 0, 0.95, 0.8, 0.07, 0.24, paint(0x23201f), paint(0x23201f));
      b.box(-0.1, 0.06, 0.95, 0.74, 0.015, 0.19, paint(0x8c2a2a));
      for (const [x, z] of [[-0.3, 0.92], [-0.12, 0.99], [0.02, 0.91]] as const) b.box(x, 0.075, z, 0.12, 0.004, 0.055, paint(0x9db58a)); // prettier-ignore
    },
  ]); // prettier-ignore
const drumsticks = (hex: number): Figure =>
  figureOf('thing', (b) => [
    () => {
      ball(b, 0, 0, 0, [0.12, 0.1, 0.12], paint(hex), 7, 5);
      for (const [x, z] of [[-0.07, 0.03], [0.07, -0.02], [0, 0.08], [0.01, -0.08]] as const) ball(b, x, 0.03, z, [0.09, 0.075, 0.09], paint(hex + 0x101408), 6, 4); // prettier-ignore
    },
  ]); // prettier-ignore
const leaf = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      tube(b, 0, [[0, 0.02, 0.05], [0.012, 0.07, 0.09], [0.02, 0.03, 0.05]], paint(0x8fc25a), 6); // prettier-ignore
    },
  ]); // prettier-ignore

export function createLife(host: WorldHost): Life {
  const { mixer } = host;
  const folk = createFolk(host.materials.get('sights'), { x: 0, z: 0 });
  folk.mesh.castShadow = true;
  folk.mesh.visible = false;
  host.budget.addMergedStatic('chinatown-folk', folk.mesh, 'people of Chinatown, and a lion');
  const onlooker = new Onlooker((camera) => {
    folk.look(camera);
  });
  host.scene.add(onlooker);
  const bubbles = createBubbles(host.container);
  const bodies = new Map<Post, Body>();
  const figures = new Map<string, Figure>();
  const lion = newLion(RING[0], RING[1], Math.atan2(DRUM[0] - RING[0], DRUM[1] - RING[1]) + 0.5);
  let troupe: { front: Actor; back: Actor; drum: Actor; lettuce: Actor; leaves: Actor[] } | null = null; // prettier-ignore
  let offer: Offer | null = null;
  let lamp = 1;
  let makeS = 0;
  let clock = 0;
  let restS = REST_S - 14;
  /** Below nought nobody is dancing. */
  let danceS = -1;
  let stroke = 0;
  let clashS = 9;
  let bowed = 0;
  let mealS = Infinity;
  let mealFrom = { x: 0, y: 0, z: 0 };
  let phraseS = PHRASE_S + 3;
  let phrase = 0;
  let isThanking = false;
  const said = new Map<string, number>();

  const make = (key: string, build: () => Figure): Figure => {
    const had = figures.get(key);
    if (had !== undefined) return had;
    const made = build();
    figures.set(key, made);
    return made;
  };
  const shine = (actor: Actor | null): void => {
    if (actor !== null) folk.tint(actor, lamp, lamp, lamp);
  };
  const add = (key: string, build: () => Figure, size = 1): Actor | null => {
    const actor = folk.add(make(key, build), size);
    shine(actor);
    return actor;
  };
  const loudness = (away: number, reachM: number): number => Math.max(0, 1 - away / reachM) ** 1.8;

  function raise(post: Post): void {
    const actor = add(`body ${String(post.seed)}`, () => buildFigure(clothesFor(post)), 0.93 + (post.seed % 7) * 0.014); // prettier-ignore
    if (actor === null) return;
    const ground = host.groundAt(post.x, post.z);
    const y = post.y ?? host.pavementAt?.(post.x, post.z, ground) ?? ground;
    const extra = post.doing === 'erhu' ? add('erhu', erhuThings) : null;
    for (const one of [actor, extra]) {
      if (one === null) continue;
      Object.assign(one, { x: post.x, y, z: post.z, yawRad: post.yaw, isShown: true });
    }
    const isSitting = post.doing === 'cards' || post.doing === 'erhu';
    const mouth: Mouth = {
      get visible() {
        return bodies.has(post);
      },
      headAt(out: Vector3): void {
        out.set(post.x, y + (isSitting ? 1.5 : 1.95), post.z);
      },
    };
    bodies.set(post, { post, actor, y, mouth, extra, heardS: 0 });
  }
  function drop(post: Post, body: Body): void {
    bubbles.hush(body.mouth);
    folk.remove(body.actor);
    if (body.extra !== null) folk.remove(body.extra);
    bodies.delete(post);
  }
  function raiseTroupe(): void {
    const front = add('lion front', lionFront);
    const back = add('lion back', lionBack);
    const skin = add('lion drum', lionDrum);
    const lettuce = add('lettuce', () => drumsticks(0x7fb84e));
    const leaves = Array.from({ length: LEAVES }, () => add('leaf', leaf)).filter((one) => one !== null); // prettier-ignore
    if (front === null || back === null || skin === null || lettuce === null) return;
    const y = host.groundAt(DRUM[0], DRUM[1]);
    Object.assign(skin, { x: DRUM[0], y, z: DRUM[1], isShown: true });
    troupe = { front, back, drum: skin, lettuce, leaves };
  }
  function dropTroupe(): void {
    if (troupe === null) return;
    for (const one of [troupe.front, troupe.back, troupe.drum, troupe.lettuce, ...troupe.leaves]) folk.remove(one); // prettier-ignore
    troupe = null;
    danceS = -1;
    mealS = Infinity;
  }

  /** Who is near enough is given a body, one at a time: each of them is a millisecond of work. */
  function choose(
    x: number,
    z: number,
    posts: readonly Post[],
    hour: number,
    deltaS: number,
    isAbout: boolean,
  ): void {
    for (const [post, body] of bodies) {
      const away = isAbout ? Math.hypot(post.x - x, post.z - z) : Infinity;
      if (away > LOST_M || !posts.includes(post) || (!isOut(post.doing, hour) && away > 25)) drop(post, body); // prettier-ignore
    }
    const ring = isAbout ? Math.hypot(RING[0] - x, RING[1] - z) : Infinity;
    const isDancing = danceS >= 0;
    if (troupe !== null && (ring > LOST_M + 12 || (!isOut('drum', hour) && ring > 25 && !isDancing))) dropTroupe(); // prettier-ignore
    makeS -= deltaS;
    if (makeS > 0 || !isAbout) return;
    makeS = MAKE_S;
    if (troupe === null && ring < SEEN_M + 10 && isOut('drum', hour)) {
      raiseTroupe();
      return;
    }
    let best: Post | null = null;
    let least = SEEN_M;
    for (const post of posts) {
      if (bodies.has(post) || !isOut(post.doing, hour)) continue;
      const away = Math.hypot(post.x - x, post.z - z);
      if (away >= least) continue;
      least = away;
      best = post;
    }
    if (best !== null) raise(best);
  }

  function pose({ post, actor, y, extra }: Body, isPlaying: boolean): void {
    const { doing, seed } = post;
    const [p, t] = [actor.pose, clock + seed * 2.3];
    switch (doing) {
      case 'cards':
        play(p, t, seed);
        break;
      case 'tai-chi':
        // The class is behind its teacher in every way.
        float(p, clock - (seed === 90 ? 0 : 0.5 + (seed % 4) * 0.22));
        break;
      case 'erhu':
        bow(p, clock, isPlaying);
        if (extra !== null) extra.y = y;
        break;
      case 'drum':
        beat(p, danceS, danceS >= 0, seed);
        break;
      case 'cymbal':
        if (danceS >= 0) clash(p, t, clashS, seed);
        else stand(p, t, seed);
        break;
      case 'sell':
        stand(p, t, seed);
        // Something over the crates, in the direction of anybody.
        tell(p, t, seed, smooth(everySo(t, 13 + (seed % 5), 0.4)));
        break;
      case 'kibitz':
        stand(p, t, seed);
        p.up = -0.28;
        p.lean = 0.1;
        // Hands behind the back, where they cannot help.
        p.left.fore = p.right.fore = -0.5;
        p.left.bend = p.right.bend = 0.5;
        p.left.turn = p.right.turn = 0.9;
        break;
    }
  }

  function dance(deltaS: number, x: number, z: number): void {
    if (troupe === null) return;
    const away = Math.hypot(RING[0] - x, RING[1] - z);
    if (danceS < 0) {
      restS += deltaS;
      if (restS > REST_S && away < AUDIENCE_M && isOut('drum', hourNow())) begin();
    } else {
      const before = Math.floor(danceS / STROKE_S);
      danceS += deltaS;
      clashS += deltaS;
      stroke = Math.floor(danceS / STROKE_S);
      if (stroke !== before) {
        const what = strokeAt(danceS);
        const gain = loudness(away, DRUM_HEARD_M);
        if (gain > 0.004 && what !== '.') playSound(mixer, drum(what === 'r'), (what === 'r' ? 0.34 : 0.62) * gain); // prettier-ignore
        if (what === 'C') {
          clashS = 0;
          if (gain > 0.004) playSound(mixer, cymbal(), 0.2 * gain);
        }
      }
      if (danceS >= DANCE_S) {
        danceS = -1;
        restS = 0;
      }
    }
    mealS += deltaS;
    const bite = mealS < MEAL_S ? (mealS < 0.75 ? smooth(mealS * 2.4) : mealS < 2 ? Math.abs(Math.sin(mealS * 11)) * 0.55 : Math.max(0, 1 - (mealS - 2) * 1.6)) : 0; // prettier-ignore
    moveLion(lion, danceS, deltaS, RING, { x, z });
    const { front, back } = troupe;
    const y = host.groundAt(lion.x, lion.z);
    Object.assign(front, { x: lion.x, y: y + lion.upM, z: lion.z, yawRad: lion.yaw, isShown: true }); // prettier-ignore
    Object.assign(back, { x: lion.backX, y, z: lion.backZ, yawRad: lion.backYaw, isShown: true });
    poseLion(lion, front.pose, back.pose, danceS, clock, bite);
    meal(y);
  }

  /** In goes a lettuce, and out come its leaves: that is what luck looks like. */
  function meal(y: number): void {
    if (troupe === null) return;
    const { lettuce, leaves } = troupe;
    const mouth = [lion.x + Math.sin(lion.yaw) * 0.62, y + lion.upM + 1.02, lion.z + Math.cos(lion.yaw) * 0.62] as const; // prettier-ignore
    const thrown = Math.min(1, mealS / 0.6);
    lettuce.isShown = mealS < 0.7;
    lettuce.x = mealFrom.x + (mouth[0] - mealFrom.x) * thrown;
    lettuce.y = mealFrom.y + (mouth[1] - mealFrom.y) * thrown + Math.sin(thrown * Math.PI) * 0.35;
    lettuce.z = mealFrom.z + (mouth[2] - mealFrom.z) * thrown;
    leaves.forEach((one, i) => {
      const t = mealS - 2 - i * 0.05;
      one.isShown = t > 0 && mealS < 14;
      if (!one.isShown) return;
      if (t < 0.03 || one.y === 0) one.yawRad = lion.yaw + (i / (LEAVES - 1) - 0.5) * 1.7;
      const far = Math.min(t, 0.78) * (1.6 + (i % 3) * 0.5);
      if (t < 0.8) {
        one.x = mouth[0] + Math.sin(one.yawRad) * far;
        one.z = mouth[2] + Math.cos(one.yawRad) * far;
        one.y = Math.max(y + 0.015, mouth[1] + t * 1.9 - 4.9 * t * t);
      } else one.y = y + 0.015;
      one.pose.lean = t < 0.8 ? t * 9 : 0;
    });
  }

  function begin(): void {
    danceS = 0;
    stroke = 0;
    clashS = 9;
  }
  function pay(dollars: number): boolean {
    if (host.wallet.spend(dollars)) return true;
    mixer.cue('refused');
    host.haptics.play('slotTick');
    return false;
  }
  function say(body: Body, lines: readonly string[]): void {
    const key = body.post.doing;
    const nth = said.get(key) ?? body.post.seed % lines.length;
    said.set(key, nth + 1);
    const line = lines[nth % lines.length];
    if (line !== undefined) bubbles.say(body.mouth, line);
  }

  const hourNow = (): number => {
    if (host.skyMs === undefined) return 12;
    return minutesOfDay(host.skyMs()) / 60;
  };

  /** He plays when there is somebody to hear it, and rests between two songs. */
  function music(deltaS: number, x: number, z: number): boolean {
    const body = bodies.get(ERHU);
    if (body === undefined) {
      phraseS = PHRASE_S + 3;
      return false;
    }
    phraseS += deltaS;
    const away = Math.hypot(ERHU.x - x, ERHU.z - z);
    const gain = loudness(away, ERHU_HEARD_M);
    const isPlaying = phraseS < PHRASE_S;
    if (phraseS > PHRASE_S + 0.6 && isThanking) {
      isThanking = false;
      say(body, ERHU_LINES);
    }
    if (phraseS > PHRASE_S + 5 && gain > 0.02) {
      phraseS = 0;
      phrase += 1;
      playSound(mixer, erhu(phrase), 0.5 * gain);
    }
    return isPlaying;
  }

  function look(x: number, z: number, headingRad: number): Offer | null {
    if (troupe !== null) {
      const away = Math.hypot(lion.x - x, lion.z - z);
      const isFacing = Math.abs(between(headingRad, Math.atan2(lion.x - x, lion.z - z))) < 1.1;
      if (danceS >= 0 && moodAt(danceS) !== 'rear' && mealS > 12 && away < FEED_M && isFacing)
        return {
          prompt: `to feed it a lettuce, $${String(LETTUCE_PRICE)}`,
          run(): void {
            if (!pay(LETTUCE_PRICE)) return;
            mixer.cue('till', { strength: 0.5 });
            mealS = 0;
            mealFrom = { x, y: host.groundAt(x, z) + 1.15, z };
          },
        };
      if (
        danceS < 0 &&
        Math.min(away, Math.hypot(DRUM[0] - x, DRUM[1] - z) + 0.8) < 2.7 &&
        isFacing
      )
        // prettier-ignore
        return {
          prompt: `to wake the lion, $${String(DANCE_PRICE)}`,
          run(): void {
            if (!pay(DANCE_PRICE)) return;
            mixer.cue('coinsOut', { strength: 0.6 });
            begin();
          },
        };
    }
    let nearest: Body | null = null;
    let least = TALK_M;
    for (const body of bodies.values()) {
      const { post } = body;
      if (post.doing === 'drum' || post.doing === 'cymbal') continue;
      const away = Math.hypot(post.x - x, post.z - z);
      if (away >= least || bubbles.isTalking(body.mouth)) continue;
      if (Math.abs(between(headingRad, Math.atan2(post.x - x, post.z - z))) > 1.1) continue;
      least = away;
      nearest = body;
    }
    if (nearest === null) return null;
    const one = nearest;
    const { doing } = one.post;
    if (doing === 'erhu') {
      if (isThanking) return null;
      return {
        prompt: `to put $${String(TIP)} in his case`,
        run(): void {
          if (!pay(TIP)) return;
          mixer.cue('coinsOut', { strength: 0.5 });
          isThanking = true;
          bowed = 1;
          if (phraseS > PHRASE_S) phraseS = PHRASE_S + 9;
        },
      };
    }
    if (doing === 'drum' || doing === 'cymbal') return null;
    const prompt = { cards: 'to look at the cards', kibitz: 'to ask who is winning', 'tai-chi': 'to join in', sell: 'to ask what it costs' }[doing]; // prettier-ignore
    return {
      prompt,
      run(): void {
        // In the class only one of them talks.
        const teacher = doing === 'tai-chi' ? [...bodies.values()].find((body) => body.post.seed === 90) : one; // prettier-ignore
        say(teacher ?? one, LINES[doing]);
      },
    };
  }

  return {
    step(frame, sellers, isAbout): void {
      const { player } = frame;
      const deltaS = frame.held ? 0 : Math.min(frame.deltaS, 0.1);
      const { x, y, z } = player;
      clock += deltaS;
      const hour = hourNow();
      choose(x, z, [...SQUARE, ERHU, ...sellers], hour, deltaS, isAbout);
      offer = null;
      if (!isAbout) {
        folk.mesh.visible = false;
        bubbles.clear();
        return;
      }
      const isPlaying = music(deltaS, x, z);
      bowed = Math.max(0, bowed - deltaS * 0.7);
      dance(deltaS, x, z);
      if (mealS > 0.68 && mealS - deltaS <= 0.68) playSound(mixer, crack(), 0.5);
      if (mealS > 2 && mealS - deltaS <= 2) host.note('Luck, the wet kind. That is how it is meant to go.'); // prettier-ignore
      for (const body of bodies.values()) {
        const away = Math.hypot(body.post.x - x, body.post.z - z);
        pose(body, isPlaying);
        if (body.post.doing === 'erhu') body.actor.pose.lean += smooth(Math.sin(bowed * Math.PI)) * 0.3; // prettier-ignore
        // They have seen whoever stands there.
        if (away < 2.4 && body.post.doing !== 'tai-chi') {
          const to = between(body.actor.yawRad, Math.atan2(x - body.post.x, z - body.post.z));
          if (Math.abs(to) < 1.5) body.actor.pose.look = Math.max(-1, Math.min(1, to));
        }
      }
      folk.write(x, z);
      const isOnFoot =
        player.mode === 'onFoot' &&
        player.alive &&
        !player.flying &&
        Math.abs(y - host.groundAt(x, z)) < 2.5;
      if (isOnFoot && !frame.held) offer = look(x, z, player.headingRad);
      const { clientWidth, clientHeight } = host.container;
      bubbles.update(deltaS, frame.camera, clientWidth, clientHeight);
    },
    light(boost): void {
      if (Math.abs(boost - lamp) < lamp * 0.05) return;
      lamp = boost;
      for (const { actor, extra } of bodies.values()) {
        shine(actor);
        shine(extra);
      }
      if (troupe === null) return;
      for (const one of [troupe.front, troupe.back, troupe.drum, troupe.lettuce, ...troupe.leaves]) shine(one); // prettier-ignore
    },
    get offer() {
      return offer;
    },
    movers(x, z, radiusM, out): void {
      const block = (at: { x: number; y: number; z: number }, half: number): void => {
        if (Math.abs(at.x - x) > radiusM + 1 || Math.abs(at.z - z) > radiusM + 1) return;
        out.push({ minX: at.x - half, maxX: at.x + half, minZ: at.z - half, maxZ: at.z + half, maxY: at.y + 1.7 }); // prettier-ignore
      };
      for (const { actor } of bodies.values()) block(actor, SOLID_M);
      if (troupe === null) return;
      block(troupe.drum, 0.46);
      block(troupe.front, 0.42);
      block(troupe.back, 0.38);
    },
    dispose(): void {
      for (const [post, body] of [...bodies]) drop(post, body);
      dropTroupe();
      onlooker.removeFromParent();
      host.budget.remove('chinatown-folk');
      folk.dispose();
      bubbles.dispose();
    },
  };
}
