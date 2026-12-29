/**
 * The small life of the park: dogs beside those who walk them, one on Sharon Meadow with a disc,
 * squirrels in the grass, herons and mallards on the water, and coyotes after dark. There is one
 * lot of each, and it is wherever the player is: nobody can be on two lakes.
 */

import { minutesOfDay } from '../career/day-dial.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import { noise, playSound, sound } from '../sights/sounds.js';
import {
  BODY,
  DISC,
  duck,
  FORE_L,
  FORE_R,
  fourLegs,
  HEAD,
  HERON_AT_REST,
  HERON_ON_THE_WING,
  HIND_L,
  HIND_R,
  SQUIRREL,
  TAIL,
} from './critter-bodies.js';
import type { Folk } from './folk.js';
import { holds, isWild, LAKE_SHORE, LAKE_Y, MEADOWS, SHARON_MEADOW, STRAWBERRY_HILL, type Ring, type Spot2 } from './park-plan.js'; // prettier-ignore
import { ease, turnBetween, type ParkTools } from './parts.js';
import { createPuppets, type Puppet, type Puppets } from './puppets.js';

export interface Critters {
  readonly puppets: Puppets;
  step(now: Readonly<Step>): void;
  offer(now: Readonly<Step>): Spot | null;
}

const WALKED = 2;
const SQUIRRELS = 4;
const HERONS = 2;
const DUCKS = 8;
const COYOTES = 2;

type DuckWater = readonly [x: number, z: number, r: number, y: number];

/**
 * Where the ducks go round, how wide, and how high the water lies: asked for the ground there, the
 * city gives the bed somebody wades on, and the ducks swam under the water.
 */
export const DUCK_WATERS: readonly DuckWater[] = Object.freeze([
  // Blue Heron Lake: off the boathouse, under the hill in the north, by the pavilion, the west.
  [-5062, 948, 14, LAKE_Y],
  [-4960, 1012, 9, LAKE_Y],
  [-4740, 1120, 10, LAKE_Y],
  [-4770, 1232, 9, LAKE_Y],
  [-5110, 1090, 7, LAKE_Y],
  // Spreckels Lake, the Lily Pond, Lloyd Lake, Mallard Lake, Middle Lake and North Lake.
  [-6680, 850, 14, 40.9],
  [-6490, 850, 12, 40.9],
  [-3778, 888, 6, 75.3],
  [-3684, 909.3, 4.5, 75.3],
  [-5487, 905, 10, 59.6],
  [-5850, 1392, 9, 44.7],
  [-7090, 1262, 8, 22],
  [-7000, 1372, 9, 22],
  [-7405, 915, 9, 18.3],
  [-7270, 1062, 8, 18.3],
]);
/** Where a heron stands in the shallows, on the two shores of its lake. */
export const HERON_POSTS: readonly Spot2[] = Object.freeze([
  ...[2, 6, 9, 12, 14, 16, 18, 20, 22, 25, 28].map((i) => intoTheLake(LAKE_SHORE, i, true)),
  ...[1, 4, 6, 9, 11, 14].map((i) => intoTheLake(STRAWBERRY_HILL, i, false)),
]);

/** A corner of a shore, and a few steps from there into the water. */
function intoTheLake(ring: Ring, i: number, isInside: boolean): Spot2 {
  const [[ax, az], [x, z], [bx, bz]] = [-1, 0, 1].map((k) => ring[(i + k + ring.length) % ring.length]!) as [Spot2, Spot2, Spot2]; // prettier-ignore
  const long = Math.hypot(bx - ax, bz - az) || 1;
  const [sx, sz] = [(bz - az) / long, (ax - bx) / long];
  const side = holds(ring, x + sx * 0.4, z + sz * 0.4) === isInside ? 1 : -1;
  return [x + sx * side * 2.4, z + sz * side * 2.4];
}

const bark = (): Float32Array =>
  sound('park-bark', 0.24, () => {
    const breath = noise(0.3);
    let phase = 0;
    return (t) => {
      phase += ((520 - t * 1300) * Math.PI * 2) / 22050;
      const env = Math.min(1, t * 90) * Math.exp(-t * 17);
      return (Math.tanh(Math.sin(phase) * 2.4) * 0.5 + breath() * 0.5) * env;
    };
  });
const quack = (): Float32Array =>
  sound('park-quack', 0.62, () => {
    let phase = 0;
    return (t) => {
      const u = t % 0.21;
      phase += ((265 - u * 260) * Math.PI * 2) / 22050;
      const saw = 1 - ((phase / Math.PI) % 2);
      return saw * (0.6 + 0.4 * Math.sin(phase * 5)) * Math.min(1, u * 70) * Math.exp(-u * 15) * (1 - t) * 0.45; // prettier-ignore
    };
  });
