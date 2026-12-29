/** The bison of Golden Gate Park in their paddock, and what one can do at the fence. */

import type { WorldHost } from '../runtime/world-layer.js';
import type { Paint, Point } from '../places/place-builder.js';
import { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, layOut, strut } from '../sights/shapes.js';
import { noise, playSound, sound } from '../sights/sounds.js';
import type { Blocker } from '../world/blockers.js';
import { createHerd, type Bison, type Kind } from './bison-mind.js';
import type { Post } from './folk.js';
import { holds, PADDOCK, sideOf, type Site, type Spot2 } from './park-plan.js';
import { DARK_WOOD, paint, putUp, WOOD, type ParkPlace, type ParkSite, type ParkTools } from './parts.js'; // prettier-ignore
import { createPuppets, type Body } from './puppets.js';

const YARD: Site = Object.freeze({ x: -6912, y: 34, z: 960, yawRad: 0 });
/** At the bend of the fence, where the footpath comes nearest to them. */
const LOOKOUT: Spot2 = [-6904, 905];
const TROUGH: Spot2 = [-6912, 924];
const DUST: Spot2 = [-6935, 958];
const RUB: Spot2 = [-6880, 955];

const [BODY, HEAD, TAIL, FORE_L, FORE_R, HIND_L, HIND_R] = [0, 1, 2, 3, 4, 5, 6] as const;

function bodyOf(kind: Kind): Body {
  const isCalf = kind === 'calf';
  const wool = paint(isCalf ? 0xb07042 : 0x5a3d2a);
  const cape = paint(isCalf ? 0xbd7c4b : 0x735036);
  const hide = paint(isCalf ? 0xc78a55 : 0x946844);
  const horn = paint(0x4b443d);
  const hump = isCalf ? 0.8 : 1;
  return {
    joints: [[0, 1.05, 0], [0, 1.18, 0.98], [0, 1.35, -1.3], [0.27, 0.92, 0.62], [-0.27, 0.92, 0.62], [0.24, 0.98, -0.95], [-0.24, 0.98, -0.95]], // prettier-ignore
    build(b, mark): void {
      // The great shoulders, and the slim quarters behind them.
      ball(b, 0, 1.28, 0.5, [0.52, 0.66 * hump, 0.68], cape, 9, 6);
      ball(b, 0, 1.5, 0.36, [0.32, 0.5 * hump, 0.5], wool, 7, 5);
      ball(b, 0, 1.12, -0.5, [0.44, 0.46, 0.92], hide, 9, 6);
      ball(b, 0, 0.86, 0.72, [0.36, 0.42, 0.42], wool, 7, 4);
      mark();
      ball(b, 0, 1.12, 1.24, [0.31, 0.38, 0.38], wool, 7, 5);
      ball(b, 0, 0.86, 1.44, [0.19, 0.28, 0.24], paint(isCalf ? 0x8a5432 : 0x3b2a20), 6, 4);
      if (!isCalf) strut(b, [0, 0.8, 1.2], [0, 0.42, 1.3], 0.2, wool, 4);
      ball(b, 0, 1.4, 1.2, [0.24, 0.16, 0.22], cape, 6, 3);
      for (const s of [-1, 1]) {
        if (!isCalf) {
          strut(b, [s * 0.16, 1.3, 1.22], [s * 0.42, 1.37, 1.24], 0.12, horn, 4);
          strut(b, [s * 0.41, 1.34, 1.24], [s * 0.37, 1.58, 1.26], 0.075, horn, 4);
        }
        ball(b, s * 0.33, 1.2, 1.1, [0.1, 0.05, 0.08], cape, 4, 3);
        ball(b, s * 0.24, 1.1, 1.47, [0.035, 0.035, 0.035], paint(0x0f0c0a), 4, 3);
      }
      mark();
      strut(b, [0, 1.38, -1.32], [0, 0.86, -1.42], 0.06, hide, 3);
      strut(b, [0, 0.9, -1.42], [0, 0.66, -1.42], 0.12, wool, 3);
      mark();
      for (const [z, top, wears] of [
        [0.62, 0.3, wool],
        [-0.95, 0.24, hide],
      ] as const)
        // prettier-ignore
        for (const s of [1, -1]) {
          strut(b, [s * 0.25, 1.05, z], [s * 0.25, 0.5, z + 0.02], top, wears as Paint, 4);
          strut(b, [s * 0.25, 0.54, z + 0.02], [s * 0.25, 0.06, z], 0.13, wool, 4);
          b.box(s * 0.25, 0, z + 0.03, 0.17, 0.1, 0.2, paint(0x1c1613));
          mark();
        }
    },
  };
}

