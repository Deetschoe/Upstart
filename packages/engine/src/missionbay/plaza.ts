/**
 * The plaza in front of the arena: the big screen at work, flags in blue and gold, a pretzel cart,
 * and a hoop on wheels for whoever thinks that they could have gone pro.
 */

import { BufferAttribute, BufferGeometry, type Mesh } from 'three';

import {
  IRON,
  WHITE,
  WOOD,
  bench,
  paint,
  parkBuilder,
  putUp,
  type ParkPlace,
  type ParkSite,
} from '../park/parts.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import { ball, layOut, meshOf, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { ARENA } from '../world/landmarks/chase-center.js';
import {
  LAMPS_HIGH,
  LAMPS_WIDE,
  LAMP_COLOURS,
  SCREEN_HZ,
  lamps,
  showOn,
  type Shot,
} from './big-screen.js';
import { write } from './letters.js';

const BLUE = paint(0x1d58b4);
const GOLD = paint(0xf6be2a);
const ORANGE = paint(0xd9651d);
const NET = paint(0xe9e9e4);
const PADDING = paint(0x23477f);
const PLANTER = paint(0xb9b4a8);
const LEAVES = paint(0x5d8a45);
const BLOOMS = paint(0xe5a83a);
const PRETZEL = paint(0xa9662c);

const AT = Object.freeze({ x: 2690, z: 1220 });

/** The lamps, each a square of its own on the dark wall, painted anew for every picture. */
function wall(host: WorldHost): { mesh: Mesh; show(shown: Uint8Array, boost: number): void } {
  const { screen } = ARENA;
  const [cellW, cellH] = [screen.wideM / LAMPS_WIDE, (screen.highM - screen.lowM) / LAMPS_HIGH];
  const many = LAMPS_WIDE * LAMPS_HIGH;
  const positions = new Float32Array(many * 12);
  const normals = new Float32Array(many * 12);
  const colours = new Float32Array(many * 12);
  const order = new Uint16Array(many * 6);
  for (let i = 0; i < many; i += 1) {
    // It faces west, so who looks at it has north on the left.
    const z = -screen.wideM / 2 + (i % LAMPS_WIDE) * cellW;
    const y = screen.highM - Math.floor(i / LAMPS_WIDE) * cellH;
    positions.set([0, y - cellH * 0.9, z, 0, y - cellH * 0.9, z + cellW * 0.9, 0, y, z + cellW * 0.9, 0, y, z], i * 12); // prettier-ignore
    // Lamps are as bright whichever way they look.
    normals.set([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], i * 12);
    order.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6); // prettier-ignore
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  const colour = new BufferAttribute(colours, 3);
  geometry.setAttribute('color', colour);
  geometry.setIndex(new BufferAttribute(order, 1));
  geometry.computeBoundingSphere();
  const linear = LAMP_COLOURS.map((hex) =>
    [16, 8, 0].map((by) => (((hex >> by) & 255) / 255) ** 2.2),
  );
  const at = {
    x: ARENA.x + screen.along - 0.08,
    y: host.streetAt(ARENA.x + screen.along - 6, ARENA.z),
    z: ARENA.z + screen.across,
  };
  return {
    mesh: meshOf(host, 'bay-screen', geometry, at),
    show(shown, boost): void {
      for (let i = 0; i < many; i += 1) {
        const [r, g, b] = linear[shown[i]!]! as [number, number, number];
        for (let k = 0; k < 4; k += 1) colour.setXYZ(i * 4 + k, r * boost, g * boost, b * boost);
      }
      colour.needsUpdate = true;
    },
  };
}

/** Where the rim is, from the foot of its post, and where one shoots from. */
const HOOP = Object.freeze({ x: 2699, z: 1196.5, rimM: 3.05, outM: 1.05 });
const LINE_X = HOOP.x - HOOP.outM - 4.6;

