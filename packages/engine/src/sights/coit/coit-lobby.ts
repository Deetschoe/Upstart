/**
 * The hall at the foot of the tower: a square corridor round the lift, painted from end to end.
 * The way in is at nought and the hall runs from there towards +z.
 */

import type { Mesh } from 'three';

import { PlaceBuilder, type Bake, type Paint } from '../../places/place-builder.js';
import { playSound, noise, sound, createEcho, createMurmur } from '../sounds.js';
import { innerDoor } from '../inner-door.js';
import type { Building, Hall, SightHost, Spot, Step } from '../scene.js';
import { armThrough, meshesOf, meshOf, solid, type Origin } from '../shapes.js';
import { COIT_ART, muralUv } from './coit-art.js';

const HALF = 9;
const CORE = 4.2;
const MIDDLE = HALF;
const HIGH = 4.7;
/** Where a mural begins over the wainscot, and where it ends under the frieze. */
const [LOW, UP] = [1.05, 3.95];
const OCHRE: Paint = Object.freeze({ hex: 0xe3c58f });
const GREEN: Paint = Object.freeze({ hex: 0x3b5a48 });
const BRONZE: Paint = Object.freeze({ hex: 0x9a6c34 });
const DARK: Paint = Object.freeze({ hex: 0x4a3224 });

/** Half of the lift's opening. */
export const LIFT_HALF = 0.95;
const LIFT_HIGH = 2.4;

/** Lamps stand in the corners of the corridor and in the middle of every side of it. */
function bakeFor(night: boolean): Bake {
  const lane = (HALF + CORE) / 2;
  return ([x, y, z], [, ny], out) => {
    let light = 0;
    for (const [lx, lz] of [
      [0, MIDDLE - lane],
      [0, MIDDLE + lane],
      [-lane, MIDDLE],
      [lane, MIDDLE],
      [-lane, MIDDLE - lane],
      [lane, MIDDLE - lane],
      [-lane, MIDDLE + lane],
      [lane, MIDDLE + lane],
    ] as const) {
      const far = Math.hypot(x - lx, z - lz, (y - 3.6) * 0.8);
      light += 1 / (1 + far * far * 0.22);
    }
    const foot = Math.min(1, 0.74 + Math.max(0, y) * 0.3);
    const level = (0.5 + light * 0.36) * (ny < -0.5 ? 0.82 : ny > 0.5 ? 1 : foot);
    const dim = night ? 0.92 : 1;
    out.r = level * dim * 1.08;
    out.g = level * dim;
    out.b = level * dim * (night ? 0.8 : 0.88);
  };
}

/** A wall `long` metres wide facing local +z, with its murals between wainscot and frieze. */
function paintedWall(b: PlaceBuilder, long: number, scenes: readonly number[]): void {
  const each = long / scenes.length;
  for (let i = 0; i < long; i += 1.5) {
    const [x0, x1] = [i - long / 2, Math.min(long, i + 1.5) - long / 2];
    b.quad([x0, 0, 0], [x1, 0, 0], [x1, LOW, 0], [x0, LOW, 0], GREEN);
    b.quad([x0, UP + 0.32, 0], [x1, UP + 0.32, 0], [x1, HIGH, 0], [x0, HIGH, 0], OCHRE);
  }
  b.box(0, LOW - 0.06, 0.03, long, 0.07, 0.1, DARK);
  scenes.forEach((scene, i) => {
    const x = -long / 2 + each * (i + 0.5);
    // Cut to the wall: a short one shows the middle of its picture.
    const share = Math.min(1, each / ((UP - LOW) * (512 / 170)));
    const cuts = Math.ceil(each / 1.1);
    for (let k = 0; k < cuts; k += 1) {
      const [t0, t1] = [k / cuts, (k + 1) / cuts];
      const [x0, x1] = [x + (t0 - 0.5) * each, x + (t1 - 0.5) * each];
      const from = (1 - share) / 2;
      b.quad(
        [x0, LOW, 0.005],
        [x1, LOW, 0.005],
        [x1, UP, 0.005],
        [x0, UP, 0.005],
        { uv: muralUv(scene) },
        [from + t0 * share, 0, from + t1 * share, 1],
      );
    }
    if (i > 0) b.box(x - each / 2, LOW, 0.03, 0.16, UP - LOW, 0.1, OCHRE);
  });
  const bands = Math.max(1, Math.round(long / 4));
  for (let i = 0; i < bands; i += 1) {
    const w = long / bands;
    b.panel(-long / 2 + w * (i + 0.5), UP, 0.02, w, 0.32, { uv: COIT_ART.frieze });
  }
}