const grunt = (): Float32Array =>
  sound('bison-grunt', 0.9, () => {
    const breath = noise(0.12);
    return (t) => {
      const env = Math.min(1, t * 9) * Math.exp(-t * 3.4);
      const throat = Math.sin(t * Math.PI * 2 * (58 - t * 14)) + 0.5 * Math.sin(t * Math.PI * 2 * 117); // prettier-ignore
      return (throat * (0.6 + 0.4 * Math.sin(t * 150)) * 0.5 + breath() * 0.7) * env;
    };
  });
const whistle = (): Float32Array =>
  sound('park-whistle', 0.8, () => {
    const air = noise(0.8);
    let phase = 0;
    return (t) => {
      const isSecond = t > 0.34;
      const u = isSecond ? t - 0.34 : t;
      phase += ((isSecond ? 1500 + u * 1500 : 1950 - u * 500) * Math.PI * 2) / 44100;
      const env = Math.min(1, u * 40) * Math.max(0, 1 - Math.max(0, u - 0.2) * 12);
      return (Math.sin(phase) * 0.42 + air() * 0.05) * env;
    };
  });

function* paddock(host: WorldHost, tools: ParkTools): Building<ParkPlace> {
  const at = YARD;
  const b = new PlaceBuilder();
  const y = (x: number, z: number): number => host.groundAt(x, z) - at.y;
  const [steel, wire] = [paint(0x59645a), paint(0x7d877c)];
  // The fence: posts, and four wires that hang between them.
  const solids: Blocker[] = [];
  for (let i = 0; i < PADDOCK.length; i += 1) {
    const [[ax, az], [bx, bz]] = [PADDOCK[i]!, PADDOCK[(i + 1) % PADDOCK.length]!];
    const long = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(long / 4.2));
    let last: Point | null = null;
    for (let k = 0; k <= n; k += 1) {
      const [x, z] = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n];
      const p: Point = [x - at.x, y(x, z), z - at.z];
      if (k < n) b.box(p[0], p[1] - 0.2, p[2], 0.11, 2, 0.11, steel);
      if (last !== null)
        for (const up of [0.4, 0.85, 1.3, 1.72])
          strut(b, [last[0], last[1] + up, last[2]], [p[0], p[1] + up, p[2]], up > 1.7 ? 0.06 : 0.03, wire, 3); // prettier-ignore
      last = p;
    }
    // Bits of it, each as high as the ground there: the fence runs down a hill.
    const pieces = Math.max(1, Math.round(long / 25));
    const laid = layOut({ x: 0, y: 0, z: 0 }, 0);
    for (let k = 0; k < pieces; k += 1) {
      const p = (t: number): Spot2 => [ax + (bx - ax) * t, az + (bz - az) * t];
      const [one, two] = [p(k / pieces), p((k + 1) / pieces)];
      const top = Math.max(host.groundAt(...one), host.groundAt(...two)) + 1.9;
      solids.push(laid.fence(one[0], one[1], two[0], two[1], top, 0.2));
    }
    yield;
  }
  const [lx, lz] = [LOOKOUT[0] - at.x, LOOKOUT[1] - at.z];
  const ly = y(...LOOKOUT);
  // Their trough, the post that they rub on, and the hollow that they roll in.
  const [tx, tz] = [TROUGH[0] - at.x, TROUGH[1] - at.z];
  b.at(tx, y(...TROUGH), tz, 0.25, () => {
    b.box(0, 0.1, 0, 4.2, 0.55, 1.1, WOOD);
    b.box(0, 0.64, 0, 3.9, 0.04, 0.85, paint(0x3a2c20));
    for (const s of [-1.7, 1.7]) b.box(s, 0, 0, 0.18, 0.9, 1.3, DARK_WOOD);
  });
  b.tin(RUB[0] - at.x, y(...RUB) - 0.2, RUB[1] - at.z, 0.24, 0.2, 2.3, WOOD, { sides: 7 });
  const dust = [0xa58a62, 0xb39870, 0x9a7f58].map(paint);
  for (let i = 0; i < 14; i += 1) {
    const [p, q] = [(i / 14) * Math.PI * 2, ((i + 1) / 14) * Math.PI * 2];
    const edge = (a: number, r: number): Point => {
      const reach = r * (1 + 0.14 * Math.sin(a * 3 + 1));
      const [x, z] = [DUST[0] + Math.sin(a) * reach * 1.3, DUST[1] + Math.cos(a) * reach];
      return [x - at.x, y(x, z) + 0.06, z - at.z];
    };
    b.triangle(edge(p, 4), edge(q, 4), edge(0, 0), dust[i % 3]!);
  }
  // A crate of hay at the lookout, for whoever has come to feed them.
  b.at(lx - 2.4, ly, lz - 1.6, 0.4, () => {
    b.box(0, 0, 0, 1.2, 0.7, 0.8, DARK_WOOD);
    b.box(0, 0.55, 0, 1.1, 0.34, 0.7, paint(0xd8b65e));
  });
  const body = putUp(host, 'paddock', b.finish(), at, false);
  yield;
  const heap = new PlaceBuilder();
  for (let i = 0; i < 6; i += 1)
    ball(heap, Math.sin(i * 2.4) * 0.5, 0.1, Math.cos(i * 2.4) * 0.4, [0.5, 0.24, 0.4], paint(i % 2 === 0 ? 0xd8b65e : 0xc7a24c), 6, 3); // prettier-ignore
  const pile = putUp(host, 'hay', heap.finish(), at, false);
  pile.mesh.visible = false;
  yield;
  const herd = createHerd(
    {
      isIn: (x, z, margin) => holds(PADDOCK, x, z) && sideOf(PADDOCK, x, z) > margin,
      middle: [-6908, 942],
      spreadM: 24,
      dust: DUST,
      post: RUB,
    },
    dice(1891),
  );
  const puppets = createPuppets(
    host,
    'bison',
    herd.all.map(({ kind }) => bodyOf(kind)),
  );
  yield;
  const down = herd.all.map(() => 0);
  const head = herd.all.map(() => 0);
  const footY = herd.all.map(({ x, z }) => host.groundAt(x, z));
  let turn = 0;
  let gruntS = 6;

  function pose(one: Bison, i: number, t: number, deltaS: number): void {
    const puppet = puppets.all[i]!;
    const { swing, out } = puppet;
    if (i % 4 === turn || one.mps > 0.3) footY[i] = host.groundAt(one.x, one.z);
    const isDown = one.act === 'lie' || one.act === 'wallow';
    const ease = Math.min(1, deltaS * 1.5);
    down[i]! += ((isDown ? 1 : 0) - down[i]!) * ease;
    const low = one.act === 'graze' || one.act === 'eat' ? 0.98 + Math.sin(t * 2.2 + i) * 0.05 : one.act === 'lie' ? 0.2 : one.act === 'come' ? -0.14 : 0.24 + Math.sin(t * 0.4 + i) * 0.14; // prettier-ignore
    head[i]! += (low - head[i]!) * ease;
    const d = down[i]!;
    puppet.x = one.x;
    puppet.z = one.z;
    puppet.y = footY[i]! - d * 0.62 * one.size;
    puppet.yaw = one.yaw;
    puppet.size = one.size;
    // Over on its side and back again, with its legs in the air.
    puppet.tilt = one.act === 'wallow' ? Math.sin(t * 1.7) * 0.75 * d : one.act === 'scratch' ? Math.sin(t * 5) * 0.06 : 0; // prettier-ignore
    puppet.lean = 0;
    swing[BODY] = 0;
    swing[HEAD] = head[i]!;
    // It chews, and shakes off the flies.
    out[HEAD] = Math.max(0, Math.sin(t * 0.31 + i * 2)) ** 12 * Math.sin(t * 14) * 0.3;
    swing[TAIL] = -0.1;
    out[TAIL] = Math.sin(t * 2.6 + i * 3) * 0.4 * (Math.sin(t * 0.5 + i) > 0 ? 1 : 0.15);
    const stride = Math.sin(t * 3.4 * (1.2 / (0.4 + one.size)) * (one.act === 'come' ? 1.6 : 1) + i) * Math.min(1, one.mps) * 0.42; // prettier-ignore
    swing[FORE_L] = stride + d * 1.35;
    swing[FORE_R] = -stride + d * 1.35;
    swing[HIND_L] = -stride + d * 1.3;
    swing[HIND_R] = stride + d * 1.3;
    puppets.pose(i);
  }
  const face = (now: { x: number; z: number }): void => {
    const near = [...herd.all].sort((p, q) => Math.hypot(p.x - now.x, p.z - now.z) - Math.hypot(q.x - now.x, q.z - now.z))[0]; // prettier-ignore
    if (near !== undefined) playSound(host.mixer, grunt(), 0.5);
  };
  const HERE: Spot2 = [LOOKOUT[0] - 3, LOOKOUT[1] + 12];
  const feed: Spot = {
    prompt: 'to throw them hay',
    run: () => {
      const goal = { x: HERE[0], y: host.groundAt(...HERE) + 0.2, z: HERE[1] };
      tools.toss('hay', goal, () => {
        pile.mesh.position.set(goal.x, goal.y - 0.2, goal.z);
        pile.mesh.visible = true;
        herd.feed(goal.x, goal.z);
      });
    },
  };
  const call: Spot = {
    prompt: 'to whistle',
    run: () => {
      playSound(host.mixer, whistle(), 0.5);
      if (herd.call(LOOKOUT[0] - 2, LOOKOUT[1] + 9) > 0) gruntS = 1.4;
    },
  };
  return {
    meshes: [body.mesh, pile.mesh, puppets.mesh],
    solids,
    step(now): void {
      body.light(now.night ? Math.min(2, now.boost) : 1.1);
      turn = (turn + 1) % 4;
      herd.step(now.deltaS, now.night);
      herd.all.forEach((one, i) => {
        pose(one, i, now.elapsedS, now.deltaS);
      });
      puppets.send();
      const { hay } = herd;
      if (pile.mesh.visible) {
        if (hay === null) pile.mesh.visible = false;
        else pile.mesh.scale.setScalar(0.35 + Math.min(1, hay.leftS / 60) * 0.75);
      }
      gruntS -= now.deltaS;
      if (gruntS > 0) return;
      gruntS = 9 + (now.elapsedS % 7) * 2;
      if (Math.hypot(now.x - YARD.x, now.z - YARD.z) < 75) face(now);
    },
    offer(now): Spot | null {
      if (!now.onFoot) return null;
      if (Math.hypot(now.x - LOOKOUT[0] + 2.4, now.z - LOOKOUT[1] + 1.6) < 3 && herd.hay === null)
        return feed;
      return Math.hypot(now.x - LOOKOUT[0], now.z - LOOKOUT[1]) < 24 && !holds(PADDOCK, now.x, now.z) && sideOf(PADDOCK, now.x, now.z) < 4 ? call : null; // prettier-ignore
    },
  };
}

export const BISON_POSTS: readonly Post[] = Object.freeze([
  { x: LOOKOUT[0] + 1.5, z: LOOKOUT[1] - 0.6, yaw: -0.1, doing: 'look', when: 'day' },
  { x: LOOKOUT[0] + 2.6, z: LOOKOUT[1] - 0.4, yaw: -0.3, doing: 'look', when: 'day' },
  { x: LOOKOUT[0] + 9, z: LOOKOUT[1] + 1.2, yaw: -0.5, doing: 'look', when: 'day' },
]);
export const BISON_SITE: ParkSite = Object.freeze({
  name: 'paddock',
  x: YARD.x,
  z: YARD.z,
  seenM: 260,
  build: paddock,
});