function hoop(b: PlaceBuilder): void {
  // It looks west, to the line.
  b.box(0.7, 0, 0, 1.5, 0.35, 1.1, PADDING);
  b.box(0.35, 0.35, 0, 0.3, 1.9, 0.34, PADDING);
  strut(b, [0.35, 2.2, 0], [0.05, 3.3, 0], 0.16, IRON, 4);
  b.box(-0.5, 3.0, 0, 0.7, 0.08, 0.08, IRON);
  b.box(0, 2.95, 0, 0.05, 1.07, 1.83, WHITE);
  for (const [y, z, h, w] of [
    [3.12, 0, 0.05, 0.62],
    [3.55, 0, 0.05, 0.62],
    [3.12, -0.3, 0.45, 0.05],
    [3.12, 0.3, 0.45, 0.05],
  ] as const)
    // prettier-ignore
    b.box(-0.03, y, z, 0.02, h, w, ORANGE);
  const middle = -HOOP.outM;
  for (let i = 0; i < 10; i += 1) {
    const [p, q] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
    const on = (turn: number, r: number, y: number) => [middle + Math.sin(turn) * r, y, Math.cos(turn) * r] as const; // prettier-ignore
    strut(b, on(p, 0.23, HOOP.rimM), on(q, 0.23, HOOP.rimM), 0.035, ORANGE, 3);
    strut(b, on(p, 0.22, HOOP.rimM), on(q, 0.12, HOOP.rimM - 0.42), 0.014, NET, 3);
    strut(b, on(q, 0.22, HOOP.rimM), on(p, 0.12, HOOP.rimM - 0.42), 0.014, NET, 3);
  }
  // The line, and a rack of balls beside it.
  const line = LINE_X - HOOP.x;
  b.box(line, 0, 0, 0.1, 0.025, 3.4, WHITE);
  b.box(line - 0.3, 0, -2.4, 0.5, 0.75, 1.5, IRON);
  for (let i = 0; i < 5; i += 1)
    ball(b, line - 0.3, 0.88, -3 + i * 0.3, [0.13, 0.13, 0.13], ORANGE, 7, 5);
}

/** Of cloth, on a pole, with a ball where others have a coat of arms. */
function flag(b: PlaceBuilder, x: number, y: number, z: number, isBlue: boolean): void {
  b.at(x, y, z, -Math.PI / 2, () => {
    b.tin(0, 0, 0, 0.09, 0.06, 6.6, IRON, { sides: 6 });
    b.box(0.62, 3.1, 0, 1.1, 3.2, 0.05, isBlue ? BLUE : GOLD);
    b.box(0.62, 6.32, 0, 1.24, 0.05, 0.06, IRON);
    for (const turn of [0, Math.PI])
      b.at(0.62, 4.9, 0, turn, () => {
        for (let i = 0; i < 10; i += 1) {
          const [p, q] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
          b.triangle([0, 0, 0.035], [Math.cos(p) * 0.4, Math.sin(p) * 0.4, 0.035], [Math.cos(q) * 0.4, Math.sin(q) * 0.4, 0.035], isBlue ? GOLD : BLUE); // prettier-ignore
        }
      });
  });
}

const CART = Object.freeze({ x: 2673, z: 1246 });

