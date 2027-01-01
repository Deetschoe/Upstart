/** The skaters' square at Sixth Avenue: a painted floor, a tall speaker, and a pair to borrow. */

import { DEFAULT_LOOK, type CharacterLook } from '../character/look.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, layOut } from '../sights/shapes.js';
import { readStoredIdentity } from '../ui/player-identity.js';
import { buildVisitor, JOINTS, type Looks } from '../wharf/folk.js';
import type { Post } from './folk.js';
import { createHelm, follow, lookedAt } from './helm.js';
import { laidPath, laidSheet } from './laid.js';
import { createPlayer, tuneOf } from './music.js';
import { holds, outOf, RINK, RINK_EDGE, sideOf, type Spot2 } from './park-plan.js';
import { parkBuilder, bench, ease, IRON, LAMP, paint, putUp, WHITE, type ParkPlace, type ParkSite } from './parts.js'; // prettier-ignore
import { createPuppets } from './puppets.js';

const [SPEAKER_X, SPEAKER_Z] = outOf(RINK, 0, -19);
/** Where one gets on, and off again. */
const EDGE: Spot2 = outOf(RINK, 9, 14);
const RAYS = [0xe8583c, 0xf2b63a, 0x2f9c95, 0x2f5fa8, 0xd2467e, 0xf3ead4].map(paint);

const isOnRink = (x: number, z: number): boolean =>
  holds(RINK_EDGE, x, z) && sideOf(RINK_EDGE, x, z) > 0.6;

function post(x: number, z: number, turn: number, doing: Post['doing'], round?: Spot2): Post {
  const [px, pz] = outOf(RINK, x, z);
  const base = { x: px, z: pz, yaw: RINK.yawRad + turn, doing, when: 'day' as const };
  return round === undefined ? base : { ...base, round };
}
const [ONE, TWO]: readonly Spot2[] = [outOf(RINK, 0, 9), outOf(RINK, 0, -7)];
export const RINK_POSTS: readonly Post[] = Object.freeze([
  ...[0, 1.5, 3.2, 4.9].map((a, i) => post(0, 9 + 5.2 + (i % 2) * 1.6, a, 'skate', ONE)),
  ...[0.6, 2.4, 4.4].map((a, i) => post(0, -7 + 4.4 + (i % 2) * 1.7, a, 'skate', TWO)),
  post(1.4, 9.5, 0.6, 'dance'),
  post(-1.2, 8.4, 2.8, 'dance'),
  post(0.4, -7.4, -0.5, 'dance'),
  post(-10.6, 2.2, Math.PI / 2, 'sit'),
  post(-10.6, 1.4, Math.PI / 2, 'sit'),
  post(10.4, -5, -Math.PI / 2, 'stand'),
]);

/** Whoever borrows the skates keeps the colours they came in. */
export function inColoursOf(look: CharacterLook): NonNullable<Looks['wears']> {
  const hex = (colour: string): number => Number.parseInt(colour.slice(1), 16);
  const top = hex(look.topColour);
  return {
    skin: hex(look.skin),
    top,
    legs: hex(look.bottomColour),
    hair: hex(look.hairColour),
    pack: look.extra === 'backpack' ? hex(look.hatColour) : top,
  };
}

