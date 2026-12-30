/**
 * Inside the ice cream shop, which is never empty: the end of the line along one wall, two behind
 * the case who do not stop scooping, and everybody who has theirs and has not got out yet.
 */

import { FLAVOURS } from '../places/eateries/flavours.js';
import { BENCH, EATING, QUEUE, SCOOPERS } from '../places/eateries/garden-creamery.js';

import { buildFigure, somebody, type Clothes } from './folk-shapes.js';
import type { Kitchen, Room } from './indoors.js';
import { everySo, lick, reach, sit, smooth, stand, tell, walk } from './poses.js';
import { createQueue, type QueueRules } from './queue.js';

const APRON = Object.freeze({ under: 0xe4545c, legs: 0x39424d, shoes: 0x23262a, shortSleeves: true, scarf: 0xe4545c }); // prettier-ignore
const CREW: readonly Clothes[] = Object.freeze([
  { ...APRON, skin: 0xe0ac7e, hair: 0x1c1a1c, cut: 'bun', top: 0xfdf6ea },
  { ...APRON, skin: 0x9a6440, hair: 0x2a1d18, cut: 'cap', hat: 0xe4545c, top: 0xfdf6ea },
]);

/** From the case back along the wall to the door, which is at nought. */
export const RULES: QueueRules = Object.freeze({
  path: QUEUE.map(({ x, z }) => ({ u: x, v: z })),
  stepM: 0.74,
  people: 9,
  standing: 8,
  everyS: 8.5,
  goes: [
    { u: 1.05, v: 3.6 },
    { u: 0.75, v: 1.6 },
    { u: 0.35, v: 0.05 },
  ],
  ways: [{ from: [{ u: 0.5, v: 0.1 }, { u: 1, v: 0.8 }] }],
}); // prettier-ignore
const STRIDE_M = 1.3;
/** Room for the player to go by. */
const ASIDE_M = 0.62;

const scoop = (n: number): number => FLAVOURS[(n * 5 + 2) % FLAVOURS.length]?.scoop ?? 0xfbf3e4;

export function scoops(kitchen: Kitchen): Room {
  const queue = createQueue(RULES);
  const withCone = (n: number, isSitting = false) =>
    buildFigure(somebody(n, { holds: 'cone', scoop: scoop(n) }, isSitting));
  // Everybody in the line twice: as they come, and with what they came for.
  const line = queue.people.map((one, n) => ({
    before: kitchen.add(buildFigure(somebody(420 + n)), one.u, 0, one.v, 0),
    after: kitchen.add(withCone(420 + n), one.u, 0, one.v, 0),
  }));
  const seated = BENCH.seats.map((z, n) => kitchen.add(withCone(440 + n, true), BENCH.x, 0, z, Math.PI / 2)); // prettier-ignore
  const about = EATING.map(({ x, z, turn }, n) => kitchen.add(withCone(450 + n), x, 0, z, turn));
  const crew = SCOOPERS.map(({ x, z }, n) => kitchen.add(buildFigure(CREW[n % CREW.length] ?? somebody(n)), x, 0, z, Math.PI)); // prettier-ignore

  return {
    step({ deltaS }, x, z): void {
      const { t } = kitchen;
      queue.step(Math.min(deltaS, 0.1), { u: x, v: z });
      queue.people.forEach((one, n) => {
        const who = line[n];
        if (who === undefined) return;
        const isServed = one.doing === 'goes';
        const actor = isServed ? who.after : who.before;
        const other = isServed ? who.before : who.after;
        other.isShown = false;
        actor.isShown = true;
        // Not through the player: round them.
        const [dx, dz] = [one.u - x, one.v - z];
        const far = Math.max(0.05, Math.hypot(dx, dz));
        const by = Math.max(0, ASIDE_M - far) / far;
        kitchen.put(actor, one.u + dx * by, 0, one.v + dz * by);
        actor.yawRad = Math.atan2(one.du, one.dv);
        if (one.isWalking || one.doing !== 'waits') walk(actor.pose, one.walkedM / STRIDE_M, 0.8);
        else {
          stand(actor.pose, t, n);
          if (n % 3 === 1) tell(actor.pose, t, n, Math.max(0, Math.sin(t * 0.45 + n)));
        }
        if (isServed) lick(actor.pose, t, n);
      });
      seated.forEach((actor, n) => {
        sit(actor.pose, t, n, BENCH.y);
        lick(actor.pose, t, n);
        if (n !== 1) tell(actor.pose, t, n, Math.max(0, Math.sin(t * 0.6 + n * 1.7)) * 0.8);
      });
      about.forEach((actor, n) => {
        stand(actor.pose, t, n + 5);
        lick(actor.pose, t, n + 5);
        tell(actor.pose, t, n, Math.max(0, Math.sin(t * 0.5 + n * 2.1)));
      });
      // Down into a tub, a long pull towards them, and up into a cone.
      crew.forEach((actor, n) => {
        const { pose } = actor;
        const at = t * (0.9 + n * 0.13) + n * 1.7;
        const pull = smooth(everySo(at, 3.6, 0.55));
        const drag = pull * (0.5 + Math.sin(at * 5) * 0.5);
        stand(pose, t, n + 2);
        pose.lean = 0.16 + pull * 0.2;
        pose.up = 0.3;
        pose.look *= 1 - pull;
        reach(pose.right, 0.44 - drag * 0.14, 0.24 + pull * 0.12, pose.lean);
        reach(pose.left, 0.32, 0.26, pose.lean);
        pose.right.turn = 0.12;
        pose.left.turn = 0.42;
      });
    },
    prompt: () => null,
    interact: () => false,
    close: () => undefined,
  };
}