function lamp(b: PlaceBuilder, x: number, z: number): void {
  b.tin(x, HIGH - 0.5, z, 0.03, 0.03, 0.5, BRONZE, { sides: 5, top: null });
  const glow: Paint = { hex: 0xffe6b4, glow: 1.7 };
  b.tin(x, HIGH - 0.85, z, 0.14, 0.3, 0.36, glow, { sides: 8, under: glow });
  b.tin(x, HIGH - 0.52, z, 0.32, 0.32, 0.05, BRONZE, { sides: 8 });
}

/** Bronze doors in a stone frame, with the dial over them that says how high the lift is. */
export function liftFront(b: PlaceBuilder, half: number, top: number, wall: Paint): void {
  const w = LIFT_HALF;
  b.quad([-half, 0, 0], [-w, 0, 0], [-w, top, 0], [-half, top, 0], wall);
  b.quad([w, 0, 0], [half, 0, 0], [half, top, 0], [w, top, 0], wall);
  b.quad([-w, LIFT_HIGH, 0], [w, LIFT_HIGH, 0], [w, top, 0], [-w, top, 0], wall);
  for (const side of [-1, 1]) {
    b.panel((side * w) / 2, 0, -0.08, w, LIFT_HIGH, { uv: COIT_ART.lift });
    b.box(side * (w + 0.11), 0, 0.05, 0.22, LIFT_HIGH + 0.2, 0.16, BRONZE);
  }
  b.box(0, LIFT_HIGH, 0.05, w * 2 + 0.44, 0.2, 0.16, BRONZE);
  b.panel(0, LIFT_HIGH + 0.3, 0.05, 0.9, 0.9, { uv: COIT_ART.dial, glow: 1.15 });
  b.box(w + 0.55, 1.1, 0.03, 0.16, 0.26, 0.05, BRONZE);
  b.box(w + 0.55, 1.2, 0.06, 0.07, 0.07, 0.03, { hex: 0xffcf6a, glow: 1.8 });
}

function shell(b: PlaceBuilder, night: boolean): void {
  b.tiledFloor(0, 0, MIDDLE, HALF * 2, HALF * 2, 2.2, { uv: COIT_ART.floor });
  b.at(0, 0, 0, 0, () => {
    innerDoor(b, { half: 1.5, top: HIGH, paint: OCHRE, mat: 0x274a5c }, night);
    for (const side of [-1, 1]) {
      b.box(side * 1.5, 0, 0.05, 0.24, HIGH, 0.2, OCHRE);
      b.at(side * 5.25, 0, 0, 0, () => {
        paintedWall(b, 7.5, [side < 0 ? 0 : 7]);
      });
    }
  });
  for (const [x, z, yaw, scenes] of [
    [0, HALF * 2, Math.PI, [4, 6]],
    [-HALF, MIDDLE, Math.PI / 2, [1, 2]],
    [HALF, MIDDLE, -Math.PI / 2, [3, 5]],
  ] as const) {
    b.at(x, 0, z, yaw, () => {
      paintedWall(b, HALF * 2, scenes);
    });
  }
  // The ceiling, with its beams from the core out to the walls.
  for (let i = 0; i < 12; i += 1) {
    for (let k = 0; k < 12; k += 1) {
      const [x, z] = [-HALF + i * 1.5, k * 1.5];
      b.quad([x, HIGH, z], [x + 1.5, HIGH, z], [x + 1.5, HIGH, z + 1.5], [x, HIGH, z + 1.5], {
        hex: 0xe9d7ae,
      });
    }
  }
  for (const side of [-1, 1]) {
    for (const off of [-CORE, 0, CORE]) {
      const mid = (HALF + CORE) / 2;
      b.box(side * mid, HIGH - 0.24, MIDDLE + off, HALF - CORE, 0.24, 0.34, OCHRE);
      b.box(off, HIGH - 0.24, MIDDLE + side * mid, 0.34, 0.24, HALF - CORE, OCHRE);
    }
  }
  const lane = (HALF + CORE) / 2;
  for (const x of [-lane, -2.1, 2.1, lane]) for (const z of [-lane, lane]) lamp(b, x, MIDDLE + z);
  for (const x of [-lane, lane]) lamp(b, x, MIDDLE + 2.1);
}

