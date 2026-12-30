/**
 * The corner of 20th and Lexington, at any hour: the line for ice cream out of the door and round
 * the corner, those who have theirs all over the pavement, and dogs who hope. Whoever walks up to
 * the door is let through: they have been here before, and you look as if you need it.
 *
 * Metres of the plan. Where everybody goes is `queue.ts`.
 */

import { hash2 } from '../airport/hash.js';
import { toWorld } from '../district/plan.js';
import { FLAVOURS } from '../places/eateries/flavours.js';
import { playSound } from '../sights/sounds.js';

import { dogOf } from './beasts.js';
import { buildFigure, somebody } from './folk-shapes.js';
import type { Actor } from './folk.js';
import type { Spot, Walker } from './line.js';
import { heel, lick, sit, stand, tell, walk, wave } from './poses.js';
import { createQueue, type QueueRules } from './queue.js';
import { STOOL_M, STOOLS, TABLES } from './round.js';
import { yap } from './scenes.js';
import { yawOf, type Playing, type Scene } from './stage.js';

/** The middle of the door, on the line of the houses. */
export const DOOR: Spot = Object.freeze({ u: 79.1, v: 394.4 });
/** The pavement in front of it. */
const BEFORE: Spot = Object.freeze({ u: DOOR.u, v: DOOR.v + 1.3 });

const spot = (u: number, v: number, atU: number, atV: number) => ({ u, v, at: { u: atU, v: atV } });

export const RULES: QueueRules = Object.freeze({
  path: [
    { u: 78, v: 395.42 },
    { u: 74.78, v: 395.42 },
    { u: 74.78, v: 360 },
  ],
  stepM: 0.72,
  people: 23,
  standing: 18,
  everyS: 7.5,
  goes: [
    { u: DOOR.u, v: 395.42 },
    { u: DOOR.u, v: 394.2 },
  ],
  ways: [
    { from: [{ u: 74.75, v: 342 }, { u: 74.75, v: 376 }] },
    { from: [{ u: 114, v: 396.75 }, { u: 74.6, v: 396.75 }, { u: 73.85, v: 395.8 }], beside: 73.85 },
  ],
  out: {
    people: 8,
    comes: [
      { u: DOOR.u, v: 394.2 },
      { u: 79.4, v: 396.3 },
    ],
    spots: [
      spot(76.2, 397.25, 76.9, 397.5),
      spot(85, 397.1, 85.75, 397.25),
      spot(76.95, 397.6, 77, 396.8),
      spot(87.4, 395.45, 88.1, 395.8),
      spot(85.75, 397.45, 85.75, 396.7),
      spot(77.6, 397.2, 76.9, 397.5),
      spot(88.2, 395.5, 87.4, 395.6),
      spot(86.5, 397.1, 85.75, 397.25),
    ],
    offs: [
      [{ u: 77, v: 396.4 }, { u: 86.5, v: 396.2 }, { u: 114, v: 396.2 }],
      [{ u: 86.5, v: 396.2 }, { u: 77, v: 396.5 }, { u: 74.3, v: 396.45 }, { u: 73.75, v: 395 }, { u: 74.3, v: 380 }, { u: 74.3, v: 342 }],
    ],
  },
}); // prettier-ignore

/** Two of them, each beside somebody with an ice cream. */
const DOGS: readonly (Spot & { readonly at: Spot })[] = Object.freeze([
  spot(76.65, 396.75, 76.2, 397.25),
  spot(83.55, 396.2, 82.6, 395.4),
]);
const TALL = [0.94, 1, 1.05, 0.97, 1.02] as const;
/** Metres of the way for a left and a right. */
const STRIDE_M = 1.3;
/** How near the door somebody is let through, and for how long the line waits for them. */
const LET_IN_M = 4;
const FORGET_M = 8;
const PATIENCE_S = 9;
/** Nobody walks through the player: they go round, this far off. */
const ROUND_M = 0.62;
const PAT_M = 1.5;
/** Seen from Valencia Street, where people ask what that line is. */
const SEEN_M = 105;

/** How far somebody steps aside for the player, and back when they are gone. */
class Aside {
  u = 0;
  v = 0;
  step(one: Spot, u: number, v: number, isAfoot: boolean, deltaS: number): void {
    const [du, dv] = [one.u - u, one.v - v];
    const far = Math.max(0.05, Math.hypot(du, dv));
    const by = isAfoot && far < ROUND_M ? ROUND_M - far : 0;
    const share = Math.min(1, deltaS * 7);
    this.u += ((du / far) * by - this.u) * share;
    this.v += ((dv / far) * by - this.v) * share;
  }
}