const croak = (): Float32Array =>
  sound('park-croak', 0.5, () => {
    const breath = noise(0.2);
    return (t) => Math.max(0, Math.sin(t * Math.PI * 2 * 62)) ** 3 * breath() * Math.min(1, t * 30) * Math.exp(-t * 6); // prettier-ignore
  });
const howl = (): Float32Array =>
  sound('park-howl', 3.4, () => {
    let [phase, other] = [0, 0];
    return (t) => {
      const rise = Math.min(1, t / 0.7);
      const pitch = 420 + 330 * rise * rise - Math.max(0, t - 2.1) * 210 + Math.sin(t * 31) * 9;
      phase += (pitch * Math.PI * 2) / 22050;
      // The second of the two joins in, and yips.
      other += ((t > 1.2 ? 760 + Math.sin(t * 34) * 190 : 0) * Math.PI * 2) / 22050;
      const env = Math.min(1, t * 3) * Math.min(1, Math.max(0, 3.3 - t) * 1.4);
      return (Math.sin(phase) * 0.4 + Math.sin(phase * 2) * 0.08 + Math.sin(other) * 0.13) * env;
    };
  });
const chitter = (): Float32Array =>
  sound('park-chitter', 0.5, () => {
    const breath = noise(0);
    return (t) => {
      const u = t % 0.075;
      return (Math.sin(u * Math.PI * 2 * (3100 - u * 9000)) * 0.5 + breath() * 0.2) * Math.exp(-u * 60) * (1 - t * 1.6); // prettier-ignore
    };
  });

/** Four legs at a walk or, faster, at a gallop. `t` is how far it has gone, metres. */
function gait(puppet: Puppet, wentM: number, mps: number, high: number): void {
  const { swing } = puppet;
  const p = (wentM * 3.1) / high;
  const reach = Math.min(0.85, 0.1 + mps * 0.13) * Math.min(1, mps * 2);
  const isRunning = mps > 3.4;
  swing[FORE_L] = Math.sin(p) * reach;
  swing[FORE_R] = Math.sin(p + (isRunning ? 0.6 : Math.PI)) * reach;
  swing[HIND_L] = Math.sin(p + (isRunning ? Math.PI : Math.PI)) * reach;
  swing[HIND_R] = Math.sin(p + (isRunning ? Math.PI + 0.6 : 0)) * reach;
  puppet.lean = isRunning ? Math.sin(p) * 0.09 : 0;
}

interface Beast {
  x: number;
  z: number;
  y: number;
  yaw: number;
  mps: number;
  wentM: number;
  isThere: boolean;
}
const beast = (): Beast => ({ x: 0, z: 0, y: 0, yaw: 0, mps: 0, wentM: 0, isThere: false });