function core(b: PlaceBuilder): void {
  b.at(0, 0, MIDDLE - CORE, Math.PI, () => {
    liftFront(b, CORE, HIGH, OCHRE);
    for (const side of [-1, 1]) {
      b.box(side * 2.9, 0, 0.32, 1.7, 0.45, 0.5, DARK);
      b.box(side * 2.9, 0.45, 0.32, 1.8, 0.07, 0.56, { region: 'wood', hex: 0xb98a56 });
    }
  });
  // The gift counter on one side, a case of old photographs on the other.
  b.at(-CORE, 0, MIDDLE, -Math.PI / 2, () => {
    b.tiledPanel(0, 0, 0, CORE * 2, HIGH, 2.1, OCHRE);
    for (const x of [-2.4, 0, 2.4]) b.panel(x, 1.25, 0.02, 1.9, 1.9, { uv: COIT_ART.cards });
    b.box(0, 0, 1.35, 5.4, 0.95, 0.6, GREEN, GREEN);
    b.box(0, 0.95, 1.35, 5.6, 0.06, 0.7, { region: 'wood', hex: 0xb98a56 });
    for (let i = 0; i < 6; i += 1) {
      // Small towers in plaster, in a row.
      b.tin(-2 + i * 0.32, 1.01, 1.35, 0.055, 0.045, 0.26, { hex: 0xf4ead2 }, { sides: 8 });
      b.tin(-2 + i * 0.32, 1.27, 1.35, 0.036, 0.036, 0.05, { hex: 0xf4ead2 }, { sides: 8 });
    }
    b.box(1.6, 1.01, 1.35, 0.5, 0.34, 0.4, BRONZE);
  });
  b.at(CORE, 0, MIDDLE, Math.PI / 2, () => {
    b.tiledPanel(0, 0, 0, CORE * 2, HIGH, 2.1, OCHRE);
    b.box(-2.6, 0, 0.02, 1.1, 2.2, 0.08, GREEN);
    b.box(-2.2, 1, 0.09, 0.08, 0.08, 0.08, BRONZE);
    b.panel(1.2, 1.3, 0.03, 3.6, 1.2, { uv: muralUv(6) });
    b.box(1.2, 0, 0.5, 3, 0.45, 0.5, { region: 'wood', hex: 0xb98a56 });
  });
  b.at(0, 0, MIDDLE + CORE, 0, () => {
    b.tiledPanel(0, 0, 0, CORE * 2, HIGH, 2.1, OCHRE);
    b.box(0, 0.96, 0.02, WET.w + 0.24, WET.h + 0.24, 0.06, DARK);
    // Trestles and pots: somebody means to come back to it.
    b.box(2.95, 0, 0.7, 0.7, 0.72, 0.5, { region: 'wood', hex: 0xb98a56 });
    [0xb4402b, 0xd8a03c, 0x4f7078, 0x4d6440].forEach((hex, i) => {
      b.tin(2.74 + (i % 2) * 0.24, 0.72, 0.6 + Math.floor(i / 2) * 0.2, 0.07, 0.08, 0.14, DARK, {
        sides: 8,
        top: { hex },
      });
    });
  });
}

/** The picture that is not finished: its middle over the floor, and how big. */
const WET = Object.freeze({ w: 4.2, h: 2.8, low: 1.08, strips: 8 });
const DAB_S = 1.05;