function* rink(host: WorldHost): Building<ParkPlace> {
  const at = RINK;
  const laid = layOut(at, at.yawRad);
  const b = parkBuilder();
  const y = (x: number, z: number): number => host.groundAt(...laid.out(x, z)) - at.y + 0.05;
  // The square itself, of new asphalt with a white line round it.
  const edge = RINK_EDGE.map(([x, z]) => laid.into(x, z));
  laidSheet(b, edge, (x, z) => y(x, z) - 0.02, paint(0x55585c));
  laidPath(b, (x, z) => y(x, z) - 0.05, [...edge, edge[0]!], 0.16, WHITE, 0.045);
  yield;
  // Two suns on the asphalt, with their rays: painted by whoever skates here.
  for (const [cx, cz, big] of [
    [0, 9, 8.2],
    [0, -7, 7.2],
  ] as const) {
    // prettier-ignore
    const n = 36;
    const p = (a: number, r: number, up = 0): readonly [number, number, number] => {
      const [x, z] = [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
      return [x, y(x, z) + up + 0.06, z];
    };
    for (let i = 0; i < n; i += 1) {
      const [a, c] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const [far, wears] = [i % 3 === 0 ? big : big * 0.86, RAYS[Math.floor(i / 3) % RAYS.length]!];
      b.quad(p(a, far), p(c, far), p(c, 3.2), p(a, 3.2), wears);
      b.quad(p(a, 3.2), p(c, 3.2), p(c, 2.6), p(a, 2.6), WHITE);
      b.triangle(p(a, 2.6), p(c, 2.6), p(0, 0), i % 2 === 0 ? RAYS[1]! : RAYS[0]!);
    }
    yield;
  }
  // The wall of sound, on a hand cart, and what the DJ stands behind.
  const sy = y(0, -19);
  b.box(0, sy, -19, 2.7, 0.18, 1, IRON);
  for (const s of [-0.68, 0.68]) {
    b.box(s, sy + 0.18, -19, 1.24, 2.3, 0.8, paint(0x26282c));
    for (const [up, r] of [
      [0.6, 0.42],
      [1.5, 0.42],
      [2.15, 0.17],
    ] as const) {
      // prettier-ignore
      b.at(s, sy + 0.18 + up, -18.59, 0, () => {
        ball(b, 0, 0, 0, [r, r, 0.05], paint(0x4a4e54), 12, 3);
        ball(b, 0, 0, 0.03, [r * 0.4, r * 0.4, 0.06], paint(0x9aa0a6), 8, 3);
      });
    }
  }
  b.box(3.2, sy, -18.6, 1.7, 0.9, 0.7, paint(0xd2467e));
  b.box(3.2, sy + 0.9, -18.6, 1.9, 0.06, 0.8, paint(0x26282c));
  for (const s of [2.75, 3.65]) b.tin(s, sy + 0.96, -18.6, 0.22, 0.22, 0.04, paint(0x60666c), { sides: 12 }); // prettier-ignore
  bench(b, -10.8, y(-10.8, 1.8), 1.8, Math.PI / 2);
  bench(b, -10.8, y(-10.8, 6), 6, Math.PI / 2);
  // The box of skates that anybody may borrow from.
  const [ex, ez] = laid.into(EDGE[0], EDGE[1]);
  const ey = y(ex + 1.6, ez);
  b.box(ex + 1.6, ey, ez, 1.3, 0.5, 0.6, paint(0x2f9c95));
  for (let i = 0; i < 4; i += 1) {
    const [x, hex] = [ex + 1.15 + i * 0.3, i % 2 === 0 ? 0xf3f1ea : 0xe8583c];
    b.box(x, ey + 0.58, ez + (i % 2) * 0.1 - 0.05, 0.12, 0.1, 0.3, paint(hex));
    b.box(x, ey + 0.66, ez + (i % 2) * 0.1 - 0.15, 0.12, 0.18, 0.12, paint(hex));
    for (const dz of [-0.14, 0.04]) b.box(x, ey + 0.5, ez + dz, 0.15, 0.08, 0.07, paint(0xf2b63a));
  }
  b.shining(() => {
    // A string of lamps over the end where the music comes from.
    for (let i = 0; i <= 12; i += 1) {
      const u = i / 12;
      ball(b, -9 + u * 18, sy + 4.1 - Math.sin(u * Math.PI) * 0.9, -20.6, [0.1, 0.13, 0.1], i % 2 === 0 ? LAMP : RAYS[i % 5]!, 5, 3); // prettier-ignore
    }
  });
  for (const x of [-9, 9]) b.tin(x, y(x, -20.6), -20.6, 0.08, 0.05, 4.2, IRON, { sides: 5 });
  const body = putUp(host, 'rink', b.finish(), at);
  body.mesh.rotation.y = at.yawRad;
  yield;
  const roll = dice(79);
  const skater = createPuppets(host, 'skater', [
    {
      joints: JOINTS.map(([x, up]) => [x, up, 0] as const),
      build: (it, mark) => {
        const wears = inColoursOf(readStoredIdentity()?.look ?? DEFAULT_LOOK);
        buildVisitor(it, roll, { size: 1, hasPhone: false, isSeated: false, wears }, mark);
      },
    },
  ]);
  const tune = yield* tuneOf('funk');
  const player = createPlayer(host, tune, SPEAKER_X, SPEAKER_Z, 120, 0.6);
  const helm = createHelm({ isClear: isOnRink, topMps: 5.6, turnRadps: 2.4, gather: 1.1, reachM: 0.6 }); // prettier-ignore
  let isOn = false;
  let glow = 1;
  let rollS = 0;
  let moveS = 0;
  const off = (): void => {
    if (!isOn) return;
    isOn = false;
    skater.hide(0);
    skater.send();
  };
  const stop: Spot = {
    prompt: 'to give the skates back',
    run: () => {
      off();
      const [x, z] = EDGE;
      host.movePlayer({ x, z, headingRad: at.yawRad + Math.PI, lookRad: at.yawRad + Math.PI });
      host.mixer.cue('stepPavement', { strength: 0.8 });
    },
  };
  const start: Spot = {
    prompt: 'to borrow skates',
    run: () => {
      const [x, z] = outOf(at, 5, 10);
      Object.assign(helm.at, { x, z, yaw: at.yawRad + Math.PI, mps: 1 });
      isOn = true;
      host.mixer.cue('skateboard', { strength: 0.6, rate: 1.2 });
      host.movePlayer({ x, z, headingRad: at.yawRad, lookRad: at.yawRad + Math.PI });
    },
  };
  return {
    meshes: [body.mesh, skater.mesh],
    solids: [
      laid.solid(-1.4, -19.5, 1.4, -18.5, sy + 2.5),
      laid.solid(2.2, -19, 4.2, -18.2, sy + 1),
      laid.solid(ex + 0.9, ez - 0.35, ex + 2.3, ez + 0.35, ey + 0.6),
      ...[1.8, 6].map((z) => laid.solid(-11.1, z - 1, -10.5, z + 1, y(-10.8, z) + 0.5)),
    ],
    get inSeat() {
      return isOn;
    },
    leave(): void {
      off();
      player.stop();
    },
    step(now): void {
      glow = ease(glow, now.night ? now.boost : 1.1, 2, now.deltaS);
      body.light(glow);
      player.step(now, !now.night);
      if (!isOn) return;
      const t = now.elapsedS;
      if (helm.step(now.deltaS, lookedAt(now))) host.mixer.cue('landSoft', { strength: 0.4 });
      const { x, z, yaw, mps } = helm.at;
      const mine = skater.all[0]!;
      const p = Math.sin(t * (1.6 + mps * 0.45));
      Object.assign(mine, { x, z, y: host.groundAt(x, z) + 0.05, yaw, lean: 0.12 + mps * 0.02, tilt: p * 0.1 }); // prettier-ignore
      mine.swing.set([0, 0, p * 0.7, -p * 0.7, 0.1 - Math.max(0, -p) * 0.8, 0.1 - Math.max(0, p) * 0.8]); // prettier-ignore
      mine.out.set([0, 0, 0.35, -0.35, Math.max(0, -p) * 0.35, -Math.max(0, p) * 0.35]);
      skater.pose(0);
      skater.send();
      follow(now, helm.at, mine.y, 4.4, 2.1);
      rollS -= now.deltaS * (0.3 + mps * 0.2);
      if (rollS <= 0) {
        rollS = 1;
        host.mixer.cue('skateboard', { strength: 0.25, rate: 1.1 + mps * 0.04 });
      }
      moveS -= now.deltaS;
      if (moveS > 0) return;
      moveS = 0.5;
      host.movePlayer({ x, z, headingRad: yaw });
    },
    offer(now): Spot | null {
      if (isOn) return stop;
      if (!now.onFoot) return null;
      return Math.hypot(now.x - EDGE[0], now.z - EDGE[1]) < 3.2 ? start : null;
    },
  };
}

export const RINK_SITE: ParkSite = Object.freeze({
  name: 'rink',
  x: RINK.x,
  z: RINK.z,
  seenM: 180,
  build: rink,
});