export function* createCritters(host: WorldHost, folk: Folk, tools: ParkTools): Building<Critters> {
  const sandy = fourLegs({ back: 0xc99a5b, belly: 0xe7cfa2, legs: 0xd8b27a, high: 0.56, stout: 1.1, ears: 'down', tail: 0.07, collar: 0x2f6fa8 }); // prettier-ignore
  const pied = fourLegs({ back: 0x2c2a2b, belly: 0xf0ece4, legs: 0xf0ece4, high: 0.44, stout: 1, ears: 'up', tail: 0.06, collar: 0xd0342c }); // prettier-ignore
  const brown = fourLegs({ back: 0x7b4d2d, belly: 0xb9875a, legs: 0x6a4126, high: 0.5, stout: 1.15, ears: 'down', tail: 0.05, collar: 0xe2a63a }); // prettier-ignore
  const coyote = fourLegs({ back: 0x9a8468, belly: 0xd6c6aa, legs: 0xb08a5c, high: 0.58, stout: 0.95, ears: 'up', tail: 0.12 }); // prettier-ignore
  yield;
  const bodies = [
    sandy,
    brown,
    pied,
    DISC,
    ...Array.from({ length: SQUIRRELS }, () => SQUIRREL),
    ...Array.from({ length: HERONS }, () => [HERON_AT_REST, HERON_ON_THE_WING]).flat(),
    ...Array.from({ length: DUCKS }, (_, i) => duck(i % 3 !== 1)),
    ...Array.from({ length: COYOTES }, () => coyote),
  ];
  const puppets = createPuppets(host, 'critters', bodies);
  puppets.all.forEach((_, i) => {
    puppets.pose(i);
    puppets.hide(i);
  });
  yield;
  const [FETCHER, HELD] = [WALKED, WALKED + 1];
  const FIRST_SQUIRREL = HELD + 1;
  const FIRST_HERON = FIRST_SQUIRREL + SQUIRRELS;
  const FIRST_DUCK = FIRST_HERON + HERONS * 2;
  const FIRST_COYOTE = FIRST_DUCK + DUCKS;

  function sounds(
    samples: Float32Array,
    now: Readonly<Step>,
    x: number,
    z: number,
    loud: number,
    heardM = 45,
  ): void {
    // prettier-ignore
    const away = Math.hypot(x - now.x, z - now.z);
    const gain = loud * Math.max(0, 1 - away / heardM) ** 1.5;
    if (gain > 0.01) playSound(host.mixer, samples, gain);
  }
  /** Goes there at up to `mps`, and says how far it still is. */
  function goTo(one: Beast, x: number, z: number, mps: number, now: Readonly<Step>): number {
    const [dx, dz] = [x - one.x, z - one.z];
    const away = Math.hypot(dx, dz);
    const want = Math.min(mps, away * 2.6);
    one.mps = ease(one.mps, want < 0.15 ? 0 : want, 6, now.deltaS);
    if (one.mps > 0.05 && away > 0.05) {
      one.yaw += turnBetween(one.yaw, Math.atan2(dx, dz)) * Math.min(1, now.deltaS * 9);
      const step = Math.min(away, one.mps * now.deltaS);
      one.x += (dx / away) * step;
      one.z += (dz / away) * step;
      one.wentM += step;
    }
    return away;
  }
  function draw(i: number, one: Readonly<Beast>, high: number): Puppet {
    const puppet = puppets.all[i]!;
    puppet.x = one.x;
    puppet.y = one.y;
    puppet.z = one.z;
    puppet.yaw = one.yaw;
    gait(puppet, one.wentM, one.mps, high);
    return puppet;
  }

  // ------------------------------------------------ dogs beside whoever walks them
  const walked = Array.from({ length: WALKED }, beast);
  function stepWalked(now: Readonly<Step>): void {
    walked.forEach((one, i) => {
      const owner = folk.walker(i);
      if (owner === null) {
        one.isThere = false;
        puppets.hide(i);
        return;
      }
      // Ahead of him and to one side, and now and then behind, where there was a smell.
      const t = now.elapsedS * 0.21 + i * 2;
      const ahead = 0.9 + Math.sin(t) * 0.9;
      const aside = (i === 0 ? 1 : -1) * (0.8 + Math.sin(t * 1.7) * 0.25);
      const [s, c] = [Math.sin(owner.yaw), Math.cos(owner.yaw)];
      const [x, z] = [owner.x + s * ahead + c * aside, owner.z + c * ahead - s * aside];
      if (!one.isThere || Math.hypot(one.x - x, one.z - z) > 9) [one.x, one.z] = [x, z];
      one.isThere = true;
      goTo(one, x, z, 4.5, now);
      one.y = ease(one.y, owner.y, Math.abs(one.y - owner.y) > 2 ? 1e3 : 7, now.deltaS);
      const puppet = draw(i, one, 0.5);
      puppet.swing[HEAD] = Math.sin(t * 1.3) > 0.7 ? 0.9 : Math.sin(t * 5) * 0.12;
      puppet.out[TAIL] = Math.sin(now.elapsedS * 11 + i) * 0.5;
      puppet.swing[TAIL] = -0.6;
      puppets.pose(i);
    });
  }

  // ------------------------------------------------ the dog with the disc
  const HOME: Spot2 = [-3404, 1078];
  const fetcher: Beast = { ...beast(), x: HOME[0], z: HOME[1], yaw: 0.6 };
  let duty: 'wait' | 'chase' | 'bring' = 'wait';
  let goal: Spot2 = HOME;
  let hasIt = true;
  let gladS = 0;
  let barkS = 5;
  const throwIt: Spot = {
    prompt: 'to throw the disc',
    run: () => {
      if (duty !== 'wait' || last === null) return;
      const now = last;
      // As far as the meadow goes that way, and no further.
      let far = 26;
      const at = (m: number): Spot2 => [now.x + Math.sin(now.headingRad) * m, now.z + Math.cos(now.headingRad) * m]; // prettier-ignore
      while (far > 6 && !holds(SHARON_MEADOW, ...at(far))) far -= 2;
      goal = at(far);
      hasIt = false;
      duty = 'chase';
      sounds(bark(), now, fetcher.x, fetcher.z, 0.5);
      host.haptics.play('jump');
      tools.toss('disc', { x: goal[0], y: host.groundAt(...goal) + 0.5, z: goal[1] }, () => {
        hasIt = true;
      });
    },
  };
  const pat: Spot = {
    prompt: 'to pat the dog',
    run: () => {
      gladS = 2.4;
      host.haptics.play('pickup');
      if (last !== null) sounds(bark(), last, fetcher.x, fetcher.z, 0.35);
    },
  };
  function stepFetcher(now: Readonly<Step>): void {
    const away = Math.hypot(now.x - HOME[0], now.z - HOME[1]);
    fetcher.isThere = away < 150 && !now.night;
    if (!fetcher.isThere) {
      puppets.hide(FETCHER);
      puppets.hide(HELD);
      duty = 'wait';
      hasIt = true;
      [fetcher.x, fetcher.z] = HOME;
      return;
    }
    gladS = Math.max(0, gladS - now.deltaS);
    const toHim = Math.hypot(now.x - fetcher.x, now.z - fetcher.z);
    const isNear = away < 60 && holds(SHARON_MEADOW, now.x, now.z);
    if (duty === 'chase') {
      const left = goTo(fetcher, goal[0], goal[1], 9.5, now);
      if (left < 0.9 && hasIt) {
        duty = 'bring';
        host.mixer.cue('stepGrass', { strength: 0.5, rate: 1.5 });
      }
    } else if (duty === 'bring') {
      const [s, c] = [Math.sin(now.headingRad), Math.cos(now.headingRad)];
      const [x, z] = isNear ? [now.x + s * 1.3 + c * 0.4, now.z + c * 1.3 - s * 0.4] : HOME;
      if (goTo(fetcher, x, z, 6, now) < 0.5) duty = 'wait';
    } else if (isNear && toHim > (fetcher.mps > 0.2 ? 2.4 : 5) && toHim < 26) {
      // Once on its way it comes right up to him, where the disc can be taken.
      goTo(fetcher, now.x + ((fetcher.x - now.x) / toHim) * 2, now.z + ((fetcher.z - now.z) / toHim) * 2, 3.2, now); // prettier-ignore
    } else {
      fetcher.mps = ease(fetcher.mps, 0, 8, now.deltaS);
      if (toHim < 26) fetcher.yaw += turnBetween(fetcher.yaw, Math.atan2(now.x - fetcher.x, now.z - fetcher.z)) * Math.min(1, now.deltaS * 5); // prettier-ignore
      barkS -= now.deltaS;
      if (barkS < 0 && toHim < 20) {
        barkS = 7 + (now.elapsedS % 5);
        sounds(bark(), now, fetcher.x, fetcher.z, 0.4);
      }
    }
    fetcher.y = host.groundAt(fetcher.x, fetcher.z);
    const puppet = draw(FETCHER, fetcher, 0.5);
    const isSitting = duty === 'wait' && fetcher.mps < 0.2;
    // Sitting: its haunches on the grass. Glad: its forelegs down and its tail in the air.
    const glad = Math.min(1, gladS * 2);
    if (isSitting) {
      puppet.lean = -0.42 * (1 - glad) + 0.2 * glad;
      puppet.y -= 0.05;
      puppet.swing[HIND_L] = puppet.swing[HIND_R] = 0.42 + 0.7 * (1 - glad);
      puppet.swing[FORE_L] = puppet.swing[FORE_R] = 0.42 * (1 - glad) + 0.5 * glad;
    }
    puppet.swing[HEAD] = isSitting ? 0.42 + Math.sin(now.elapsedS * 1.3) * 0.08 : -0.1;
    puppet.out[HEAD] = isSitting ? Math.sin(now.elapsedS * 0.7) * 0.2 : 0;
    puppet.swing[TAIL] = -1;
    puppet.out[TAIL] = Math.sin(now.elapsedS * (gladS > 0 ? 24 : 13)) * 0.7;
    puppets.pose(FETCHER);
    if (!hasIt || duty === 'chase') {
      puppets.hide(HELD);
      return;
    }
    const held = puppets.all[HELD]!;
    const [s, c] = [Math.sin(fetcher.yaw), Math.cos(fetcher.yaw)];
    const reach = duty === 'wait' ? 0.95 : 0.7;
    held.x = fetcher.x + s * reach;
    held.z = fetcher.z + c * reach;
    held.y = duty === 'wait' ? host.groundAt(held.x, held.z) + 0.05 : fetcher.y + 0.49;
    held.yaw = fetcher.yaw;
    puppets.pose(HELD);
  }

  // ------------------------------------------------ squirrels
  interface Squirrel extends Beast {
    act: 'sit' | 'hop' | 'come' | 'eat' | 'flee';
    leftS: number;
    toX: number;
    toZ: number;
  }
  const squirrels = Array.from({ length: SQUIRRELS }, (): Squirrel => ({ ...beast(), act: 'sit', leftS: 0, toX: 0, toZ: 0 })); // prettier-ignore
  let bringS = 1;
  let fedS = 0;
  const spotFor = (now: Readonly<Step>, least: number, most: number): Spot2 | null => {
    const a = Math.random() * Math.PI * 2;
    const r = least + Math.random() * (most - least);
    const [x, z] = [now.x + Math.sin(a) * r, now.z + Math.cos(a) * r];
    return isWild(x, z) && host.isRoad(x, z) !== true && Math.abs(host.groundAt(x, z) - now.y) < 5 ? [x, z] : null; // prettier-ignore
  };
  const flee = (one: Squirrel, now: Readonly<Step>): void => {
    const a = Math.atan2(one.x - now.x, one.z - now.z) + (Math.random() - 0.5) * 1.2;
    one.act = 'flee';
    [one.toX, one.toZ] = [one.x + Math.sin(a) * 22, one.z + Math.cos(a) * 22];
    one.leftS = 6;
    sounds(chitter(), now, one.x, one.z, 0.35, 25);
  };
  const feedSquirrel: Spot = {
    prompt: 'to feed the squirrel',
    run: () => {
      if (last === null) return;
      const now = last;
      const one = nearSquirrel(now);
      if (one === null) return;
      const [x, z] = [now.x + Math.sin(now.headingRad) * 1.7, now.z + Math.cos(now.headingRad) * 1.7]; // prettier-ignore
      fedS = 14;
      one.act = 'sit';
      one.leftS = 3;
      tools.toss('nut', { x, y: host.groundAt(x, z) + 0.05, z }, () => {
        one.act = 'come';
        one.leftS = 9;
        [one.toX, one.toZ] = [x, z];
      });
    },
  };
  function nearSquirrel(now: Readonly<Step>): Squirrel | null {
    let [best, least]: [Squirrel | null, number] = [null, 7];
    for (const one of squirrels) {
      const away = Math.hypot(one.x - now.x, one.z - now.z);
      if (one.isThere && one.act !== 'flee' && away < least) [best, least] = [one, away];
    }
    return best;
  }
  function stepSquirrels(now: Readonly<Step>): void {
    fedS = Math.max(0, fedS - now.deltaS);
    bringS -= now.deltaS;
    if (bringS <= 0) {
      bringS = 1.4;
      const one = squirrels.find(({ isThere }) => !isThere);
      const spot = one === undefined || now.night || now.speedMps > 8 ? null : spotFor(now, 9, 22);
      if (one !== undefined && spot !== null) {
        [one.x, one.z] = spot;
        one.isThere = true;
        one.act = 'sit';
        one.leftS = 1 + Math.random() * 4;
        one.yaw = Math.random() * 6;
        one.y = host.groundAt(one.x, one.z);
      }
    }
    squirrels.forEach((one, i) => {
      const index = FIRST_SQUIRREL + i;
      const away = Math.hypot(one.x - now.x, one.z - now.z);
      if (away > 34 || now.night) one.isThere = false;
      if (!one.isThere) {
        puppets.hide(index);
        return;
      }
      one.leftS -= now.deltaS;
      const isBold = one.act === 'come' || one.act === 'eat' || fedS > 0;
      if (one.act !== 'flee' && (away < (isBold ? 0.9 : 2.6) || (now.speedMps > 3 && away < 6))) flee(one, now); // prettier-ignore
      if (one.act === 'sit' || one.act === 'eat') {
        one.mps = 0;
        if (one.leftS < 0) {
          const a = Math.random() * Math.PI * 2;
          const [x, z] = [one.x + Math.sin(a) * 3.5, one.z + Math.cos(a) * 3.5];
          one.act = 'hop';
          one.leftS = 4;
          [one.toX, one.toZ] = isWild(x, z) ? [x, z] : [one.x, one.z];
        }
      } else {
        const left = goTo(one, one.toX, one.toZ, one.act === 'flee' ? 6.5 : 2.4, now);
        if (left < 0.12 || one.leftS < 0) {
          if (one.act === 'flee') one.isThere = away < 14;
          one.leftS = one.act === 'come' ? 7 : 1.5 + Math.random() * 5;
          one.act = one.act === 'come' ? 'eat' : 'sit';
        }
        one.y = host.groundAt(one.x, one.z);
      }
      const puppet = puppets.all[index]!;
      const t = now.elapsedS + i * 1.7;
      const hop = one.mps > 0.2 ? Math.abs(Math.sin(one.wentM * 7)) : 0;
      const isUp = one.act === 'eat' || (one.act === 'sit' && Math.sin(t * 0.9) > 0.1);
      puppet.x = one.x;
      puppet.z = one.z;
      puppet.y = one.y + hop * 0.09;
      puppet.yaw = one.yaw;
      puppet.size = 1.25;
      puppet.lean = ease(puppet.lean, isUp ? -0.85 : hop * 0.25, 10, now.deltaS);
      puppet.swing[1] = isUp ? 0.7 + (one.act === 'eat' ? Math.sin(t * 22) * 0.12 : 0) : 0;
      puppet.swing[2] = one.mps > 0.2 ? 1.1 : -0.1 + Math.max(0, Math.sin(t * 2.1)) ** 9 * 0.5;
      puppets.pose(index);
    });
  }

  // ------------------------------------------------ herons
  interface Heron {
    post: number;
    /** On the way there from `from`, or -1 while it stands. */
    t: number;
    from: readonly [number, number, number];
    lasts: number;
    isThere: boolean;
  }
  const herons = Array.from({ length: HERONS }, (): Heron => ({ post: -1, t: -1, from: [0, 0, 0], lasts: 1, isThere: false })); // prettier-ignore
  let heronS = 0;
  const freePost = (now: Readonly<Step>, least: number, most: number): number => {
    let [best, bestAway] = [-1, Infinity];
    HERON_POSTS.forEach(([x, z], k) => {
      const away = Math.hypot(x - now.x, z - now.z);
      if (away < least || away > most || away > bestAway) return;
      if (!herons.some(({ post }) => post === k)) [best, bestAway] = [k, away];
    });
    return best;
  };
  function stepHerons(now: Readonly<Step>): void {
    heronS -= now.deltaS;
    const isSorting = heronS <= 0;
    if (isSorting) heronS = 1;
    herons.forEach((one, i) => {
      const [rest, wing] = [FIRST_HERON + i * 2, FIRST_HERON + i * 2 + 1];
      let post = HERON_POSTS[one.post];
      let away = post === undefined ? Infinity : Math.hypot(post[0] - now.x, post[1] - now.z);
      if (isSorting && one.t < 0 && away > 170) {
        one.post = freePost(now, 16, 130);
        one.isThere = one.post >= 0;
        post = HERON_POSTS[one.post];
        away = Infinity;
      }
      if (!one.isThere || post === undefined) {
        puppets.hide(rest);
        puppets.hide(wing);
        return;
      }
      if (one.t < 0 && away < 9) {
        const next = freePost(now, 28, 160);
        if (next >= 0) {
          sounds(croak(), now, post[0], post[1], 0.8);
          one.from = [post[0], LAKE_Y + 0.7, post[1]];
          one.post = next;
          one.t = 0;
          post = HERON_POSTS[next]!;
          one.lasts = Math.max(4, Math.hypot(post[0] - one.from[0], post[1] - one.from[2]) / 9);
        }
      }
      const t = now.elapsedS + i * 5;
      if (one.t < 0) {
        const puppet = puppets.all[rest]!;
        puppet.x = post[0];
        puppet.y = LAKE_Y - 0.2;
        puppet.z = post[1];
        puppet.yaw = one.post * 2.1 + Math.sin(t * 0.07) * 0.8;
        // It waits, and waits, and strikes.
        const strike = Math.max(0, Math.sin(t * 0.42)) ** 40;
        puppet.swing[1] = 0.12 + Math.sin(t * 0.3) * 0.1 + strike * 1.5;
        puppets.hide(wing);
        puppets.pose(rest);
        return;
      }
      one.t = Math.min(1, one.t + now.deltaS / one.lasts);
      const u = one.t;
      const puppet = puppets.all[wing]!;
      const [dx, dz] = [post[0] - one.from[0], post[1] - one.from[2]];
      const sway = Math.sin(u * Math.PI) * 9;
      const long = Math.hypot(dx, dz) || 1;
      puppet.x = one.from[0] + dx * u + (dz / long) * sway;
      puppet.z = one.from[2] + dz * u - (dx / long) * sway;
      puppet.y = one.from[1] + Math.sin(Math.min(1, u * 1.15) * Math.PI) * 8 + 0.1;
      puppet.yaw = Math.atan2(dx, dz) + Math.cos(u * Math.PI) * 0.35;
      puppet.lean = Math.cos(u * Math.PI) * -0.3;
      const flap = Math.sin(t * (u < 0.3 ? 11 : 7.5)) * 0.62 + 0.12;
      puppet.out[1] = flap;
      puppet.out[2] = -flap;
      puppets.hide(rest);
      puppets.pose(wing);
      if (u >= 1) one.t = -1;
    });
  }

  // ------------------------------------------------ mallards
  const ducks = Array.from({ length: DUCKS }, (_, i) => ({ ...beast(), a: (i / DUCKS) * 6.28 }));
  let raft: DuckWater | null = null;
  let raftY = 0;
  let raftS = 0;
  let treatS = 0;
  let treat: Spot2 = [0, 0];
  const feedDucks: Spot = {
    prompt: 'to feed the ducks',
    run: () => {
      if (last === null || raft === null) return;
      const now = last;
      const [dx, dz] = [raft[0] - now.x, raft[1] - now.z];
      const away = Math.hypot(dx, dz) || 1;
      // Over the edge, but not on top of them.
      const reach = Math.max(away - raft[2] * 0.7, 2);
      const [x, z] = [now.x + (dx / away) * reach, now.z + (dz / away) * reach];
      tools.toss('crumbs', { x, y: raftY, z }, () => {
        treat = [x, z];
        treatS = 10;
        sounds(quack(), now, x, z, 0.5);
      });
    },
  };
  function stepDucks(now: Readonly<Step>): void {
    raftS -= now.deltaS;
    treatS = Math.max(0, treatS - now.deltaS);
    if (raftS <= 0) {
      raftS = 1.5;
      let least = 140;
      const before = raft;
      raft = null;
      for (const one of DUCK_WATERS) {
        const away = Math.hypot(one[0] - now.x, one[1] - now.z);
        if (away < least) [raft, least] = [one, away];
      }
      if (raft !== null && raft !== before) {
        const [x, z] = raft;
        raftY = raft[3];
        ducks.forEach((one) => {
          one.x = x + Math.sin(one.a) * raft![2];
          one.z = z + Math.cos(one.a) * raft![2];
        });
      }
      if (least < 30 && Math.sin(now.elapsedS * 0.9) > 0.93) sounds(quack(), now, raft![0], raft![1], 0.3); // prettier-ignore
    }
    ducks.forEach((one, i) => {
      const index = FIRST_DUCK + i;
      if (raft === null) {
        puppets.hide(index);
        return;
      }
      const t = now.elapsedS;
      if (treatS > 0) {
        const a = (i / DUCKS) * 6.28;
        goTo(one, treat[0] + Math.sin(a) * 0.55, treat[1] + Math.cos(a) * 0.55, 1.9, now);
      } else {
        one.a += now.deltaS * 0.035 * (1 + (i % 3) * 0.12);
        const r = raft[2] * (0.45 + 0.5 * Math.abs(Math.sin(i * 1.9 + t * 0.03)));
        goTo(one, raft[0] + Math.sin(one.a) * r, raft[1] + Math.cos(one.a) * r, 0.7, now);
      }
      const puppet = puppets.all[index]!;
      puppet.x = one.x;
      puppet.z = one.z;
      puppet.y = raftY + 0.02 + Math.sin(t * 2.2 + i) * 0.012;
      puppet.yaw = one.yaw;
      puppet.size = 1.35;
      // Now and then one stands on its head.
      const dip = treatS > 0 ? 0 : Math.max(0, Math.sin(t * 0.33 + i * 2.3)) ** 30;
      puppet.lean = dip * 1.35;
      puppet.swing[1] = treatS > 0 && one.mps < 0.4 ? 0.8 + Math.sin(t * 13 + i) * 0.5 : Math.sin(t * 1.1 + i) * 0.1; // prettier-ignore
      puppets.pose(index);
    });
  }

  // ------------------------------------------------ coyotes
  const pack = Array.from({ length: COYOTES }, () => ({ ...beast(), s: 0 }));
  let ring: Ring | null = null;
  let coyoteS = 0;
  let howlS = 24;
  let alarmS = 0;
  const along = (of: Ring, s: number): Spot2 => {
    const k = ((s % of.length) + of.length) % of.length;
    const [p, q] = [of[Math.floor(k)]!, of[(Math.floor(k) + 1) % of.length]!];
    const t = k - Math.floor(k);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  function stepPack(now: Readonly<Step>): void {
    const minute = minutesOfDay(now.skyMs);
    const isTheirs = minute >= 18 * 60 || minute < 7 * 60;
    coyoteS -= now.deltaS;
    if (coyoteS <= 0) {
      coyoteS = 2;
      const before = ring;
      if (ring !== null && Math.min(...pack.map((one) => Math.hypot(one.x - now.x, one.z - now.z))) > 190) ring = null; // prettier-ignore
      if (!isTheirs) ring = null;
      else if (ring === null) {
        let least = 170;
        for (const one of MEADOWS)
          one.forEach(([x, z], k) => {
            const away = Math.hypot(x - now.x, z - now.z);
            if (away < 32 || away > least) return;
            [ring, least] = [one, away];
            pack.forEach((coyote, i) => {
              coyote.s = k - i * 0.12;
              [coyote.x, coyote.z] = along(one, coyote.s);
            });
          });
      }
      if (ring !== before) alarmS = 0;
    }
    alarmS = Math.max(0, alarmS - now.deltaS);
    howlS -= now.deltaS;
    if (isTheirs && now.night && howlS < 0) {
      howlS = 70 + (now.elapsedS % 40);
      // Over the trees, from somewhere.
      playSound(host.mixer, howl(), 0.16, Math.sin(now.elapsedS) * 0.7);
    }
    pack.forEach((one, i) => {
      const index = FIRST_COYOTE + i;
      if (ring === null) {
        puppets.hide(index);
        return;
      }
      const away = Math.hypot(one.x - now.x, one.z - now.z);
      if (away < 14) alarmS = 5;
      // Trot, stop, look at him, trot on.
      const isLooking = alarmS === 0 && Math.sin(now.elapsedS * 0.23 + i * 0.4) > 0.55 && away < 60;
      const mps = alarmS > 0 ? 8 : isLooking ? 0 : 1.7;
      const next = along(ring, one.s + 0.02);
      const side = Math.hypot(next[0] - along(ring, one.s)[0], next[1] - along(ring, one.s)[1]) || 1; // prettier-ignore
      one.s += ((mps * now.deltaS) / side) * 0.02;
      if (alarmS > 0) {
        // Away from him, and never mind the meadow.
        const k = 12 / Math.max(1, away);
        goTo(one, one.x + (one.x - now.x) * k, one.z + (one.z - now.z) * k, mps, now);
        if (away > 60) one.s = Math.round(one.s);
      } else if (isLooking) {
        one.mps = ease(one.mps, 0, 6, now.deltaS);
      } else {
        const [x, z] = along(ring, one.s + 0.02);
        goTo(one, x, z, mps * 1.3, now);
      }
      one.y = host.groundAt(one.x, one.z);
      const puppet = draw(index, one, 0.58);
      const toHim = turnBetween(one.yaw, Math.atan2(now.x - one.x, now.z - one.z));
      puppet.yaw = one.yaw + (isLooking ? Math.max(-0.7, Math.min(0.7, toHim)) : 0);
      puppet.swing[HEAD] = isLooking ? -0.15 : 0.35 + Math.sin(now.elapsedS * 0.8 + i) * 0.2;
      puppet.swing[TAIL] = 0.15;
      puppet.swing[BODY] = 0;
      puppets.pose(index);
    });
  }

  let last: Readonly<Step> | null = null;
  return {
    puppets,
    step(now): void {
      last = now;
      stepWalked(now);
      stepFetcher(now);
      stepSquirrels(now);
      stepHerons(now);
      stepDucks(now);
      stepPack(now);
      puppets.send();
    },
    offer(now): Spot | null {
      if (!now.onFoot) return null;
      const toDog = fetcher.isThere ? Math.hypot(fetcher.x - now.x, fetcher.z - now.z) : Infinity;
      if (duty === 'wait' && toDog < 3) return gladS > 0 || toDog > 1.15 ? throwIt : pat;
      if (raft !== null && treatS === 0 && now.speedMps < 1) {
        const away = Math.hypot(raft[0] - now.x, raft[1] - now.z) - raft[2];
        if (away < 9 && away > -raft[2] * 0.5 && Math.abs(now.y - raftY) < 3) return feedDucks;
      }
      return fedS === 0 && now.speedMps < 1 && nearSquirrel(now) !== null ? feedSquirrel : null;
    },
  };
}