function cart(b: PlaceBuilder): void {
  b.box(0, 0.45, 0, 1.9, 0.75, 0.95, BLUE, GOLD);
  b.box(0, 1.2, 0, 2.1, 0.06, 1.1, WHITE);
  for (const s of [-1, 1]) {
    b.at(s * 0.65, 0.3, 0.5, 0, () => {
      for (let i = 0; i < 8; i += 1) {
        const [p, q] = [(i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2];
        b.triangle([0, 0, 0], [Math.cos(p) * 0.3, Math.sin(p) * 0.3, 0], [Math.cos(q) * 0.3, Math.sin(q) * 0.3, 0], IRON); // prettier-ignore
      }
    });
    b.box(s * 0.65, 0.05, -0.4, 0.1, 0.5, 0.1, IRON);
  }
  b.at(0, 0.62, 0.485, 0, () => {
    write(b, 'PRETZEL 14', 0.26, BLUE);
  });
  // A case of them, each a knot of one ring over two.
  for (let i = 0; i < 3; i += 1)
    b.at(-0.6 + i * 0.42, 1.52, 0.1, 0, () => {
      for (const [x, y, r] of [
        [-0.08, 0.05, 0.08],
        [0.08, 0.05, 0.08],
        [0, -0.06, 0.1],
      ] as const)
        // prettier-ignore
        for (let k = 0; k < 6; k += 1) {
          const [p, q] = [(k / 6) * Math.PI * 2, ((k + 1) / 6) * Math.PI * 2];
          strut(b, [x + Math.cos(p) * r, y + Math.sin(p) * r, 0], [x + Math.cos(q) * r, y + Math.sin(q) * r, 0], 0.045, PRETZEL, 3); // prettier-ignore
        }
    });
  b.box(-0.2, 1.26, 0.1, 1.3, 0.05, 0.3, WOOD);
  b.box(-0.2, 1.72, 0.1, 1.3, 0.03, 0.05, IRON);
  b.tin(0.75, 1.2, -0.2, 0.04, 0.04, 1.5, IRON, { sides: 5, top: null });
  const spokes = 8;
  for (let i = 0; i < spokes; i += 1) {
    const [p, q] = [(i / spokes) * Math.PI * 2, ((i + 1) / spokes) * Math.PI * 2];
    const [a, c] = [[0.75 + Math.sin(p) * 1.35, 2.3, -0.2 + Math.cos(p) * 1.35], [0.75 + Math.sin(q) * 1.35, 2.3, -0.2 + Math.cos(q) * 1.35]] as const; // prettier-ignore
    b.triangle(a, c, [0.75, 2.8, -0.2], i % 2 === 0 ? BLUE : GOLD);
    b.triangle(c, a, [0.75, 2.78, -0.2], WHITE);
  }
}

const FLAGS = [[2671, 1188], [2680, 1187], [2689, 1187.5], [2673, 1250.5], [2680, 1246.5]] as const; // prettier-ignore
const PLANTERS = [[2676, 1200], [2684, 1200], [2704, 1205.5], [2704, 1238], [2690, 1243.5]] as const; // prettier-ignore
const FLIGHT_S = 1.05;
const AFTER_S = 0.9;
const CHEER_S = 3.2;
/** Any more in a row and he is told so. */
const STREAK = 3;

function* plaza(host: WorldHost): Building<ParkPlace> {
  const floor = host.streetAt(AT.x, AT.z);
  const up = (x: number, z: number): number => host.streetAt(x, z) - floor;
  const here = layOut({ x: AT.x, y: floor, z: AT.z }, 0);
  const b = parkBuilder();
  const solids: Blocker[] = [];
  const put = (x: number, z: number, build: () => void): void => {
    b.at(x - AT.x, up(x, z), z - AT.z, 0, build);
  };
  const solid = (x: number, z: number, w: number, d: number, high: number): void => {
    const [u, v] = [x - AT.x, z - AT.z];
    solids.push(here.solid(u - w / 2, v - d / 2, u + w / 2, v + d / 2, high));
  };
  put(HOOP.x, HOOP.z, () => {
    hoop(b);
  });
  solid(HOOP.x + 0.7, HOOP.z, 1.5, 1.1, 2.4);
  solid(LINE_X - 0.3, HOOP.z - 2.4, 0.5, 1.5, 1);
  yield;
  FLAGS.forEach(([x, z], i) => {
    flag(b, x - AT.x, up(x, z), z - AT.z, i % 2 === 0);
    solid(x, z, 0.2, 0.2, 6);
  });
  put(CART.x, CART.z, () => {
    b.at(0, 0, 0, Math.PI, () => {
      cart(b);
    });
  });
  solid(CART.x, CART.z, 2.1, 1.1, 1.8);
  yield;
  for (const [x, z] of PLANTERS) {
    put(x, z, () => {
      b.tin(0, 0, 0, 1.05, 1.25, 0.6, PLANTER, { sides: 12 });
      ball(b, 0, 0.62, 0, [0.95, 0.5, 0.95], LEAVES, 9, 4);
      for (let i = 0; i < 7; i += 1)
        ball(b, Math.sin(i * 2.4) * 0.6, 0.98 + (i % 3) * 0.04, Math.cos(i * 2.4) * 0.6, [0.12, 0.09, 0.12], BLOOMS, 5, 3); // prettier-ignore
    });
    bench(b, x - AT.x - 2.6, up(x - 2.6, z), z - AT.z, x < 2688 ? 0 : -Math.PI / 2);
    solid(x, z, 2.2, 2.2, 1);
    solid(x - 2.6, z, x < 2688 ? 1.9 : 0.5, x < 2688 ? 0.5 : 1.9, 0.5);
    yield;
  }
  const body = putUp(host, 'arena-plaza', b.finish(), { x: AT.x, y: floor, z: AT.z });
  const screen = wall(host);
  yield;

  const ballOf = parkBuilder();
  ball(ballOf, 0, 0, 0, [0.125, 0.125, 0.125], ORANGE, 10, 7);
  const thrown = meshOf(host, 'bay-ball', ballOf.build(), { x: 0, y: 0, z: 0 });
  const shown = lamps();
  let picture = -1;
  let shot: { atS: number; x: number; y: number; z: number; isIn: boolean } | null = null;
  let cheer: { atS: number; what: Shot } | null = null;
  let streak = 0;
  let step: Readonly<Step> | null = null;

  const rim = { x: HOOP.x - HOOP.outM, y: floor + up(HOOP.x, HOOP.z) + HOOP.rimM, z: HOOP.z };
  function landed(isIn: boolean): void {
    cheer = { atS: 0, what: isIn ? 'in' : 'out' };
    streak = isIn ? streak + 1 : 0;
    host.mixer.cue(isIn ? 'applause' : 'refused', { strength: isIn ? 0.55 : 0.4, at: rim });
    if (streak === STREAK) host.note('Three in a row. A scout looks up from his pretzel.');
  }

  const shoot: Spot = {
    prompt: 'Shoot',
    run(): void {
      if (step === null || shot !== null) return;
      // Whoever stands still and close is better at this than whoever runs past.
      const far = Math.hypot(step.x - rim.x, step.z - rim.z);
      const luck = 0.86 - Math.max(0, far - 3) * 0.07 - step.speedMps * 0.12;
      shot = { atS: 0, x: step.x, y: step.y + 1.7, z: step.z, isIn: Math.random() < luck };
      host.mixer.cue('swing', { strength: 0.35, rate: 1.2 });
    },
  };
  const eat: Spot = {
    prompt: 'Pretzel · $14',
    run(): void {
      if (!host.wallet.spend(14)) {
        host.mixer.cue('refused');
        return;
      }
      host.mixer.cue('eat', { strength: 0.6 });
      host.note('Fourteen dollars of salt.');
    },
  };

  function fly(now: Readonly<Step>): void {
    if (shot === null) return;
    const before = shot.atS;
    shot.atS += now.deltaS;
    const goes = shot.atS / FLIGHT_S;
    if (before < FLIGHT_S && goes >= 1) landed(shot.isIn);
    if (shot.atS > FLIGHT_S + AFTER_S) {
      shot = null;
      thrown.visible = false;
      return;
    }
    thrown.visible = true;
    const share = Math.min(1, goes);
    const past = Math.max(0, shot.atS - FLIGHT_S);
    const goal = shot.isIn ? rim.x : rim.x + 0.3;
    // Off the iron and back over his head, or straight down through the net.
    const back = shot.isIn ? 0 : -past * 3.4;
    const fall = shot.isIn ? -past * 1.6 - past * past * 4.9 : past * 2.6 - past * past * 4.9;
    thrown.position.set(
      shot.x + (goal - shot.x) * share + back,
      Math.max(floor + 0.13, shot.y + (rim.y + 0.1 - shot.y) * share + 6.4 * share * (1 - share) + fall), // prettier-ignore
      shot.z + (rim.z - shot.z) * share,
    );
    thrown.rotation.z = shot.atS * 9;
  }

  return {
    meshes: [body.mesh, screen.mesh, thrown],
    solids,
    step(now): void {
      step = now;
      body.light(now.night ? now.boost * 0.35 : 1);
      fly(now);
      if (shot === null) thrown.visible = false;
      if (cheer !== null) {
        cheer.atS += now.deltaS;
        if (cheer.atS > CHEER_S) cheer = null;
      }
      const next = Math.floor(now.elapsedS * SCREEN_HZ);
      if (next === picture || now.camera.position.x > ARENA.x + ARENA.screen.along) return;
      picture = next;
      showOn(shown, now.elapsedS, cheer?.what ?? null);
      screen.show(shown, 0.55 + now.boost * 0.6);
    },
    offer(now): Spot | null {
      if (!now.onFoot || shot !== null) return null;
      if (Math.hypot(now.x - LINE_X, now.z - HOOP.z) < 2.2) return shoot;
      return Math.hypot(now.x - CART.x, now.z - CART.z + 1.2) < 1.8 ? eat : null;
    },
  };
}

export const PLAZA_SITES: readonly ParkSite[] = Object.freeze([
  { name: 'the plaza of the arena', ...AT, seenM: 380, build: plaza },
]);