/** @param shift Where the city's metres are drawn, beside the baked blocks. */
export const creamery = (shift: { readonly x: number; readonly z: number }): Scene => ({
  u: DOOR.u,
  v: DOOR.v,
  seenM: SEEN_M,
  isCrowd: true,
  corners: 118_000,
  isOn: () => true,
  *open(stage) {
    const { host } = stage;
    const queue = createQueue(RULES);
    const scoopOf = (n: number): number => FLAVOURS[(n * 5) % FLAVOURS.length]?.scoop ?? 0xfbf3e4;
    const bring = (seed: number, hasCone: boolean, isSitting = false): Actor | null => {
      const extra = hasCone ? { holds: 'cone' as const, scoop: scoopOf(seed) } : {};
      return stage.add(buildFigure(somebody(seed, extra, isSitting)), TALL[seed % TALL.length], isSitting, 0.42); // prettier-ignore
    };

    const waiting: { readonly actor: Actor | null; readonly aside: Aside }[] = [];
    for (const n of queue.people.keys()) {
      waiting.push({ actor: bring(300 + n, false), aside: new Aside() });
      yield;
    }
    const eating: { readonly actor: Actor | null; readonly aside: Aside }[] = [];
    for (const n of queue.eaters.keys()) {
      eating.push({ actor: bring(340 + n, true), aside: new Aside() });
      yield;
    }
    const seated: (Actor | null)[] = [];
    for (const [n, { x, z, turn }] of STOOLS.entries()) {
      const actor = bring(360 + n, true, true);
      seated.push(actor);
      if (actor !== null) {
        actor.yawRad = yawOf(Math.sin(turn), Math.cos(turn));
        stage.put(actor, DOOR.u + x, DOOR.v + z);
      }
      yield;
    }
    for (const { x, z } of [...TABLES, ...STOOLS]) stage.block(DOOR.u + x, DOOR.v + z, 0.2, 0.62);
    const dogs = DOGS.map((at, n) => {
      const actor = stage.add(dogOf(n + 2), 0.8 + n * 0.3, false, 0.42);
      if (actor !== null) {
        stage.put(actor, at.u, at.v);
        actor.yawRad = yawOf(at.at.u - at.u, at.at.v - at.v);
      }
      return { at, actor, gladS: 0 };
    });
    yield;

    const [x, z] = toWorld(BEFORE.u, BEFORE.v);
    const at = { x: x + shift.x, z: z + shift.z };
    const chatter = host.mixer.cueLoop('ambCafe', { strength: 0.8, fadeInS: 0.6, at });
    let heldS = 0;
    let letIn = 0;
    let near: (typeof dogs)[number] | null = null;

    function set(one: Walker, actor: Actor | null, by: Spot): void {
      if (actor === null) return;
      stage.put(actor, one.u + by.u, one.v + by.v);
      actor.yawRad = yawOf(one.du, one.dv);
    }

    return {
      step({ deltaS, t, u, v, isAfoot }): void {
        const away = isAfoot ? Math.hypot(u - BEFORE.u, v - BEFORE.v) : Infinity;
        const isComing = away < LET_IN_M;
        if (away > FORGET_M) heldS = 0;
        const isHeld = isComing && heldS < PATIENCE_S;
        if (isHeld) heldS += deltaS;
        letIn += ((isHeld ? 1 : 0) - letIn) * Math.min(1, deltaS * 4);
        queue.step(deltaS, { u, v }, isHeld || away < 0.9);

        const { next } = queue;
        queue.people.forEach((one, n) => {
          const who = waiting[n];
          if (who?.actor == null) return;
          const { actor, aside } = who;
          aside.step(one, u, v, isAfoot, deltaS);
          set(one, actor, aside);
          if (one.isWalking || one.doing !== 'waits') {
            walk(actor.pose, one.walkedM / STRIDE_M, one.doing === 'waits' ? 0.65 : 0.95);
            return;
          }
          stand(actor.pose, t, n);
          if (one === next && letIn > 0.02) {
            // Turned to whoever is coming, with an arm along the way in.
            const turned = Math.atan2(one.du, one.dv);
            const want = Math.atan2(u - one.u, v - one.v);
            const by = Math.atan2(Math.sin(want - turned), Math.cos(want - turned)) * letIn * 0.8;
            actor.yawRad = yawOf(Math.sin(turned + by), Math.cos(turned + by));
            stage.put(actor, one.u - 0.2 * letIn, one.v - 0.05 * letIn);
            wave(actor.pose, t, letIn, true);
          } else if (n % 3 === 1) tell(actor.pose, t, n, Math.max(0, Math.sin(t * 0.4 + n)));
          else if (n % 5 === 3) {
            // One hand up at the eyes: how far is it now?
            actor.pose.tilt += Math.sin(t * 0.7 + n) * 0.07;
            actor.pose.look = Math.sin(t * 0.5 + n) * 0.8;
          }
        });
        queue.eaters.forEach((one, n) => {
          const who = eating[n];
          if (who?.actor == null) return;
          const { actor, aside } = who;
          if (one.doing === 'inside') {
            actor.isShown = false;
            return;
          }
          aside.step(one, u, v, isAfoot, deltaS);
          set(one, actor, aside);
          if (one.isWalking) walk(actor.pose, one.walkedM / STRIDE_M, 0.9);
          else stand(actor.pose, t, n);
          lick(actor.pose, t, n);
        });
        seated.forEach((actor, n) => {
          if (actor === null) return;
          sit(actor.pose, t, n, STOOL_M);
          lick(actor.pose, t, n + 9);
          tell(actor.pose, t, n, Math.max(0, Math.sin(t * 0.5 + n * 1.6)) * 0.8);
        });
        near = null;
        for (const dog of dogs) {
          dog.gladS = Math.max(0, dog.gladS - deltaS);
          if (isAfoot && Math.hypot(u - dog.at.u, v - dog.at.v) < PAT_M && dog.gladS <= 0) near = dog; // prettier-ignore
          const hopes = 0.25 + hash2(Math.floor(t / 4), dog.at.u) * 0.4;
          if (dog.actor !== null) heel(dog.actor.pose, t, dog.gladS > 0 ? 1 : hopes);
        }
      },
      prompt: () => (near === null ? null : 'to pat the dog'),
      interact(): boolean {
        if (near === null) return false;
        near.gladS = 5;
        near = null;
        playSound(host.mixer, yap(), 0.3);
        return true;
      },
      close(): void {
        chatter.stop();
      },
    } satisfies Playing;
  },
});