const dab = (): Float32Array =>
  sound('coit-brush', 0.95, () => {
    const hiss = noise(0.35);
    return (t) =>
      hiss() * 0.7 * Math.max(0, Math.sin(t * Math.PI * 2 * 3.2)) ** 0.6 * (1 - t * 0.4);
  });

interface Fresco {
  readonly meshes: readonly Mesh[];
  readonly spot: { readonly x: number; readonly z: number; readonly spot: Spot };
  isDone(): boolean;
  step(now: Readonly<Step>): void;
  stop(): void;
}

function fresco({ host }: SightHost, at: Origin, bake: Bake): Fresco {
  const front = MIDDLE + CORE + 0.06;
  const sketch = new PlaceBuilder(bake);
  const wet = new PlaceBuilder(bake);
  const { w, h, low, strips } = WET;
  sketch.quad(
    [-w / 2, low, front],
    [w / 2, low, front],
    [w / 2, low + h, front],
    [-w / 2, low + h, front],
    { uv: COIT_ART.sketch },
  );
  // Forty narrow uprights, so that the colour comes on behind the brush and not in slabs.
  const cuts = strips * 5;
  for (let i = 0; i < cuts; i += 1) {
    const [x0, x1] = [(i / cuts - 0.5) * w, ((i + 1) / cuts - 0.5) * w];
    const z = front + 0.006;
    wet.quad(
      [x0, low, z],
      [x1, low, z],
      [x1, low + h, z],
      [x0, low + h, z],
      { uv: COIT_ART.finished },
      [i / cuts, 0, (i + 1) / cuts, 1],
    );
  }
  const brush = new PlaceBuilder();
  brush.box(0, 0, 0, 0.05, 0.1, 0.03, { hex: 0xd9b063 });
  brush.box(0, 0.1, 0, 0.06, 0.05, 0.035, BRONZE);
  brush.box(0, 0.15, 0, 0.03, 0.24, 0.03, { hex: 0x8a5a34 });
  const colour = meshesOf(host, 'sight-coit-wet', wet.finish(), at);
  const tool = meshOf(host, 'sight-coit-brush', brush.build(), at);
  const paint = colour[colour.length - 1];
  let done = 0;
  let dabS = -1;
  const show = (part: number): void => {
    paint?.geometry.setDrawRange(0, Math.round(part * 5) * 6);
    for (const mesh of colour) mesh.visible = part > 0;
  };
  show(0);
  tool.visible = false;
  return {
    // Its plain half is empty: only the painted one is of any use.
    meshes: [
      ...meshesOf(host, 'sight-coit-sketch', sketch.finish(), at).slice(1),
      ...(paint === undefined ? [] : [paint]),
      tool,
    ],
    spot: {
      x: at.x,
      z: at.z + front + 0.9,
      spot: {
        prompt: 'to paint a little',
        run(): void {
          if (dabS >= 0 || done >= strips) return;
          dabS = 0;
          playSound(host.mixer, dab(), 0.5);
        },
      },
    },
    isDone: () => dabS >= 0 || done >= strips,
    step(now): void {
      if (dabS < 0) return;
      dabS += now.deltaS;
      const t = Math.min(1, dabS / DAB_S);
      show(done + t * 2);
      tool.visible = true;
      tool.position.set(
        at.x + ((done + t * 2) / strips - 0.5) * w,
        at.y + low + h * (0.5 + 0.42 * Math.sin(dabS * 20)),
        at.z + front + 0.05,
      );
      tool.rotation.z = -0.5 + Math.cos(dabS * 20) * 0.25;
      if (t < 1) return;
      done += 2;
      dabS = -1;
      tool.visible = false;
      if (done >= strips) host.mixer.cue('coinsIn', { strength: 0.6 });
    },
    stop(): void {
      done = 0;
      dabS = -1;
      tool.visible = false;
      show(0);
    },
  };
}

function isOpen(x: number, y: number, z: number): boolean {
  if (Math.abs(x) > HALF - 0.3 || z < 0.3 || z > HALF * 2 - 0.3) return false;
  if (y < 0.15 || y > HIGH - 0.35) return false;
  return Math.abs(x) > CORE + 0.25 || Math.abs(z - MIDDLE) > CORE + 0.25;
}

/** Where somebody stands who has just come down, and which way he looks. */
export const lobbyLanding = (at: Origin): { x: number; z: number; headingRad: number } => ({
  x: at.x,
  z: at.z + MIDDLE - CORE - 1.2,
  headingRad: Math.PI,
});

export function* coitLobby(
  sight: SightHost,
  at: Origin,
  night: boolean,
  ride: () => void,
): Building<Hall> {
  const { host } = sight;
  const bake = bakeFor(night);
  const meshes: Mesh[] = [];
  const pieces: readonly [string, (b: PlaceBuilder) => void][] = [
    [
      'shell',
      (b) => {
        shell(b, night);
      },
    ],
    ['core', core],
  ];
  for (const [name, build] of pieces) {
    const b = new PlaceBuilder(bake);
    build(b);
    yield;
    meshes.push(...meshesOf(host, `sight-coit-${name}`, b.finish(), at));
    yield;
  }
  const wall = fresco(sight, at, bake);
  yield;
  const lift: Spot = { prompt: 'to ride up', run: ride };
  const door = lobbyLanding(at);
  const echo = createEcho(host.mixer, 0.2);
  const murmur = createMurmur(host.mixer, [['ambTerminal', 0.4]]);
  return {
    meshes: [...meshes, ...wall.meshes],
    people: [
      {
        id: 'plantDealer',
        at: { x: at.x - CORE - 0.55, z: at.z + MIDDLE, headingRad: -Math.PI / 2 },
        y: at.y,
        says: ['Postcards are a dollar. The view is upstairs.'],
      },
      {
        id: 'tourist',
        at: { x: at.x - HALF + 2, z: at.z + MIDDLE + 3.5, headingRad: -Math.PI / 2 },
        y: at.y,
        says: ['Everybody in it is working. I am on holiday.'],
      },
      {
        id: 'vinylSeller',
        at: { x: at.x + HALF - 1.9, z: at.z + MIDDLE - 4, headingRad: Math.PI / 2 },
        y: at.y,
        says: ['Painted into wet plaster. No undo.'],
      },
    ],
    light: { sky: 2.5, sun: 0.6 },
    farM: 60,
    room: {
      id: 'coit-tower',
      floorAt: () => at.y,
      blockers: [
        solid(at, 0, MIDDLE, CORE * 2, CORE * 2),
        solid(at, 0, -0.5, HALF * 2, 1),
        solid(at, 0, HALF * 2 + 0.5, HALF * 2, 1),
        solid(at, -HALF - 0.5, MIDDLE, 1, HALF * 2),
        solid(at, HALF + 0.5, MIDDLE, 1, HALF * 2),
        solid(at, -CORE - 1.35, MIDDLE, 0.7, 5.6, 1.1),
        solid(at, CORE + 0.5, MIDDLE - 1.2, 0.6, 3.1, 0.5),
        solid(at, 2.95, MIDDLE + CORE + 0.7, 0.8, 0.6, 0.8),
        ...[-1, 1].map((side) => solid(at, side * 2.9, MIDDLE - CORE - 0.32, 1.9, 0.6, 0.5)),
      ],
      armClear: (from, to) =>
        armThrough(from, to, (x, y, z) => isOpen(x - at.x, y - at.y, z - at.z)),
    },
    exits: [{ x: at.x, z: at.z, headingRad: Math.PI, door: 0 }],
    step(now): void {
      murmur.start();
      echo(now);
      wall.step(now);
    },
    offer(now): Spot | null {
      if (Math.hypot(door.x - now.x, door.z - now.z) < 1.5) return lift;
      const { x, z, spot } = wall.spot;
      return !wall.isDone() && Math.hypot(x - now.x, z - now.z) < 1.9 ? spot : null;
    },
    leave(): void {
      murmur.stop();
      wall.stop();
    },
  };
}
